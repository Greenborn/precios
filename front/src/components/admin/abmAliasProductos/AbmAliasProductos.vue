<template>
  <AbmShell subtitle="Nombres alternativos con los que se reconocen los productos.">
    <div class="alias-grid">
      <!-- Columna 1: buscar y seleccionar productos (paginada) -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">1. Productos</span>
          <span class="small text-muted">{{ seleccionados.length }} seleccionado(s)</span>
        </header>

        <div class="alias-col__filtros">
          <InputText
            v-model="busqueda"
            class="w-100 mb-2"
            placeholder="Buscar producto por nombre..."
            aria-label="Buscar producto por nombre"
            @input="on_busqueda" />
          <label class="d-flex align-items-center gap-2 small mb-0">
            <span class="text-nowrap">Productos con menos de</span>
            <input
              type="number"
              inputmode="numeric"
              min="1"
              step="1"
              class="form-control form-control-sm alias-col__n"
              v-model.number="max_alias"
              aria-label="Cantidad máxima de alias (menos de)"
              @keydown="solo_digitos"
              @input="on_max_alias"
              @blur="normalizar_max_alias" />
            <span class="text-nowrap">alias</span>
          </label>
        </div>

        <div class="alias-col__body">
          <div v-if="cargando_productos" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="productos.length === 0" size="sm" icon="bi-box-seam"
            title="Sin resultados" description="Probá con otro nombre o quitá el filtro." />
          <template v-else>
            <label
              v-for="p in productos"
              :key="p.id"
              class="alias-item d-flex align-items-center gap-2 px-2 py-1">
              <input type="checkbox" :checked="esta_seleccionado(p.id)" @change="alternar(p)" />
              <span>{{ p.name }}</span>
            </label>
          </template>
        </div>

        <footer class="alias-col__foot">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
            <Button icon="pi-chevron-left" severity="secondary" text size="small"
              ariaLabel="Página anterior" :disabled="cargando_productos || pagina <= 1" @click="cambiar_pagina(pagina - 1)" />
            <span class="small text-muted">Página {{ pagina }} de {{ total_paginas }} · {{ total }} producto(s)</span>
            <Button icon="pi-chevron-right" severity="secondary" text size="small"
              ariaLabel="Página siguiente" :disabled="cargando_productos || pagina >= total_paginas" @click="cambiar_pagina(pagina + 1)" />
          </div>
          <Button
            label="Agregar alias"
            icon="pi-plus"
            class="w-100"
            :disabled="seleccionados.length === 0"
            @click="abrir_modal_alias" />
        </footer>
      </section>

      <!-- Columna 2: alias creados -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">2. Alias</span>
          <div class="d-flex align-items-center gap-1">
            <Button v-if="aliases_marcados.length >= 2" icon="pi-link" severity="warning" size="small"
              :label="`Unir (${aliases_marcados.length})`" ariaLabel="Unir alias seleccionados" @click="abrir_unir" />
            <template v-if="alias_sel">
              <Button icon="pi-pencil" severity="secondary" text rounded size="small"
                ariaLabel="Renombrar alias seleccionado" title="Renombrar" @click="abrir_renombrar" />
              <Button icon="pi-trash" severity="danger" text rounded size="small"
                ariaLabel="Eliminar alias seleccionado" title="Eliminar" @click="confirmar_eliminar_alias" />
            </template>
            <Button icon="pi pi-refresh" severity="secondary" text rounded size="small" ariaLabel="Recargar alias" @click="cargar_alias" />
            <Button icon="pi-sync" severity="secondary" text rounded size="small"
              ariaLabel="Actualizar nombres internos" title="Actualizar nombres internos de los grupos con más de un producto"
              @click="confirmar_nombres_internos" />
          </div>
        </header>

        <div class="alias-col__filtros">
          <InputText
            v-model="filtro_alias"
            class="w-100"
            placeholder="Filtrar alias por nombre..."
            aria-label="Filtrar alias por nombre"
            @input="on_filtro_alias" />
        </div>

        <div class="alias-col__body">
          <div v-if="cargando_alias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="aliases.length === 0" size="sm" icon="bi-bookmarks"
            title="Sin alias" description="Seleccioná productos y agregá el primero." />
          <template v-else>
            <div
              v-for="a in aliases"
              :key="a.alias"
              class="alias-item d-flex align-items-center gap-2 px-2 py-1"
              :class="{ 'alias-item--activo': alias_sel === a.alias }">
              <input
                type="checkbox"
                :checked="alias_marcado(a.alias)"
                :aria-label="`Marcar alias ${a.alias}`"
                @change="alternar_alias_marcado(a.alias)" />
              <button
                type="button"
                class="alias-item--btn d-flex flex-grow-1 align-items-center justify-content-between gap-2"
                :aria-pressed="alias_sel === a.alias"
                @click="seleccionar_alias(a.alias)">
                <span class="text-truncate" v-html="resaltarTerminos(a.alias, filtro_aplicado, false)"></span>
                <span class="badge text-bg-secondary">{{ a.cantidad }}</span>
              </button>
            </div>
          </template>
        </div>

        <footer class="alias-col__foot">
          <div class="d-flex align-items-center justify-content-between gap-2">
            <Button icon="pi-chevron-left" severity="secondary" text size="small"
              ariaLabel="Página anterior de alias" :disabled="cargando_alias || pagina_alias <= 1" @click="cambiar_pagina_alias(pagina_alias - 1)" />
            <span class="small text-muted">Página {{ pagina_alias }} de {{ total_paginas_alias }} · {{ total_alias }} alias</span>
            <Button icon="pi-chevron-right" severity="secondary" text size="small"
              ariaLabel="Página siguiente de alias" :disabled="cargando_alias || pagina_alias >= total_paginas_alias" @click="cambiar_pagina_alias(pagina_alias + 1)" />
          </div>
        </footer>
      </section>

      <!-- Columna 3: productos del alias seleccionado -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">3. Productos del alias</span>
          <span v-if="alias_sel" class="small text-muted text-truncate ms-2">{{ alias_sel }}</span>
        </header>
        <div class="alias-col__body">
          <EmptyState v-if="!alias_sel" size="sm" icon="bi-hand-index"
            title="Elegí un alias" description="Seleccioná un alias de la columna 2 para ver sus productos." />
          <div v-else-if="cargando_de_alias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="productos_de_alias.length === 0" size="sm" icon="bi-box-seam"
            title="Sin productos" description="Este alias no tiene productos asociados." />
          <template v-else>
            <div v-for="p in productos_de_alias" :key="p.id" class="alias-item px-2 py-1">{{ p.name }}</div>
          </template>
        </div>
      </section>
    </div>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import AliasNuevoProductoModal from './AliasNuevoProductoModal.vue'
  import AliasRenombrarModal from '@/components/admin/abmAliasCategorias/AliasRenombrarModal.vue'
  import AliasUnirModal from './AliasUnirModal.vue'
  import {
    buscar_productos_agrupados,
    get_nombres_alias,
    get_productos_de_alias,
    eliminar_alias,
    renombrar_alias,
    actualizar_nombres_internos,
  } from '@/api/admin/aliasProductos'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'
  import { resaltarTerminos } from '@/helpers/resaltarTerminos'

  const storeApp = AppStore()

  const TAMANO_PAGINA = 20
  const TAMANO_PAGINA_ALIAS = 50

  // Columna 1
  const busqueda = ref('')
  const max_alias = ref(1) // filtra productos con menos de N alias; vacio o invalido = sin filtro
  let timer_max_alias = null
  const productos = ref([])
  const seleccionados = ref([]) // { id, name }, se conserva al cambiar de pagina o de busqueda
  const cargando_productos = ref(false)
  const pagina = ref(1)
  const total = ref(0)
  const total_paginas = computed(() => Math.max(1, Math.ceil(total.value / TAMANO_PAGINA)))
  let timer_busqueda = null

  // Columna 2
  // Se pagina y filtra en el servidor: hay cientos de miles de alias
  const aliases = ref([])
  const cargando_alias = ref(false)
  const filtro_alias = ref('')
  const filtro_aplicado = ref('') // termino de los resultados en pantalla (para resaltar)
  const alias_sel = ref(null)
  const aliases_marcados = ref([]) // nombres de alias marcados para unir (pueden no estar en la pagina actual)
  const pagina_alias = ref(1)
  const total_alias = ref(0)
  const total_paginas_alias = computed(() => Math.max(1, Math.ceil(total_alias.value / TAMANO_PAGINA_ALIAS)))
  let timer_filtro_alias = null

  // Columna 3
  const productos_de_alias = ref([])
  const cargando_de_alias = ref(false)

  function esta_seleccionado(id) {
    return seleccionados.value.some(s => s.id === id)
  }

  function alternar(p) {
    if (esta_seleccionado(p.id)) seleccionados.value = seleccionados.value.filter(s => s.id !== p.id)
    else seleccionados.value = [...seleccionados.value, { id: p.id, name: p.name }]
  }

  async function cargar_productos() {
    cargando_productos.value = true
    try {
      const n = Math.trunc(Number(max_alias.value))
      const res = await buscar_productos_agrupados({
        search: busqueda.value.trim(),
        ...(Number.isFinite(n) && n >= 1 && max_alias.value !== '' ? { max_alias: n } : {}),
        page: pagina.value,
        limit: TAMANO_PAGINA,
      })
      productos.value = res?.rows || []
      total.value = res?.total || 0
      if (pagina.value > total_paginas.value) {
        pagina.value = total_paginas.value
        return cargar_productos()
      }
    } catch (e) {
      console.error(e)
      productos.value = []
      total.value = 0
    }
    cargando_productos.value = false
  }

  function cambiar_pagina(nueva) {
    if (nueva < 1 || nueva > total_paginas.value) return
    pagina.value = nueva
    cargar_productos()
  }

  function recargar_desde_inicio() {
    pagina.value = 1
    cargar_productos()
  }

  // Solo enteros: bloquea e, E, +, - , . y ,
  function solo_digitos(ev) {
    if (['e', 'E', '+', '-', '.', ','].includes(ev.key)) ev.preventDefault()
  }

  // Al salir del campo: entero >= 1, o vacio (sin filtro)
  function normalizar_max_alias() {
    const n = Math.trunc(Number(max_alias.value))
    max_alias.value = Number.isFinite(n) && n >= 1 ? n : (max_alias.value === '' ? '' : 1)
  }

  function on_max_alias() {
    clearTimeout(timer_max_alias)
    timer_max_alias = setTimeout(recargar_desde_inicio, 300)
  }

  function on_busqueda() {
    clearTimeout(timer_busqueda)
    timer_busqueda = setTimeout(recargar_desde_inicio, 300)
  }

  async function cargar_alias() {
    cargando_alias.value = true
    const termino = filtro_alias.value.trim()
    try {
      const res = await get_nombres_alias({
        search: termino,
        page: pagina_alias.value,
        limit: TAMANO_PAGINA_ALIAS,
      })
      aliases.value = res?.rows || []
      filtro_aplicado.value = termino
      total_alias.value = res?.total || 0
      if (pagina_alias.value > total_paginas_alias.value) {
        pagina_alias.value = total_paginas_alias.value
        return cargar_alias()
      }
    } catch (e) {
      console.error(e)
      aliases.value = []
      total_alias.value = 0
    }
    cargando_alias.value = false
  }

  function cambiar_pagina_alias(nueva) {
    if (nueva < 1 || nueva > total_paginas_alias.value) return
    pagina_alias.value = nueva
    cargar_alias()
  }

  function alias_marcado(nombre) {
    return aliases_marcados.value.includes(nombre)
  }

  function alternar_alias_marcado(nombre) {
    if (alias_marcado(nombre)) aliases_marcados.value = aliases_marcados.value.filter(a => a !== nombre)
    else aliases_marcados.value = [...aliases_marcados.value, nombre]
  }

  function confirmar_nombres_internos() {
    storeApp.mostrar_confirm({
      title: 'Actualizar nombres internos',
      text: 'Se asignará como nombre interno de sus productos el alias de cada grupo con más de un producto. ¿Continuar?',
      severity_confirmar: 'warning',
      confirmar_accion: async () => {
        try {
          const res = await actualizar_nombres_internos()
          storeApp.mostrar_alerta(`Nombres internos actualizados: ${res.actualizados} producto(s)`, 'success')
        } catch (e) {
          console.error(e)
          storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al actualizar los nombres internos'), 'error')
        }
      },
    })
  }

  function abrir_unir() {
    const seleccion = [...aliases_marcados.value]
    if (seleccion.length < 2) {
      storeApp.mostrar_alerta('Seleccioná al menos dos alias para unir', 'warning')
      return
    }
    const { code } = storeApp.mostrar_modal(AliasUnirModal, `Unir ${seleccion.length} alias`, {
      aliases: seleccion,
      cerrar: () => storeApp.ocultar_modal(code),
      guardado: async (nuevo) => {
        aliases_marcados.value = []
        deseleccionar_alias()
        await cargar_alias()
        await seleccionar_alias(nuevo)
      },
    })
  }

  function on_filtro_alias() {
    clearTimeout(timer_filtro_alias)
    timer_filtro_alias = setTimeout(() => {
      pagina_alias.value = 1
      cargar_alias()
    }, 300)
  }

  // Limpia la seleccion de alias y su columna 3 (tras eliminar o renombrar)
  function deseleccionar_alias() {
    alias_sel.value = null
    productos_de_alias.value = []
  }

  async function seleccionar_alias(alias) {
    alias_sel.value = alias
    cargando_de_alias.value = true
    try {
      const res = await get_productos_de_alias(alias)
      if (alias_sel.value === alias) productos_de_alias.value = res?.rows || []
    } catch (e) {
      console.error(e)
      productos_de_alias.value = []
    }
    cargando_de_alias.value = false
  }

  function confirmar_eliminar_alias() {
    const alias = alias_sel.value
    if (!alias) return
    storeApp.mostrar_confirm({
      title: 'Eliminar alias',
      text: `Se quitará el alias “${alias}” de todos sus productos. ¿Continuar?`,
      texto_plano: true,
      severity_confirmar: 'danger',
      confirmar_accion: async () => {
        try {
          await eliminar_alias(alias)
          storeApp.mostrar_alerta('Alias eliminado correctamente', 'success')
          deseleccionar_alias()
          await cargar_alias()
          await cargar_productos()
        } catch (e) {
          console.error(e)
          storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al eliminar el alias'), 'error')
        }
      },
    })
  }

  function abrir_renombrar() {
    const alias = alias_sel.value
    if (!alias) return
    const { code } = storeApp.mostrar_modal(AliasRenombrarModal, `Renombrar alias “${alias}”`, {
      alias,
      renombrar: renombrar_alias,
      cerrar: () => storeApp.ocultar_modal(code),
      guardado: async (nuevo) => {
        deseleccionar_alias()
        await cargar_alias()
        await seleccionar_alias(nuevo)
      },
    })
  }

  function abrir_modal_alias() {
    if (seleccionados.value.length === 0) {
      storeApp.mostrar_alerta('Seleccioná al menos un producto', 'warning')
      return
    }
    const { code } = storeApp.mostrar_modal(AliasNuevoProductoModal, 'Nuevo alias', {
      productos: [...seleccionados.value],
      cerrar: () => storeApp.ocultar_modal(code),
      guardado: async (alias) => {
        seleccionados.value = []
        await cargar_productos()
        await cargar_alias()
        await seleccionar_alias(alias)
      },
    })
  }

  onMounted(() => {
    cargar_productos()
    cargar_alias()
  })

  onBeforeUnmount(() => {
    clearTimeout(timer_busqueda)
    clearTimeout(timer_max_alias)
    clearTimeout(timer_filtro_alias)
  })
</script>

<style scoped>
  .alias-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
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

  .alias-col__n {
    width: 5rem;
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
