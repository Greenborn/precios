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
        <div v-if="ultimo" class="col-6 col-md-3"><StatCard label="Variación acumulada" :value="formatPorcentaje(acumulada)" :value-class="claseSignoPorcentaje(acumulada)" /></div>
        <div v-if="ultimo" class="col-6 col-md-3"><StatCard label="Último mes" :value="formatPorcentaje(ultimo.variacion_pct)" :value-class="claseSignoPorcentaje(ultimo.variacion_pct)" /></div>
        <div class="col-6 col-md-3"><StatCard label="Períodos" :value="String(puntos.length)" /></div>
      </div>
      <GraficoPublicable
        titulo="Índice de precios (base 100)"
        :subtitulo="rangoPeriodos"
        :metodologia="metodologiaIndice"
        type="line" :data="chartData" :options="chartOptions" height="320px"
        nombre-archivo="evolucion-precios-indice"
        :tabla="tablaIndice"
      >
        <template #grafico>
          <GbLineChart
            :series="seriesIndice" :labels="labelsIndice" :y-min="yMinIndice" :y-decimales="1" y-sufijo=""
            :formato="fmtIndice" :alto="320" titulo="Índice de precios (base 100)"
          />
        </template>
      </GraficoPublicable>
      <GraficoPublicable
        titulo="Registros de precios por mes"
        :subtitulo="rangoPeriodos"
        :metodologia="metodologiaRegistros"
        type="line" :data="registrosData" :options="registrosOptions" height="260px"
        nombre-archivo="evolucion-precios-registros"
        :tabla="tablaRegistros"
      >
        <template #grafico>
          <GbLineChart
            :series="seriesRegistros" :labels="labelsRegistros" y-sufijo=""
            :formato="fmtRegistros" :alto="260" titulo="Registros de precios por mes"
          />
        </template>
      </GraficoPublicable>
      <GraficoPublicable
        titulo="Variación intermensual (%)"
        :subtitulo="rangoPeriodos"
        :metodologia="metodologiaIntermensual"
        type="bar" :data="intermensualData" :options="intermensualOptions" height="260px"
        nombre-archivo="evolucion-precios-variacion-intermensual"
        :tabla="tablaIntermensual"
      />
      <p class="small text-muted">Doble click sobre una barra para ver la evolución diaria de ese mes.</p>
      <DetalleDiario v-model:visible="detalle.visible" :periodo="detalle.periodo" />
    </template>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import { GbLineChart } from '@greenborn/vue-greenborn-line-chart'
  import '@greenborn/vue-greenborn-line-chart/style.css'
  import { CHART_COLORS } from '@/utils/chartTheme'
  import { formatPorcentaje, claseSignoPorcentaje } from '@/helpers/porcentaje'
  import GraficoPublicable from '@/components/ui/GraficoPublicable.vue'
  import DetalleDiario from '@/components/admin/estadisticas/DetalleDiario.vue'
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

  const rangoPeriodos = computed(() => {
    if (!validos.value.length) return ''
    const primero = validos.value[0].periodo
    const u = validos.value[validos.value.length - 1].periodo
    return primero === u ? primero : `${primero} a ${u}`
  })

  // Metodologia al pie de cada grafico (se exporta junto con la imagen)
  const metodologiaIndice = computed(() => {
    const base = puntos.value[0]?.periodo
    return `índice encadenado mensual, hasta el último mes completo (el mes en curso no se incluye porque aún no cerró). Cada mes usa el precio promedio por producto de todos sus registros (del 1 de cada mes al 1 del mes siguiente, sin incluirlo; todos los locales). ` +
      `Para los productos con precio en dos meses consecutivos se toma el cociente de precios; la variación mensual de un mes M es la media geométrica ` +
      `de esos cocientes (intervalo del 1 de M-1 al 1 de M), acotados entre ×0,5 y ×2 para neutralizar errores de carga. El índice acumula esas variaciones con base 100 = ${base}. ` +
      `Solo cuentan los meses con precios de al menos 10.000 productos, y un producto que no se actualizó en un mes queda fuera de ese mes y del siguiente.`
  })
  const metodologiaRegistros = 'cantidad de registros de precio cargados en cada mes (fecha del 1 al último día del mes; precios mayores a cero), sumados en todos los locales y productos. ' +
    'Incluye también los meses sin muestra suficiente para índice, así se ve la cobertura de los datos.'
  const metodologiaIntermensual = 'cada barra es la variación acumulada durante un mes calendario, rotulada con ese mes (ej.: la barra de noviembre es la variación del 1 de noviembre al 1 de diciembre, ' +
    'comparando el precio promedio de cada producto al inicio y al final de ese intervalo). ' +
    'Se usa la misma estadística que la variación mensual del índice: media geométrica de p1/p0 (acotada entre ×0,5 y ×2) de los productos presentes en ambos meses. Verde = suba, rojo = baja. ' +
    'Los meses sin muestra suficiente, o sin mes anterior comparable, no se grafican.'

  const chartData = computed(() => ({
    labels: validos.value.map(p => p.periodo),
    datasets: [{ label: 'Índice de precios (base 100)', data: validos.value.map(p => +p.indice.toFixed(2)), tension: 0, pointRadius: 2 }],
  }))
  const registrosData = computed(() => ({
    labels: puntos.value.map(p => p.periodo),
    datasets: [{ label: 'Registros de precios', data: puntos.value.map(p => p.registros), tension: 0, pointRadius: 2 }],
  }))
  // Series para GbLineChart (pantalla); chartData/registrosData siguen alimentando el export PNG
  const labelsIndice = computed(() => validos.value.map(p => p.periodo))
  const seriesIndice = computed(() => [{ name: 'Índice de precios (base 100)', color: CHART_COLORS.primary, values: validos.value.map(p => +p.indice.toFixed(2)) }])
  const yMinIndice = computed(() => {
    const v = validos.value.map(p => p.indice)
    return v.length ? Math.floor(Math.min(...v) / 10) * 10 : 0
  })
  const fmtIndice = (v) => v.toLocaleString('es-AR', { maximumFractionDigits: 1 })
  const labelsRegistros = computed(() => puntos.value.map(p => p.periodo))
  const seriesRegistros = computed(() => [{ name: 'Registros de precios', color: CHART_COLORS.primary, values: puntos.value.map(p => p.registros) }])
  const fmtRegistros = (v) => v.toLocaleString('es-AR', { maximumFractionDigits: 0 })
  // Solo meses con mes anterior comparable: el primero y los posteriores a un mes sin muestra no tienen variacion
  const intermensualValidos = computed(() => validos.value.filter(p => p.productos_comparados > 0))
  const intermensualData = computed(() => {
    const v = intermensualValidos.value
    // Cada barra se rotula con su mes: variacion del precio medio de M respecto del precio medio de M-1 (como el IPC)
    return {
      labels: v.map(p => p.periodo),
      datasets: [{
        label: 'Variación intermensual (%)',
        data: v.map(p => +p.variacion_intermensual_pct.toFixed(2)),
        backgroundColor: v.map(p => p.variacion_intermensual_pct >= 0 ? '#2e9e5b' : '#d64545'),
      }],
    }
  })
  // Doble click sobre una barra: Chart.js no tiene evento dblclick, se detectan dos clicks
  // seguidos sobre la misma barra. El periodo (M) sale del indice de la barra en intermensualValidos
  // (la etiqueta es el mismo M).
  const detalle = ref({ visible: false, periodo: '' })
  let ultimoClick = { periodo: '', t: 0 }
  function onClickBarra(_evt, elementos) {
    if (!elementos.length) return
    const periodo = intermensualValidos.value[elementos[0].index]?.periodo
    if (!periodo) return
    const ahora = Date.now()
    if (ultimoClick.periodo === periodo && ahora - ultimoClick.t < 400) {
      ultimoClick = { periodo: '', t: 0 }
      detalle.value = { visible: true, periodo }
    } else {
      ultimoClick = { periodo, t: ahora }
    }
  }
  const intermensualOptions = {
    animation: false,
    onClick: onClickBarra,
    plugins: { tooltip: { callbacks: {
      title: (items) => `Variación de ${items[0].label}: precio medio del mes vs. precio medio del mes anterior`,
      afterLabel: (c) => {
        const p = intermensualValidos.value[c.dataIndex]
        const lineas = ['Media geométrica de p1/p0 de productos en ambos meses']
        if (p) lineas.push(`Variación mensual del índice (media geométrica): ${formatPorcentaje(p.variacion_pct)}`, `Productos comparados: ${p.productos_comparados}`)
        return lineas
      },
    } } },
  }
  // Sin animacion: los graficos se redibujan en cada avance del progreso
  const registrosOptions = { animation: false }
  // Tablas CSV: usan los mismos computed y redondeos que los graficos
  const tablaIndice = computed(() => ({
    encabezados: ['Periodo', 'Índice (base 100)', 'Variación mensual (%)', 'Productos comparados', 'Productos del período'],
    filas: validos.value.map(p => [p.periodo, p.indice.toFixed(2), p.variacion_pct.toFixed(2), p.productos_comparados, p.productos_periodo]),
  }))
  const tablaRegistros = computed(() => ({
    encabezados: ['Periodo', 'Registros', 'Válido'],
    filas: puntos.value.map(p => [p.periodo, p.registros, p.valido ? 'sí' : 'no']),
  }))
  const tablaIntermensual = computed(() => ({
    encabezados: ['Mes acumulado', 'Variación intermensual (%)', 'Productos comparados'],
    filas: intermensualValidos.value.map(p => [p.periodo, p.variacion_intermensual_pct.toFixed(2), p.productos_comparados]),
  }))
  const chartOptions = {
    animation: false,
    plugins: { tooltip: { callbacks: { afterLabel: (c) => {
      const p = validos.value[c.dataIndex]
      return `Variación mensual: ${formatPorcentaje(p.variacion_pct)}\nProductos comparados: ${p.productos_comparados}`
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
