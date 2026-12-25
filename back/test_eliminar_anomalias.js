/**
 * Test: eliminación de precios anómalos seleccionados (routes/preciosAnomalosAdmin.js, POST /eliminar)
 *
 * Cubre:
 * - modo 'actual' borra el precio anómalo de `price` y su fila de precios_anomalos.
 * - modo 'anterior' borra el precio de referencia (price_id_anterior) y la anomalía; el precio
 *   anómalo se conserva.
 * - Precios sin user_id (scraping) también se eliminan.
 * - Un precio que ya no existe (404) no corta el proceso: se limpia la anomalía igual.
 * - Anomalía sin referencia en modo 'anterior': no se borra y se cuenta aparte.
 * - Modo o ids inválidos se rechazan sin tocar la base.
 *
 * Usa un knex falso en memoria y monta el router real sobre express en un puerto efimero.
 * No requiere base de datos.
 *
 * Uso: node back/test_eliminar_anomalias.js
 * Sale con codigo distinto de cero si algun caso falla.
 */

const assert = require('assert')
const express = require('express')

// ---------- modulos simulados ----------
function simular(ruta, exports) {
    const archivo = require.resolve(ruta)
    require.cache[archivo] = { id: archivo, filename: archivo, loaded: true, exports }
}
const buscador = []
simular('./sso', { requirePermission: () => (req, res, next) => next() })
simular('./controllers/busqueda_productos', {
    agregar_a_buscador: (d) => buscador.push(['agregar', d.price_id]),
    eliminar_de_buscador: (p, b) => buscador.push(['eliminar', p, b]),
})
simular('./controllers/sync_cache', { actualizar_precio: async () => {} })

// ---------- knex falso ----------
let tablas = {}
let consultas = []
function reset() {
    const ahora = Date.now()
    tablas = {
        price: [
            { id: 'p-anomalo-1', product_id: 'prod-1', branch_id: 1, user_id: 7, price: 900, date_time: new Date(ahora - 1000) },
            { id: 'p-ref-1', product_id: 'prod-1', branch_id: 1, user_id: 7, price: 50, date_time: new Date(ahora - 3000) },
            { id: 'p-anomalo-2', product_id: 'prod-2', branch_id: 1, user_id: null, price: 800, date_time: new Date(ahora - 1000) },
            { id: 'p-ref-2', product_id: 'prod-2', branch_id: 1, user_id: null, price: 40, date_time: new Date(ahora - 3000) },
            { id: 'p-anomalo-3', product_id: 'prod-3', branch_id: 1, user_id: 7, price: 700, date_time: new Date(ahora - 1000) },
        ],
        price_today: [],
        products: [{ id: 'prod-1', name: 'Producto 1' }],
        precios_negocio: [],
        precios_anomalos: [
            { id: 1, price_id: 'p-anomalo-1', price_id_anterior: 'p-ref-1', product_id: 'prod-1', branch_id: 1 },
            { id: 2, price_id: 'p-anomalo-2', price_id_anterior: 'p-ref-2', product_id: 'prod-2', branch_id: 1 },
            { id: 3, price_id: 'p-anomalo-3', price_id_anterior: null, product_id: 'prod-3', branch_id: 1 },
            { id: 4, price_id: 'p-fantasma', price_id_anterior: 'p-ref-fantasma', product_id: 'prod-4', branch_id: 1 },
        ],
    }
    consultas = []
    buscador.length = 0
    global.precios_diccio = {}
    global.products_category_diccio = { by_product_id: {}, by_category_id: {} }
}

// Compara como MySQL: número contra texto se compara convirtiendo el texto.
const igual = (celda, v) => {
    if (typeof v === 'number' && typeof celda === 'string') return parseFloat(celda) === v
    if (typeof v === 'string' && typeof celda === 'number') return Number(v) === celda
    return celda === v
}

function consulta(tabla) {
    let filtro = {}
    const filas = () => tablas[tabla].filter((f) => Object.entries(filtro).every(([k, v]) => igual(f[k], v)))
    return {
        where(a, b) {
            const nuevo = typeof a === 'object' ? a : { [a]: b }
            consultas.push({ tabla, filtro: nuevo })
            Object.assign(filtro, nuevo)
            return this
        },
        orderBy() { return this },
        async first() { return filas()[0] },
        async del() { const r = filas(); tablas[tabla] = tablas[tabla].filter((f) => !r.includes(f)); return r.length },
        async update(cambios) { const r = filas(); r.forEach((f) => Object.assign(f, cambios)); return r.length },
    }
}
global.knex = (tabla) => consulta(tabla)
global.knex.client = { config: { client: 'mysql2' } }
global.knex.transaction = async () => Object.assign((t) => consulta(t), { commit: async () => {}, rollback: async () => {} })

// ---------- servidor de prueba ----------
const router = require('./routes/preciosAnomalosAdmin')
const app = express()
app.use(express.json())
app.use('/', router)
const servidor = app.listen(0)
const base = `http://127.0.0.1:${servidor.address().port}`

async function eliminar(body) {
    const r = await fetch(`${base}/eliminar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    return { status: r.status, json: await r.json() }
}
const precios = () => tablas.price.map((f) => f.id).sort()
const anomalias = () => tablas.precios_anomalos.map((f) => f.id).sort()

let fallos = 0
async function caso(nombre, fn) {
    try {
        reset()
        await fn()
        console.log(`OK    ${nombre}`)
    } catch (e) {
        fallos++
        console.log(`FAIL  ${nombre}`)
        console.log(`      ${String(e.message).split('\n').join('\n      ')}`)
    }
}

;(async () => {
    await caso("modo 'actual' borra el precio anómalo y su anomalía", async () => {
        const r = await eliminar({ ids: [1], modo: 'actual' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.eliminadas_anomalias, 1)
        assert.strictEqual(r.json.data.eliminados_precios, 1)
        assert.ok(!precios().includes('p-anomalo-1'), 'el precio anómalo sigue en price')
        assert.ok(precios().includes('p-ref-1'), 'el precio de referencia no debía tocarse')
        assert.ok(!anomalias().includes(1), 'la anomalía sigue en la tabla')
    })

    await caso("modo 'anterior' borra el precio de referencia y la anomalía; conserva el anómalo", async () => {
        const r = await eliminar({ ids: [1], modo: 'anterior' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.eliminados_precios, 1)
        assert.ok(!precios().includes('p-ref-1'), 'el precio de referencia sigue en price')
        assert.ok(precios().includes('p-anomalo-1'), 'el precio anómalo no debía borrarse')
        assert.ok(!anomalias().includes(1), 'la anomalía sigue en la tabla')
    })

    await caso('precio sin user_id (scraping) también se elimina', async () => {
        const r = await eliminar({ ids: [2], modo: 'actual' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.eliminados_precios, 1)
        assert.ok(!precios().includes('p-anomalo-2'))
    })

    await caso('precio ya inexistente: se limpia la anomalía igual', async () => {
        const r = await eliminar({ ids: [4], modo: 'anterior' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.precios_ya_inexistentes, 1)
        assert.strictEqual(r.json.data.eliminadas_anomalias, 1)
        assert.ok(!anomalias().includes(4))
    })

    await caso("modo 'anterior' sin referencia: la anomalía se conserva", async () => {
        const r = await eliminar({ ids: [3], modo: 'anterior' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.sin_precio_anterior, 1)
        assert.strictEqual(r.json.data.eliminadas_anomalias, 0)
        assert.ok(anomalias().includes(3))
        assert.ok(precios().includes('p-anomalo-3'))
    })

    await caso("modo 'ambos' borra el precio anómalo, el de referencia y la anomalía", async () => {
        const r = await eliminar({ ids: [1], modo: 'ambos' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.eliminados_precios, 2)
        assert.strictEqual(r.json.data.eliminadas_anomalias, 1)
        assert.ok(!precios().includes('p-anomalo-1'), 'el precio anómalo sigue en price')
        assert.ok(!precios().includes('p-ref-1'), 'el precio de referencia sigue en price')
        assert.ok(!anomalias().includes(1), 'la anomalía sigue en la tabla')
        assert.ok(precios().includes('p-anomalo-2'), 'no debía tocar otras anomalías')
    })

    await caso("modo 'ambos' sin referencia: la anomalía y su precio se conservan", async () => {
        const r = await eliminar({ ids: [3], modo: 'ambos' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.sin_precio_anterior, 1)
        assert.strictEqual(r.json.data.eliminadas_anomalias, 0)
        assert.ok(anomalias().includes(3))
        assert.ok(precios().includes('p-anomalo-3'))
    })

    await caso("modo 'ambos' con precios ya inexistentes: limpia la fila igual", async () => {
        const r = await eliminar({ ids: [4], modo: 'ambos' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.precios_ya_inexistentes, 2)
        assert.strictEqual(r.json.data.eliminadas_anomalias, 1)
        assert.ok(!anomalias().includes(4))
    })

    await caso('varios ids: cada anomalía se borra con su precio', async () => {
        const r = await eliminar({ ids: [1, 2, 3], modo: 'actual' })
        assert.strictEqual(r.json.stat, true, JSON.stringify(r.json))
        assert.strictEqual(r.json.data.eliminadas_anomalias, 3)
        assert.deepStrictEqual(anomalias(), [4])
        assert.deepStrictEqual(precios(), ['p-ref-1', 'p-ref-2'])
    })

    await caso('modo inválido se rechaza sin tocar la base', async () => {
        const r = await eliminar({ ids: [1], modo: 'todo' })
        assert.strictEqual(r.json.stat, false)
        assert.strictEqual(consultas.filter((c) => c.tabla === 'price').length, 0)
        assert.strictEqual(tablas.precios_anomalos.length, 4)
    })

    await caso('ids inválidos se descartan; si no queda ninguno se rechaza', async () => {
        const r = await eliminar({ ids: ['abc', -1, 0, '1.5'], modo: 'actual' })
        assert.strictEqual(r.json.stat, false)
        assert.strictEqual(tablas.precios_anomalos.length, 4)
    })

    servidor.close()
    console.log(fallos ? `\n${fallos} caso(s) fallaron` : '\nTodos los casos OK')
    process.exit(fallos ? 1 : 0)
})()
