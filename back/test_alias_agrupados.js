/**
 * Test: endpoints de alias agrupados (categorias y productos)
 *
 *   /admin/alias_categorias/agrupados/eliminar    POST {alias}
 *   /admin/alias_categorias/agrupados/renombrar   POST {alias, nuevo, unir}
 *   /admin/alias_productos/agrupados/nombres      GET
 *   /admin/alias_productos/agrupados/productos_de GET ?alias=
 *   /admin/alias_productos/agrupados/productos    GET ?search=&sin_alias=1&page=&limit=
 *   /admin/alias_productos/agrupados/crear        POST {alias, product_ids[]}
 *   /admin/alias_productos/agrupados/eliminar     POST {alias}
 *   /admin/alias_productos/agrupados/renombrar    POST {alias, nuevo, unir}
 *
 * Valida que:
 * 1. Categorias: eliminar responde 400 (sin alias), 404 (inexistente), 409 (alias en indices_precios) y 200 (elimina todas las filas).
 * 2. Categorias: renombrar responde 400 (faltan campos), 404 (origen inexistente), 409 ALIAS_EXISTE sin unir,
 *    200 renombre simple y 200 con unir (destino conserva el nombre, categorias repetidas se descartan,
 *    indices_precios reasignados, hijos movidos), 400 si la union crea un ciclo.
 * 3. Productos: crear/eliminar/renombrar con respuestas {stat, data} / {stat:false, text}; ALIAS_EXISTE;
 *    unir no duplica el par (alias, product_id); listados de nombres, productos_de y productos.
 * 4. Permisos declarados en middleware/Admin.js para cada endpoint nuevo.
 *
 * Datos: se usan IDs reales de category y products SOLO para lectura; los alias de prueba llevan
 * el marcador de MARCA y se borran al inicio y al final. No hay credenciales en este archivo
 * (la conexion sale de back/.env, igual que el resto de los test_*.js).
 *
 * Uso: node test_alias_agrupados.js
 * Requiere base de datos MySQL accesible con back/.env. Solo ejecutar contra una base de prueba.
 */

require("dotenv").config({ path: '.env' })
const fs = require('fs')
const path = require('path')
const express = require('express')

// Stubs para no levantar el servidor completo ni el SSO al cargar las rutas
const server_path = path.join(__dirname, 'server.js')
require.cache[server_path] = {
    id: server_path, filename: server_path, loaded: true,
    exports: { regenerar_diccionarios: async () => {} },
}
const sso_path = path.join(__dirname, 'sso.js')
require.cache[sso_path] = {
    id: sso_path, filename: sso_path, loaded: true,
    exports: new Proxy({}, { get: () => () => (req, res, next) => next() }),
}

let conn_obj = {
    host: process.env.mysql_host,
    user: process.env.mysql_user,
    password: process.env.mysql_password,
    database: process.env.mysql_database,
    supportBigNumbers: true,
    bigNumberStrings: true,
}
global.knex = require('knex')({
    client: 'mysql2',
    connection: conn_obj,
    pool: { min: 0, max: 5, "propagateCreateError": false }
})

const MARCA = 'testaliasagrupados'
const ALIAS_CAT = (n) => `cat ${MARCA} ${n}`
const ALIAS_PROD = (n) => `prod ${MARCA} ${n}`

let resultados = []
function check(nombre, condicion, detalle = '') {
    resultados.push({ nombre, ok: !!condicion })
    console.log(`   ${condicion ? '✓' : '✗'} ${nombre}${detalle ? ' → ' + detalle : ''}`)
}

async function limpiar_datos() {
    const cat_aliases = await global.knex('category_alias').where('alias', 'like', `%${MARCA}%`).select('id')
    const ids = cat_aliases.map(r => r.id)
    if (ids.length) await global.knex('indices_precios').whereIn('category_alias_id', ids).del()
    await global.knex('indices_precios').where('cod_indice', 'like', `%${MARCA}%`).del()
    await global.knex('alias_categoria_padre').where('alias', 'like', `%${MARCA}%`).del()
    await global.knex('alias_categoria_padre').where('padre', 'like', `%${MARCA}%`).del()
    await global.knex('category_alias').where('alias', 'like', `%${MARCA}%`).del()
    await global.knex('alias_productos').where('alias', 'like', `%${MARCA}%`).del()
}

// Llamada HTTP a la app de prueba (mismas rutas que /admin)
let base = ''
async function llamar(metodo, url, body) {
    const res = await fetch(base + url, {
        method: metodo,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    })
    const json = await res.json().catch(() => null)
    return { status: res.status, body: json }
}
const post = (url, body) => llamar('POST', url, body)
const get = (url) => llamar('GET', url)

function levantar_app() {
    const app = express()
    app.use(express.json())
    // Sesion simulada: las rutas solo leen req.session.u_data.id
    app.use((req, res, next) => { req.session = { u_data: { id: 1 } }; next() })
    app.use('/admin/alias_categorias', require('./routes/aliasCategorias'))
    app.use('/admin/alias_productos', require('./routes/alias_productos'))
    return app
}

function chequear_permisos() {
    const fuente = fs.readFileSync(path.join(__dirname, 'middleware', 'Admin.js'), 'utf8')
    const esperado = {
        '/alias_categorias/agrupados/eliminar': 'alias_categorias.eliminar',
        '/alias_categorias/agrupados/renombrar': 'alias_categorias.editar',
        '/alias_productos/agrupados/nombres': 'alias.ver',
        '/alias_productos/agrupados/productos_de': 'alias.ver',
        '/alias_productos/agrupados/productos': 'alias.ver',
        '/alias_productos/agrupados/crear': 'alias.crear',
        '/alias_productos/agrupados/eliminar': 'alias.eliminar',
        '/alias_productos/agrupados/renombrar': 'alias.editar',
    }
    for (const [ruta, permiso] of Object.entries(esperado)) {
        const declarada = new RegExp(`path:\\s*"${ruta}"\\s*,\\s*permisos:\\s*\\["${permiso.replace('.', '\\.')}"\\]`).test(fuente)
        check(`Permiso declarado: ${ruta} → ${permiso}`, declarada)
    }
}

async function insertar_cat(alias, category_id) {
    await global.knex('category_alias').insert({
        category_id, alias, category_name: `Cat ${category_id}`,
    })
    const row = await global.knex('category_alias').where({ alias, category_id }).first('id')
    return row.id
}

async function main() {
    console.log('='.repeat(70))
    console.log('TEST: Alias agrupados (categorias y productos)')
    console.log('='.repeat(70))

    console.log('\n0. Datos de referencia (solo lectura) y limpieza previa...')
    const cats = (await global.knex('category').select('id').limit(3)).map(r => r.id)
    const prods = (await global.knex('products').select('id').limit(3)).map(r => r.id)
    if (cats.length < 3 || prods.length < 3) {
        console.error('✗ Se necesitan al menos 3 categorias y 3 productos en la base para este test')
        process.exit(1)
    }
    await limpiar_datos()

    const srv = levantar_app().listen(0)
    base = `http://127.0.0.1:${srv.address().port}`

    try {
        console.log('\n1. Permisos (middleware/Admin.js)...')
        chequear_permisos()

        console.log('\n2. Categorias: eliminar...')
        let r = await post('/admin/alias_categorias/agrupados/eliminar', {})
        check('Sin alias → 400', r.status === 400, `status ${r.status}`)

        r = await post('/admin/alias_categorias/agrupados/eliminar', { alias: ALIAS_CAT('inexistente') })
        check('Alias inexistente → 404', r.status === 404, `status ${r.status}`)

        const E1 = ALIAS_CAT('eliminar')
        await insertar_cat(E1, cats[0])
        await insertar_cat(E1, cats[1])
        r = await post('/admin/alias_categorias/agrupados/eliminar', { alias: E1 })
        check('Alias sin uso → 200 con eliminadas=2',
            r.status === 200 && r.body?.status === true && r.body?.alias === E1 && r.body?.eliminadas === 2,
            JSON.stringify(r.body))
        const quedan = await global.knex('category_alias').where({ alias: E1 })
        check('Las filas del alias fueron borradas', quedan.length === 0, `${quedan.length} filas`)

        const E2 = ALIAS_CAT('en uso')
        const id_en_uso = await insertar_cat(E2, cats[0])
        await global.knex('indices_precios').insert({
            cod_indice: `${MARCA}_idx`, descripcion: 'indice de prueba', category_alias_id: id_en_uso,
        })
        r = await post('/admin/alias_categorias/agrupados/eliminar', { alias: E2 })
        check('Alias usado en indices_precios → 409', r.status === 409, `status ${r.status}`)
        const sigue = await global.knex('category_alias').where({ alias: E2 })
        check('Con 409 no se borra ninguna fila', sigue.length === 1)
        await global.knex('indices_precios').where({ cod_indice: `${MARCA}_idx` }).del()

        console.log('\n3. Categorias: renombrar...')
        r = await post('/admin/alias_categorias/agrupados/renombrar', { alias: ALIAS_CAT('x') })
        check('Falta nuevo → 400', r.status === 400, `status ${r.status}`)
        r = await post('/admin/alias_categorias/agrupados/renombrar', { nuevo: ALIAS_CAT('y') })
        check('Falta alias → 400', r.status === 400, `status ${r.status}`)
        r = await post('/admin/alias_categorias/agrupados/renombrar', { alias: ALIAS_CAT('no existe'), nuevo: ALIAS_CAT('y') })
        check('Origen inexistente → 404', r.status === 404, `status ${r.status}`)

        const R1 = ALIAS_CAT('renombrar')
        await insertar_cat(R1, cats[0])
        const R1_NUEVO = ALIAS_CAT('renombrado')
        r = await post('/admin/alias_categorias/agrupados/renombrar', { alias: R1, nuevo: R1_NUEVO })
        check('Renombre simple sin colision → 200 unido=false',
            r.status === 200 && r.body?.status === true && r.body?.unido === false, JSON.stringify(r.body))

        const C1 = ALIAS_CAT('colision origen')
        const C2 = ALIAS_CAT('colision destino')
        await insertar_cat(C1, cats[0])
        await insertar_cat(C2, cats[1])
        r = await post('/admin/alias_categorias/agrupados/renombrar', { alias: C1, nuevo: C2.toUpperCase() })
        check('Nombre existente (sin distinguir mayusculas) sin unir → 409 ALIAS_EXISTE',
            r.status === 409 && r.body?.code === 'ALIAS_EXISTE' && r.body?.existente === C2, JSON.stringify(r.body))
        const origen_intacto = await global.knex('category_alias').where({ alias: C1 })
        check('Con 409 el origen queda intacto', origen_intacto.length === 1)

        // Union: U1 en cats[0] y cats[1]; U2 en cats[1] y cats[2]; indice apuntando a U1 en cats[1]
        const U1 = ALIAS_CAT('union origen')
        const U2 = ALIAS_CAT('union destino')
        const u1_c0 = await insertar_cat(U1, cats[0])
        const u1_c1 = await insertar_cat(U1, cats[1])
        await insertar_cat(U2, cats[1])
        await insertar_cat(U2, cats[2])
        await global.knex('indices_precios').insert({
            cod_indice: `${MARCA}_union`, descripcion: 'indice union', category_alias_id: u1_c1,
        })
        r = await post('/admin/alias_categorias/agrupados/renombrar', { alias: U1, nuevo: U2, unir: true })
        check('Union con unir=true → 200 unido=true y conserva nombre destino',
            r.status === 200 && r.body?.unido === true && r.body?.alias === U2, JSON.stringify(r.body))
        check('Categoria repetida descartada y una movida',
            r.body?.categorias_repetidas === 1 && r.body?.categorias_movidas === 1, JSON.stringify(r.body))
        const filas_u2 = await global.knex('category_alias').where({ alias: U2 }).select('category_id')
        check('Destino queda con 3 categorias sin repetir',
            filas_u2.length === 3 && new Set(filas_u2.map(f => f.category_id)).size === 3, `${filas_u2.length} filas`)
        const filas_u1 = await global.knex('category_alias').where({ alias: U1 })
        check('El alias origen ya no existe', filas_u1.length === 0)
        const idx = await global.knex('indices_precios').where({ cod_indice: `${MARCA}_union` }).first('category_alias_id')
        const fila_destino_c1 = await global.knex('category_alias').where({ alias: U2, category_id: cats[1] }).first('id')
        check('indices_precios reasignado a la fila destino de la misma categoria',
            idx?.category_alias_id === fila_destino_c1?.id, `origen ${u1_c1} → ${idx?.category_alias_id}`)
        const fila_origen_repetida = await global.knex('category_alias').where({ id: u1_c0 }).first('id')
        check('Fila origen de categoria repetida eliminada', !fila_origen_repetida)
        await global.knex('indices_precios').where({ cod_indice: `${MARCA}_union` }).del()

        // Jerarquia: H es hijo de P; unir P sobre H crearia ciclo
        const P = ALIAS_CAT('padre')
        const H = ALIAS_CAT('hijo')
        await insertar_cat(P, cats[0])
        await insertar_cat(H, cats[1])
        await global.knex('alias_categoria_padre').insert({ alias: H, padre: P })
        r = await post('/admin/alias_categorias/agrupados/renombrar', { alias: P, nuevo: H, unir: true })
        check('Union que genera ciclo en la jerarquia → 400', r.status === 400, `status ${r.status}`)
        const padre_intacto = await global.knex('category_alias').where({ alias: P })
        check('Con 400 por ciclo el padre queda intacto', padre_intacto.length === 1)

        console.log('\n4. Productos: crear / listados...')
        const PR1 = ALIAS_PROD('crear')
        r = await post('/admin/alias_productos/agrupados/crear', { product_ids: [prods[0]] })
        check('Crear sin alias → stat=false con text', r.body?.stat === false && typeof r.body?.text === 'string', JSON.stringify(r.body))
        r = await post('/admin/alias_productos/agrupados/crear', { alias: PR1, product_ids: [] })
        check('Crear sin product_ids → stat=false con text', r.body?.stat === false && typeof r.body?.text === 'string', JSON.stringify(r.body))
        r = await post('/admin/alias_productos/agrupados/crear', { alias: PR1, product_ids: [prods[0], prods[1]] })
        check('Crear con 2 productos → stat=true agregadas=2',
            r.status === 200 && r.body?.stat === true && r.body?.data?.agregadas === 2, JSON.stringify(r.body))

        r = await get(`/admin/alias_productos/agrupados/productos_de?alias=${encodeURIComponent(PR1)}`)
        check('productos_de devuelve los 2 productos del alias',
            r.body?.stat === true && r.body?.data?.rows?.length === 2, JSON.stringify(r.body?.data?.rows?.length))

        r = await get('/admin/alias_productos/agrupados/nombres')
        const nombre_pr1 = (r.body?.data?.rows || []).find(x => x.alias === PR1)
        check('nombres incluye el alias con cantidad=2', nombre_pr1?.cantidad === 2, JSON.stringify(nombre_pr1))

        r = await get('/admin/alias_productos/agrupados/productos?limit=2&page=1')
        check('productos paginado → stat=true con rows, total, page, limit',
            r.body?.stat === true && Array.isArray(r.body?.data?.rows) && r.body.data.rows.length <= 2
            && typeof r.body.data.total === 'number' && r.body.data.page === 1 && r.body.data.limit === 2,
            JSON.stringify(r.body?.data?.total))

        r = await get('/admin/alias_productos/agrupados/productos?sin_alias=1&limit=100')
        const con_alias = new Set((await global.knex('alias_productos').select('product_id')).map(x => String(x.product_id)))
        check('sin_alias=1 no devuelve productos que ya tienen alias',
            r.body?.stat === true && r.body.data.rows.every(p => !con_alias.has(String(p.id))))

        console.log('\n5. Productos: eliminar / renombrar...')
        r = await post('/admin/alias_productos/agrupados/eliminar', {})
        check('Eliminar sin alias → stat=false', r.body?.stat === false, JSON.stringify(r.body))
        r = await post('/admin/alias_productos/agrupados/eliminar', { alias: ALIAS_PROD('inexistente') })
        check('Eliminar alias inexistente → stat=false', r.body?.stat === false && typeof r.body?.text === 'string', JSON.stringify(r.body))

        r = await post('/admin/alias_productos/agrupados/renombrar', { alias: ALIAS_PROD('no existe'), nuevo: ALIAS_PROD('y') })
        check('Renombrar origen inexistente → stat=false', r.body?.stat === false, JSON.stringify(r.body))
        r = await post('/admin/alias_productos/agrupados/renombrar', { alias: PR1 })
        check('Renombrar sin nuevo → stat=false', r.body?.stat === false, JSON.stringify(r.body))

        const Q1 = ALIAS_PROD('union origen')
        const Q2 = ALIAS_PROD('union destino')
        await post('/admin/alias_productos/agrupados/crear', { alias: Q1, product_ids: [prods[0], prods[1]] })
        await post('/admin/alias_productos/agrupados/crear', { alias: Q2, product_ids: [prods[1], prods[2]] })

        r = await post('/admin/alias_productos/agrupados/renombrar', { alias: Q1, nuevo: Q2.toUpperCase() })
        check('Nombre existente sin unir → ALIAS_EXISTE con existente',
            r.body?.stat === false && r.body?.code === 'ALIAS_EXISTE' && r.body?.existente === Q2, JSON.stringify(r.body))
        check('ALIAS_EXISTE responde HTTP 409 (spec de categorias)', r.status === 409, `status HTTP ${r.status}`)

        r = await post('/admin/alias_productos/agrupados/renombrar', { alias: Q1, nuevo: Q2, unir: true })
        check('Union con unir=true → stat=true con data.unido=true',
            r.body?.stat === true && r.body?.data?.unido === true && r.body?.data?.alias === Q2, JSON.stringify(r.body))
        check('Producto repetido descartado (productos_repetidos=1)', r.body?.data?.productos_repetidos === 1, JSON.stringify(r.body))
        const pares = await global.knex('alias_productos').where({ alias: Q2 }).select('product_id')
        check('No se duplica el par (alias, product_id): 3 productos distintos',
            pares.length === 3 && new Set(pares.map(p => String(p.product_id))).size === 3, `${pares.length} filas`)
        const origen_q1 = await global.knex('alias_productos').where({ alias: Q1 })
        check('El alias origen ya no tiene filas', origen_q1.length === 0)

        r = await post('/admin/alias_productos/agrupados/eliminar', { alias: Q2 })
        check('Eliminar alias existente → stat=true con data.eliminadas=3',
            r.body?.stat === true && r.body?.data?.eliminadas === 3, JSON.stringify(r.body))
    } finally {
        srv.close()
        console.log('\n6. Limpieza...')
        await limpiar_datos()
        console.log('   ✓ Datos de prueba eliminados')
    }

    const fallidos = resultados.filter(x => !x.ok)
    console.log('='.repeat(70))
    console.log(`RESULTADO: ${resultados.length - fallidos.length}/${resultados.length} checks OK`)
    if (fallidos.length > 0) {
        fallidos.forEach(f => console.log(`  ✗ ${f.nombre}`))
        process.exit(1)
    }
    console.log('✓ Todos los checks pasaron')
    process.exit(0)
}

main().catch(async (error) => {
    console.error('✗ Error inesperado:', error)
    await limpiar_datos().catch(() => {})
    process.exit(1)
})
