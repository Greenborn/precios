<template>
  <Dialog v-model:visible="abierto" :header="'Evolución diaria · ' + (periodo ? nombrePeriodo(periodoAnterior(periodo)) + ' (' + intervaloIntermensual(periodo).texto + ')' : '')" size="xl" @after-hide="limpiar">
    <div v-if="cargando" class="small text-muted py-4 text-center">Calculando evolución diaria…</div>
    <p v-else-if="error" class="text-danger">{{ error }}</p>
    <template v-else-if="dias.length">
      <Chart type="bar" :data="chartData" :options="chartOptions" height="300px" />
      <div class="table-responsive mt-3" style="max-height: 320px">
        <table class="table table-sm table-striped mb-0">
          <thead class="sticky-top bg-white">
            <tr><th>Día</th><th class="text-end">Variación</th><th class="text-end">Productos comparados</th><th class="text-end">Productos con precio ese día</th></tr>
          </thead>
          <tbody>
            <tr v-for="d in dias" :key="d.dia" :class="{ 'text-muted': !d.valido }">
              <td>{{ d.dia }}</td>
              <td class="text-end gb-pct" :class="claseSignoPorcentaje(d.valido ? d.variacion_pct : null)">{{ d.valido ? formatPorcentaje(d.variacion_pct) : '—' }}</td>
              <td class="text-end">{{ d.productos_comparados }}</td>
              <td class="text-end">{{ d.productos_dia }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="small text-muted mt-2 mb-0">
        <b>Metodología:</b> media geométrica de p1/p0 (acotada entre ×0,5 y ×2) de los productos con precio en el día y en el día anterior.
        Recorre el intervalo de la barra, {{ intervaloTexto }}: cada día se compara con el día anterior (el 1 de noviembre contra el 31 de octubre, y así sucesivamente).
        Precio por producto = promedio de sus registros en el día (todos los locales).
        «—» = sin productos comparables.
      </p>
    </template>
  </Dialog>
</template>

<script setup>
  import { ref, computed, watch } from 'vue'
  import Dialog from '@/components/ui/Dialog.vue'
  import Chart from '@/components/ui/Chart.vue'
  import { diaria } from '@/api/admin/estadisticasEvolucion'
  import { formatPorcentaje, claseSignoPorcentaje } from '@/helpers/porcentaje'
  import { intervaloIntermensual, nombrePeriodo, periodoAnterior } from '@/utils/periodosEvolucion'

  const props = defineProps({
    visible: { type: Boolean, default: false },
    periodo: { type: String, default: '' },
  })
  const emit = defineEmits(['update:visible'])

  const abierto = computed({ get: () => props.visible, set: (v) => emit('update:visible', v) })
  const intervaloTexto = computed(() => (props.periodo ? intervaloIntermensual(props.periodo).texto : ''))
  const dias = ref([])
  const cargando = ref(false)
  const error = ref('')
  let pedido = 0

  const chartData = computed(() => ({
    // dd/mm: el intervalo abarca dos meses, el solo dia seria ambiguo
    labels: dias.value.map(d => `${d.dia.slice(8)}/${d.dia.slice(5, 7)}`),
    datasets: [{
      label: 'Variación diaria (%)',
      data: dias.value.map(d => (d.valido ? +d.variacion_pct.toFixed(2) : 0)),
      backgroundColor: dias.value.map(d => (d.variacion_pct >= 0 ? '#2e9e5b' : '#d64545')),
    }],
  }))
  const chartOptions = {
    animation: false,
    plugins: { tooltip: { callbacks: { afterLabel: (c) => {
      const d = dias.value[c.dataIndex]
      return `Productos comparados: ${d.productos_comparados}`
    } } } },
  }

  async function cargar(periodo) {
    const id = ++pedido
    cargando.value = true
    error.value = ''
    dias.value = []
    const r = await diaria({ periodo })
    if (id !== pedido) return
    cargando.value = false
    if (!r?.stat) { error.value = r?.text || 'No se pudo calcular la evolución diaria.'; return }
    dias.value = r.data.dias
  }

  function limpiar() { pedido++; dias.value = []; error.value = '' }

  watch(() => [props.visible, props.periodo], ([v, p]) => { if (v && p) cargar(p) })
</script>
