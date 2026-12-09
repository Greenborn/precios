<template>
  <AbmShell subtitle="Relacioná alias de productos con alias de categorías (nomenclador). Los productos del alias de producto reciben el alias de categoría.">
    <div class="alias-grid">
      <!-- Columna 1: alias de productos (seleccion unica, paginada) -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">1. Alias de productos</span>
          <span v-if="alias_prod_sel" class="small text-muted text-truncate ms-2">{{ alias_prod_sel }}</span>
        </header>

        <div class="alias-col__filtros">
          <InputText
            v-model="busqueda_productos"
            class="w-100"
            placeholder="Buscar alias de producto..."
            aria-label="Buscar alias de producto"
            @input="on_busqueda_productos" />
        </div>

        <div class="alias-col__body">
          <div v-if="cargando_productos" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="alias_productos.length === 0" size="sm" icon="bi-bookmarks"
            title="Sin resultados" description="Probá con otro nombre." />
          <template v-else>
            <button
              v-for="a in alias_productos"
              :key="a.alias"
              type="button"
              class="alias-item alias-item--btn d-flex flex-column px-2 py-1"
              :class="{ 'alias-item--activo': alias_prod_sel === a.alias }"
              :aria-pressed="alias_prod_sel === a.alias"
              @click="seleccionar_alias_producto(a.alias)">
              <span class="d-flex w-100 align-items-center justify-content-between gap-2">
                <span class="text-truncate" v-html="resaltarTerminos(a.alias, busqueda_aplicada, false)"></span>
                <span class="badge text-bg-secondary">{{ a.cantidad }}</span>
              </span>
              <span v-if="a.categorias.length" class="small text-muted text-truncate">
                Cat.: {{ a.categorias.join(', ') }}
              </span>
            </button>
          </template>
        </div>

        <footer class="alias-col__foot">
          <div class="d-flex align-items-center justify-content-between gap-2">
            <Button icon="pi-chevron-left" severity="secondary" text size="small"
              ariaLabel="Página anterior" :disabled="cargando_productos || pagina <= 1" @click="cambiar_pagina(pagina - 1)" />
            <span class="small text-muted">Página {{ pagina }} de {{ total_paginas }} · {{ total }} alias</span>
            <Button icon="pi-chevron-right" severity="secondary" text size="small"
              ariaLabel="Página siguiente" :disabled="cargando_productos || pagina >= total_paginas" @click="cambiar_pagina(pagina + 1)" />
          </div>
        </footer>
      </section>

      <!-- Columna 2: alias de categorias (seleccion unica) + relacionar -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">2. Alias de categorías</span>
          <span v-if="alias_cat_sel" class="small text-muted text-truncate ms-2">{{ alias_cat_sel }}</span>
        </header>

        <div class="alias-col__filtros">
          <InputText
            v-model="busqueda_categorias"
            class="w-100"
            placeholder="Buscar alias de categoría..."
            aria-label="Buscar alias de categoría"
            @input="on_busqueda_categorias" />
        </div>

        <div class="alias-col__body">
          <div v-if="cargando_categorias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="alias_categorias.length === 0" size="sm" icon="bi-tag"
            title="Sin resultados" description="Probá con otro nombre." />
          <template v-else>
            <button
              v-for="c in alias_categorias"
              :key="c.alias"
              type="button"
              class="alias-item alias-item--btn d-flex align-items-center px-2 py-1"
              :class="{ 'alias-item--activo': alias_cat_sel === c.alias }"
              :aria-pressed="alias_cat_sel === c.alias"
              @click="seleccionar_alias_categoria(c.alias)">
              <span class="text-truncate" v-html="resaltarTerminos(c.alias, busqueda_cat_aplicada, false)"></span>
            </button>
          </template>
        </div>

        <footer class="alias-col__foot">
          <Button
            label="Relacionar"
            icon="pi-link"
            class="w-100"
            :disabled="!alias_prod_sel || !alias_cat_sel || relacionando"
            @click="confirmar_relacionar" />
        </footer>
      </section>

      <!-- Columna 3: alias de productos relacionados al alias de categoria seleccionado (solo lectura) -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">3. Alias de productos relacionados</span>
          <span v-if="alias_cat_sel" class="small text-muted text-truncate ms-2">{{ alias_cat_sel }}</span>
        </header>
        <div class="alias-col__body">
          <EmptyState v-if="!alias_cat_sel" size="sm" icon="bi-hand-index"
            title="Elegí un alias de categoría" description="Seleccionalo en la columna 2 para ver los alias de productos relacionados." />
          <div v-else-if="cargando_relacionados" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="relacionados.length === 0" size="sm" icon="bi-box-seam"
            title="Sin relaciones" description="Ningún alias de producto está relacionado a esta categoría." />
          <template v-else>
            <div v-for="r in relacionados" :key="r.alias" class="alias-item d-flex align-items-center justify-content-between gap-2 px-2 py-1">
              <span class="text-truncate">{{ r.alias }}</span>
              <span class="badge text-bg-secondary">{{ r.cantidad }}</span>
            </div>
          </template>
        </div>
      </section>
    </div>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import {
    get_alias_productos,
    get_alias_categorias,
    get_alias_productos_de_categoria,
    relacionar,
  } from '@/api/admin/productosCatNominal'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'
  import { resaltarTerminos } from '@/helpers/resaltarTerminos'

  const storeApp = AppStore()

  const TAMANO_PAGINA = 50
  const LIMITE_CATEGORIAS = 200

  // Columna 1
  const busqueda_productos = ref('')
  const busqueda_aplicada = ref('')
  const alias_productos = ref([])
  const cargando_productos = ref(false)
  const alias_prod_sel = ref(null)
  const pagina = ref(1)
  const total = ref(0)
  const total_paginas = computed(() => Math.max(1, Math.ceil(total.value / TAMANO_PAGINA)))
  let timer_productos = null

  // Columna 2
  const busqueda_categorias = ref('')
  const busqueda_cat_aplicada = ref('')
  const alias_categorias = ref([])
  const cargando_categorias = ref(false)
  const alias_cat_sel = ref(null)
  let timer_categorias = null

  // Columna 3
  const relacionados = ref([])
  const cargando_relacionados = ref(false)

  const relacionando = ref(false)

  async function cargar_alias_productos() {
    cargando_productos.value = true
    const termino = busqueda_productos.value.trim()
    try {
      const res = await get_alias_productos({ search: termino, page: pagina.value, limit: TAMANO_PAGINA })
      alias_productos.value = res?.rows || []
      total.value = res?.total || 0
      busqueda_aplicada.value = termino
      if (pagina.value > total_paginas.value) {
        pagina.value = total_paginas.value
        return cargar_alias_productos()
      }
    } catch (e) {
      console.error(e)
      alias_productos.value = []
      total.value = 0
    }
    cargando_productos.value = false
  }

  function cambiar_pagina(nueva) {
    if (nueva < 1 || nueva > total_paginas.value) return
    pagina.value = nueva
    cargar_alias_productos()
  }

  function on_busqueda_productos() {
    clearTimeout(timer_productos)
    timer_productos = setTimeout(() => {
      pagina.value = 1
      cargar_alias_productos()
    }, 300)
  }

  async function cargar_alias_categorias() {
    cargando_categorias.value = true
    const termino = busqueda_categorias.value.trim()
    try {
      const res = await get_alias_categorias({ search: termino, limit: LIMITE_CATEGORIAS })
      alias_categorias.value = res?.rows || []
      busqueda_cat_aplicada.value = termino
    } catch (e) {
      console.error(e)
      alias_categorias.value = []
    }
    cargando_categorias.value = false
  }

  function on_busqueda_categorias() {
    clearTimeout(timer_categorias)
    timer_categorias = setTimeout(cargar_alias_categorias, 300)
  }

  function seleccionar_alias_producto(alias) {
    alias_prod_sel.value = alias
  }

  async function seleccionar_alias_categoria(alias) {
    alias_cat_sel.value = alias
    await cargar_relacionados()
  }

  async function cargar_relacionados() {
    const alias = alias_cat_sel.value
    if (!alias) {
      relacionados.value = []
      return
    }
    cargando_relacionados.value = true
    try {
      const rows = await get_alias_productos_de_categoria(alias)
      if (alias_cat_sel.value === alias) relacionados.value = rows?.rows || []
    } catch (e) {
      console.error(e)
      relacionados.value = []
    }
    cargando_relacionados.value = false
  }

  function confirmar_relacionar() {
    const alias_producto = alias_prod_sel.value
    const alias_categoria = alias_cat_sel.value
    if (!alias_producto || !alias_categoria) return
    storeApp.mostrar_confirm({
      title: 'Relacionar alias',
      text: `Todos los productos del alias “${alias_producto}” tendrán el alias de categoría “${alias_categoria}”. Si ya tenían otro, se reemplaza. ¿Continuar?`,
      texto_plano: true,
      severity_confirmar: 'warning',
      confirmar_accion: async () => {
        relacionando.value = true
        try {
          const res = await relacionar(alias_producto, alias_categoria)
          storeApp.mostrar_alerta(`Relación guardada: ${res.actualizados} producto(s) actualizados`, 'success')
          await Promise.all([cargar_alias_productos(), cargar_relacionados()])
        } catch (e) {
          console.error(e)
          storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al relacionar los alias'), 'error')
        }
        relacionando.value = false
      },
    })
  }

  onMounted(() => {
    cargar_alias_productos()
    cargar_alias_categorias()
  })

  onBeforeUnmount(() => {
    clearTimeout(timer_productos)
    clearTimeout(timer_categorias)
  })
</script>

<style scoped>
  .alias-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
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

  @media (max-width: 1399px) {
    .alias-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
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
