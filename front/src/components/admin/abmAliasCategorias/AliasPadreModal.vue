<template>
  <div>
    <div class="mb-2 small text-muted">
      Alias: <span class="fw-semibold">{{ alias }}</span>
    </div>

    <InputText
      v-model="busqueda"
      class="w-100 mb-2"
      placeholder="Buscar alias padre..."
      aria-label="Buscar alias padre"
      :disabled="guardando" />

    <div class="opciones" role="listbox" aria-label="Alias padre">
      <button
        type="button"
        class="opcion"
        :class="{ 'opcion--activa': elegido === null }"
        role="option"
        :aria-selected="elegido === null"
        :disabled="guardando"
        @click="elegido = null">
        <i class="bi bi-diagram-3 me-2"></i>
        <span>Sin padre (nivel raíz)</span>
      </button>
      <button
        v-for="o in opciones_filtradas"
        :key="o.alias"
        type="button"
        class="opcion"
        :class="{ 'opcion--activa': elegido === o.alias }"
        role="option"
        :aria-selected="elegido === o.alias"
        :disabled="guardando"
        @click="elegido = o.alias">
        <span>{{ o.alias }}</span>
        <span class="badge text-bg-secondary ms-auto">{{ o.cantidad }}</span>
      </button>
      <div v-if="opciones_filtradas.length === 0" class="small text-muted px-2 py-1">
        Ningún alias coincide con la búsqueda.
      </div>
    </div>

    <div class="d-flex justify-content-end gap-2 mt-3">
      <Button label="Cancelar" severity="secondary" text :disabled="guardando" @click="cerrar" />
      <Button label="Guardar" icon="pi-check" :disabled="guardando || sin_cambios" @click="guardar" />
    </div>
  </div>
</template>

<script setup>
  import { ref, computed } from 'vue'
  import { set_padre_alias } from '@/api/admin/aliasCategorias'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'

  const props = defineProps(['parametros'])
  const storeApp = AppStore()

  const alias = props.parametros.alias
  // Opciones válidas: el propio alias y sus descendientes quedan fuera (evita ciclos)
  const opciones = props.parametros.opciones || []
  const padre_actual = props.parametros.padre_actual ?? null

  const busqueda = ref('')
  const elegido = ref(padre_actual)
  const guardando = ref(false)

  const sin_cambios = computed(() => elegido.value === padre_actual)

  const opciones_filtradas = computed(() => {
    const q = busqueda.value.trim().toLowerCase()
    return opciones.filter(o => !q || o.alias.toLowerCase().includes(q))
  })

  function cerrar() {
    if (props.parametros.cerrar) props.parametros.cerrar()
  }

  async function guardar() {
    guardando.value = true
    try {
      await set_padre_alias(alias, elegido.value)
      if (props.parametros.guardado) await props.parametros.guardado()
      cerrar()
    } catch (e) {
      console.error(e)
      storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al guardar el alias padre'), 'error')
    } finally {
      guardando.value = false
    }
  }
</script>

<style scoped>
  .opciones {
    max-height: 320px;
    overflow-y: auto;
    border: 1px solid var(--gb-border, #dee2e6);
    border-radius: 0.5rem;
    padding: 0.25rem;
  }

  .opcion {
    display: flex;
    align-items: center;
    width: 100%;
    border: 0;
    background: transparent;
    text-align: left;
    padding: 0.4rem 0.5rem;
    border-radius: 0.375rem;
    cursor: pointer;
  }

  .opcion:hover {
    background: var(--gb-hover, rgba(0, 0, 0, 0.04));
  }

  .opcion--activa,
  .opcion--activa:hover {
    background: var(--gb-active, rgba(13, 110, 253, 0.12));
    font-weight: 600;
  }
</style>
