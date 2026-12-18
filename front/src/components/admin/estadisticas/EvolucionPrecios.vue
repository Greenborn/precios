<template>
  <AbmShell subtitle="Evolución del conjunto de precios desde los primeros datos hasta hoy (aproximación a la inflación)." :fill="false" :flush="false">
    <template #actions>
      <button v-if="!enCurso" class="btn btn-primary" :disabled="!puedeEjecutar" @click="lanzar">
        <i class="bi bi-play-fill"></i> {{ puntos.length ? 'Recalcular' : 'Calcular' }}
      </button>
      <button v-else class="btn btn-outline-danger" @click="detener"><i class="bi bi-stop-fill"></i> Cancelar</button>
    </template>

    <div v-if="job && (enCurso || job.estado === 'error' || job.estado === 'cancelado')" class="mb-3">
      <div class="d-flex justify-content-between small mb-1">
        <span>{{ job.mensaje }} <b v-if="job.periodo_actual">{{ job.periodo_actual }}</b></span>
        <span>{{ job.periodos_procesados }} / {{ job.total_periodos || '?' }} ({{ porcentaje }}%)</span>
      </div>
      <div class="progress" style="height: 12px">
        <div class="progress-bar" :class="{ 'bg-danger': job.estado === 'error', 'progress-bar-striped progress-bar-animated': enCurso }"
          :style="{ width: porcentaje + '%' }"></div>
      </div>
    </div>

    <p v-if="error" class="text-danger">{{ error }}</p>
    <p v-if="!puntos.length && !enCurso" class="text-muted">Todavía no hay resultados. Presioná «Calcular» para generar el análisis; corre en segundo plano y podés seguir usando el panel.</p>

    <template v-if="puntos.length">
      <div class="row g-3 mb-3">
        <div v-if="ultimo" class="col-6 col-md-3"><StatCard label="Índice actual (base 100)" :value="ultimo.indice.toFixed(1)" /></div>
        <div v-if="ultimo" class="col-6 col-md-3"><StatCard label="Variación acumulada" :value="acumulada + '%'" /></div>
        <div v-if="ultimo" class="col-6 col-md-3"><StatCard label="Último mes" :value="ultimo.variacion_pct.toFixed(2) + '%'" /></div>
        <div class="col-6 col-md-3"><StatCard label="Períodos" :value="String(puntos.length)" /></div>
      </div>
      <h6 class="mt-2">Índice de precios</h6>
      <Chart type="line" :data="chartData" :options="chartOptions" height="320px" />
      <h6 class="mt-4">Registros de precios por mes</h6>
      <Chart type="line" :data="registrosData" :options="registrosOptions" height="260px" />
      <h6 class="mt-4">Variación intermensual</h6>
      <Chart type="bar" :data="intermensualData" :options="intermensualOptions" height="260px" />
      <p class="small text-muted mt-2">
        Variación intermensual: mediana de la variación porcentual de precio (p1/p0, acotada entre ×0,5 y ×2) de los productos presentes en dos meses consecutivos. Verde = suba, rojo = baja. Los meses sin muestra suficiente no se grafican.
      </p>
      <p class="small text-muted mt-2">
        Índice encadenado mensual: media geométrica de la variación de precio promedio de los productos presentes en meses consecutivos (variaciones extremas acotadas entre ×0,5 y ×2). Solo cuentan los meses con precios de al menos 10.000 productos, y un producto que no se actualizó en un mes queda fuera de ese mes y del siguiente. Base 100 = {{ puntos[0].periodo }}.
      </p>
    </template>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import Chart from '@/components/ui/Chart.vue'
  import { iniciar, cancelar, estado, resultado } from '@/api/admin/estadisticasEvolucion'
  import { AppStore } from '@/stores/app'

  const storeApp = AppStore()
  const puedeEjecutar = computed(() => (storeApp.userInfo?.permisos || []).includes('estadisticas.ejecutar'))

  const job = ref(null)
  const puntos = ref([])
  const error = ref('')
  let timer = null

  const enCurso = computed(() => job.value && ['pendiente', 'ejecutando'].includes(job.value.estado))
  const porcentaje = computed(() => {
    const j = job.value
    return j && j.total_periodos ? Math.round((j.periodos_procesados / j.total_periodos) * 100) : 0
  })
  // Solo los meses con muestra suficiente entran al indice
  const validos = computed(() => puntos.value.filter(p => p.valido))
  const ultimo = computed(() => validos.value[validos.value.length - 1])
  const acumulada = computed(() => (ultimo.value.indice - 100).toFixed(1))

  const chartData = computed(() => ({
    labels: validos.value.map(p => p.periodo),
    datasets: [{ label: 'Índice de precios (base 100)', data: validos.value.map(p => +p.indice.toFixed(2)), tension: 0, pointRadius: 2 }],
  }))
  const registrosData = computed(() => ({
    labels: puntos.value.map(p => p.periodo),
    datasets: [{ label: 'Registros de precios', data: puntos.value.map(p => p.registros), tension: 0, pointRadius: 2 }],
  }))
  const intermensualData = computed(() => {
    const v = validos.value.slice(1) // el primer mes no tiene mes anterior
    return {
      labels: v.map(p => p.periodo),
      datasets: [{
        label: 'Variación intermensual (%)',
        data: v.map(p => +p.variacion_intermensual_pct.toFixed(2)),
        backgroundColor: v.map(p => p.variacion_intermensual_pct >= 0 ? '#2e9e5b' : '#d64545'),
      }],
    }
  })
  const intermensualOptions = {
    animation: false,
    plugins: { tooltip: { callbacks: { afterLabel: () => 'Mediana de p1/p0 de productos en meses consecutivos' } } },
  }
  // Sin animacion: los graficos se redibujan en cada avance del progreso
  const registrosOptions = { animation: false }
  const chartOptions = {
    animation: false,
    plugins: { tooltip: { callbacks: { afterLabel: (c) => {
      const p = validos.value[c.dataIndex]
      return `Variación mensual: ${p.variacion_pct.toFixed(2)}%\nProductos comparados: ${p.productos_comparados}`
    } } } },
  }

  async function cargarResultado(job_id) {
    const r = await resultado(job_id ? { job_id } : undefined)
    if (r?.stat) puntos.value = r.data.puntos
  }

  async function consultar() {
    const r = await estado(job.value ? { job_id: job.value.id } : undefined)
    if (!r?.stat) return
    job.value = r.data
    if (job.value && (enCurso.value || !puntos.value.length)) await cargarResultado(job.value.id) // graficos en vivo
    if (enCurso.value) { timer = setTimeout(consultar, 1500); return }
    timer = null
    if (job.value?.estado === 'finalizado') await cargarResultado(job.value.id)
  }

  async function lanzar() {
    error.value = ''
    const r = await iniciar()
    if (!r?.stat) { error.value = r?.text || 'No se pudo iniciar el análisis.'; return }
    job.value = { id: r.data.job_id, estado: 'pendiente', total_periodos: 0, periodos_procesados: 0, mensaje: 'Iniciando…' }
    puntos.value = []
    clearTimeout(timer)
    consultar()
  }

  async function detener() { await cancelar() }

  onMounted(async () => {
    await cargarResultado()
    await consultar() // retoma el seguimiento si hay un analisis en curso
  })
  onBeforeUnmount(() => clearTimeout(timer))
</script>
