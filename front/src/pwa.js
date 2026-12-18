/**
 * Autoactualización PWA (vite-plugin-pwa, registerType: 'prompt') sobre el composable
 * `useAutoUpdatePwa` de @greenborn/vue-greenborn-sso-front (misma lógica que el SGI).
 *
 * - Detecta versión nueva por `onNeedRefresh` del SW y por polling de /version.json (5 min y al volver a la pestaña).
 * - `applyUpdate` espera la instalación/activación del SW nuevo y recarga con ?v= (evita index.html cacheado).
 * - Si el usuario no actualiza, se aplica sola al ocultarse la pestaña (nunca a mitad de un formulario).
 */
import { registerSW } from 'virtual:pwa-register'
import { useAutoUpdatePwa } from '@greenborn/vue-greenborn-sso-front'

const autoUpdate = useAutoUpdatePwa({
  versionUrl: '/version.json',
  currentVersion: __APP_VERSION__,
  autoApplyOnHidden: true,
})

export const needRefresh = autoUpdate.updateAvailable
export const actualizando = autoUpdate.actualizando
export const applyUpdate = autoUpdate.aplicarActualizacion

const CADA_HORA_MS = 60 * 60 * 1000

export function initPwa() {
  registerSW({
    immediate: true,
    onNeedRefresh: autoUpdate.marcarActualizacionDisponible,
    // El SW nuevo tomó el control: una sola recarga, con URL distinta.
    onNeedReload: autoUpdate.recargar,
    onRegisteredSW(_url, registro) {
      if (registro) setInterval(() => registro.update().catch(() => {}), CADA_HORA_MS)
    },
  })
  autoUpdate.iniciarPolling()
}
