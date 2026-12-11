// Aviso de eventos al panel de eventos internos del SGI. Es secundario: va en segundo plano,
// con tiempo límite, y nunca hace fallar la operación. Sin SGI_EVENTOS_URL y SGI_EVENTOS_API_KEY
// no envía nada. No incluir IP, email, nombre ni id del usuario.

const TIEMPO_LIMITE_MS = 3000

async function enviar(tipo, mensaje, datos) {
  const { SGI_EVENTOS_URL: url, SGI_EVENTOS_API_KEY: api_key } = process.env
  if (!url || !api_key) return
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': api_key },
      body: JSON.stringify({
        app: 'backend',
        tipo,
        mensaje: String(mensaje).slice(0, 1000),
        datos,
        ocurrido_en: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(TIEMPO_LIMITE_MS),
    })
    if (!res.ok) console.warn(`[eventos-sgi] ${tipo} rechazado: HTTP ${res.status}`)
  } catch (error) {
    console.warn(`[eventos-sgi] No se pudo enviar ${tipo}: ${error.message}`)
  }
}

module.exports = {
  // Búsqueda de precios (solo primera página). Sin IP ni usuario.
  busqueda: (termino, total) =>
    enviar('busqueda', `Búsqueda: ${termino} (${total} resultados)`, { termino, total }),

  // Ingreso con cuenta de Google vía SSO. Sin datos de la cuenta, solo si se registró en ese login.
  inicioSesionGoogle: (es_nuevo) =>
    enviar('inicio_sesion_google',
      es_nuevo ? 'Un usuario nuevo se registró con Google' : 'Un usuario inició sesión con Google',
      { es_nuevo: Boolean(es_nuevo) }),

  // Carga de precios por el formulario comunitario. Sin autor.
  precioComunitarioCargado: (comercio, cargados, con_error) =>
    enviar('precio_comunitario_cargado',
      `Carga comunitaria: ${cargados} precio(s) en ${comercio}`,
      { comercio, cargados, con_error }),
}
