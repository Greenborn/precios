// Detección de precios anómalos sobre `price` (panel admin > Precios anómalos).
//
// Criterio: un registro es anómalo si su precio es >= UMBRAL veces el último precio válido
// registrado para el mismo producto (product_id) en el mismo local (branch_id) en una fecha
// anterior. Precio nulo o <= 0 no se evalúa y no se usa como referencia. La referencia es el
// registro inmediatamente anterior, tenga o no que marcarse, así un precio erróneo solo hace
// caer al registro siguiente y no arrastra la comparación.
//
// Recorrido: una sola pasada en streaming ordenada por (product_id, branch_id, date_time, id).
// Con ese orden los registros de cada par quedan contiguos y en orden cronológico, así que
// solo hace falta guardar el registro anterior del par en curso (memoria constante).
// Las anomalías se graban en `precios_anomalos` en lotes, con un INSERT por lote, todo secuencial.
// Cada detección REGENERA la tabla: al empezar se vacía `precios_anomalos` y se graban solo las
// anomalías de esta corrida. Nada se borra de `price` en la detección; el borrado es una acción
// aparte (ver routes/preciosAnomalosAdmin.js, POST /eliminar).
//
// Estado del job en memoria (un job a la vez). Tras un reinicio se pierde el progreso; la tabla
// queda con lo grabado hasta ese momento y se regenera en la próxima detección.

const UMBRAL = 10
const LOTE_INSERT = 500

let job = null // { estado, total, procesadas, encontradas, mensaje, cancelar, iniciado_en, finalizado_en, usuario_id }

const redondear2 = (n) => Math.round(n * 100) / 100

function snapshot() {
  if (!job) return null
  const { cancelar, ...resto } = job
  return resto
}

async function grabar_lote(lote) {
  if (!lote.length) return
  // onConflict: si la detección se repite, las anomalías ya registradas no se duplican
  await global.knex('precios_anomalos').insert(lote).onConflict('price_id').ignore()
}

async function ejecutar(actual) {
  const knex = global.knex
  try {
    // Regeneración: la tabla de anomalías refleja solo esta corrida
    await knex('precios_anomalos').del()

    const [{ n }] = await knex('price').where('price', '>', 0).count({ n: '*' })
    actual.total = Number(n)
    actual.mensaje = 'Recorriendo precios…'

    const stream = knex('price')
      .select('id', 'product_id', 'branch_id', 'user_id', 'price', 'date_time', 'url')
      .where('price', '>', 0)
      .orderBy([
        { column: 'product_id', order: 'asc' },
        { column: 'branch_id', order: 'asc' },
        { column: 'date_time', order: 'asc' },
        { column: 'id', order: 'asc' },
      ])
      .stream()

    let previo = null // { id, product_id, branch_id, price, date_time, url } del registro anterior del par en curso
    let lote = []

    for await (const fila of stream) {
      if (job.cancelar) {
        stream.destroy()
        break
      }

      const precio = Number(fila.price)
      const mismo_par = previo && previo.product_id === fila.product_id && previo.branch_id === fila.branch_id

      if (mismo_par && precio >= UMBRAL * previo.price) {
        job.encontradas++
        lote.push({
          price_id: String(fila.id),
          price_id_anterior: String(previo.id),
          url: fila.url ?? null,
          url_anterior: previo.url ?? null,
          product_id: String(fila.product_id),
          branch_id: fila.branch_id,
          user_id: fila.user_id ?? null,
          price: precio,
          precio_anterior: previo.price,
          precio_anterior_fecha: previo.date_time,
          date_time: fila.date_time,
          ratio: redondear2(precio / previo.price),
        })
        if (lote.length >= LOTE_INSERT) {
          await grabar_lote(lote)
          lote = []
        }
      }

      previo = { id: fila.id, product_id: fila.product_id, branch_id: fila.branch_id, price: precio, date_time: fila.date_time, url: fila.url }
      job.procesadas++
    }

    await grabar_lote(lote)

    if (job.cancelar) {
      job.estado = 'cancelado'
      job.mensaje = `Cancelado por el usuario. Se registraron ${job.encontradas} anomalías.`
    } else {
      job.estado = 'finalizado'
      job.mensaje = `Detección completada. Anomalías encontradas: ${job.encontradas}.`
    }
  } catch (err) {
    console.error('[precios_anomalos] error', err)
    job.estado = 'error'
    job.mensaje = String(err.message || err).slice(0, 500)
  } finally {
    job.finalizado_en = new Date()
  }
}

// Lanza la detección en segundo plano. Devuelve {job_id} o {error} si ya hay una en curso.
function iniciar(usuario_id) {
  if (job && job.estado === 'ejecutando') return { error: 'Ya hay una detección en ejecución.' }
  job = {
    id: (job?.id || 0) + 1,
    estado: 'ejecutando',
    total: 0,
    procesadas: 0,
    encontradas: 0,
    mensaje: 'Iniciando…',
    cancelar: false,
    iniciado_en: new Date(),
    finalizado_en: null,
    usuario_id: usuario_id || null,
  }
  const actual = job
  setImmediate(() => ejecutar(actual))
  return { job_id: actual.id }
}

function cancelar() {
  if (job && job.estado === 'ejecutando') job.cancelar = true
  return !!(job && job.estado === 'ejecutando')
}

// Estado del job actual (o último). Se expone sin campos internos.
function estado() {
  return snapshot()
}

module.exports = { UMBRAL, iniciar, cancelar, estado }
