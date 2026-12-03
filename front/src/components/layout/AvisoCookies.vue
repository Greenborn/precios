<template>
  <section v-if="avisoVisible" class="aviso-cookies" aria-label="Aviso de cookies">
    <p class="aviso-cookies__texto">
      Usamos cookies propias necesarias para el funcionamiento del sitio y, sólo si aceptás, cookies de
      Google Analytics para medir las visitas.
      <router-link to="/privacidad">Más información</router-link>
    </p>
    <div class="aviso-cookies__acciones">
      <button type="button" class="btn btn-sm btn-primary" @click="elegirConsentimiento('rechazado')">Rechazar</button>
      <button type="button" class="btn btn-sm btn-primary" @click="elegirConsentimiento('aceptado')">Aceptar</button>
    </div>
  </section>
</template>

<script setup>
import { avisoVisible, elegirConsentimiento } from '@/utils/consentimiento'
</script>

<style scoped>
.aviso-cookies {
  position: fixed;
  left: 1rem;
  right: 1rem;
  bottom: 1rem;
  z-index: 1990; /* debajo del aviso de versión nueva (2000) */
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  max-width: 44rem;
  max-height: 60vh;
  overflow-y: auto;
  border: 1px solid var(--bs-border-color);
  border-radius: 0.6rem;
  background: var(--bs-body-bg);
  box-shadow: 0 0.5rem 1.5rem rgba(0, 0, 0, 0.25);
}

.aviso-cookies__texto {
  flex: 1 1 18rem;
  margin: 0;
  font-size: 0.9rem;
}

.aviso-cookies__acciones {
  display: flex;
  gap: 0.5rem;
  margin-left: auto;
}
</style>
