// Vista "Productos Cat Nominal": relaciona alias de productos con alias de categorias
// mediante products.alias_categoria_nomenclador.
//   GET  /alias_productos?search=&page=&limit=          alias de productos (paginado) con sus alias de categoria actuales
//   GET  /alias_categorias?search=&limit=               alias de categorias distintos
//   GET  /alias_productos_de_categoria?alias_categoria= alias de productos relacionados a ese alias de categoria
//   POST /relacionar { alias_producto, alias_categoria } asigna alias_categoria a todos los productos del alias
// Permisos en middleware/Admin.js (productos_cat_nominal.ver / .editar).
const express = require('express')
const { tokenizar } = require('../controllers/busqueda_productos')
const router = express.Router()
module.exports = router

function responder_ok(res, data) {
  return res.status(200).send({ stat: true, data })
}

function responder_err(res, text) {
  return res.status(200).send({ stat: false, text })
}

// Mismo criterio que alias_productos.js: los alias que solo difieren en espacios cuentan como uno
const ALIAS_NORMALIZADO = "TRIM(REGEXP_REPLACE(alias_productos.alias, '[[:space:]]+', ' '))"

function limpiar(texto) {
  return String(texto ?? '').replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 255)
}

function filtrar_por_palabras(q, search, columna) {
  const palabras = tokenizar(search, false)
  for (const p of palabras) {
    q.whereRaw(`${columna} LIKE ?`, [`%${p.replace(/[%_]/g, '\\$&')}%`])
  }
  return palabras.length
}

// GET /alias_productos - alias de productos con cantidad de productos y alias de categoria asignados
router.get('/alias_productos', async function (req, res) {
  try {
    const search = String(req.query.search || '').trim()
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200)
    const page = Math.max(parseInt(req.query.page) || 1, 1)

    const base = () => {
      const q = global.knex('alias_productos')
        .leftJoin('products', 'products.id', 'alias_productos.product_id')
      if (search) filtrar_por_palabras(q, search, ALIAS_NORMALIZADO)
      return q
    }

    const grupos = base().select(global.knex.raw(`${ALIAS_NORMALIZADO} as nombre`)).groupByRaw(ALIAS_NORMALIZADO)
    const r = await global.knex.count('* as total').from(grupos.as('g')).first()
    const total = Number(r?.total || 0)

    const filas = await base()
      .select(global.knex.raw(`${ALIAS_NORMALIZADO} as nombre`))
      .countDistinct({ cantidad: 'alias_productos.product_id' })
      .select(global.knex.raw("GROUP_CONCAT(DISTINCT products.alias_categoria_nomenclador SEPARATOR '||') as categorias"))
      .groupByRaw(ALIAS_NORMALIZADO)
      .orderBy('nombre')
      .limit(limit)
      .offset((page - 1) * limit)

    const rows = filas.map(f => ({
      alias: f.nombre,
      cantidad: Number(f.cantidad),
      categorias: f.categorias ? f.categorias.split('||').filter(Boolean) : [],
    }))
    responder_ok(res, { rows, total, page, limit })
  } catch (error) {
    console.log('[productos_cat_nominal] Error en alias_productos:', error)
    responder_err(res, 'Error al listar alias de productos')
  }
})

// GET /alias_categorias - alias de categorias distintos
router.get('/alias_categorias', async function (req, res) {
  try {
    const search = String(req.query.search || '').trim()
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 200, 1), 500)
    const q = global.knex('category_alias').select('alias').groupBy('alias').orderBy('alias').limit(limit)
    if (search) filtrar_por_palabras(q, search, 'category_alias.alias')
    const rows = await q
    responder_ok(res, { rows: rows.map(r => ({ alias: r.alias })) })
  } catch (error) {
    console.log('[productos_cat_nominal] Error en alias_categorias:', error)
    responder_err(res, 'Error al listar alias de categorias')
  }
})

// GET /alias_productos_de_categoria?alias_categoria= - alias de productos ya relacionados a esa categoria
router.get('/alias_productos_de_categoria', async function (req, res) {
  try {
    const alias_categoria = limpiar(req.query.alias_categoria)
    if (!alias_categoria) return responder_ok(res, { rows: [] })
    const rows = await global.knex('products')
      .join('alias_productos', 'alias_productos.product_id', 'products.id')
      .select(global.knex.raw(`${ALIAS_NORMALIZADO} as alias`))
      .countDistinct({ cantidad: 'products.id' })
      .where('products.alias_categoria_nomenclador', alias_categoria)
      .groupByRaw(ALIAS_NORMALIZADO)
      .orderBy('alias')
    responder_ok(res, { rows: rows.map(r => ({ alias: r.alias, cantidad: Number(r.cantidad) })) })
  } catch (error) {
    console.log('[productos_cat_nominal] Error en alias_productos_de_categoria:', error)
    responder_err(res, 'Error al listar productos relacionados')
  }
})

// POST /relacionar { alias_producto, alias_categoria }
router.post('/relacionar', async function (req, res) {
  try {
    const alias_producto = limpiar(req.body?.alias_producto)
    const alias_categoria = limpiar(req.body?.alias_categoria)
    if (!alias_producto || !alias_categoria) return responder_err(res, 'Seleccioná un alias de producto y un alias de categoría')

    const existe_cat = await global.knex('category_alias').where({ alias: alias_categoria }).first('id')
    if (!existe_cat) return responder_err(res, 'El alias de categoría no existe')

    const ids = await global.knex('alias_productos')
      .whereRaw(`${ALIAS_NORMALIZADO} = ?`, [alias_producto])
      .distinct('product_id')
      .pluck('product_id')
    if (ids.length === 0) return responder_err(res, 'El alias de producto no tiene productos')

    const actualizados = await global.knex('products')
      .whereIn('id', ids.map(String))
      .update({ alias_categoria_nomenclador: alias_categoria })
    responder_ok(res, { actualizados })
  } catch (error) {
    console.log('[productos_cat_nominal] Error en relacionar:', error)
    responder_err(res, 'Error al relacionar los alias')
  }
})
