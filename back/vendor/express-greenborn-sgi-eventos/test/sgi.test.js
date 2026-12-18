const { test } = require('node:test')
const assert = require('node:assert/strict')
const { crear } = require('../src/index.js')

const silencio = { warn() {}, error() {} }

function fetchFalso(status = 200) {
  const llamadas = []
  const fn = async (url, opts) => {
    llamadas.push({ url, opts, body: JSON.parse(opts.body) })
    return { ok: status < 400, status }
  }
  return { fn, llamadas }
}

function clienteDePrueba(extra = {}) {
  const f = fetchFalso()
  const sgi = crear({ url: 'http://sgi/eventos', api_key: 'k', fetch: f.fn, logger: silencio, ...extra })
  return { sgi, llamadas: f.llamadas }
}

test('sin url o api_key no envía nada', async () => {
  const f = fetchFalso()
  const sgi = crear({ url: '', api_key: 'k', fetch: f.fn, logger: silencio })
  assert.equal(sgi.activo, false)
  assert.equal(await sgi.reportarError(new Error('x')), false)
  assert.equal(await sgi.busqueda('pan', 3), false)
  assert.equal(f.llamadas.length, 0)
})

test('envía el header x-api-key y el payload con app y tipo', async () => {
  const { sgi, llamadas } = clienteDePrueba({ app: 'backend' })
  assert.equal(await sgi.evento('prueba', 'hola', { a: 1 }), true)
  const [l] = llamadas
  assert.equal(l.url, 'http://sgi/eventos')
  assert.equal(l.opts.headers['x-api-key'], 'k')
  assert.equal(l.body.app, 'backend')
  assert.equal(l.body.tipo, 'prueba')
  assert.equal(l.body.mensaje, 'hola')
  assert.deepEqual(l.body.datos, { a: 1 })
  assert.ok(l.body.ocurrido_en)
})

test('eventos de negocio conservan el mismo formato anterior', async () => {
  const { sgi, llamadas } = clienteDePrueba()
  await sgi.busqueda('leche', 7)
  await sgi.inicioSesionGoogle(true)
  await sgi.precioComunitarioCargado('Almacén X', 4, 1)
  assert.equal(llamadas[0].body.tipo, 'busqueda')
  assert.equal(llamadas[0].body.mensaje, 'Búsqueda: leche (7 resultados)')
  assert.deepEqual(llamadas[0].body.datos, { termino: 'leche', total: 7 })
  assert.equal(llamadas[1].body.mensaje, 'Un usuario nuevo se registró con Google')
  assert.deepEqual(llamadas[1].body.datos, { es_nuevo: true })
  assert.equal(llamadas[2].body.mensaje, 'Carga comunitaria: 4 precio(s) en Almacén X')
  assert.deepEqual(llamadas[2].body.datos, { comercio: 'Almacén X', cargados: 4, con_error: 1 })
})

test('reportarError envía tipo error sin datos de request y trunca', async () => {
  const { sgi, llamadas } = clienteDePrueba()
  const err = new TypeError('boom'.repeat(500))
  await sgi.reportarError(err, { origen: 'express', metodo: 'GET', ruta: '/api/x/:id', status: 500 })
  const b = llamadas[0].body
  assert.equal(b.tipo, 'error')
  assert.ok(b.mensaje.length <= 1000)
  assert.ok(b.mensaje.startsWith('TypeError: boom'))
  assert.equal(b.datos.ruta, '/api/x/:id')
  assert.equal(b.datos.origen, 'express')
  assert.ok(b.datos.stack.length <= 2000)
  assert.equal(b.datos.headers, undefined)
})

test('no reenvía el mismo error dentro de la ventana de deduplicación', async () => {
  const { sgi, llamadas } = clienteDePrueba({ ventana_dedupe_ms: 60000 })
  await sgi.reportarError(new Error('repetido'), { origen: 'express', ruta: '/a' })
  await sgi.reportarError(new Error('repetido'), { origen: 'express', ruta: '/a' })
  await sgi.reportarError(new Error('repetido'), { origen: 'express', ruta: '/b' })
  assert.equal(llamadas.length, 2)
})

test('respeta el máximo de errores por minuto', async () => {
  const { sgi, llamadas } = clienteDePrueba({ max_errores_por_minuto: 2 })
  for (let i = 0; i < 5; i++) await sgi.reportarError(new Error('e' + i))
  assert.equal(llamadas.length, 2)
})

test('convierte valores no Error en un error reportable', async () => {
  const { sgi, llamadas } = clienteDePrueba()
  await sgi.reportarError('texto plano', { origen: 'x' })
  assert.equal(llamadas[0].body.datos.error, 'Error')
  assert.equal(llamadas[0].body.mensaje, 'Error: texto plano')
})

test('un fetch que falla o excede el tiempo no lanza', async () => {
  const sgi = crear({
    url: 'http://sgi', api_key: 'k', logger: silencio,
    fetch: async () => { throw new Error('red caída') },
  })
  assert.equal(await sgi.busqueda('x', 1), false)
  assert.equal(await sgi.reportarError(new Error('y')), false)
})

test('middlewareErrores reporta 5xx, responde formato {stat,error} y no reporta 4xx', async () => {
  const { sgi, llamadas } = clienteDePrueba()
  const mw = sgi.middlewareErrores()
  const crearRes = () => {
    const r = { headersSent: false, code: null, body: null }
    r.status = (c) => { r.code = c; return { send: (b) => { r.body = b } } }
    return r
  }
  const req = { method: 'POST', route: { path: '/api/precios/:id' } }

  const res500 = crearRes()
  mw(new Error('fallo interno'), req, res500, () => {})
  assert.equal(res500.code, 500)
  assert.deepEqual(res500.body, { stat: false, error: 'error interno' })

  const res400 = crearRes()
  const err400 = Object.assign(new Error('JSON inválido'), { status: 400 })
  mw(err400, req, res400, () => {})
  assert.equal(res400.code, 400)
  assert.deepEqual(res400.body, { stat: false, error: 'JSON inválido' })

  await new Promise((r) => setImmediate(r))
  assert.equal(llamadas.length, 1)
  assert.equal(llamadas[0].body.datos.ruta, '/api/precios/:id')
  assert.equal(llamadas[0].body.datos.status, 500)
})

test('middlewareErrores pasa al siguiente si la respuesta ya empezó', () => {
  const { sgi } = clienteDePrueba()
  const mw = sgi.middlewareErrores()
  let recibido = null
  mw(new Error('x'), { method: 'GET' }, { headersSent: true, status() { throw new Error('no debería llamarse') } }, (e) => { recibido = e })
  assert.ok(recibido instanceof Error)
})

test('capturarConsoleError reporta los Error de console.error y restaura', async () => {
  const { sgi, llamadas } = clienteDePrueba()
  const spy = (...a) => { llamadasOriginal.push(a) }
  const llamadasOriginal = []
  console.error = spy
  const restaurar = sgi.capturarConsoleError()
  try {
    console.error('Error en transacción:', new Error('deadlock'))
    console.error('solo texto')
  } finally {
    restaurar()
  }
  assert.equal(console.error, spy)
  assert.equal(llamadasOriginal.length, 2)
  await new Promise((r) => setImmediate(r))
  assert.equal(llamadas.length, 1)
  assert.equal(llamadas[0].body.datos.origen, 'console.error')
  assert.equal(llamadas[0].body.mensaje, 'Error: deadlock')
})

test('lee la configuración y el fetch en cada envío, no al crear el cliente', async () => {
  const sgi = crear({ logger: silencio })
  const original = process.env.SGI_EVENTOS_URL
  const originalKey = process.env.SGI_EVENTOS_API_KEY
  const originalFetch = globalThis.fetch
  const llamadas = []
  try {
    delete process.env.SGI_EVENTOS_URL
    assert.equal(sgi.activo, false)
    process.env.SGI_EVENTOS_URL = 'http://sgi/late'
    process.env.SGI_EVENTOS_API_KEY = 'k2'
    assert.equal(sgi.activo, true)
    globalThis.fetch = async (url, opts) => { llamadas.push({ url, opts }); return { ok: true, status: 201 } }
    assert.equal(await sgi.busqueda('pan', 1), true)
    assert.equal(llamadas[0].url, 'http://sgi/late')
    assert.equal(llamadas[0].opts.headers['x-api-key'], 'k2')
  } finally {
    globalThis.fetch = originalFetch
    if (original === undefined) delete process.env.SGI_EVENTOS_URL; else process.env.SGI_EVENTOS_URL = original
    if (originalKey === undefined) delete process.env.SGI_EVENTOS_API_KEY; else process.env.SGI_EVENTOS_API_KEY = originalKey
  }
})
