/**
 * Test: una carga fechada en un dia anterior no reemplaza al precio vigente
 * (price_today, buscador y caches); `price` guarda todas las cargas.
 *
 * Usa registrar_precio_usuario real sobre SQLite en memoria (node:sqlite). No requiere base de datos.
 *
 * Uso: node back/test_precio_vigente_fecha.js
 */

const assert = require('assert')
const { DatabaseSync } = require('node:sqlite')
const Knex = require('knex')
const ClienteMysql = require('knex/lib/dialects/mysql2')

const db = new DatabaseSync(':memory:')
class ClienteMemoria extends ClienteMysql {
    _driver() { return {} }
    async acquireRawConnection() { return {} }
    async destroyRawConnection() {}
    validateConnection() { return true }
    async _query(conexion, obj) {
        const args = (obj.bindings || []).map((v) => (v instanceof Date ? v.toISOString() : v === undefined ? null : v))
        const sentencia = db.prepare(obj.sql)
        if (/^\s*select/i.test(obj.sql)) obj.response = [sentencia.all(...args).map((f) => ({ ...f })), []]
        else obj.response = [{ affectedRows: Number(sentencia.run(...args).changes) }, []]
        return obj
    }
}
global.knex = Knex({ client: ClienteMemoria, connection: {}, pool: { min: 0, max: 1 } })

const COLUMNAS = 'product_id TEXT, branch_id INTEGER, price REAL, date_time TEXT, time TEXT, es_oferta INTEGER, confiabilidad INTEGER, notas TEXT, url TEXT, user_id INTEGER, user_nombre TEXT, user_apellido TEXT'
db.exec(`
CREATE TABLE price (id TEXT PRIMARY KEY, ${COLUMNAS});
CREATE TABLE price_today (id TEXT PRIMARY KEY, price_id TEXT, product_name TEXT, ${COLUMNAS});
CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE product_category (product_id TEXT, category_id INTEGER);
CREATE TABLE branch_category (branch_id INTEGER, category_id TEXT, creado_el TEXT, actualizado_el TEXT);
INSERT INTO products VALUES ('p1', 'Arroz');
`)

global.precios_diccio = {}
global.products_category_diccio = { by_product_id: { p1: [5] }, by_category_id: {} }

const buscador = require('./controllers/busqueda_productos')
const { registrar_precio_usuario } = require('./routes/productos')

// Hoy o hace `dias` dias, a la hora local indicada
const fecha = (dias, hora) => {
    const d = new Date()
    d.setDate(d.getDate() - dias)
    d.setHours(hora, 0, 0, 0)
    return d
}

;(async () => {
    const salida = console.log
    console.log = () => {}
    const cargar = async (precio, cuando) => assert.ok(await registrar_precio_usuario({ id: 1 }, 'p1', 1, precio, cuando, 'n'))
    const vigente = async (precio) => {
        assert.deepStrictEqual((await global.knex('price_today')).map((r) => r.price), [precio])
        assert.deepStrictEqual(buscador.busqueda_ranking('arroz').map((r) => r.price), [precio])
        assert.deepStrictEqual(global.precios_diccio.p1.map((r) => r.price), [precio])
        assert.deepStrictEqual(global.products_category_diccio.by_category_id[5].map((r) => r.price), [precio])
    }

    await cargar(10, fecha(1, 12))
    await vigente(10)
    await cargar(20, fecha(0, 15)) // un dia posterior reemplaza
    await vigente(20)
    await cargar(30, fecha(1, 12)) // un dia anterior no
    await vigente(20)
    await cargar(40, fecha(0, 12)) // mismo dia con hora anterior si
    await vigente(40)
    assert.strictEqual((await global.knex('price')).length, 4)
    salida('OK    precio vigente segun el dia de la carga')
})().catch((e) => {
    process.stderr.write(`FAIL  ${e.stack}\n`)
    process.exitCode = 1
}).finally(() => global.knex.destroy())
