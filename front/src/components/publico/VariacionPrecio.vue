<template>
  <span v-if="valor !== null" class="pub-delta" :class="'pub-delta--' + dir"
        :aria-label="dir === 'flat' ? 'Sin variación' : (dir === 'up' ? 'Subió ' : 'Bajó ') + textoAbs">
    <span aria-hidden="true">{{ dir === 'up' ? '▲' : dir === 'down' ? '▼' : '=' }}</span>
    <span class="gb-pct" :class="claseSignoPorcentaje(valor)">{{ texto }}</span>
  </span>
</template>

<script setup>
// Muestra variación de precio con signo. Positivo = verde, negativo = rojo (norma de porcentajes en agents.md).
import { computed } from 'vue'
import { formatPorcentaje, claseSignoPorcentaje } from '../../helpers/porcentaje'
const props = defineProps({ value: { type: [Number, String], default: null } })
const valor = computed(() => {
  if (props.value === null || props.value === undefined || props.value === '') return null
  const n = Number(String(props.value).replace(',', '.'))
  return isNaN(n) ? null : n
})
const dir = computed(() => valor.value > 0 ? 'up' : valor.value < 0 ? 'down' : 'flat')
// Texto con signo ("+3,25 %" / "-1,40 %"). Para el aria-label se usa el valor absoluto.
const texto = computed(() => formatPorcentaje(valor.value))
const textoAbs = computed(() => formatPorcentaje(Math.abs(valor.value)))
</script>
