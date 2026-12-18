<template>
  <Dialog v-model:visible="abierto" header="Exportar gráfico (PNG 1980×1980)" size="lg" @after-hide="limpiar">
    <div class="row g-3">
      <div class="col-lg-8">
        <div class="gb-export-preview border rounded d-flex align-items-center justify-content-center bg-light">
          <img v-if="previewUrl" :src="previewUrl" alt="Vista previa del gráfico" class="img-fluid" />
          <div v-else class="small text-muted py-5">{{ error || 'Generando vista previa…' }}</div>
        </div>
      </div>
      <div class="col-lg-4">
        <div v-for="campo in campos" :key="campo.key" class="mb-3">
          <label :for="'tam-' + campo.key" class="form-label small mb-1 d-flex justify-content-between">
            <span>{{ campo.label }}</span>
            <span class="text-muted">{{ tamanios[campo.key] }} px</span>
          </label>
          <input
            :id="'tam-' + campo.key"
            v-model.number="tamanios[campo.key]"
            type="range"
            class="form-range"
            :min="LIMITES[campo.key][0]"
            :max="LIMITES[campo.key][1]"
            step="1"
          />
        </div>
        <button type="button" class="btn btn-sm btn-outline-secondary w-100" @click="restablecer">Restablecer tamaños</button>
      </div>
    </div>
    <template #footer>
      <button type="button" class="btn btn-outline-secondary" @click="cerrar">Cancelar</button>
      <button type="button" class="btn btn-primary" :disabled="!blob || generando" @click="descargar">
        <i class="bi bi-download"></i> Descargar PNG
      </button>
    </template>
  </Dialog>
</template>

<script setup>
  import { ref, reactive, computed, watch, onBeforeUnmount } from 'vue'
  import Dialog from '@/components/ui/Dialog.vue'
  import {
    renderizarGraficoPublicable,
    canvasABlob,
    descargarBlob,
    TAMANIOS_DEFAULT,
    TAMANIOS_LIMITES,
  } from '@/utils/exportarGraficoPublicable'

  const props = defineProps({
    visible: { type: Boolean, default: false },
    // { titulo, subtitulo, metodologia, type, data, options }
    params: { type: Object, required: true },
    nombreArchivo: { type: String, default: 'grafico' },
  })
  const emit = defineEmits(['update:visible'])

  const LIMITES = TAMANIOS_LIMITES
  const campos = [
    { key: 'titulo', label: 'Título' },
    { key: 'subtitulo', label: 'Subtítulo' },
    { key: 'pie', label: 'Pie de metodología' },
    { key: 'grafico', label: 'Ejes y leyenda del gráfico' },
  ]

  const abierto = computed({
    get: () => props.visible,
    set: v => emit('update:visible', v),
  })

  const tamanios = reactive({ ...TAMANIOS_DEFAULT })
  const blob = ref(null)
  const previewUrl = ref('')
  const generando = ref(false)
  const error = ref('')
  let debounceId = null
  let generacionId = 0

  function revocarPreview() {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }

  async function generar() {
    const id = ++generacionId
    generando.value = true
    error.value = ''
    try {
      const canvas = await renderizarGraficoPublicable({ ...props.params, tamanios: { ...tamanios } })
      const nuevoBlob = await canvasABlob(canvas)
      if (id !== generacionId) return // hay una generacion mas nueva en curso
      revocarPreview()
      blob.value = nuevoBlob
      previewUrl.value = URL.createObjectURL(nuevoBlob)
    } catch (e) {
      if (id === generacionId) error.value = 'No se pudo generar la vista previa'
      console.error(e)
    } finally {
      if (id === generacionId) generando.value = false
    }
  }

  function programarGeneracion(demora = 300) {
    clearTimeout(debounceId)
    debounceId = setTimeout(generar, demora)
  }

  watch(tamanios, () => { if (props.visible) programarGeneracion() }, { deep: true })

  watch(() => props.visible, v => {
    if (v) {
      programarGeneracion(0)
    } else {
      limpiar()
    }
  })

  function restablecer() {
    Object.assign(tamanios, TAMANIOS_DEFAULT)
  }

  function limpiar() {
    clearTimeout(debounceId)
    generacionId++
    revocarPreview()
    blob.value = null
    generando.value = false
  }

  function descargar() {
    if (!blob.value) return
    descargarBlob(blob.value, props.nombreArchivo)
  }

  function cerrar() {
    abierto.value = false
  }

  onBeforeUnmount(limpiar)
</script>

<style scoped>
.gb-export-preview {
  min-height: 300px;
  padding: 0.5rem;
}
</style>
