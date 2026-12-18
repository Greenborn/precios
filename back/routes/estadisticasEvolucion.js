// Estadisticas > Evolucion de precios (panel admin). Ver helpers/evolucion_precios.js
const express = require('express')
const router = express.Router()
module.exports = router
const evolucion = require('../helpers/evolucion_precios')
const diaria = require('../helpers/evolucion_diaria')

const ok = (res, data) => res.status(200).send({ stat: true, data })
const err = (res, text) => res.status(200).send({ stat: false, text })

// POST /iniciar - lanza el analisis en segundo plano
router.post('/iniciar', async (req, res) => {
  try {
    const r = await evolucion.iniciar(req.user?.id)
    if (r.error) return err(res, r.error)
    ok(res, { job_id: r.job_id })
  } catch (e) { err(res, e.message) }
})

// GET /estado?job_id= - progreso (por defecto del ultimo job)
router.get('/estado', async (req, res) => {
  try {
    const q = global.knex('evolucion_precios_job')
    const job = req.query.job_id ? await q.where({ id: req.query.job_id }).first() : await q.orderBy('id', 'desc').first()
    ok(res, job || null)
  } catch (e) { err(res, e.message) }
})

// GET /resultado?job_id= - serie mensual (por defecto del ultimo job finalizado)
router.get('/resultado', async (req, res) => {
  try {
    let id = req.query.job_id
    if (!id) {
      const j = await global.knex('evolucion_precios_job').where({ estado: 'finalizado' }).orderBy('id', 'desc').first('id')
      id = j?.id
    }
    if (!id) return ok(res, { job_id: null, puntos: [] })
    // Nunca se muestra el mes en curso (incompleto), aunque el job sea anterior a su cierre
    const puntos = await global.knex('evolucion_precios_punto')
      .where({ job_id: id })
      .where('periodo', '<=', evolucion.ultimo_periodo_completo())
      .orderBy('periodo')
    ok(res, { job_id: Number(id), puntos })
  } catch (e) { err(res, e.message) }
})

// GET /diaria?periodo=YYYY-MM - evolucion diaria de precios dentro del mes (calculo bajo demanda)
router.get('/diaria', async (req, res) => {
  try {
    const periodo = String(req.query.periodo || '')
    if (!diaria.PERIODO_RE.test(periodo)) return err(res, 'Periodo inválido (formato YYYY-MM).')
    ok(res, await diaria.calcular(periodo))
  } catch (e) { err(res, e.message) }
})

// POST /cancelar
router.post('/cancelar', async (req, res) => {
  try {
    await global.knex('evolucion_precios_job').whereIn('estado', ['pendiente', 'ejecutando']).update({ cancelar: true })
    ok(res, true)
  } catch (e) { err(res, e.message) }
})
