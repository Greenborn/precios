<template>
  <figure class="gb-grafico-publicable card border-0 shadow-sm mb-4">
    <header class="d-flex justify-content-between align-items-start gap-2 px-3 pt-3">
      <div>
        <h6 class="mb-0">{{ titulo }}</h6>
        <div v-if="subtitulo" class="small text-muted">{{ subtitulo }}</div>
      </div>
      <button type="button" class="btn btn-sm btn-outline-secondary text-nowrap" :disabled="exportando" @click="exportar">
        <i class="bi bi-download"></i> {{ exportando ? 'Exportando…' : 'PNG 1980×1980' }}
      </button>
    </header>
    <div class="px-3 pt-2">
      <Chart :type="type" :data="data" :options="options" :height="height" />
    </div>
    <figcaption class="small text-muted px-3 pb-3 pt-2 mt-2 border-top">
      <b>Metodología:</b> {{ metodologia }}
    </figcaption>
  </figure>
</template>

<script setup>
  import { ref } from 'vue'
  import Chart from '@/components/ui/Chart.vue'
  import { exportarGraficoPublicable } from '@/utils/exportarGraficoPublicable'

  const props = defineProps({
    titulo: { type: String, required: true },
    subtitulo: { type: String, default: '' },
    metodologia: { type: String, required: true },
    type: { type: String, default: 'line' },
    data: { type: Object, required: true },
    options: { type: Object, default: () => ({}) },
    height: { type: String, default: '320px' },
    nombreArchivo: { type: String, default: 'grafico' },
  })

  const exportando = ref(false)

  async function exportar() {
    exportando.value = true
    try {
      await exportarGraficoPublicable({
        titulo: props.titulo,
        subtitulo: props.subtitulo,
        metodologia: `Metodología: ${props.metodologia}`,
        type: props.type,
        data: props.data,
        options: props.options,
        nombreArchivo: props.nombreArchivo,
      })
    } finally {
      exportando.value = false
    }
  }
</script>
