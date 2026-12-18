// Aviso de eventos y errores al panel de eventos internos del SGI.
// Es secundario: va en segundo plano, con tiempo límite, y nunca hace fallar la operación.
// Sin URL y API key no envía nada. No incluye IP, email, nombre, id de usuario, body ni headers.

const MAX_MENSAJE = 1000
const MAX_STACK = 2000
const MAX_FIRMAS = 500

function recortar(valor, max) {
  return String(valor ?? '').slice(0, max)
}

function normalizarError(error) {
  if (error instanceof Error) return error
  return new Error(typeof error === 'string' ? error : JSON.stringify(error) ?? String(error))
}

function crear(opciones = {}) {
  // Configuración y fetch se leen en cada envío (no al crear el cliente).
  const configuracion = () => ({
    url: opciones.url ?? process.env.SGI_EVENTOS_URL,
    api_key: opciones.api_key ?? process.env.SGI_EVENTOS_API_KEY,
  })
  const estaActivo = () => {
    const { url, api_key } = configuracion()
    return Boolean(url && api_key)
  }
  const fetchFn = (...args) => (opciones.fetch ?? globalThis.fetch)(...args)
  const app = opciones.app ?? 'backend'
  const timeout_ms = opciones.timeout_ms ?? 3000
  const logger = opciones.logger ?? console
  const ventana_dedupe_ms = opciones.ventana_dedupe_ms ?? 60000
  const max_errores_por_minuto = opciones.max_errores_por_minuto ?? 30
  const incluir_stack = opciones.incluir_stack ?? true

  // Deduplicación y cuota: evitan que un bucle de error llene el panel del SGI.
  const ultimos_envios = new Map()
  let ventana_cuota_inicio = 0
  let errores_en_ventana = 0

  function dentroDeCuota(ahora) {
    if (ahora - ventana_cuota_inicio >= 60000) {
      ventana_cuota_inicio = ahora
      errores_en_ventana = 0
    }
    if (errores_en_ventana >= max_errores_por_minuto) return false
    errores_en_ventana++
    return true
  }

  // Envío genérico. Devuelve true si el SGI respondió 2xx.
  async function evento(tipo, mensaje, datos) {
    const { url, api_key } = configuracion()
    if (!url || !api_key) return false
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': api_key },
        body: JSON.stringify({
          app,
          tipo,
          mensaje: recortar(mensaje, MAX_MENSAJE),
          datos,
          ocurrido_en: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(timeout_ms),
      })
      if (!res.ok) logger.warn(`[sgi-eventos] ${tipo} rechazado: HTTP ${res.status}`)
      return res.ok
    } catch (error) {
      logger.warn(`[sgi-eventos] No se pudo enviar ${tipo}: ${error.message}`)
      return false
    }
  }

  // Reporta un error como evento tipo "error". Nunca lanza.
  // contexto: { origen, metodo, ruta, status } (todos opcionales, sin datos de usuario).
  function reportarError(error, contexto = {}) {
    if (!estaActivo()) return Promise.resolve(false)
    try {
      const err = normalizarError(error)
      const nombre = err.name || 'Error'
      const mensaje = err.message || ''
      const origen = contexto.origen ?? 'desconocido'
      const firma = recortar(`${origen}|${contexto.ruta ?? ''}|${nombre}|${mensaje}`, 300)

      const ahora = Date.now()
      const ultimo = ultimos_envios.get(firma)
      if (ultimo !== undefined && ahora - ultimo < ventana_dedupe_ms) return Promise.resolve(false)
      if (!dentroDeCuota(ahora)) return Promise.resolve(false)

      ultimos_envios.set(firma, ahora)
      if (ultimos_envios.size > MAX_FIRMAS) {
        ultimos_envios.delete(ultimos_envios.keys().next().value)
      }

      const datos = {
        origen,
        error: nombre,
        metodo: contexto.metodo,
        ruta: contexto.ruta,
        status: contexto.status,
        stack: incluir_stack && err.stack ? recortar(err.stack, MAX_STACK) : undefined,
      }
      return evento('error', `${nombre}: ${mensaje}`, datos)
    } catch {
      return Promise.resolve(false)
    }
  }

  // Middleware de error de Express (4 argumentos). Registrar después de las rutas.
  // Errores 5xx (o sin status) se reportan al SGI. Responde con el formato {stat, error}.
  function middlewareErrores() {
    return function (err, req, res, next) {
      const status = Number(err?.status ?? err?.statusCode) || 500
      if (status >= 500) {
        reportarError(err, {
          origen: 'express',
          metodo: req.method,
          ruta: req.route?.path ?? req.baseUrl ?? '',
          status,
        })
      }
      if (res.headersSent) return next(err)
      res.status(status).send({
        stat: false,
        error: status >= 500 ? 'error interno' : recortar(err?.message, 200),
      })
    }
  }

  // Captura errores no controlados del proceso. Un uncaughtException sale con código 1
  // (como hace Node por defecto), después de intentar el envío con tiempo límite.
  function capturarErroresGlobales({ salir_en_excepcion = true } = {}) {
    process.on('unhandledRejection', (motivo) => {
      logger.error('[sgi-eventos] unhandledRejection', motivo)
      reportarError(motivo, { origen: 'unhandledRejection' })
    })
    process.on('uncaughtException', async (error) => {
      logger.error('[sgi-eventos] uncaughtException', error)
      await reportarError(error, { origen: 'uncaughtException' })
      if (salir_en_excepcion) process.exit(1)
    })
  }

  // Opcional: reporta también los console.error con un Error como argumento
  // (cubre los catch de las rutas que solo registran en consola). Devuelve función para desactivar.
  function capturarConsoleError() {
    const original = console.error
    console.error = (...args) => {
      original.apply(console, args)
      const error = args.find((a) => a instanceof Error)
      if (error) reportarError(error, { origen: 'console.error' })
    }
    return () => {
      console.error = original
    }
  }

  // Eventos de negocio (mismos mensajes y datos que el helper anterior de precios).
  return {
    evento,
    reportarError,
    middlewareErrores,
    capturarErroresGlobales,
    capturarConsoleError,

    // Búsqueda de precios (solo primera página). Sin IP ni usuario.
    busqueda: (termino, total) =>
      evento('busqueda', `Búsqueda: ${termino} (${total} resultados)`, { termino, total }),

    // Ingreso con cuenta de Google vía SSO. Sin datos de la cuenta.
    inicioSesionGoogle: (es_nuevo) =>
      evento('inicio_sesion_google',
        es_nuevo ? 'Un usuario nuevo se registró con Google' : 'Un usuario inició sesión con Google',
        { es_nuevo: Boolean(es_nuevo) }),

    // Carga de precios por el formulario comunitario. Sin autor.
    precioComunitarioCargado: (comercio, cargados, con_error) =>
      evento('precio_comunitario_cargado',
        `Carga comunitaria: ${cargados} precio(s) en ${comercio}`,
        { comercio, cargados, con_error }),

    get activo() {
      return estaActivo()
    },
  }
}

module.exports = { crear }
