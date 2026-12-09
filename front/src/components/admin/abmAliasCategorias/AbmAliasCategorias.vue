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
          <div class="d-flex align-items-center gap-1">
            <template v-if="alias_sel">
              <Button icon="pi-pencil" severity="secondary" text rounded size="small"
                ariaLabel="Renombrar alias seleccionado" title="Renombrar" @click="abrir_renombrar" />
              <Button icon="pi-trash" severity="danger" text rounded size="small"
                ariaLabel="Eliminar alias seleccionado" title="Eliminar" @click="confirmar_eliminar_alias" />
            </template>
            <Button icon="pi pi-refresh" severity="secondary" text rounded size="small" ariaLabel="Recargar alias" @click="cargar_alias" />
          </div>
        </header>

        <!-- Filtro fijo arriba: no se desplaza con la lista -->
        <div class="alias-col__filtros">
          <InputText
            v-model="filtro_alias"
            class="w-100"
            placeholder="Filtrar alias por nombre..."
            aria-label="Filtrar alias por nombre" />
        </div>

        <div class="alias-col__body">
          <div v-if="cargando_alias" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="aliases.length === 0" size="sm" icon="bi-bookmarks"
            title="Sin alias" description="Seleccioná categorías y agregá el primero." />
          <EmptyState v-else-if="aliases_filtrados.length === 0" size="sm" icon="bi-search"
            title="Sin resultados" description="Probá con otro nombre de alias." />
          <template v-else>
            <button
              v-for="a in aliases_filtrados"
              :key="a.alias"
              type="button"
              class="alias-item alias-item--btn d-flex align-items-center justify-content-between px-2 py-1"
              :class="{ 'alias-item--activo': alias_sel === a.alias }"
              :aria-pressed="alias_sel === a.alias"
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

      <!-- Columna 4: jerarquia de alias (arrastrar para mover, o boton para elegir el padre) -->
      <section class="alias-col">
        <header class="alias-col__head">
          <span class="fw-semibold">4. Árbol de alias</span>
          <Button icon="pi pi-refresh" severity="secondary" text rounded size="small" ariaLabel="Recargar árbol de alias" @click="recargar_arbol" />
        </header>
        <div class="alias-col__body arbol-alias">
          <div
            class="arbol-raiz small"
            :class="{ 'arbol-raiz--over': sobre_raiz }"
            @dragover.prevent="dragover_raiz"
            @dragleave="sobre_raiz = false"
            @drop.prevent="soltar_en_raiz">
            <i class="bi bi-arrow-bar-up me-1"></i>Soltá acá para dejar un alias en la raíz
          </div>
          <div v-if="cargando_arbol" class="p-2"><Skeleton :lines="4" /></div>
          <EmptyState v-else-if="arbol_datos.length === 0" size="sm" icon="bi-diagram-3"
            title="Sin alias" description="Creá un alias en el paso 1 para verlo acá." />
          <GbTreeView
            v-else
            ref="arbol_alias_ref"
            :cargar-nodos="cargar_nodos_alias"
            campo-id="alias"
            campo-tiene-hijos="tiene_hijos"
            texto-cargando="Cargando..."
            texto-vacio="Sin alias"
            texto-sin-hijos="Sin alias hijos">
            <template #nodo="{ nodo }">
              <div
                class="nodo-alias d-flex align-items-center gap-2"
                :class="{ 'nodo-alias--sobre': sobre === nodo.alias }"
                draggable="true"
                title="Arrastrá para mover bajo otro alias"
                @dragstart="inicio_arrastre($event, nodo)"
                @dragend="fin_arrastre"
                @dragover.prevent="dragover_nodo($event, nodo)"
                @dragleave="sobre = null"
                @drop.prevent="soltar_en_nodo(nodo)">
                <span class="nodo-alias__nombre text-truncate">{{ nodo.alias }}</span>
                <span class="badge text-bg-secondary">{{ nodo.cantidad }}</span>
              </div>
              <Button
                icon="pi-sitemap"
                text
                rounded
                size="small"
                :ariaLabel="'Elegir alias padre de ' + nodo.alias"
                title="Elegir alias padre"
                @click.stop="abrir_modal_padre(nodo)" />
            </template>
          </GbTreeView>
        </div>
      </section>
    </div>
  </AbmShell>
</template>

<script setup>
  import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import { GbTreeView } from '@greenborn/vue-greenborn-tree-view'
  import '@greenborn/vue-greenborn-tree-view/style.css'
  import AliasNuevoModal from './AliasNuevoModal.vue'
  import AliasPadreModal from './AliasPadreModal.vue'
  import AliasRenombrarModal from './AliasRenombrarModal.vue'
  import {
    buscar_categorias,
    get_nombres_alias,
    get_categorias_de_alias,
    get_arbol_alias,
    set_padre_alias,
    eliminar_alias,
    renombrar_alias,
  } from '@/api/admin/aliasCategorias'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'

  const storeApp = AppStore()

  const TAMANO_PAGINA = 20

  // Columna 1
  const busqueda = ref('')
  const solo_sin_alias = ref(true)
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
  const filtro_alias = ref('')
  const aliases_filtrados = computed(() => {
    const q = filtro_alias.value.trim().toLowerCase()
    if (!q) return aliases.value
    return aliases.value.filter(a => a.alias.toLowerCase().includes(q))
  })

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

  // Limpia la seleccion de alias y su columna 3 (tras eliminar o renombrar)
  function deseleccionar_alias() {
    alias_sel.value = null
    categorias_de_alias.value = []
  }

  function confirmar_eliminar_alias() {
    const alias = alias_sel.value
    if (!alias) return
    storeApp.mostrar_confirm({
      title: 'Eliminar alias',
      text: `Se quitará el alias “${alias}” de todas sus categorías. ¿Continuar?`,
      texto_plano: true,
      severity_confirmar: 'danger',
      confirmar_accion: async () => {
        try {
          await eliminar_alias(alias)
          storeApp.mostrar_alerta('Alias eliminado correctamente', 'success')
          deseleccionar_alias()
          await cargar_alias()
          await cargar_categorias()
          await recargar_arbol()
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
        await cargar_categorias()
        await recargar_arbol()
        await seleccionar_alias(nuevo)
      },
    })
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

  // Columna 4: jerarquia de alias. Se carga entera una vez y el arbol (GbTreeView)
  // navega en local: cargarNodos(padre) devuelve los hijos desde `arbol_datos`.
  const arbol_datos = ref([]) // { alias, cantidad, padre } (padre null = raiz)
  const cargando_arbol = ref(true)
  const arbol_alias_ref = ref()
  const arrastrando = ref(null)
  const sobre = ref(null)
  const sobre_raiz = ref(false)

  // padre -> hijos. La clave '' agrupa a los alias raiz.
  const hijos_por_padre = computed(() => {
    const m = new Map()
    for (const n of arbol_datos.value) {
      const k = n.padre ?? ''
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(n)
    }
    return m
  })

  // Alias descendientes de `alias` (sin incluirlo): no pueden ser su padre
  function descendientes_de(alias) {
    const out = new Set()
    const pila = [alias]
    while (pila.length) {
      const actual = pila.pop()
      for (const h of hijos_por_padre.value.get(actual) || []) {
        if (!out.has(h.alias)) {
          out.add(h.alias)
          pila.push(h.alias)
        }
      }
    }
    return out
  }

  async function cargar_arbol_alias() {
    try {
      const res = await get_arbol_alias()
      arbol_datos.value = res?.rows || []
    } catch (e) {
      console.error(e)
      arbol_datos.value = []
    }
  }

  // Refresca los datos y el arbol. Mantiene la expansion de los nodos abiertos.
  async function recargar_arbol() {
    await cargar_arbol_alias()
    arbol_alias_ref.value?.refrescar()
  }

  function cargar_nodos_alias(padre) {
    const lista = hijos_por_padre.value.get(padre ? padre.alias : '') || []
    return lista.map(n => ({ ...n, tiene_hijos: hijos_por_padre.value.has(n.alias) }))
  }

  function inicio_arrastre(ev, nodo) {
    arrastrando.value = nodo.alias
    ev.dataTransfer.effectAllowed = 'move'
    ev.dataTransfer.setData('text/plain', nodo.alias)
  }

  function fin_arrastre() {
    arrastrando.value = null
    sobre.value = null
    sobre_raiz.value = false
  }

  function dragover_nodo(ev, nodo) {
    if (!arrastrando.value) return
    ev.dataTransfer.dropEffect = 'move'
    sobre.value = nodo.alias
  }

  function dragover_raiz(ev) {
    if (!arrastrando.value) return
    ev.dataTransfer.dropEffect = 'move'
    sobre_raiz.value = true
  }

  function soltar_en_nodo(nodo) {
    const alias = arrastrando.value
    sobre.value = null
    asignar_padre(alias, nodo.alias)
  }

  function soltar_en_raiz() {
    const alias = arrastrando.value
    sobre_raiz.value = false
    asignar_padre(alias, null)
  }

  // Valida en cliente (el back vuelve a validar) y guarda el nuevo padre
  async function asignar_padre(alias, padre) {
    if (!alias) return
    if (padre !== null && (padre === alias || descendientes_de(alias).has(padre))) {
      storeApp.mostrar_alerta('Esa asignación crearía un ciclo: el padre no puede ser un descendiente del alias', 'warning')
      return
    }
    const actual = arbol_datos.value.find(n => n.alias === alias)
    if (actual && (actual.padre ?? null) === padre) return
    try {
      await set_padre_alias(alias, padre)
      await recargar_arbol()
    } catch (e) {
      console.error(e)
      storeApp.mostrar_alerta(escapar_html(e.response?.data?.message || 'Error al mover el alias'), 'error')
    }
  }

  function abrir_modal_padre(nodo) {
    const excluidos = descendientes_de(nodo.alias)
    excluidos.add(nodo.alias)
    const opciones = arbol_datos.value
      .filter(n => !excluidos.has(n.alias))
      .map(n => ({ alias: n.alias, cantidad: n.cantidad }))
    const { code } = storeApp.mostrar_modal(AliasPadreModal, `Alias padre de “${nodo.alias}”`, {
      alias: nodo.alias,
      opciones,
      padre_actual: nodo.padre ?? null,
      cerrar: () => storeApp.ocultar_modal(code),
      guardado: recargar_arbol,
    })
  }

  function abrir_modal_alias() {
    if (seleccionadas.value.length === 0) {
      storeApp.mostrar_alerta('Seleccioná al menos una categoría', 'warning')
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
        await recargar_arbol()
      },
    })
  }

  onMounted(async () => {
    cargar_categorias()
    cargar_alias()
    await cargar_arbol_alias()
    cargando_arbol.value = false
  })

  onBeforeUnmount(() => clearTimeout(timer_busqueda))
</script>

<style scoped>
  .alias-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
    min-height: 0;
  }

  .arbol-alias :deep(.gb-tree-view__contenido) {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
  }

  .arbol-raiz {
    border: 1px dashed var(--gb-border, #dee2e6);
    border-radius: 0.375rem;
    color: var(--gb-text-muted, #6c757d);
    padding: 0.35rem 0.5rem;
    margin-bottom: 0.5rem;
  }

  .arbol-raiz--over {
    border-color: var(--gb-active-border, #0d6efd);
    background: var(--gb-active, rgba(13, 110, 253, 0.12));
  }

  .nodo-alias {
    flex: 1;
    min-width: 0;
    padding: 0.2rem 0.35rem;
    border-radius: 0.25rem;
    cursor: grab;
  }

  .nodo-alias__nombre {
    flex: 1;
    min-width: 0;
  }

  .nodo-alias--sobre {
    box-shadow: inset 0 0 0 2px var(--gb-active-border, #0d6efd);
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
