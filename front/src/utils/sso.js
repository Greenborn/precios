// Sesión de la aplicación con el paquete @greenborn/vue-greenborn-sso-front.
// - Login con Google: sso.login() -> SSO central -> /#/admin/login-redirect -> sso.handleCallback()
// - Login local (email + contraseña): sso.loginLocal() contra /admin/user/login
// - Token y unique_id los guarda el paquete en localStorage (sso_bearer_token / sso_client_unique_id)
// - Preferencias del usuario: sso.obtenerPreferencias() / guardarPreferencia() (ruta /admin/user/preferencias)
import { createSsoClient, SSO_TOKEN_KEY } from '@greenborn/vue-greenborn-sso-front'

export { SSO_TOKEN_KEY }

export const sso = createSsoClient({
  ssoBaseUrl: import.meta.env.VITE_SSO_BASE_URL || 'https://auth.greenborn.com.ar',
  ssoRedirect: '/#/admin/login-redirect',
  nodeApiBaseUrl: `${import.meta.env.VITE_APP_BACKEND_ADMIN}/admin`,
  meEndpoint: '/user/me',
  loginEndpoint: '/user/login',
  preferenciasEndpoint: '/user/preferencias',
})

// Redirección post-login: como el flujo SSO pierde la query al volver del
// SSO central, el destino se persiste en localStorage (ver LoginAdmin/LoginRedirect)
const AFTER_LOGIN_KEY = 'redirect_after_login'

export function setRedirectAfterLogin(path) {
  if (path) localStorage.setItem(AFTER_LOGIN_KEY, path)
}

export function getRedirectAfterLogin() {
  return localStorage.getItem(AFTER_LOGIN_KEY)
}

export function limpiarRedirectAfterLogin() {
  localStorage.removeItem(AFTER_LOGIN_KEY)
}
