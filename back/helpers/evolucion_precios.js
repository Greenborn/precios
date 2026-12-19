// Analisis de evolucion de precios (proxy de inflacion) ejecutado en segundo plano.
//
// Metodo: indice encadenado tipo Jevons sobre un panel producto-local.
// - Precio vigente de cada par (producto, local) a una fecha de cierre: promedio de sus
//   registros del ultimo dia con precio dentro de la ventana de antiguedad permitida
//   (40 dias para el cierre de M, 62 dias para el cierre de M-1, es decir, el inicio de M).
// - Variacion mensual: media geometrica de los cocientes p1/p0 de los pares presentes en
//   ambos cierres. Los cocientes fuera de [RATIO_MIN, RATIO_MAX] se DESCARTAN (no se acotan):
//   un error masivo de carga no debe convertirse en un +-100% pleno.
// - Exclusiones: empresas de prueba (EMPRESAS_EXCLUIDAS).
// - Validez de un mes: al menos MIN_PRODUCTOS pares producto-local con precio y al menos
//   DIAS_MIN dias con datos. Un mes invalido no se grafica y corta el encadenado.
// - Alerta: locales cuya media geometrica de cocientes del mes queda fuera de
//   [ALERTA_MIN, ALERTA_MAX] se reportan en el mensaje del job.
//
// No bloquea el servidor: cada mes son consultas agrupadas a la base y entre meses se
// cede el event loop. El progreso se persiste en evolucion_precios_job.
const RATIO_MIN = 0.5
const RATIO_MAX = 2
const ALERTA_MIN = 0.6
const ALERTA_MAX = 1.6
const ALERTA_MIN_PARES = 20
const ANTIGUEDAD_ACTUAL_DIAS = 40
const ANTIGUEDAD_ANTERIOR_DIAS = 62
// Empresas de prueba que no son precios reales de comercios
const EMPRESAS_EXCLUIDAS = [191, 236, 237]
// Un mes solo entra en la serie si tiene precios de al menos esta cantidad de productos
const MIN_PRODUCTOS = Number(process.env.EVOLUCION_MIN_PRODUCTOS) || 10000
// Y si tiene datos de al menos esta cantidad de dias distintos
// Por defecto no se excluyen meses parciales (el ultimo mes cerrado puede tener pocos dias
// cargados): se muestran con su valor y la cantidad de dias queda en el registro.
const DIAS_MIN = Number(process.env.EVOLUCION_DIAS_MIN) || 1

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

// Cobertura del mes: cantidad de registros y de dias distintos con datos
async function cobertura(periodo) {
  const [d, h] = limites(periodo)
  const fila = await global.knex('price')
    .select(global.knex.raw('COUNT(*) AS n'), global.knex.raw('COUNT(DISTINCT DATE(date_time)) AS dias'))
    .where('date_time', '>=', d)
    .where('date_time', '<', h)
    .where('price', '>', 0)
    .first()
  return { registros: Number(fila.n), dias: Number(fila.dias) }
}

// Precio vigente de cada par producto-local al cierre `cierre` (texto 'YYYY-MM-DD HH:MM:SS'):
// promedio de los registros de su ultimo dia con precio dentro de `dias` dias hacia atras.
// Se trae la ventana completa y se resuelve en memoria (mucho mas rapido que el GROUP BY
// + JOIN anidado sobre la tabla price). Clave: `${product_id}|${branch_id}`.
async function snapshot(cierre, dias) {
  const filas = await global.knex('price as p')
    .join('branch as b', 'b.id', 'p.branch_id')
    .select('p.product_id', 'p.branch_id', 'p.date_time', 'p.price')
    .where('p.price', '>', 0)
    .whereNotIn('b.enterprise_id', EMPRESAS_EXCLUIDAS)
    .whereRaw('p.date_time < ?', [cierre])
    .whereRaw('p.date_time >= DATE_SUB(?, INTERVAL ? DAY)', [cierre, dias])
  const ultimo = new Map() // clave -> { t, suma, n }
  for (const f of filas) {
    const k = `${f.product_id}|${f.branch_id}`
    const t = new Date(f.date_time).getTime()
    const cur = ultimo.get(k)
    if (!cur || t > cur.t) ultimo.set(k, { t, suma: Number(f.price), n: 1 })
    else if (t === cur.t) { cur.suma += Number(f.price); cur.n++ }
  }
  const mapa = new Map()
  for (const [k, v] of ultimo) mapa.set(k, v.suma / v.n)
  return mapa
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

    let prevValido = false
    let indice = 100
    let procesados = 0
    const alertas = new Set()
    for (const periodo of periodos) {
      const cancelar = await knex('evolucion_precios_job').where({ id: job_id }).first('cancelar')
      if (cancelar?.cancelar) {
        await actualizar(job_id, { estado: 'cancelado', mensaje: 'Cancelado por el usuario.', finalizado_en: new Date() })
        return
      }
      await actualizar(job_id, { periodo_actual: periodo })
      const [d, h] = limites(periodo)
      const cob = await cobertura(periodo)
      const actual = await snapshot(h, ANTIGUEDAD_ACTUAL_DIAS)
      const valido = actual.size >= MIN_PRODUCTOS && cob.dias >= DIAS_MIN
      if (!valido) {
        // Mes sin muestra o cobertura suficiente: no se grafica y se corta el encadenado
        // (el mes siguiente no se compara contra un mes anterior no consecutivo)
        prevValido = false
        if (cob.registros > 0) {
          await knex('evolucion_precios_punto').insert({
            job_id, periodo, productos_comparados: 0, productos_periodo: actual.size,
            variacion_pct: 0, indice, registros: cob.registros, valido: false,
          })
        }
        procesados++
        await actualizar(job_id, { periodos_procesados: procesados })
        await pausa()
        continue
      }
      let comparados = 0
      let variacion = 0
      if (prevValido) {
        // Cierre del mes anterior = inicio del mes actual
        const anterior = await snapshot(d, ANTIGUEDAD_ANTERIOR_DIAS)
        let suma_log = 0
        const porLocal = new Map()
        for (const [k, p1] of actual) {
          const p0 = anterior.get(k)
          if (!p0) continue
          const r = p1 / p0
          if (r < RATIO_MIN || r > RATIO_MAX) continue // se descarta, no se acota
          const l = Math.log(r)
          suma_log += l
          comparados++
          const branch = k.split('|')[1]
          const acc = porLocal.get(branch) || { s: 0, n: 0 }
          acc.s += l; acc.n++
          porLocal.set(branch, acc)
        }
        if (comparados > 0) {
          variacion = (Math.exp(suma_log / comparados) - 1) * 100
          indice = indice * (1 + variacion / 100)
        }
        for (const [branch, { s, n }] of porLocal) {
          if (n < ALERTA_MIN_PARES) continue
          const g = Math.exp(s / n)
          if (g < ALERTA_MIN || g > ALERTA_MAX) alertas.add(`local ${branch} (${periodo}, x${g.toFixed(2)})`)
        }
      }
      await knex('evolucion_precios_punto').insert({
        job_id, periodo, productos_comparados: comparados, productos_periodo: actual.size,
        variacion_pct: variacion, variacion_intermensual_pct: variacion, indice, registros: cob.registros, valido: true,
      })
      prevValido = true
      procesados++
      await actualizar(job_id, { periodos_procesados: procesados })
      await pausa()
    }
    const detalle = alertas.size ? ` Alertas de locales: ${[...alertas].join('; ')}` : ''
    await actualizar(job_id, { estado: 'finalizado', mensaje: `Análisis completado.${detalle}`.slice(0, 500), periodo_actual: null, finalizado_en: new Date() })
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
