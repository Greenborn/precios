<template>
  <footer class="pub-footer">
    <div class="pub-container">
      <div class="pub-footer__grid">
        <div>
          <p class="pub-footer__brand"><Icon name="bi-tag-fill" /> Precios de Tandil</p>
          <p class="mb-0">Plataforma comunitaria para comparar precios de comercios locales. La información proviene
            de canales públicos y aportes de usuarios: es orientativa.</p>
        </div>
        <nav aria-label="Secciones">
          <h2>Secciones</h2>
          <ul>
            <li><router-link to="/">Buscador</router-link></li>
            <li><router-link to="/ofertas">Ofertas</router-link></li>
            <li><router-link to="/categorias">Categorías</router-link></li>
            <li><router-link to="/carga_precio">Carga de precios</router-link></li>
          </ul>
        </nav>
        <div>
          <h2>Comunidad</h2>
          <ul>
            <li><a href="https://www.facebook.com/TandilPreciosBaratos" target="_blank" rel="noopener"><Icon name="bi-facebook" /> TandilPreciosBaratos</a></li>
          </ul>
        </div>
        <nav aria-label="Legal">
          <h2>Legal</h2>
          <ul>
            <li><router-link to="/privacidad">Política de privacidad</router-link></li>
            <li><router-link to="/uso-de-datos">Uso de datos</router-link></li>
            <li><button type="button" class="btn btn-link p-0 text-reset" @click="avisoVisible = true">Preferencias de cookies</button></li>
            <li v-if="mostrarReporte"><button type="button" class="btn btn-link p-0 text-reset" @click="iniciarReporteMovil()">Reportar un error</button></li>
          </ul>
        </nav>
      </div>
      <div class="pub-footer__bottom">© {{ anio }} Precios de Tandil · <a href="https://greenborn.com.ar" target="_blank" rel="noopener noreferrer">Greenborn</a> · v{{ version }}</div>
    </div>
  </footer>
</template>

<script setup>
import { avisoVisible } from '@/utils/consentimiento'
import { iniciarReporteMovil, esDispositivoMovil } from '@greenborn/vue-greenborn-reporte-contextual'
// Enlace de reporte de errores: solo en móviles y si el reporte contextual está montado (App.vue).
const mostrarReporte = Boolean(import.meta.env.VITE_SGI_API_URL) && esDispositivoMovil()
const anio = new Date().getFullYear()
const version = __APP_VERSION__
</script>
