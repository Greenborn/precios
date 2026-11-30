<template>
  <div class="input-sugs">
    <input v-bind="$attrs" type="text" class="form-control" autocomplete="off"
           role="combobox" aria-autocomplete="list" :aria-controls="lista_id" :aria-expanded="abierto ? 'true' : 'false'"
           :value="modelValue" @input="on_input" @focus="on_focus" @blur="cerrar"
           @keydown.down.prevent="mover(1)" @keydown.up.prevent="mover(-1)"
           @keydown.enter="on_enter" @keydown.esc="cerrar">
    <ul v-if="abierto" :id="lista_id" class="input-sugs__lista" role="listbox">
      <li v-for="(s, i) in items" :key="s" role="option" :aria-selected="i === idx ? 'true' : 'false'"
          :class="{ active: i === idx }" @mousedown.prevent="elegir(s)" @mousemove="idx = i">{{ s }}</li>
    </ul>
  </div>
</template>

<script setup>
// Campo de texto libre con sugerencias remotas: se puede elegir una o escribir otro valor
import { ref, useId, onBeforeUnmount } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: String, default: '' },
  buscar: { type: Function, required: true },   // async (texto) => [string]
  min: { type: Number, default: 2 }             // caracteres mínimos; 0 = sugiere al enfocar
})
const emit = defineEmits(['update:modelValue'])

const lista_id = useId()
const items = ref([])
const abierto = ref(false)
const idx = ref(-1)
let timer = null
let req_id = 0

// También descarta la consulta en vuelo, para que no reabra la lista
function cerrar(){
  req_id++
  clearTimeout(timer)
  abierto.value = false
  idx.value = -1
}

function consultar(texto, demora){
  cerrar()
  const q = texto.trim()
  if (q.length < props.min) return
  const id = req_id
  timer = setTimeout(async () => {
    const res = await Promise.resolve(props.buscar(q)).catch(() => null)
    if (id !== req_id) return   // respuesta vieja
    items.value = res || []
    // Si lo único sugerido es lo ya escrito no hay nada que completar
    abierto.value = items.value.some(s => s !== texto)
  }, demora)
}

function on_input(e){
  emit('update:modelValue', e.target.value)
  consultar(e.target.value, 250)
}

function on_focus(e){ consultar(e.target.value, 0) }

function elegir(s){
  cerrar()
  emit('update:modelValue', s)
}

function mover(d){
  if (!abierto.value) return
  const n = items.value.length
  idx.value = (idx.value + 1 + d + n + 1) % (n + 1) - 1   // -1 = sin selección
}

// Enter con una sugerencia marcada la elige sin enviar el formulario
function on_enter(e){
  if (!abierto.value || idx.value < 0) return
  e.preventDefault()
  elegir(items.value[idx.value])
}

onBeforeUnmount(cerrar)
</script>

<style scoped>
.input-sugs { position: relative; }
.input-sugs__lista { position: absolute; z-index: 20; top: calc(100% + 2px); left: 0; right: 0; max-height: 16rem; overflow-y: auto;
  margin: 0; padding: var(--gb-space-1, .25rem) 0; list-style: none; background: var(--gb-surface, var(--bs-body-bg));
  border: 1px solid var(--gb-border); border-radius: .5rem; box-shadow: 0 .5rem 1rem rgba(0, 0, 0, .15); }
.input-sugs__lista li { padding: .5rem .75rem; cursor: pointer; }
.input-sugs__lista li.active { background: var(--gb-surface-2); }
</style>
