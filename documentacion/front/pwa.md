# PWA y autoactualización del frontend

El frontend de Precios es una PWA (`vite-plugin-pwa`, `registerType: 'prompt'`) y usa el mismo mecanismo de autoactualización que `sgi-frontend`: el composable `useAutoUpdatePwa()` de `@greenborn/vue-greenborn-sso-front` (>= 1.9.0). La lógica vive en el paquete; el proyecto solo la configura y muestra el aviso.

## Piezas

| Archivo | Rol |
|---------|-----|
| `front/src/pwa.js` | Configura `useAutoUpdatePwa()` con `versionUrl: '/version.json'`, `currentVersion: __APP_VERSION__` y `autoApplyOnHidden: true`. Registra el SW con `registerSW` (`onNeedRefresh`, `onNeedReload`, chequeo horario de `registration.update()`) e inicia el polling de versión. |
| `front/scripts/generate-version.js` | Se ejecuta antes de `vite build` (`npm run build`) y escribe `public/version.json` (`{ version, buildTime }`) con la versión de `package.json`. El archivo generado está ignorado por git (`front/.gitignore`). |
| `front/src/components/layout/PwaUpdatePrompt.vue` | Aviso fijo abajo con botón **"Actualizar"** (pasa a **"Actualizando…"** y se deshabilita mientras se aplica) y botón **"Más tarde"**. "Más tarde" solo oculta el aviso en la sesión actual; la detección sigue activa. |

## Comportamiento

- **Detección**: por `onNeedRefresh` del SW y por polling de `/version.json` cada 5 minutos y al volver a la pestaña.
- **Aplicación al click**: `aplicarActualizacion()` hace `registration.update()`, espera que el SW nuevo se instale, le envía `SKIP_WAITING`, espera su activación (tope 30 s) y recarga con `?v=timestamp`.
- **Aplicación automática**: con `autoApplyOnHidden: true`, si el usuario no actualiza, la nueva versión se aplica al ocultarse la pestaña. Así nunca se recarga a mitad de un formulario mientras el usuario está mirando la página.

## Requisito de servidor

El servidor debe enviar:

- `index.html`, `sw.js` y `version.json` con `Cache-Control: no-store`.
- `/assets/` (archivos con hash) con `Cache-Control: public, immutable`.

Sin esto, el navegador puede quedarse con un `index.html` viejo que apunta a assets que ya no existen tras un deploy.

## Verificación rápida

1. Hacer `npm run build` y revisar que `front/public/version.json` tenga la versión nueva.
2. Con la app abierta en una versión anterior, desplegar y esperar el polling (o volver a la pestaña).
3. Verificar que aparece el aviso y que "Actualizar" recarga con `?v=` en la URL y deja la versión nueva.

Referencia del paquete: sección "Autoactualización PWA" del README de `@greenborn/vue-greenborn-sso-front`.
