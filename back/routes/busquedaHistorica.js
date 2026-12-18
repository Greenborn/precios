// Busqueda historica (panel admin): productos cuyo nombre o descripcion coinciden con un termino, con el precio
// vigente a una fecha de corte. Precio vigente = ultimo registro de `price` por (producto, local)
// con date_time <= fin del dia elegido. Ver routes/estadisticasEvolucion.js para el patron de respuesta.
const express = require('express')
const router = express.Router()
module.exports = router

const ok = (res, data) => res.status(200).send({ stat: true, data })
const err = (res, text) => res.status(200).send({ stat: false, text })

const TOPE = 200
const MIN_CARACTERES = 2

// GET /buscar?q=&fecha=YYYY-MM-DD
router.get('/buscar', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim()
    const fecha = String(req.query.fecha || '').trim()

    if (q.length < MIN_CARACTERES) return err(res, `El término de búsqueda debe tener al menos ${MIN_CARACTERES} caracteres`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(new Date(fecha + 'T00:00:00Z').getTime())) {
      return err(res, 'La fecha de corte no es válida (formato AAAA-MM-DD)')
    }
    const fin_dia = `${fecha} 23:59:59`
    const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`

    // Ultima fecha de registro por (producto, local) hasta la fecha de corte
    const ultimos = global.knex('price')
      .select('product_id', 'branch_id')
      .max({ max_dt: 'date_time' })
      .where('date_time', '<=', fin_dia)
      .groupBy('product_id', 'branch_id')

    const filas = await global.knex('price as p')
      .join(ultimos.as('u'), function () {
        this.on('u.product_id', '=', 'p.product_id')
          .andOn('u.branch_id', '=', 'p.branch_id')
          .andOn('u.max_dt', '=', 'p.date_time')
      })
      .join('products as pr', 'pr.id', 'p.product_id')
      .leftJoin('branch as b', 'b.id', 'p.branch_id')
      .where(function () {
        this.where('pr.name', 'like', like).orWhere('pr.description', 'like', like)
      })
      .select(
        'pr.id as product_id',
        'pr.name as producto',
        'p.branch_id',
        'b.branch_name as local',
        'b.city as ciudad',
        'p.price as precio',
        'p.date_time as fecha_registro'
      )
      .orderBy('pr.name')
      .orderBy('b.branch_name')
      .limit(TOPE + 1)

    const truncado = filas.length > TOPE
    ok(res, {
      q,
      fecha,
      total: Math.min(filas.length, TOPE),
      truncado,
      tope: TOPE,
      rows: filas.slice(0, TOPE),
    })
  } catch (e) { err(res, e.message) }
})
