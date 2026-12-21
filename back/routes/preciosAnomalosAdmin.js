// Precios anómalos (panel admin). Ver helpers/precios_anomalos.js para el criterio.
// Solo detecta y registra: no modifica ni borra precios.
const express = require('express')
const router = express.Router()
module.exports = router
const detector = require('../helpers/precios_anomalos')

const ok = (res, data) => res.status(200).send({ stat: true, data })
const err = (res, text) => res.status(200).send({ stat: false, text })

const FIELDS_DEF = [
  { field: 'id',                headerName: 'ID',                hide: true },
  { field: 'product_name',      headerName: 'Producto',          sortable: true },
  { field: 'empresa_name',      headerName: 'Comercio',          sortable: true },
  { field: 'branch_id',         headerName: 'Local (ID)',        sortable: true },
  { field: 'price',             headerName: 'Precio anómalo',    sortable: true },
  { field: 'date_time',         headerName: 'Fecha anómalo',     sortable: true },
  { field: 'price_id',          headerName: 'ID registro anómalo', sortable: true },
  { field: 'url',               headerName: 'URL anómalo' },
  { field: 'precio_anterior',   headerName: 'Precio anterior',   sortable: true },
  { field: 'precio_anterior_fecha', headerName: 'Fecha anterior', sortable: true },
  { field: 'price_id_anterior', headerName: 'ID registro anterior' },
  { field: 'url_anterior',      headerName: 'URL anterior' },
  { field: 'ratio',             headerName: 'Veces',             sortable: true },
  { field: 'detectado_en',      headerName: 'Detectado',         sortable: true },
]

const COLUMNAS_ORDEN = {
  price_id: 'precios_anomalos.price_id',
  product_name: 'products.name',
  empresa_name: 'enterprice.name',
  branch_id: 'precios_anomalos.branch_id',
  date_time: 'precios_anomalos.date_time',
  precio_anterior: 'precios_anomalos.precio_anterior',
  price: 'precios_anomalos.price',
  ratio: 'precios_anomalos.ratio',
  detectado_en: 'precios_anomalos.detectado_en',
}

function armar_query() {
  return global.knex('precios_anomalos')
    .select(
      'precios_anomalos.id as id',
      'precios_anomalos.price_id',
      'precios_anomalos.product_id',
      'products.name as product_name',
      'enterprice.name as empresa_name',
      'precios_anomalos.branch_id',
      'precios_anomalos.user_id',
      'precios_anomalos.price',
      'precios_anomalos.precio_anterior',
      'precios_anomalos.precio_anterior_fecha',
      'precios_anomalos.date_time',
      'precios_anomalos.price_id_anterior',
      'precios_anomalos.url',
      'precios_anomalos.url_anterior',
      'precios_anomalos.ratio',
      'precios_anomalos.detectado_en'
    )
    .leftJoin('products', 'products.id', 'precios_anomalos.product_id')
    .leftJoin('branch', 'branch.id', 'precios_anomalos.branch_id')
    .leftJoin('enterprice', 'enterprice.id', 'branch.enterprise_id')
}

// GET /get_all - listado paginado (contrato TableEditor)
router.get('/get_all', async (req, res) => {
  const page = parseInt(req.query.page) || 1
  const pageSize = Math.min(parseInt(req.query.pageSize) || 25, 200)
  const search = String(req.query.search || '').trim()
  const sortField = req.query.sortField || 'detectado_en'
  const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc'

  function aplicar_busqueda(q) {
    if (!search) return q
    const like = `%${search}%`
    return q.where(function () {
      this.where('products.name', 'like', like)
        .orWhere('enterprice.name', 'like', like)
        .orWhere('precios_anomalos.price_id', 'like', like)
    })
  }

  try {
    const conteo = global.knex('precios_anomalos')
      .leftJoin('products', 'products.id', 'precios_anomalos.product_id')
      .leftJoin('branch', 'branch.id', 'precios_anomalos.branch_id')
      .leftJoin('enterprice', 'enterprice.id', 'branch.enterprise_id')
      .count({ c: 'precios_anomalos.id' })
    const [{ c: total }] = await aplicar_busqueda(conteo)
    const orden = COLUMNAS_ORDEN[sortField] || COLUMNAS_ORDEN.detectado_en
    const rows = await aplicar_busqueda(armar_query())
      .orderBy(orden, sortOrder)
      .orderBy('precios_anomalos.id', 'desc')
      .offset((page - 1) * pageSize)
      .limit(pageSize)
    ok(res, { rows, fields_def: FIELDS_DEF, total, page, pageSize })
  } catch (e) { err(res, e.message) }
})

// GET /estado - progreso del job actual (o del último) y criterio vigente
router.get('/estado', (req, res) => {
  ok(res, { umbral: detector.UMBRAL, job: detector.estado() })
})

// POST /detectar - lanza la detección en segundo plano
router.post('/detectar', (req, res) => {
  try {
    const r = detector.iniciar(req.user?.id)
    if (r.error) return err(res, r.error)
    ok(res, { job_id: r.job_id })
  } catch (e) { err(res, e.message) }
})

// POST /cancelar - corta la detección en curso (las anomalías ya grabadas se conservan)
router.post('/cancelar', (req, res) => {
  try { ok(res, detector.cancelar()) } catch (e) { err(res, e.message) }
})
