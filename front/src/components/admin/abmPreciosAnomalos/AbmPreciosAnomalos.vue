<template>
  <AbmShell subtitle="Precios que superan el umbral de anomalía respecto del precio anterior del mismo producto y local. Cada detección regenera la lista. Se pueden eliminar anomalías seleccionadas.">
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
      :config="vteConfig"
      @rowSelected="onRowSelected"></VteTableEditor>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import { TableEditor as VteTableEditor } from '@greenborn/vue-table-editor'
  import { buildVteList, toVteElementName } from '@/helpers/tableEditorVue'
  import { formateadoresMonetarios } from '@/helpers/monetario'
  import { get_all, estado, detectar, cancelar, eliminar } from '@/api/admin/preciosAnomalos'
  import { AppStore } from '@/stores/app'

  const storeApp = AppStore()
  const permisos = computed(() => storeApp.userInfo?.permisos || [])
  const puedeEjecutar = computed(() => permisos.value.includes('precios_anomalos.ejecutar'))
  const puedeEliminar = computed(() => permisos.value.includes('precios.eliminar'))

  const table_ref = ref()
  const job = ref(null)
  const umbral = ref(10)
  const error = ref('')
  const seleccion = ref([])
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
    valueFormatters: formateadoresMonetarios(),
    showFilterRow: true,
    selectionMode: 'multiple',
    elementName: toVteElementName(nombre_elemento),
    buttons: {
      toolbar: [
        {
          key: 'eliminar_actual', icon: 'trash', severity: 'danger',
          label: 'Eliminar precio anómalo',
          isDisabled: () => !puedeEliminar.value || seleccion.value.length === 0,
          onClick: () => confirmarEliminar('actual'),
        },
        {
          key: 'eliminar_anterior', icon: 'trash', severity: 'warning',
          label: 'Eliminar precio anterior',
          isDisabled: () => !puedeEliminar.value || seleccion.value.length === 0,
          onClick: () => confirmarEliminar('anterior'),
        },
        {
          key: 'eliminar_ambos', icon: 'trash', severity: 'danger',
          label: 'Eliminar ambos precios',
          isDisabled: () => !puedeEliminar.value || seleccion.value.length === 0,
          onClick: () => confirmarEliminar('ambos'),
        },
      ],
    },
  }))

  function onRowSelected(filas) {
    seleccion.value = Array.isArray(filas) ? filas : (filas ? [filas] : [])
  }

  // modo 'actual': borra el precio anómalo. 'anterior': borra el precio de referencia.
  // 'ambos': borra los dos. En todos los casos se borra también la anomalía seleccionada.
  const QUE_ELIMINAR = {
    actual: 'el precio anómalo',
    anterior: 'el precio anterior de referencia',
    ambos: 'el precio anómalo y el precio anterior de referencia',
  }

  function confirmarEliminar(modo) {
    const cantidad = seleccion.value.length
    if (cantidad === 0) return
    const que = QUE_ELIMINAR[modo]
    storeApp.mostrar_confirm({
      title: 'Eliminar anomalías',
      text: `Se eliminará ${que} de ${cantidad} anomalía(s) de la tabla de precios, junto con cada anomalía. Esta acción no se puede deshacer. ¿Continuar?`,
      severity_confirmar: 'warning',
      confirmar_accion: () => ejecutarEliminar(modo),
    })
  }

  async function ejecutarEliminar(modo) {
    const ids = seleccion.value.map(f => f.id)
    error.value = ''
    try {
      const r = await eliminar({ ids, modo })
      if (!r?.stat) {
        error.value = r?.text || 'No se pudo eliminar.'
        storeApp.mostrar_alerta(error.value, 'error')
      } else {
        const d = r.data
        storeApp.mostrar_alerta(
          `Anomalías eliminadas: ${d.eliminadas_anomalias}. Precios borrados: ${d.eliminados_precios}` +
          (d.precios_ya_inexistentes ? `. Ya inexistentes: ${d.precios_ya_inexistentes}` : '') +
          (d.sin_precio_anterior ? `. Sin precio anterior (no eliminadas): ${d.sin_precio_anterior}` : ''),
          'success'
        )
      }
    } catch (e) {
      console.error(e)
      error.value = e.response?.data?.message || 'Error al eliminar.'
      storeApp.mostrar_alerta(error.value, 'error')
    } finally {
      seleccion.value = []
      refrescarTabla()
    }
  }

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
