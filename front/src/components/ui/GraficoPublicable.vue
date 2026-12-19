<template>
  <figure class="gb-grafico-publicable card border-0 shadow-sm mb-4">
    <header class="d-flex justify-content-between align-items-start gap-2 px-3 pt-3">
      <div>
        <h6 class="mb-0">{{ titulo }}</h6>
        <div v-if="subtitulo" class="small text-muted">{{ subtitulo }}</div>
      </div>
      <div class="d-flex gap-2">
        <button v-if="tabla" type="button" class="btn btn-sm btn-outline-secondary text-nowrap" @click="exportarCsv">
          <i class="bi bi-filetype-csv"></i> CSV
        </button>
        <button type="button" class="btn btn-sm btn-outline-secondary text-nowrap" @click="abrirExportar">
          <i class="bi bi-download"></i> PNG 1980×1980
        </button>
      </div>
    </header>
    <div class="px-3 pt-2">
      <!-- Slot "grafico": reemplaza el grafico en pantalla; el PNG exportado se sigue generando con Chart.js -->
      <slot name="grafico">
        <Chart :type="type" :data="data" :options="options" :height="height" />
      </slot>
    </div>
    <figcaption class="small text-muted px-3 pb-3 pt-2 mt-2 border-top">
      <b>Metodología:</b> {{ metodologia }}
    </figcaption>
    <ExportarGraficoModal
      v-model:visible="exportarVisible"
      :params="exportParams"
      :nombre-archivo="nombreArchivo"
    />
  </figure>
</template>

<script setup>
  import { ref, computed } from 'vue'
  import Chart from '@/components/ui/Chart.vue'
  import ExportarGraficoModal from '@/components/ui/ExportarGraficoModal.vue'
  import { descargarCsv } from '@/utils/exportarCsv'

  const props = defineProps({
    titulo: { type: String, required: true },
    subtitulo: { type: String, default: '' },
    metodologia: { type: String, required: true },
    type: { type: String, default: 'line' },
    data: { type: Object, required: true },
    options: { type: Object, default: () => ({}) },
    height: { type: String, default: '320px' },
    nombreArchivo: { type: String, default: 'grafico' },
    // Datos del grafico para exportar en CSV: { encabezados: string[], filas: Array<Array<string|number>> }
    tabla: { type: Object, default: null },
  })

  const exportarVisible = ref(false)

  const exportParams = computed(() => ({
    titulo: props.titulo,
    subtitulo: props.subtitulo,
    // El prefijo "Metodología: " lo agrega ExportarGraficoModal
    metodologia: props.metodologia,
    type: props.type,
    data: props.data,
    options: props.options,
  }))

  function abrirExportar() {
    exportarVisible.value = true
  }

  function exportarCsv() {
    if (props.tabla) descargarCsv(props.tabla, props.nombreArchivo)
  }
</script>
