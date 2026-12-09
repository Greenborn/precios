<template>
  <div>
    <div class="mb-3">
      <label class="form-label" for="renombrar-alias-nombre">Nuevo nombre</label>
      <InputText
        id="renombrar-alias-nombre"
        class="w-100"
        v-model="nuevo"
        maxlength="255"
        :disabled="guardando || existente !== null"
        @keyup.enter="guardar" />
    </div>

    <!-- Paso de union: el nombre escrito ya existe -->
    <div v-if="existente !== null" class="alert alert-warning small mb-3" role="alert">
      Ya existe el alias <strong>{{ existente }}</strong>. ¿Querés unirlos? Las categorías se combinan
      y el alias que queda se llama <strong>{{ existente }}</strong>.
    </div>

    <div class="d-flex justify-content-end gap-2">
      <Button label="Cancelar" severity="secondary" text :disabled="guardando" @click="cerrar" />
      <template v-if="existente === null">
        <Button label="Renombrar" icon="pi-check" :disabled="guardando" @click="guardar" />
      </template>
      <template v-else>
        <Button label="Volver" severity="secondary" :disabled="guardando" @click="existente = null" />
        <Button label="Unir alias" icon="pi-link" severity="warning" :disabled="guardando" @click="unir" />
      </template>
    </div>
  </div>
</template>

<script setup>
  import { ref } from 'vue'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'

  const props = defineProps(['parametros'])
  const storeApp = AppStore()

  const actual = props.parametros.alias
  const nuevo = ref(actual)
  const existente = ref(null) // nombre del alias ya existente, cuando hay colision
  const guardando = ref(false)

  function cerrar() {
    if (props.parametros.cerrar) props.parametros.cerrar()
  }

  function terminar(res) {
    storeApp.mostrar_alerta(res.unido ? 'Alias unido correctamente' : 'Alias renombrado correctamente', 'success')
    if (props.parametros.guardado) props.parametros.guardado(res.alias)
    cerrar()
  }

  async function enviar(unir) {
    const nombre = nuevo.value.trim()
    if (!nombre) {
      storeApp.mostrar_alerta('El nombre del alias es obligatorio', 'warning')
      return
    }
    guardando.value = true
    try {
      const res = await props.parametros.renombrar(actual, nombre, unir)
      terminar(res)
    } catch (e) {
      const data = e.response?.data
      if (data?.code === 'ALIAS_EXISTE') {
        existente.value = data.existente
      } else {
        console.error(e)
        storeApp.mostrar_alerta(escapar_html(data?.message || 'Error al renombrar el alias'), 'error')
      }
    } finally {
      guardando.value = false
    }
  }

  function guardar() {
    return enviar(false)
  }

  function unir() {
    return enviar(true)
  }
</script>
