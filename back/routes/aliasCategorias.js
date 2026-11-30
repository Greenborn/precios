// ABM de alias de categoria (tabla `category_alias`) sobre @greenborn/express-greenborn-crud.
// Un alias (texto libre) asociado a una categoria. La pareja (category_id, alias) es unica
// (validacion case-insensitive en el hook antesCrear/antesEditar). Se usa luego como selector
// en el ABM de Indices de Precios.
//
// Rutas (montadas en /admin/alias_categorias por middleware/Admin.js):
//   GET /list, GET /:id, POST /, PUT /:id, DELETE /:id
// Permisos: alias_categorias.listar|ver|crear|editar|eliminar (sso.requirePermission).
const express = require('express')
const { createCrudRouter, ErrorCrud } = require('@greenborn/express-greenborn-crud')
const sso = require('../sso')

var router = express.Router()
module.exports = router

// Puente de sesion: check_roles (middleware/Admin.js) deja la sesion en request.session,
// y sso.requirePermission espera req.user (mismo id de usuario).
router.use(function (req, res, next) {
  const u = req.session && req.session.u_data ? req.session.u_data : null
  req.user = u ? { id: u.id } : undefined
  next()
})

// Sanitizacion liviana: sin saltos de linea, sin espacios dobles, longitud maxima
function limpiar_alias(texto) {
  return String(texto ?? '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 255)
}

// Nombre actual de la categoria, que se guarda en category_alias.category_name
async function nombre_categoria(category_id) {
  const cat = await global.knex('category').where({ id: category_id }).first('name')
  if (!cat) throw new ErrorCrud(400, 'La categoría no existe', { category_id: 'No existe' })
  return cat.name
}

// Valida y normaliza alias + category_id. En edicion, id_actual excluye el propio registro.
async function validar_duplicado(category_id, alias, id_actual) {
  if (!alias) throw new ErrorCrud(400, 'El alias es obligatorio', { alias: 'Requerido' })

  let q = global.knex('category_alias')
    .where({ category_id })
    .whereRaw('LOWER(alias) = ?', [alias.toLowerCase()])
  if (id_actual) q = q.whereNot({ id: id_actual })
  if (await q.first()) throw new ErrorCrud(409, 'Ya existe ese alias para esa categoría')
}

const crud = createCrudRouter({
  knex: global.knex,
  sso,
  recurso: 'alias_categorias',
  tabla: 'category_alias',
  pk: 'id',
  campos: [
    { field: 'category_id', headerName: 'Categoría', type: 'select', required: true, sortable: true, filterable: true,
      lookup: { tabla: 'category', valor: 'id', etiqueta: 'name' } },
    { field: 'alias', headerName: 'Alias', type: 'text', maxLength: 255, required: true, sortable: true, filterable: true, searchable: true },
    { field: 'category_name', headerName: 'Categoría (nombre)', type: 'text', columna: 'cat.name', sortable: true, filterable: true, searchable: true },
  ],
  joins: [
    { tabla: 'category', alias: 'cat', on: ['category_id', 'id'], tipo: 'inner' },
  ],
  hooks: {
    antesCrear: async (req, datos) => {
      const alias = limpiar_alias(datos.alias)
      await validar_duplicado(datos.category_id, alias, null)
      const category_name = await nombre_categoria(datos.category_id)
      return { ...datos, alias, category_name }
    },
    antesEditar: async (req, datos, registro) => {
      const alias = datos.alias !== undefined ? limpiar_alias(datos.alias) : registro.alias
      const category_id = datos.category_id !== undefined ? datos.category_id : registro.category_id
      await validar_duplicado(category_id, alias, registro.id)
      const category_name = await nombre_categoria(category_id)
      return { ...datos, ...(datos.alias !== undefined ? { alias } : {}), category_name }
    },
    antesEliminar: async (req, registro) => {
      const en_indice = await global.knex('indices_precios').where({ category_alias_id: registro.id }).first()
      if (en_indice)
        throw new ErrorCrud(409, 'No se puede eliminar: el alias está siendo usado por un índice de precios')
      return registro
    },
  },
  logger: console,
})

// ---------------------------------------------------------------------------
// Vista agrupada: un alias (nombre) se asocia a N categorias.
//   GET  /agrupados/categorias?search=&limit=   categorias cuyo nombre contiene `search` (LIKE)
//   GET  /agrupados/nombres                     alias distintos con cantidad de categorias
//   GET  /agrupados/categorias_de?alias=        categorias asociadas a un alias
//   POST /agrupados/crear { alias, category_ids[] }  crea el alias para todas las categorias
// Permisos declarados en middleware/Admin.js (alias_categorias.listar / crear).
// ---------------------------------------------------------------------------
const ALIAS_MAX = 255

router.get('/agrupados/categorias', async function (req, res) {
  try {
    const search = String(req.query.search || '').trim()
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100)
    const page = Math.max(parseInt(req.query.page) || 1, 1)
    const sin_alias = String(req.query.sin_alias || '') === '1'

    // Mismos filtros para la pagina y para el total
    const filtrar = (q) => {
      if (search) q = q.where('name', 'like', `%${search}%`)
      if (sin_alias) q = q.whereNotIn('id', global.knex('category_alias').select('category_id'))
      return q
    }
    const total_row = await filtrar(global.knex('category')).count({ total: 'id' }).first()
    const total = Number(total_row?.total || 0)
    const rows = await filtrar(global.knex('category').select('id', 'name'))
      .orderBy('name')
      .limit(limit)
      .offset((page - 1) * limit)
    return res.status(200).send({ status: true, rows, total, page, limit })
  } catch (error) {
    console.log('[alias_categorias] Error en agrupados/categorias:', error)
    return res.status(500).send({ status: false, message: 'Error al buscar categorías' })
  }
})

router.get('/agrupados/nombres', async function (req, res) {
  try {
    const rows = await global.knex('category_alias')
      .select('alias')
      .count({ cantidad: 'category_id' })
      .groupBy('alias')
      .orderBy('alias')
    return res.status(200).send({ status: true, rows: rows.map(r => ({ alias: r.alias, cantidad: Number(r.cantidad) })) })
  } catch (error) {
    console.log('[alias_categorias] Error en agrupados/nombres:', error)
    return res.status(500).send({ status: false, message: 'Error al listar alias' })
  }
})

router.get('/agrupados/categorias_de', async function (req, res) {
  try {
    const alias = limpiar_alias(req.query.alias)
    if (!alias) return res.status(200).send({ status: true, rows: [] })
    const rows = await global.knex('category_alias')
      .join('category', 'category.id', 'category_alias.category_id')
      .where('category_alias.alias', alias)
      .select('category_alias.id as id', 'category.id as category_id', 'category.name as name')
      .orderBy('category.name')
    return res.status(200).send({ status: true, rows })
  } catch (error) {
    console.log('[alias_categorias] Error en agrupados/categorias_de:', error)
    return res.status(500).send({ status: false, message: 'Error al obtener categorías del alias' })
  }
})

router.post('/agrupados/crear', async function (req, res) {
  const alias = limpiar_alias(req.body?.alias)
  const ids = Array.isArray(req.body?.category_ids)
    ? [...new Set(req.body.category_ids.map(v => String(v).trim()).filter(Boolean))]
    : []

  if (!alias) return res.status(400).send({ status: false, message: 'El alias es obligatorio' })
  if (alias.length > ALIAS_MAX) return res.status(400).send({ status: false, message: 'El alias es demasiado largo' })
  if (ids.length === 0) return res.status(400).send({ status: false, message: 'Seleccioná al menos una categoría' })

  try {
    const categorias = await global.knex('category').whereIn('id', ids).select('id', 'name')
    const nombre_de = new Map(categorias.map(c => [c.id, c.name]))
    if (categorias.length !== ids.length)
      return res.status(400).send({ status: false, message: 'Alguna categoría seleccionada no existe' })

    // Si el alias ya existe (sin distinguir mayusculas) se usa el nombre guardado y
    // solo se agregan las categorias que todavia no lo tienen.
    const existente = await global.knex('category_alias').whereRaw('LOWER(alias) = ?', [alias.toLowerCase()]).first()
    const nombre = existente ? existente.alias : alias
    let nuevas = ids
    if (existente) {
      const ya = await global.knex('category_alias').where({ alias: nombre }).select('category_id')
      const ya_ids = new Set(ya.map(r => r.category_id))
      nuevas = ids.filter(id => !ya_ids.has(id))
      if (nuevas.length === 0)
        return res.status(409).send({ status: false, message: 'Todas las categorías seleccionadas ya tienen ese alias' })
    }

    const trx = await global.knex.transaction()
    try {
      await trx('category_alias').insert(nuevas.map(category_id => ({
        category_id,
        alias: nombre,
        category_name: nombre_de.get(category_id),
      })))
      await trx.commit()
    } catch (error) {
      await trx.rollback()
      throw error
    }
    return res.status(200).send({ status: true, alias: nombre, agregadas: nuevas.length, existente: !!existente })
  } catch (error) {
    console.log('[alias_categorias] Error en agrupados/crear:', error)
    return res.status(500).send({ status: false, message: 'Error al crear el alias' })
  }
})

// ---------------------------------------------------------------------------
// Jerarquia de alias (tabla alias_categoria_padre, ver migracion 20261129120000).
//   GET /agrupados/arbol                 todos los alias con su alias padre (null = raiz)
//   PUT /agrupados/padre { alias, padre } fija el padre (padre null = pasa a raiz)
// Permisos en middleware/Admin.js (alias_categorias.listar / editar).
// ---------------------------------------------------------------------------
router.get('/agrupados/arbol', async function (req, res) {
  try {
    const nombres = await global.knex('category_alias')
      .select('alias')
      .count({ cantidad: 'category_id' })
      .groupBy('alias')
      .orderBy('alias')
    const padres = await global.knex('alias_categoria_padre').select('alias', 'padre')
    const padre_de = new Map(padres.map(r => [r.alias, r.padre]))
    const existentes = new Set(nombres.map(n => n.alias))
    // Si el padre ya no tiene categorias asociadas, el alias queda en raiz
    const rows = nombres.map(n => {
      const p = padre_de.get(n.alias) || null
      return { alias: n.alias, cantidad: Number(n.cantidad), padre: p && existentes.has(p) ? p : null }
    })
    return res.status(200).send({ status: true, rows })
  } catch (error) {
    console.log('[alias_categorias] Error en agrupados/arbol:', error)
    return res.status(500).send({ status: false, message: 'Error al listar la jerarquía de alias' })
  }
})

router.put('/agrupados/padre', async function (req, res) {
  const alias_in = limpiar_alias(req.body?.alias)
  const padre_in = limpiar_alias(req.body?.padre)
  if (!alias_in) return res.status(400).send({ status: false, message: 'El alias es obligatorio' })

  try {
    const alias_row = await global.knex('category_alias').where({ alias: alias_in }).first('alias')
    if (!alias_row) return res.status(404).send({ status: false, message: 'El alias no existe' })
    const alias = alias_row.alias

    if (!padre_in) {
      await global.knex('alias_categoria_padre').where({ alias }).del()
      return res.status(200).send({ status: true, alias, padre: null })
    }

    const padre_row = await global.knex('category_alias').where({ alias: padre_in }).first('alias')
    if (!padre_row) return res.status(400).send({ status: false, message: 'El alias padre no existe' })
    const padre = padre_row.alias
    if (padre.toLowerCase() === alias.toLowerCase())
      return res.status(400).send({ status: false, message: 'Un alias no puede ser padre de sí mismo' })

    // Ciclo: subiendo desde el padre propuesto no puede aparecer el alias
    const visitados = new Set()
    let cursor = padre
    while (cursor && !visitados.has(cursor.toLowerCase())) {
      if (cursor.toLowerCase() === alias.toLowerCase())
        return res.status(400).send({ status: false, message: 'Esa asignación crearía un ciclo en la jerarquía' })
      visitados.add(cursor.toLowerCase())
      const fila = await global.knex('alias_categoria_padre').where({ alias: cursor }).first('padre')
      cursor = fila ? fila.padre : null
    }

    const existe = await global.knex('alias_categoria_padre').where({ alias }).first('alias')
    if (existe) await global.knex('alias_categoria_padre').where({ alias }).update({ padre })
    else await global.knex('alias_categoria_padre').insert({ alias, padre })
    return res.status(200).send({ status: true, alias, padre })
  } catch (error) {
    console.log('[alias_categorias] Error en agrupados/padre:', error)
    return res.status(500).send({ status: false, message: 'Error al guardar el alias padre' })
  }
})

// ---------------------------------------------------------------------------
// Acciones sobre un alias completo (todas sus filas de category_alias).
//   POST /agrupados/eliminar  { alias }            borra el alias de todas sus categorias
//   POST /agrupados/renombrar { alias, nuevo, unir } renombra; si `nuevo` ya existe responde
//        409 ALIAS_EXISTE y solo une cuando se envia unir=true (el alias destino conserva su nombre).
// Permisos en middleware/Admin.js (alias_categorias.eliminar / editar). Todo en transaccion.
// ---------------------------------------------------------------------------
router.post('/agrupados/eliminar', async function (req, res) {
  const alias = limpiar_alias(req.body?.alias)
  if (!alias) return res.status(400).send({ status: false, message: 'El alias es obligatorio' })

  const trx = await global.knex.transaction()
  try {
    const filas = await trx('category_alias').where({ alias }).select('id')
    if (filas.length === 0) {
      await trx.rollback()
      return res.status(404).send({ status: false, message: 'El alias no existe' })
    }
    const en_indice = await trx('indices_precios').whereIn('category_alias_id', filas.map(f => f.id)).first('category_alias_id')
    if (en_indice) {
      await trx.rollback()
      return res.status(409).send({ status: false, message: 'No se puede eliminar: el alias está siendo usado por un índice de precios' })
    }
    await trx('category_alias').where({ alias }).del()
    await trx('alias_categoria_padre').where({ alias }).del()
    // Los hijos de este alias quedan en raiz
    await trx('alias_categoria_padre').where({ padre: alias }).update({ padre: null })
    await trx.commit()
    return res.status(200).send({ status: true, alias, eliminadas: filas.length })
  } catch (error) {
    await trx.rollback()
    console.log('[alias_categorias] Error en agrupados/eliminar:', error)
    return res.status(500).send({ status: false, message: 'Error al eliminar el alias' })
  }
})

router.post('/agrupados/renombrar', async function (req, res) {
  const actual = limpiar_alias(req.body?.alias)
  const nuevo = limpiar_alias(req.body?.nuevo)
  const unir = req.body?.unir === true
  if (!actual || !nuevo) return res.status(400).send({ status: false, message: 'El alias y el nuevo nombre son obligatorios' })

  const trx = await global.knex.transaction()
  try {
    const origen_rows = await trx('category_alias').where({ alias: actual }).select('id', 'category_id')
    if (origen_rows.length === 0) {
      await trx.rollback()
      return res.status(404).send({ status: false, message: 'El alias no existe' })
    }

    // Alias destino: otro nombre existente que coincide sin distinguir mayusculas
    const destino = await trx('category_alias')
      .whereRaw('LOWER(alias) = ?', [nuevo.toLowerCase()])
      .whereNot({ alias: actual })
      .first('alias')

    if (!destino) {
      // Renombrado simple: sin colision, solo cambia el nombre en las filas y en la jerarquia
      await trx('category_alias').where({ alias: actual }).update({ alias: nuevo })
      await trx('alias_categoria_padre').where({ alias: actual }).update({ alias: nuevo })
      await trx('alias_categoria_padre').where({ padre: actual }).update({ padre: nuevo })
      await trx.commit()
      return res.status(200).send({ status: true, alias: nuevo, unido: false })
    }

    if (!unir) {
      await trx.rollback()
      return res.status(409).send({
        status: false,
        code: 'ALIAS_EXISTE',
        existente: destino.alias,
        message: 'Ya existe un alias con ese nombre. ¿Querés unirlos?',
      })
    }

    // Ciclo: subiendo desde el destino no puede aparecer el origen ni sus hijos
    const hijos = (await trx('alias_categoria_padre').where({ padre: actual }).select('alias')).map(r => r.alias)
    const prohibidos = new Set([actual, ...hijos])
    const visitados = new Set()
    let cursor = destino.alias
    while (cursor && !visitados.has(cursor)) {
      if (prohibidos.has(cursor)) {
        await trx.rollback()
        return res.status(400).send({ status: false, message: 'La unión crearía un ciclo en la jerarquía de alias' })
      }
      visitados.add(cursor)
      const fila = await trx('alias_categoria_padre').where({ alias: cursor }).first('padre')
      cursor = fila ? fila.padre : null
    }

    // Unir: el nombre que queda es el del destino. Categorias repetidas: se descarta la fila origen
    // y sus indices pasan a la fila destino de la misma categoria.
    const dest_rows = await trx('category_alias').where({ alias: destino.alias }).select('id', 'category_id')
    const destino_por_categoria = new Map(dest_rows.map(r => [r.category_id, r.id]))
    const repetidas = origen_rows.filter(r => destino_por_categoria.has(r.category_id))
    const movibles = origen_rows.filter(r => !destino_por_categoria.has(r.category_id))

    for (const r of repetidas) {
      await trx('indices_precios')
        .where({ category_alias_id: r.id })
        .update({ category_alias_id: destino_por_categoria.get(r.category_id) })
    }
    if (repetidas.length) await trx('category_alias').whereIn('id', repetidas.map(r => r.id)).del()
    if (movibles.length) await trx('category_alias').whereIn('id', movibles.map(r => r.id)).update({ alias: destino.alias })

    // Jerarquia: el destino conserva su propio padre; los hijos del origen pasan al destino
    await trx('alias_categoria_padre').where({ alias: actual }).del()
    await trx('alias_categoria_padre').where({ padre: actual }).update({ padre: destino.alias })

    await trx.commit()
    return res.status(200).send({ status: true, alias: destino.alias, unido: true, categorias_movidas: movibles.length, categorias_repetidas: repetidas.length })
  } catch (error) {
    await trx.rollback()
    console.log('[alias_categorias] Error en agrupados/renombrar:', error)
    return res.status(500).send({ status: false, message: 'Error al renombrar el alias' })
  }
})

router.use(crud)
