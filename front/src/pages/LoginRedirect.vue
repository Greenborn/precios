<template>
  <div class="fluid-container login-container">
    <div class="row h-100 py-5">

      <div class="form-cont col col-sm-10 offset-sm-1 col-md-8 offset-md-2 col-xl-6 offset-xl-3 col-xxl-4 offset-xxl-4 text-center">
        <div class="row">
          <div class="col">
            <h3 class="title">
              <i class="bi bi-google me-2"></i>Ingresando con Google
            </h3>
          </div>
        </div>

        <div class="row">
          <div class="col my-4">
            <div v-if="!error_text" class="spinner-border text-primary mb-3" role="status"><span class="visually-hidden">Cargando…</span></div>
            <p v-if="error_text" class="text-danger mb-2" role="alert">{{ error_text }}</p>
            <p v-else class="text-muted mb-2">Validando sesión, aguardá un momento…</p>
          </div>
        </div>
      </div>

    </div>
  </div>
  <Spinner :loading="storeApp.loading"></Spinner>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Spinner   from '../components/layout/Spinner.vue'

import { AppStore } from "../stores/app"
import { info } from '../api/admin/userAdmin'
import { setUserInfo } from '../utils/auth'
import { sso, getRedirectAfterLogin, limpiarRedirectAfterLogin } from '../utils/sso'

const route = useRoute()
const router = useRouter()
const storeApp = AppStore()

const error_text = ref('')

onMounted(procesar_callback)

async function procesar_callback() {
  storeApp.loading = true

  const token = route.query.token
  const unique_id = route.query.unique_id

  if (!token || !unique_id) return fallo('No se recibieron credenciales del SSO')
  try {
    // Canjea el token temporal por el bearer token (paquete) y consulta si el usuario existe localmente
    const resultado = await sso.handleCallback(token, unique_id)
    // Usuario nuevo: /user/me con el token SSO lo da de alta (createUserFromSso en el backend)
    if (!resultado.exists) {
      const me = await sso.fetchMe()
      if (!me.authenticated) throw new Error(me.error || 'No se pudo crear el usuario')
    }
    const perfil = await info()
    if (!perfil?.stat) throw new Error(perfil?.text || 'No se pudo cargar el perfil')
    setUserInfo('admin', storeApp, perfil.data, router, sso.getToken())
    storeApp.loading = false
    // Un usuario recién registrado va directo a su configuración
    // Si no, volver a la ruta original (p.ej. /carga_precio) guardada antes del SSO
    const destino = !resultado.exists
      ? '/mi-configuracion'
      : route.query.redirect || getRedirectAfterLogin() || '/admin/dashboard'
    limpiarRedirectAfterLogin()
    router.replace(destino)
  } catch (error) {
    fallo(error?.message || 'Error al validar la sesión SSO')
  }
}

function fallo(texto) {
  storeApp.loading = false
  error_text.value = texto
  setTimeout(() => router.replace('/admin/login'), 3000)
}
</script>

<style scoped>
.title {
  font-weight: 700;
  color: var(--gb-heading);
}
</style>
