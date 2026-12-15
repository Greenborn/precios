// ABM de alias_productos (alias -> producto). Listado server-side con contrato
// TableEditor, alta/edicion/borrado y busqueda de productos para el selector.
// La tabla no tiene id: unicidad por el par (alias, product_id); un mismo
// alias puede apuntar a varios productos. El identificador de fila es el id
// compuesto "alias||product_id". Los diccionarios en memoria y el buscador se
// regeneran solo con /agrupados/actualizar_nombres_internos.
const express = require('express')
const { tokenizar } = require('../controllers/busqueda_productos')
var router = express.Router()
module.exports = router

function responder_ok(res, data) {
  return res.status(200).send({ stat: true, data })
}

function responder_err(res, text) {
  return res.status(200).send({ stat: false, text })
}

const FIELDS_DEF_ALIAS_PRODUCTOS = [
  { field: 'id',           headerName: 'Alias',      sortable: true },
  { field: 'product_id',   headerName: 'ID Producto' },
  { field: 'product_name', headerName: 'Producto',   sortable: true },
]

// Sanitizacion liviana: sin saltos de linea, sin espacios dobles, longitud maxima
function limpiar_alias(texto) {
  return String(texto ?? '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1024)
}

const SEPARADOR_ID = '||'

function armar_id_compuesto(alias, product_id) {
  return `${alias}${SEPARADOR_ID}${product_id}`
}

function separar_id_compuesto(id_compuesto) {
  const partes = String(id_compuesto ?? '').split(SEPARADOR_ID)
  if (partes.length < 2) return null
  const product_id = partes.pop()
  const alias = partes.join(SEPARADOR_ID)
  if (!alias || !product_id) return null
  return { alias, product_id }
}

function armar_query() {
  return global.knex('alias_productos')
    .select(
      'alias_productos.alias as alias',
      'alias_productos.product_id as product_id',
      'products.name as product_name'
    )
    .leftJoin('products', 'products.id', 'alias_productos.product_id')
}

// GET /get_all - listado paginado (contrato TableEditor)
router.get('/get_all', async function (req, res) {
  const page = parseInt(req.query.page) || 1
  const pageSize = parseInt(req.query.pageSize) || 25
  const search = req.query.search || ''
  const sortField = req.query.sortField || 'id'
  const sortOrder = req.query.sortOrder || 'asc'

  // Filtros por columna: { campo: "valor" } (JSON string desde la libreria)
  let filters = {}
  try { filters = req.query.filters ? JSON.parse(req.query.filters) : {} } catch (e) { filters = {} }

  // Whitelist campo -> [columna real, modo]
  const FILTER_COLUMNS = {
    id: ['alias_productos.alias', 'like'],
    alias: ['alias_productos.alias', 'like'],
    product_id: ['alias_productos.product_id', 'eq'],
    product_name: ['products.name', 'like'],
  }

  function aplicar_filtros(q) {
    for (const [field, value] of Object.entries(filters)) {
      const def = FILTER_COLUMNS[field]
      if (!def || value === undefined || value === null || value === '') continue
      q.where(def[0], def[1] === 'eq' ? '=' : 'like', def[1] === 'eq' ? value : `%${value}%`)
    }
    if (search) {
      const like = `%${search}%`
      q.where(function () {
        this.where('alias_productos.alias', 'like', like)
          .orWhere('products.name', 'like', like)
      })
    }
    return q
  }

  const query = aplicar_filtros(armar_query())
  const countQuery = aplicar_filtros(armar_query()).clearSelect().clearOrder()

  const SORT_COLUMNS = {
    id: 'alias_productos.alias',
    alias: 'alias_productos.alias',
    product_name: 'products.name',
  }
  const orderColumn = SORT_COLUMNS[sortField] || SORT_COLUMNS.id

  try {
    const total = parseInt((await countQuery.count('* as c'))[0].c)
    const offset = (page - 1) * pageSize
    const rows = (await query
      .orderBy(orderColumn, sortOrder === 'desc' ? 'desc' : 'asc')
      .offset(offset)
      .limit(pageSize))
      .map(r => ({ ...r, id: armar_id_compuesto(r.alias, r.product_id) }))

    responder_ok(res, { rows, fields_def: FIELDS_DEF_ALIAS_PRODUCTOS, total, page, pageSize })
  } catch (error) {
    console.log('[alias_productos] Error en get_all:', error)
    responder_err(res, 'Error al listar alias de productos')
  }
})

// GET /productos - productos (id + name) para el selector del formulario
router.get('/productos', async function (req, res) {
  const search = String(req.query.search || '').trim()
  const limit = Math.min(parseInt(req.query.limit) || 1000, 5000)

  try {
    let query = global.knex('products').select('id', 'name')
    if (search) query = query.where('name', 'like', `%${search}%`)
    const rows = await query.orderBy('name', 'asc').limit(limit)
    responder_ok(res, { rows })
  } catch (error) {
    console.log('[alias_productos] Error en productos:', error)
    responder_err(res, 'Error al buscar productos')
  }
})

// Valida alias + product_id comunes a alta y edicion (par_actual en edicion):
// el duplicado es el par (alias case-insensitive, product_id), el alias en si
// puede repetirse apuntando a otros productos.
async function validar_payload(body, par_actual) {
  const alias = limpiar_alias(body?.alias)
  const product_id = String(body?.product_id ?? '').trim()

  if (!alias) return { error: 'El alias es obligatorio' }
  if (!product_id) return { error: 'Debe seleccionar un producto' }

  const producto = await global.knex('products').where({ id: product_id }).first()
  if (!producto) return { error: 'El producto indicado no existe' }

  let q = global.knex('alias_productos')
    .whereRaw('LOWER(alias) = ?', [alias.toLowerCase()])
    .andWhere({ product_id })
  if (par_actual)
    q = q.whereNot(function () {
      this.whereRaw('LOWER(alias) = ?', [par_actual.alias.toLowerCase()])
        .andWhere({ product_id: par_actual.product_id })
    })
  const duplicado = await q.first()
  if (duplicado) return { error: 'Ya existe ese alias para ese producto (los alias no distinguen mayúsculas)' }

  return { alias, product_id }
}

// POST /add_one - crea un alias { alias, product_id }
router.post('/add_one', async function (req, res) {
  try {
    const validacion = await validar_payload(req.body, null)
    if (validacion.error) return responder_err(res, validacion.error)

    await global.knex('alias_productos').insert({
      alias: validacion.alias,
      product_id: validacion.product_id,
    })

    responder_ok(res, { message: 'Alias creado correctamente' })
  } catch (error) {
    console.log('[alias_productos] Error en add_one:', error)
    responder_err(res, 'Error al crear el alias')
  }
})

// PUT /put_one - edita un alias { id: "alias||product_id", alias, product_id }
router.put('/put_one', async function (req, res) {
  const par_actual = separar_id_compuesto(req.body?.id)
  if (!par_actual) return responder_err(res, 'Identificador de fila requerido')

  try {
    const existente = await global.knex('alias_productos')
      .whereRaw('LOWER(alias) = ?', [par_actual.alias.toLowerCase()])
      .andWhere({ product_id: par_actual.product_id })
      .first()
    if (!existente) return responder_err(res, 'Alias no encontrado')

    const validacion = await validar_payload(req.body, par_actual)
    if (validacion.error) return responder_err(res, validacion.error)

    await global.knex('alias_productos')
      .whereRaw('LOWER(alias) = ?', [par_actual.alias.toLowerCase()])
      .andWhere({ product_id: par_actual.product_id })
      .update({
        alias: validacion.alias,
        product_id: validacion.product_id,
      })

    responder_ok(res, { message: 'Alias actualizado correctamente' })
  } catch (error) {
    console.log('[alias_productos] Error en put_one:', error)
    responder_err(res, 'Error al actualizar el alias')
  }
})

// DELETE /delete_one - elimina un alias { id: "alias||product_id" }
router.delete('/delete_one', async function (req, res) {
  const par = separar_id_compuesto(req.body?.id)
  if (!par) return responder_err(res, 'Identificador de fila requerido')

  try {
    const cant = await global.knex('alias_productos')
      .whereRaw('LOWER(alias) = ?', [par.alias.toLowerCase()])
      .andWhere({ product_id: par.product_id })
      .del()
    if (cant === 0) return responder_err(res, 'Alias no encontrado')

    responder_ok(res, { message: 'Alias eliminado correctamente' })
  } catch (error) {
    console.log('[alias_productos] Error en delete_one:', error)
    responder_err(res, 'Error al eliminar el alias')
  }
})

// ---------------------------------------------------------------------------
// Vista agrupada (mismo manejo que alias de categorias): un alias agrupa N productos.
//   GET  /agrupados/nombres                                   alias distintos con cantidad de productos
//   GET  /agrupados/productos_de?alias=                       productos asociados a un alias
//   GET  /agrupados/productos?search=&sin_alias=1&max_alias=N&page=&limit= productos (paginado) para elegir
//   POST /agrupados/crear      { alias, product_ids[] }       agrega el alias a esos productos
//   POST /agrupados/eliminar   { alias }                      quita el alias de todos sus productos
//   POST /agrupados/renombrar  { alias, nuevo, unir }         renombra; si `nuevo` existe responde
//        ALIAS_EXISTE y solo une con unir=true (el alias destino conserva su nombre).
// Permisos en middleware/Admin.js (alias.ver / crear / editar / eliminar).
// ---------------------------------------------------------------------------
// Solo la sincronizacion de nombres internos regenera: mientras dura, las busquedas publicas
// pueden quedar sin resultados. El resto de las acciones solo escribe en la base.
async function regenerar() {
  const { regenerar_diccionarios } = require('../server')
  await regenerar_diccionarios()
}

// Hay alias guardados que solo difieren en espacios (dobles, tabs, saltos de linea) y en
// pantalla se ven iguales: la vista agrupada los trata como uno solo (equivale a limpiar_alias).
const ALIAS_NORMALIZADO = "TRIM(REGEXP_REPLACE(alias_productos.alias, '[[:space:]]+', ' '))"

// Filtra las filas de cualquier variante de los alias indicados (ya limpios)
function donde_alias(q, ...nombres) {
  return q.whereRaw(`${ALIAS_NORMALIZADO} IN (${nombres.map(() => '?').join(',')})`, nombres)
}

// Reemplaza todas las variantes de esos alias por `nombre`, sin duplicar productos
async function reemplazar_alias(trx, nombres, nombre) {
  const filas = await donde_alias(trx('alias_productos'), ...nombres).select('product_id')
  const product_ids = [...new Set(filas.map(f => String(f.product_id)))]
  await donde_alias(trx('alias_productos'), ...nombres).del()
  await trx('alias_productos').insert(product_ids.map(product_id => ({ alias: nombre, product_id })))
  return { product_ids, filas: filas.length }
}

// Mismos caracteres que ignora normalizar() del buscador principal (el termino llega sin ellos)
const CARACTERES_IGNORADOS = [';', '{', '}', '(', ')', '*', '/', '\\', '`', "'", '"']

// Cada palabra del termino debe coincidir con el alias (AND), como el buscador principal con
// todas las palabras. `coincidencias` queda para el orden de los resultados.
function armar_busqueda_alias(palabras) {
  const columna = CARACTERES_IGNORADOS.reduce(sql => `REPLACE(${sql}, ?, '')`, 'alias')
  const condiciones = palabras.map(p => global.knex.raw(`${columna} LIKE ?`,
    [...CARACTERES_IGNORADOS, `%${p.replace(/[%_]/g, '\\$&')}%`]))
  return {
    filtrar: q => q.where(function () { for (const c of condiciones) this.andWhere(c) }),
    coincidencias: global.knex.raw(condiciones.map(() => '(?)').join(' + '), condiciones),
  }
}

// Con `limit` se pagina (y filtra por `search`); sin `limit` devuelve todos (compatibilidad).
// Con `search` se ordena por cantidad de palabras coincidentes y luego por nombre.
router.get('/agrupados/nombres', async function (req, res) {
  try {
    const search = String(req.query.search || '').trim()
    const paginar = req.query.limit !== undefined
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200)
    const page = Math.max(parseInt(req.query.page) || 1, 1)

    const palabras = tokenizar(search, false)
    // Un termino sin palabras utiles (solo simbolos) no encuentra nada, como en el principal
    if (search && !palabras.length)
      return responder_ok(res, paginar ? { rows: [], total: 0, page, limit } : { rows: [] })
    const busqueda = palabras.length ? armar_busqueda_alias(palabras) : null

    const base = () => {
      const q = global.knex('alias_productos')
      if (busqueda) busqueda.filtrar(q)
      return q
    }

    let total = null
    if (paginar) {
      const grupos = base().select(global.knex.raw(`${ALIAS_NORMALIZADO} as nombre`)).groupByRaw(ALIAS_NORMALIZADO)
      const r = await global.knex.count('* as total').from(grupos.as('g')).first()
      total = Number(r?.total || 0)
    }

    let q = base()
      .select(global.knex.raw(`${ALIAS_NORMALIZADO} as nombre`))
      .countDistinct({ cantidad: 'product_id' })
      .groupByRaw(ALIAS_NORMALIZADO)
    if (busqueda) q = q.orderBy(busqueda.coincidencias, 'desc')
    q = q.orderBy('nombre')
    if (paginar) q = q.limit(limit).offset((page - 1) * limit)
    const rows = await q
    const salida = { rows: rows.map(r => ({ alias: r.nombre, cantidad: Number(r.cantidad) })) }
    if (paginar) Object.assign(salida, { total, page, limit })
    responder_ok(res, salida)
  } catch (error) {
    console.log('[alias_productos] Error en agrupados/nombres:', error)
    responder_err(res, 'Error al listar alias de productos')
  }
})

router.get('/agrupados/productos_de', async function (req, res) {
  try {
    const alias = limpiar_alias(req.query.alias)
    if (!alias) return responder_ok(res, { rows: [] })
    const rows = await donde_alias(global.knex('alias_productos'), alias)
      .join('products', 'products.id', 'alias_productos.product_id')
      .distinct('products.id as id', 'products.name as name')
      .orderBy('products.name')
    responder_ok(res, { rows })
  } catch (error) {
    console.log('[alias_productos] Error en agrupados/productos_de:', error)
    responder_err(res, 'Error al obtener productos del alias')
  }
})

router.get('/agrupados/productos', async function (req, res) {
  try {
    const search = String(req.query.search || '').trim()
    const sin_alias = String(req.query.sin_alias || '') === '1'
    // `max_alias=N` (N >= 1): solo productos con menos de N alias. Sin valor valido, no filtra.
    const max_alias = parseInt(req.query.max_alias, 10)
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100)
    const page = Math.max(parseInt(req.query.page) || 1, 1)

    // Mismos filtros para la pagina y para el total
    const filtrar = (q) => {
      if (search) q = q.where('name', 'like', `%${search}%`)
      if (sin_alias) q = q.whereNotIn('id', global.knex('alias_productos').select('product_id'))
      if (Number.isInteger(max_alias) && max_alias >= 1) {
        q = q.whereRaw(
          '(select count(*) from alias_productos ap where ap.product_id = products.id) < ?',
          [max_alias]
        )
      }
      return q
    }
    const total_row = await filtrar(global.knex('products')).count({ total: 'id' }).first()
    const total = Number(total_row?.total || 0)
    const rows = await filtrar(global.knex('products').select('id', 'name'))
      .orderBy('name')
      .limit(limit)
      .offset((page - 1) * limit)
    responder_ok(res, { rows, total, page, limit })
  } catch (error) {
    console.log('[alias_productos] Error en agrupados/productos:', error)
    responder_err(res, 'Error al buscar productos')
  }
})

router.post('/agrupados/crear', async function (req, res) {
  const alias = limpiar_alias(req.body?.alias)
  const ids = Array.isArray(req.body?.product_ids)
    ? [...new Set(req.body.product_ids.map(v => String(v).trim()).filter(Boolean))]
    : []
  if (!alias) return responder_err(res, 'El alias es obligatorio')
  if (ids.length === 0) return responder_err(res, 'Seleccioná al menos un producto')

  try {
    const productos = await global.knex('products').whereIn('id', ids).select('id')
    if (productos.length !== ids.length) return responder_err(res, 'Algún producto seleccionado no existe')

    // Si el alias ya existe (sin distinguir mayusculas) se usa el nombre guardado
    const existente = await donde_alias(global.knex('alias_productos'), alias)
      .first(global.knex.raw(`${ALIAS_NORMALIZADO} as nombre`))
    const nombre = existente ? existente.nombre : alias
    const ya = new Set((await donde_alias(global.knex('alias_productos'), nombre).select('product_id'))
      .map(r => String(r.product_id)))
    const nuevos = ids.filter(id => !ya.has(id))
    if (nuevos.length === 0) return responder_err(res, 'Todos los productos seleccionados ya tienen ese alias')

    await global.knex('alias_productos').insert(nuevos.map(product_id => ({ alias: nombre, product_id })))
    responder_ok(res, { alias: nombre, agregadas: nuevos.length, existente: !!existente })
  } catch (error) {
    console.log('[alias_productos] Error en agrupados/crear:', error)
    responder_err(res, 'Error al crear el alias')
  }
})

router.post('/agrupados/eliminar', async function (req, res) {
  const alias = limpiar_alias(req.body?.alias)
  if (!alias) return responder_err(res, 'El alias es obligatorio')
  try {
    const cant = await donde_alias(global.knex('alias_productos'), alias).del()
    if (cant === 0) return responder_err(res, 'El alias no existe')
    responder_ok(res, { alias, eliminadas: cant })
  } catch (error) {
    console.log('[alias_productos] Error en agrupados/eliminar:', error)
    responder_err(res, 'Error al eliminar el alias')
  }
})

router.post('/agrupados/renombrar', async function (req, res) {
  const actual = limpiar_alias(req.body?.alias)
  const nuevo = limpiar_alias(req.body?.nuevo)
  const unir = req.body?.unir === true
  if (!actual || !nuevo) return responder_err(res, 'El alias y el nuevo nombre son obligatorios')

  const trx = await global.knex.transaction()
  try {
    const origen = await donde_alias(trx('alias_productos'), actual).select('product_id')
    if (origen.length === 0) {
      await trx.rollback()
      return responder_err(res, 'El alias no existe')
    }

    // La comparacion es case-insensitive: un cambio solo de mayusculas no es otro alias
    const destino = actual.toLowerCase() === nuevo.toLowerCase() ? null
      : await donde_alias(trx('alias_productos'), nuevo)
        .first(trx.raw(`${ALIAS_NORMALIZADO} as nombre`))

    if (destino && !unir) {
      await trx.rollback()
      return res.status(409).send({
        stat: false,
        code: 'ALIAS_EXISTE',
        existente: destino.nombre,
        text: 'Ya existe un alias con ese nombre. ¿Querés unirlos?',
      })
    }

    if (!destino) {
      await reemplazar_alias(trx, [actual], nuevo)
      await trx.commit()
      return responder_ok(res, { alias: nuevo, unido: false })
    }

    // Unir: los productos que ya estan en el destino no se duplican
    const ya = new Set((await donde_alias(trx('alias_productos'), destino.nombre).select('product_id'))
      .map(r => String(r.product_id)))
    const repetidos = new Set(origen.map(r => String(r.product_id)).filter(id => ya.has(id)))
    await reemplazar_alias(trx, [actual, destino.nombre], destino.nombre)
    await trx.commit()
    responder_ok(res, { alias: destino.nombre, unido: true, productos_repetidos: repetidos.size })
  } catch (error) {
    await trx.rollback().catch(() => {})
    console.log('[alias_productos] Error en agrupados/renombrar:', error)
    responder_err(res, 'Error al renombrar el alias')
  }
})

// POST /agrupados/unir { aliases: [], nuevo }
// Combina varios alias en uno nuevo: los alias de origen se descartan y sus productos
// pasan al alias `nuevo` (sin duplicar pares). Si `nuevo` ya existia (sin distinguir
// mayusculas) tambien se incorporan sus productos.
router.post('/agrupados/unir', async function (req, res) {
  const nuevo = limpiar_alias(req.body?.nuevo)
  const aliases = Array.isArray(req.body?.aliases)
    ? [...new Set(req.body.aliases.map(a => limpiar_alias(a)).filter(Boolean))]
    : []
  if (!nuevo) return responder_err(res, 'El nombre del nuevo alias es obligatorio')
  if (aliases.length < 2) return responder_err(res, 'Seleccioná al menos dos alias para unir')

  const trx = await global.knex.transaction()
  try {
    const filas = await donde_alias(trx('alias_productos'), ...aliases)
      .distinct(trx.raw(`${ALIAS_NORMALIZADO} as nombre`))
    const encontrados = new Set(filas.map(f => f.nombre.toLowerCase()))
    if (!aliases.every(a => encontrados.has(a.toLowerCase()))) {
      await trx.rollback()
      return responder_err(res, 'Algún alias seleccionado ya no existe')
    }

    const { product_ids } = await reemplazar_alias(trx, [...aliases, nuevo], nuevo)
    // El nombre interno de los productos unidos pasa a ser el alias que los agrupa
    await trx('products').whereIn('id', product_ids).update({ nombre_interno: nuevo })
    await trx.commit()
    responder_ok(res, { alias: nuevo, productos: product_ids.length })
  } catch (error) {
    await trx.rollback().catch(() => {})
    console.log('[alias_productos] Error en agrupados/unir:', error)
    responder_err(res, 'Error al unir los alias')
  }
})

// POST /agrupados/actualizar_nombres_internos
// Para cada alias que agrupa mas de un producto, pone products.nombre_interno = alias.
// Un producto que figura en varios grupos queda con el nombre del ultimo grupo procesado.
router.post('/agrupados/actualizar_nombres_internos', async function (req, res) {
  try {
    const cant = await global.knex.raw(`
      UPDATE products p
      JOIN alias_productos ap ON ap.product_id = p.id
      JOIN (
        SELECT alias FROM alias_productos GROUP BY alias HAVING COUNT(*) > 1
      ) g ON g.alias = ap.alias
      SET p.nombre_interno = ap.alias
    `)
    await regenerar().catch(err => console.log('[alias_productos] regenerar_diccionarios:', err))
    responder_ok(res, { actualizados: Number(cant?.affectedRows ?? cant?.[0]?.affectedRows ?? 0) })
  } catch (error) {
    console.log('[alias_productos] Error en agrupados/actualizar_nombres_internos:', error)
    responder_err(res, 'Error al actualizar los nombres internos')
  }
})
