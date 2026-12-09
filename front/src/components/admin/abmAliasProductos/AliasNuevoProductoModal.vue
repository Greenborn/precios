<template>
  <div>
    <div class="mb-3">
      <label class="form-label" for="nuevo-alias-producto-nombre">Nombre del alias</label>
      <div class="form-text">Si el alias ya existe, los productos se agregan a él.</div>
      <InputText
        id="nuevo-alias-producto-nombre"
        class="w-100"
        v-model="nombre"
        maxlength="1024"
        placeholder="Ej.: Leche entera"
        :disabled="guardando"
        @keyup.enter="guardar" />
    </div>

    <div class="mb-3">
      <div class="small text-muted mb-1">Se asociará a {{ productos.length }} producto(s):</div>
      <ul class="list-unstyled small mb-0 productos-resumen">
        <li v-for="p in productos" :key="p.id">{{ p.name }}</li>
      </ul>
    </div>

    <div class="d-flex justify-content-end gap-2">
      <Button label="Cancelar" severity="secondary" text :disabled="guardando" @click="cerrar" />
      <Button label="Guardar alias" icon="pi-check" :disabled="guardando" @click="guardar" />
    </div>
  </div>
</template>

<script setup>
  import { ref } from 'vue'
  import { crear_alias_grupo } from '@/api/admin/aliasProductos'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'

  const props = defineProps(['parametros'])
  const storeApp = AppStore()

  const productos = props.parametros.productos || []
  const nombre = ref('')
  const guardando = ref(false)

  function cerrar() {
    if (props.parametros.cerrar) props.parametros.cerrar()
  }

  async function guardar() {
    const alias = nombre.value.trim()
    if (!alias) {
      storeApp.mostrar_alerta('El nombre del alias es obligatorio', 'warning')
      return
    }
    guardando.value = true
    try {
      const res = await crear_alias_grupo({ alias, product_ids: productos.map(p => p.id) })
      storeApp.mostrar_alerta(res.existente
        ? `El alias ya existía: se agregaron ${res.agregadas} producto(s)`
        : 'Alias creado correctamente', 'success')
      if (props.parametros.guardado) props.parametros.guardado(res.alias)
      cerrar()
    } catch (e) {
      console.error(e)
      storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al crear el alias'), 'error')
    } finally {
      guardando.value = false
    }
  }
</script>

<style scoped>
  .productos-resumen {
    max-height: 180px;
    overflow-y: auto;
  }
</style>
