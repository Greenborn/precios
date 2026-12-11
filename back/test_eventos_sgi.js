// Eventos hacia SGI: payload, cabecera de la key, sin envío si falta config y sin lanzar ante fallas
const assert = require('assert')
const eventos = require('./helpers/eventos_sgi')

async function main() {
  const llamadas = []
  let modo = 'ok'
  global.fetch = async (url, opts) => {
    llamadas.push({ url, opts })
    if (modo === 'falla') throw new Error('sin red')
    return { ok: modo !== 'http500', status: modo === 'http500' ? 500 : 201 }
  }
  console.warn = () => {}

  // Sin configuración: no envía nada
  delete process.env.SGI_EVENTOS_URL
  delete process.env.SGI_EVENTOS_API_KEY
  await eventos.busqueda('leche', 3)
  assert.strictEqual(llamadas.length, 0)

  process.env.SGI_EVENTOS_URL = 'http://sgi.test/eventos'
  process.env.SGI_EVENTOS_API_KEY = 'clave'

  await eventos.busqueda('leche', 3)
  let { url, opts } = llamadas.pop()
  let cuerpo = JSON.parse(opts.body)
  assert.strictEqual(url, 'http://sgi.test/eventos')
  assert.strictEqual(opts.method, 'POST')
  assert.strictEqual(opts.headers['x-api-key'], 'clave')
  assert.strictEqual(cuerpo.app, 'backend')
  assert.strictEqual(cuerpo.tipo, 'busqueda')
  assert.deepStrictEqual(cuerpo.datos, { termino: 'leche', total: 3 })
  assert.ok(!isNaN(new Date(cuerpo.ocurrido_en).getTime()))

  await eventos.inicioSesionGoogle(true)
  cuerpo = JSON.parse(llamadas.pop().opts.body)
  assert.strictEqual(cuerpo.tipo, 'inicio_sesion_google')
  assert.deepStrictEqual(cuerpo.datos, { es_nuevo: true })

  await eventos.precioComunitarioCargado('Coto', 2, 1)
  cuerpo = JSON.parse(llamadas.pop().opts.body)
  assert.strictEqual(cuerpo.tipo, 'precio_comunitario_cargado')
  assert.deepStrictEqual(cuerpo.datos, { comercio: 'Coto', cargados: 2, con_error: 1 })

  // El mensaje respeta el máximo de SGI (1000)
  await eventos.busqueda('x'.repeat(5000), 0)
  assert.ok(JSON.parse(llamadas.pop().opts.body).mensaje.length <= 1000)

  // Fallas de red o HTTP no lanzan
  modo = 'falla'
  await eventos.busqueda('leche', 1)
  modo = 'http500'
  await eventos.busqueda('leche', 1)

  console.log('OK test_eventos_sgi')
}
main().catch((e) => { console.error(e); process.exit(1) })
