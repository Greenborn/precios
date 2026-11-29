<template>
  <AbmShell subtitle="Asociá un mismo alias a una o más categorías del catálogo.">
    <div class="alias-grid">
      <!-- Columna 1: buscar y seleccionar categorias (paginada) -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">1. Categorías</span>
          <span class="small text-muted">{{ seleccionadas.length }} seleccionada(s)</span>
        </header>

        <!-- Filtros fijos arriba: no se desplazan con la lista -->
        <div class="alias-col__filtros">
          <InputText
            v-model="busqueda"
            class="w-100 mb-2"
            placeholder="Buscar categoría por nombre..."
            aria-label="Buscar categoría por nombre"
            @input="on_busqueda" />
          <label class="d-flex align-items-center gap-2 small mb-0">
            <input type="checkbox" v-model="solo_sin_alias" @change="recargar_desde_inicio" />
            <span>Solo categorías sin alias</span>
          </label>
        </div>

        <div class="alias-col__body">
          <div v-if="cargando_categorias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="categorias.length === 0" size="sm" icon="bi-tags"
            title="Sin resultados" description="Probá con otro nombre o quitá el filtro." />
          <template v-else>
            <label
              v-for="c in categorias"
              :key="c.id"
              class="alias-item d-flex align-items-center gap-2 px-2 py-1">
              <input type="checkbox" :checked="esta_seleccionada(c.id)" @change="alternar(c)" />
              <span>{{ c.name }}</span>
            </label>
          </template>
        </div>

        <!-- Paginacion y accion, fijas abajo -->
        <footer class="alias-col__foot">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
            <Button icon="pi-chevron-left" severity="secondary" text size="small"
              ariaLabel="Página anterior" :disabled="cargando_categorias || pagina <= 1" @click="cambiar_pagina(pagina - 1)" />
            <span class="small text-muted">Página {{ pagina }} de {{ total_paginas }} · {{ total }} categoría(s)</span>
            <Button icon="pi-chevron-right" severity="secondary" text size="small"
              ariaLabel="Página siguiente" :disabled="cargando_categorias || pagina >= total_paginas" @click="cambiar_pagina(pagina + 1)" />
          </div>
          <Button
            label="Agregar alias"
            icon="pi-plus"
            class="w-100"
            :disabled="seleccionadas.length === 0"
            @click="abrir_modal_alias" />
        </footer>
      </section>

      <!-- Columna 2: alias creados -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">2. Alias</span>
          <Button icon="pi pi-refresh" severity="secondary" text rounded size="small" ariaLabel="Recargar alias" @click="cargar_alias" />
        </header>
        <div class="alias-col__body">
          <div v-if="cargando_alias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="aliases.length === 0" size="sm" icon="bi-bookmarks"
            title="Sin alias" description="Seleccioná categorías y agregá el primero." />
          <template v-else>
            <button
              v-for="a in aliases"
              :key="a.alias"
              type="button"
              class="alias-item alias-item--btn d-flex align-items-center justify-content-between px-2 py-1"
              :class="{ 'alias-item--activo': alias_sel === a.alias }"
              @click="seleccionar_alias(a.alias)">
              <span>{{ a.alias }}</span>
              <span class="badge text-bg-secondary">{{ a.cantidad }}</span>
            </button>
          </template>
        </div>
      </section>

      <!-- Columna 3: categorias del alias seleccionado -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">3. Categorías del alias</span>
          <span v-if="alias_sel" class="small text-muted text-truncate ms-2">{{ alias_sel }}</span>
        </header>
        <div class="alias-col__body">
          <EmptyState v-if="!alias_sel" size="sm" icon="bi-hand-index"
            title="Elegí un alias" description="Seleccioná un alias de la columna 2 para ver sus categorías." />
          <div v-else-if="cargando_de_alias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="categorias_de_alias.length === 0" size="sm" icon="bi-tags"
            title="Sin categorías" description="Este alias no tiene categorías asociadas." />
          <template v-else>
            <div v-for="c in categorias_de_alias" :key="c.id" class="alias-item px-2 py-1">{{ c.name }}</div>
          </template>
        </div>
      </section>
    </div>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import AliasNuevoModal from './AliasNuevoModal.vue'
  import { buscar_categorias, get_nombres_alias, get_categorias_de_alias } from '@/api/admin/aliasCategorias'
  import { AppStore } from '@/stores/app'

  const storeApp = AppStore()

  const TAMANO_PAGINA = 20

  // Columna 1
  const busqueda = ref('')
  const solo_sin_alias = ref(false)
  const categorias = ref([])
  const seleccionadas = ref([]) // { id, name }, se conserva al cambiar de pagina o de busqueda
  const cargando_categorias = ref(false)
  const pagina = ref(1)
  const total = ref(0)
  const total_paginas = computed(() => Math.max(1, Math.ceil(total.value / TAMANO_PAGINA)))
  let timer_busqueda = null

  // Columna 2
  const aliases = ref([])
  const cargando_alias = ref(false)

  // Columna 3
  const alias_sel = ref(null)
  const categorias_de_alias = ref([])
  const cargando_de_alias = ref(false)

  function esta_seleccionada(id) {
    return seleccionadas.value.some(s => s.id === id)
  }

  function alternar(c) {
    if (esta_seleccionada(c.id)) seleccionadas.value = seleccionadas.value.filter(s => s.id !== c.id)
    else seleccionadas.value = [...seleccionadas.value, { id: c.id, name: c.name }]
  }

  async function cargar_categorias() {
    cargando_categorias.value = true
    try {
      const res = await buscar_categorias({
        search: busqueda.value.trim(),
        sin_alias: solo_sin_alias.value ? 1 : 0,
        page: pagina.value,
        limit: TAMANO_PAGINA,
      })
      categorias.value = res?.rows || []
      total.value = res?.total || 0
      // Si la busqueda achico el total y la pagina quedo vacia, se vuelve a la ultima
      if (pagina.value > total_paginas.value) {
        pagina.value = total_paginas.value
        return cargar_categorias()
      }
    } catch (e) {
      console.error(e)
      categorias.value = []
      total.value = 0
    }
    cargando_categorias.value = false
  }

  function cambiar_pagina(nueva) {
    if (nueva < 1 || nueva > total_paginas.value) return
    pagina.value = nueva
    cargar_categorias()
  }

  function recargar_desde_inicio() {
    pagina.value = 1
    cargar_categorias()
  }

  function on_busqueda() {
    clearTimeout(timer_busqueda)
    timer_busqueda = setTimeout(recargar_desde_inicio, 300)
  }

  async function cargar_alias() {
    cargando_alias.value = true
    try {
      const res = await get_nombres_alias()
      aliases.value = res?.rows || []
      // Si el alias seleccionado ya no existe, se limpia la columna 3
      if (alias_sel.value && !aliases.value.some(a => a.alias === alias_sel.value)) {
        alias_sel.value = null
        categorias_de_alias.value = []
      }
    } catch (e) {
      console.error(e)
      aliases.value = []
    }
    cargando_alias.value = false
  }

  async function seleccionar_alias(alias) {
    alias_sel.value = alias
    cargando_de_alias.value = true
    try {
      const res = await get_categorias_de_alias(alias)
      if (alias_sel.value === alias) categorias_de_alias.value = res?.rows || []
    } catch (e) {
      console.error(e)
      categorias_de_alias.value = []
    }
    cargando_de_alias.value = false
  }

  function abrir_modal_alias() {
    if (seleccionadas.value.length === 0) {
      storeApp.mostrar_alerta('Seleccioná al menos una categoría')
      return
    }
    const { code } = storeApp.mostrar_modal(AliasNuevoModal, 'Nuevo alias', {
      categorias: [...seleccionadas.value],
      cerrar: () => storeApp.ocultar_modal(code),
      guardado: async (alias) => {
        seleccionadas.value = []
        await cargar_categorias()
        await cargar_alias()
        await seleccionar_alias(alias)
      },
    })
  }

  onMounted(() => {
    cargar_categorias()
    cargar_alias()
  })

  onBeforeUnmount(() => clearTimeout(timer_busqueda))
</script>

<style scoped>
  .alias-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 0.75rem;
    min-height: 0;
  }

  .alias-col {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--gb-border, #dee2e6);
    border-radius: 0.5rem;
    height: 560px;
    overflow: hidden;
  }

  .alias-col__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.6rem 0.75rem;
    border-bottom: 1px solid var(--gb-border, #dee2e6);
  }

  .alias-col__filtros {
    padding: 0.6rem 0.75rem;
    border-bottom: 1px solid var(--gb-border, #dee2e6);
  }

  .alias-col__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0.5rem;
  }

  .alias-col__foot {
    padding: 0.6rem 0.75rem;
    border-top: 1px solid var(--gb-border, #dee2e6);
  }

  .alias-item {
    border-radius: 0.375rem;
  }

  .alias-item:hover {
    background: var(--gb-hover, rgba(0, 0, 0, 0.04));
  }

  .alias-item--btn {
    width: 100%;
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .alias-item--activo,
  .alias-item--activo:hover {
    background: var(--gb-active, rgba(13, 110, 253, 0.12));
    font-weight: 600;
  }

  @media (max-width: 991px) {
    .alias-grid {
      grid-template-columns: 1fr;
    }
    .alias-col {
      height: auto;
      min-height: 420px;
    }
  }
</style>
