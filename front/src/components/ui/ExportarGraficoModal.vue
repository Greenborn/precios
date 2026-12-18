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
        <div class="mb-3">
          <label for="export-metodologia" class="form-label small mb-1 d-flex justify-content-between">
            <span>Texto de metodología</span>
            <span class="text-muted">{{ textoMetodologia.length }} caracteres</span>
          </label>
          <textarea
            id="export-metodologia"
            v-model="textoMetodologia"
            class="form-control form-control-sm"
            rows="5"
          ></textarea>
          <div v-if="textoVacio" class="small text-warning mt-1">
            El texto está vacío: se usará el texto original.
          </div>
          <div v-if="pieTruncado" class="small text-danger mt-1">
            El texto no entra completo en el pie de la imagen y se corta con «…».
            Acortalo o reducí el tamaño del pie.
          </div>
          <button type="button" class="btn btn-sm btn-outline-secondary w-100 mt-2" @click="restablecerTexto">
            Restablecer texto
          </button>
        </div>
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
  import { leerPreferencia, guardarPreferencia } from '@/api/admin/preferencias'

  // Preferencia del usuario logueado con los tamaños de exportación (el texto de metodología no se guarda)
  const CLAVE_PREFERENCIA = 'exportacion_grafico'
  const DEMORA_GUARDADO = 800

  const props = defineProps({
    visible: { type: Boolean, default: false },
    // { titulo, subtitulo, metodologia, type, data, options }
    params: { type: Object, required: true },
    nombreArchivo: { type: String, default: 'grafico' },
  })
  const emit = defineEmits(['update:visible'])

  const LIMITES = TAMANIOS_LIMITES
  // Prefijo que se antepone al texto de metodologia en el pie de la imagen
  const PREFIJO_METODOLOGIA = 'Metodología: '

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
  // Texto editable solo para esta descarga: se precarga al abrir y no sale de este componente
  const textoMetodologia = ref(props.params.metodologia || '')
  const textoVacio = computed(() => textoMetodologia.value.trim() === '')
  const pieTruncado = ref(false)
  const blob = ref(null)
  const previewUrl = ref('')
  const generando = ref(false)
  const error = ref('')
  let debounceId = null
  let guardadoId = null
  let generacionId = 0
  // Ultimo valor de tamaños cargado o guardado: evita guardar cuando solo se precargó
  let ultimoGuardado = JSON.stringify(TAMANIOS_DEFAULT)

  function aplicarTamanios(origen) {
    const nuevos = { ...TAMANIOS_DEFAULT }
    for (const k of Object.keys(nuevos)) {
      const v = Number(origen?.[k])
      if (Number.isInteger(v) && v >= LIMITES[k][0] && v <= LIMITES[k][1]) nuevos[k] = v
    }
    Object.assign(tamanios, nuevos)
    return nuevos
  }

  async function cargarPreferencia() {
    try {
      const r = await leerPreferencia(CLAVE_PREFERENCIA)
      const aplicados = aplicarTamanios(r?.stat ? r.data : null)
      ultimoGuardado = JSON.stringify(aplicados)
    } catch (e) {
      aplicarTamanios(null)
      ultimoGuardado = JSON.stringify(TAMANIOS_DEFAULT)
      console.error(e)
    }
  }

  function programarGuardado() {
    clearTimeout(guardadoId)
    guardadoId = setTimeout(guardarTamanios, DEMORA_GUARDADO)
  }

  async function guardarTamanios() {
    const actual = JSON.stringify({ ...tamanios })
    if (actual === ultimoGuardado) return
    try {
      const r = await guardarPreferencia(CLAVE_PREFERENCIA, { ...tamanios })
      if (r?.stat) ultimoGuardado = actual
    } catch (e) {
      console.error(e)
    }
  }

  function revocarPreview() {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }

  async function generar() {
    const id = ++generacionId
    generando.value = true
    error.value = ''
    try {
      const texto = textoVacio.value ? (props.params.metodologia || '') : textoMetodologia.value.trim()
      const { canvas, pie } = await renderizarGraficoPublicable({
        ...props.params,
        metodologia: texto ? `${PREFIJO_METODOLOGIA}${texto}` : '',
        tamanios: { ...tamanios },
      })
      const nuevoBlob = await canvasABlob(canvas)
      if (id !== generacionId) return // hay una generacion mas nueva en curso
      revocarPreview()
      pieTruncado.value = pie.truncado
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

  watch(tamanios, () => {
    if (!props.visible) return
    programarGeneracion()
    programarGuardado()
  }, { deep: true })
  watch(textoMetodologia, () => { if (props.visible) programarGeneracion() })

  watch(() => props.visible, v => {
    if (v) {
      textoMetodologia.value = props.params.metodologia || ''
      programarGeneracion(0)
      cargarPreferencia()
    } else {
      limpiar()
    }
  })

  function restablecer() {
    Object.assign(tamanios, TAMANIOS_DEFAULT)
  }

  function restablecerTexto() {
    textoMetodologia.value = props.params.metodologia || ''
  }

  function limpiar() {
    clearTimeout(debounceId)
    generacionId++
    revocarPreview()
    blob.value = null
    generando.value = false
    pieTruncado.value = false
  }

  function descargar() {
    if (!blob.value) return
    descargarBlob(blob.value, props.nombreArchivo)
  }

  function cerrar() {
    abierto.value = false
  }

  onBeforeUnmount(() => {
    // Si hay un cambio pendiente de guardar, se envía antes de desmontar
    if (guardadoId) { clearTimeout(guardadoId); guardarTamanios() }
    limpiar()
  })
</script>

<style scoped>
.gb-export-preview {
  min-height: 300px;
  padding: 0.5rem;
}
</style>
