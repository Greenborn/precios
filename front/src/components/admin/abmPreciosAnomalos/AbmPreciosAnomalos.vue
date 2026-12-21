<template>
  <AbmShell subtitle="Precios que superan el umbral de anomalía respecto del precio anterior del mismo producto y local. Solo se detectan: no se elimina ningún precio.">
    <template #actions>
      <button v-if="!enCurso" class="btn btn-primary" :disabled="!puedeEjecutar" @click="lanzar">
        <i class="bi bi-search"></i> Detectar anómalos
      </button>
      <button v-else class="btn btn-outline-danger" @click="detener">
        <i class="bi bi-stop-fill"></i> Cancelar
      </button>
    </template>

    <div class="px-3 pt-3">
      <div class="alert alert-info small mb-3" role="note">
        <b>Criterio:</b> un registro de precio es anómalo si su precio es <b>{{ umbral }} veces o más</b> el último precio válido
        registrado para el mismo producto en el mismo local, en una fecha anterior. Se compara con el registro inmediatamente
        anterior en el tiempo, tenga o no que marcarse. Los precios nulos o iguales a cero no se evalúan y no se usan como referencia.
      </div>

      <div v-if="job" class="mb-3">
        <div class="d-flex justify-content-between small mb-1">
          <span>{{ job.mensaje }}</span>
          <span>
            {{ job.procesadas }} / {{ job.total || '?' }} ({{ porcentaje }}%) ·
            <b>{{ job.encontradas }}</b> anómalos encontrados
          </span>
        </div>
        <div class="progress" style="height: 12px">
          <div class="progress-bar" :class="{ 'bg-danger': job.estado === 'error', 'progress-bar-striped progress-bar-animated': enCurso }"
            :style="{ width: porcentaje + '%' }"></div>
        </div>
      </div>

      <p v-if="error" class="text-danger small">{{ error }}</p>
    </div>

    <VteTableEditor
      ref="table_ref"
      id="precios_anomalos"
      :api="vteApi"
      :config="vteConfig"></VteTableEditor>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import { TableEditor as VteTableEditor } from '@greenborn/vue-table-editor'
  import { buildVteList, toVteElementName } from '@/helpers/tableEditorVue'
  import { get_all, estado, detectar, cancelar } from '@/api/admin/preciosAnomalos'
  import { AppStore } from '@/stores/app'

  const storeApp = AppStore()
  const puedeEjecutar = computed(() => (storeApp.userInfo?.permisos || []).includes('precios_anomalos.ejecutar'))

  const table_ref = ref()
  const job = ref(null)
  const umbral = ref(10)
  const error = ref('')
  let timer = null
  let estabaCorriendo = false

  const enCurso = computed(() => job.value && job.value.estado === 'ejecutando')
  const porcentaje = computed(() => {
    const j = job.value
    return j && j.total ? Math.min(100, Math.round((j.procesadas / j.total) * 100)) : 0
  })

  const nombre_elemento = { singular: 'Precio anómalo', plural: 'Precios anómalos', genero: 'M' }

  const vteApi = {
    list: buildVteList(get_all),
  }

  const vteConfig = computed(() => ({
    lazy: true,
    showFilterRow: true,
    selectionMode: 'none',
    elementName: toVteElementName(nombre_elemento),
  }))

  function refrescarTabla() {
    if (table_ref.value) table_ref.value.refresh()
  }

  async function consultar() {
    const r = await estado()
    if (!r?.stat) return
    umbral.value = r.data.umbral
    job.value = r.data.job
    if (enCurso.value) {
      estabaCorriendo = true
      timer = setTimeout(consultar, 1500)
      return
    }
    timer = null
    // Al terminar una corrida (en esta pantalla) se actualiza la tabla con lo encontrado
    if (estabaCorriendo) {
      estabaCorriendo = false
      refrescarTabla()
    }
  }

  async function lanzar() {
    error.value = ''
    const r = await detectar()
    if (!r?.stat) { error.value = r?.text || 'No se pudo iniciar la detección.'; return }
    clearTimeout(timer)
    await consultar()
  }

  async function detener() {
    await cancelar()
    await consultar()
  }

  onMounted(async () => {
    await consultar() // retoma el seguimiento si hay una detección en curso
  })
  onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
</style>
