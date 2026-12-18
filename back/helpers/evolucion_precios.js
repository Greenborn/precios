// Analisis de evolucion de precios (proxy de inflacion) ejecutado en segundo plano.
//
// Metodo: indice encadenado tipo Jevons. Para cada mes se calcula el precio promedio
// por producto (todos los locales) y, para los productos presentes en dos meses
// consecutivos, el cociente de precios. La variacion mensual es la media geometrica de
// esos cocientes (solo productos con precio en AMBOS meses: si un producto no se
// actualizo en un mes, queda fuera de ese mes y del siguiente; acotados para neutralizar errores de carga) y el indice es el
// producto acumulado con base 100 en el primer mes con datos.
//
// Variacion intermensual (variacion_intermensual_pct): es la MISMA estadistica que la
// variacion mensual del indice (media geometrica de los cocientes p1/p0 acotados), para que
// la barra y el indice siempre coincidan en signo y valor. Es 0 si no hay mes anterior comparable.
//
// No bloquea el servidor: cada mes es una consulta agrupada a la base y entre meses se
// cede el event loop. El progreso se persiste en evolucion_precios_job.
const RATIO_MIN = 0.5
const RATIO_MAX = 2
// Un mes solo entra en la serie si tiene precios de al menos esta cantidad de productos
const MIN_PRODUCTOS = Number(process.env.EVOLUCION_MIN_PRODUCTOS) || 10000

let corriendo = null // id del job en ejecucion (uno a la vez)

const pausa = () => new Promise((r) => setImmediate(r))

function mes_siguiente(periodo) {
  const [a, m] = periodo.split('-').map(Number)
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

function limites(periodo) {
  return [`${periodo}-01 00:00:00`, `${mes_siguiente(periodo)}-01 00:00:00`]
}

// Ultimo mes completo: el mes en curso aun no termino y su promedio seria parcial, asi que
// la serie llega hasta el mes anterior al actual (su variacion usa solo meses cerrados).
function ultimo_periodo_completo(hoy = new Date()) {
  const d = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function lista_periodos(desde, hasta) {
  const out = []
  for (let p = desde; p <= hasta; p = mes_siguiente(p)) out.push(p)
  return out
}

// Precio de cada producto en un periodo M = promedio de sus registros con fecha en
// [1 de M, 1 de M+1). La barra/variacion de M compara el promedio de M-1 con el de M,
// es decir, el intervalo "del 1 de (M-1) al 1 de M".
async function promedios_mes(periodo) {
  const [d, h] = limites(periodo)
  const filas = await global.knex('price')
    .select('product_id')
    .avg({ p: 'price' })
    .count({ n: '*' })
    .where('date_time', '>=', d)
    .where('date_time', '<', h)
    .where('price', '>', 0)
    .groupBy('product_id')
  const mapa = new Map()
  let registros = 0
  for (const f of filas) { mapa.set(f.product_id, Number(f.p)); registros += Number(f.n) }
  return { mapa, registros }
}

async function actualizar(job_id, cambios) {
  await global.knex('evolucion_precios_job').where({ id: job_id }).update(cambios)
}

async function ejecutar(job_id) {
  const knex = global.knex
  try {
    await actualizar(job_id, { estado: 'ejecutando', iniciado_en: new Date(), mensaje: 'Buscando rango de fechas…' })
    const rango = await knex('price').where('price', '>', 0).min({ d: 'date_time' }).max({ h: 'date_time' }).first()
    if (!rango || !rango.d) {
      await actualizar(job_id, { estado: 'error', mensaje: 'No hay precios cargados.', finalizado_en: new Date() })
      return
    }
    const fmt = (x) => { const d = new Date(x); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
    const hasta = ultimo_periodo_completo()
    if (fmt(rango.d) > hasta) {
      await actualizar(job_id, { estado: 'error', mensaje: 'Todavía no hay meses completos con precios.', finalizado_en: new Date() })
      return
    }
    const periodos = lista_periodos(fmt(rango.d), hasta)
    await actualizar(job_id, { total_periodos: periodos.length, mensaje: 'Procesando…' })

    let anterior = null
    let indice = 100
    let procesados = 0
    for (const periodo of periodos) {
      const cancelar = await knex('evolucion_precios_job').where({ id: job_id }).first('cancelar')
      if (cancelar?.cancelar) {
        await actualizar(job_id, { estado: 'cancelado', mensaje: 'Cancelado por el usuario.', finalizado_en: new Date() })
        return
      }
      await actualizar(job_id, { periodo_actual: periodo })
      const { mapa: actual, registros } = await promedios_mes(periodo)
      let comparados = 0
      let variacion = 0
      let intermensual = 0
      if (actual.size < MIN_PRODUCTOS) {
        // Mes sin muestra suficiente: no se grafica y se corta el encadenado (el mes
        // siguiente no se compara contra un mes anterior no consecutivo)
        anterior = null
        if (registros > 0) {
          await knex('evolucion_precios_punto').insert({
            job_id, periodo, productos_comparados: 0, productos_periodo: actual.size,
            variacion_pct: 0, indice, registros, valido: false,
          })
        }
        procesados++
        await actualizar(job_id, { periodos_procesados: procesados })
        await pausa()
        continue
      }
      if (anterior) {
        let suma_log = 0
        for (const [id, p1] of actual) {
          const p0 = anterior.get(id)
          if (!p0) continue
          const r = Math.min(RATIO_MAX, Math.max(RATIO_MIN, p1 / p0))
          suma_log += Math.log(r)
          comparados++
        }
        if (comparados > 0) {
          variacion = (Math.exp(suma_log / comparados) - 1) * 100
          indice = indice * (1 + variacion / 100)
          intermensual = variacion
        }
      }
      {
        await knex('evolucion_precios_punto').insert({
          job_id, periodo, productos_comparados: comparados, productos_periodo: actual.size,
          variacion_pct: variacion, variacion_intermensual_pct: intermensual, indice, registros, valido: true,
        })
        anterior = actual
      }
      procesados++
      await actualizar(job_id, { periodos_procesados: procesados })
      await pausa()
    }
    await actualizar(job_id, { estado: 'finalizado', mensaje: 'Análisis completado.', periodo_actual: null, finalizado_en: new Date() })
  } catch (err) {
    console.error('[evolucion_precios] error', err)
    await actualizar(job_id, { estado: 'error', mensaje: String(err.message || err).slice(0, 500), finalizado_en: new Date() }).catch(() => {})
  } finally {
    corriendo = null
  }
}

// Crea el job y lo lanza sin esperar. Devuelve {job_id} o {error} si ya hay uno corriendo.
async function iniciar(usuario_id) {
  if (corriendo) return { error: 'Ya hay un análisis en ejecución.', job_id: corriendo }
  const [job_id] = await global.knex('evolucion_precios_job').insert({ estado: 'pendiente', usuario_id: usuario_id || null })
  corriendo = job_id
  setImmediate(() => ejecutar(job_id))
  return { job_id }
}

// Tras un reinicio del servidor los jobs que quedaron "ejecutando" ya no avanzan.
async function marcar_interrumpidos() {
  await global.knex('evolucion_precios_job')
    .whereIn('estado', ['pendiente', 'ejecutando'])
    .update({ estado: 'error', mensaje: 'Interrumpido por reinicio del servidor.', finalizado_en: new Date() })
}

module.exports = { iniciar, marcar_interrumpidos, ultimo_periodo_completo, _lista_periodos: lista_periodos }
