# @greenborn/express-greenborn-sgi-eventos

Aviso de **eventos y errores** de un backend Node/Express al panel de eventos internos del SGI.

- Middleware de error de Express: reporta los errores 5xx y responde `{ stat: false, error }`.
- Captura de errores no controlados (`unhandledRejection`, `uncaughtException`).
- Captura opcional de los `console.error` con un `Error`, para los `catch` de las rutas que solo registran en consola.
- Eventos de negocio: `busqueda`, `inicioSesionGoogle`, `precioComunitarioCargado`, o `evento(tipo, mensaje, datos)` genérico.
- Envío en segundo plano con tiempo límite (3 s por defecto). Nunca hace fallar la operación.
- Deduplicación (mismo error dentro de 60 s no se reenvía) y cuota (30 errores por minuto).
- Sin dependencias. Requiere Node >= 18.

## Instalación

```bash
npm install @greenborn/express-greenborn-sgi-eventos
```

## Uso

```js
const express = require('express')
const sgi = require('@greenborn/express-greenborn-sgi-eventos').crear({
  // url y api_key salen de SGI_EVENTOS_URL y SGI_EVENTOS_API_KEY si no se pasan.
  app: 'backend',
})

const app = express()
// ... rutas ...

// Después de las rutas:
app.use(sgi.middlewareErrores())

// Al arrancar:
sgi.capturarErroresGlobales()     // opcional: errores no controlados del proceso
sgi.capturarConsoleError()        // opcional: console.error(err) también se reporta

// Eventos de negocio:
await sgi.busqueda('leche', 7)
await sgi.inicioSesionGoogle(true)
await sgi.precioComunitarioCargado('Almacén X', 4, 1)

// Un error capturado a mano:
sgi.reportarError(err, { origen: 'mi-servicio', ruta: '/api/cola' })
```

Sin `url` y `api_key` el paquete queda inactivo y no envía nada. Eso permite usarlo en desarrollo sin configurar el SGI.

## Opciones de `crear()`

| Opción | Por defecto | Descripción |
|---|---|---|
| `url` | `process.env.SGI_EVENTOS_URL` | Endpoint de eventos del SGI. |
| `api_key` | `process.env.SGI_EVENTOS_API_KEY` | Se envía en el header `x-api-key`. |
| `app` | `'backend'` | Nombre de la aplicación en el evento. |
| `timeout_ms` | `3000` | Tiempo límite de cada envío. |
| `ventana_dedupe_ms` | `60000` | Ventana en la que un mismo error no se reenvía. |
| `max_errores_por_minuto` | `30` | Tope de errores enviados por minuto. |
| `incluir_stack` | `true` | Incluye el stack, truncado a 2000 caracteres. |
| `logger` | `console` | Para los avisos del propio paquete. |
| `fetch` | `fetch` global | Permite inyectar un fetch (tests). |

## Formato del evento

```json
{
  "app": "backend",
  "tipo": "error",
  "mensaje": "TypeError: no se puede leer 'id' de undefined",
  "datos": { "origen": "express", "error": "TypeError", "metodo": "GET", "ruta": "/api/precios/:id", "status": 500, "stack": "..." },
  "ocurrido_en": "2026-12-18T12:00:00.000Z"
}
```

Tipos de evento: `error`, `busqueda`, `inicio_sesion_google`, `precio_comunitario_cargado`, o el que se pase a `evento()`.

## Privacidad

- No envía IP, headers, body, query string, email, nombre ni id de usuario.
- La ruta se toma del patrón de Express (`/api/precios/:id`), no de la URL con valores.
- **Atención:** el mensaje del error se envía tal cual. Si una librería incluye valores de datos en el mensaje (por ejemplo, una violación de constraint con un email), esos valores salen al SGI. Conviene no pasar mensajes con datos personales.

## Notas de comportamiento

- `capturarErroresGlobales()` en un `uncaughtException` registra, intenta el envío con tiempo límite y sale con código 1, igual que Node por defecto. Un `unhandledRejection` se reporta y el proceso sigue corriendo.
- `capturarConsoleError()` reemplaza `console.error` y devuelve una función para restaurarlo. Solo reporta cuando algún argumento es una instancia de `Error`.

## Tests

```bash
npm test
```
