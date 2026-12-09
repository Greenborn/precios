<template>
  <div>
    <div class="mb-3">
      <label class="form-label" for="unir-alias-nombre">Nuevo alias</label>
      <div class="form-text">Los alias seleccionados se descartan y sus productos pasan al nuevo alias.</div>
      <InputText
        id="unir-alias-nombre"
        class="w-100"
        v-model="nuevo"
        maxlength="1024"
        placeholder="Ej.: Leche entera"
        :disabled="guardando"
        @keyup.enter="guardar" />
    </div>

    <div class="mb-3">
      <div class="small text-muted mb-1">Se unirán {{ aliases.length }} alias:</div>
      <ul class="list-unstyled small mb-0 aliases-resumen">
        <li v-for="a in aliases" :key="a">{{ a }}</li>
      </ul>
    </div>

    <div class="d-flex justify-content-end gap-2">
      <Button label="Cancelar" severity="secondary" text :disabled="guardando" @click="cerrar" />
      <Button label="Unir alias" icon="pi-link" :disabled="guardando" @click="guardar" />
    </div>
  </div>
</template>

<script setup>
  import { ref } from 'vue'
  import { unir_alias } from '@/api/admin/aliasProductos'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'

  const props = defineProps(['parametros'])
  const storeApp = AppStore()

  const aliases = props.parametros.aliases || []
  const nuevo = ref('')
  const guardando = ref(false)

  function cerrar() {
    if (props.parametros.cerrar) props.parametros.cerrar()
  }

  async function guardar() {
    const nombre = nuevo.value.trim()
    if (!nombre) {
      storeApp.mostrar_alerta('El nombre del nuevo alias es obligatorio', 'warning')
      return
    }
    guardando.value = true
    try {
      const res = await unir_alias(aliases, nombre)
      storeApp.mostrar_alerta(escapar_html(`Alias unidos: ${res.productos} producto(s) en “${res.alias}”`), 'success')
      if (props.parametros.guardado) props.parametros.guardado(res.alias)
      cerrar()
    } catch (e) {
      console.error(e)
      storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al unir los alias'), 'error')
    } finally {
      guardando.value = false
    }
  }
</script>

<style scoped>
  .aliases-resumen {
    max-height: 180px;
    overflow-y: auto;
  }
</style>
