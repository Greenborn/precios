/**
 * Test: orden por defecto y filtros por dia de GET /list (routes/preciosComunitarios.js).
 * Consultas de knex (dialecto mysql2) sobre SQLite en memoria (node:sqlite). sso simulado.
 *
 * Uso: node back/test_listado_precios_fecha.js
 */

const assert = require('assert')
const express = require('express')
const { DatabaseSync } = require('node:sqlite')
const Knex = require('knex')
const ClienteMysql = require('knex/lib/dialects/mysql2')

// ---------- knex sobre SQLite en memoria ----------
const db = new DatabaseSync(':memory:')
class ClienteMemoria extends ClienteMysql {
    _driver() { return {} }
    async acquireRawConnection() { return {} }
    async destroyRawConnection() {}
    validateConnection() { return true }
    async _query(conexion, obj) {
        const args = (obj.bindings || []).map((v) => (v instanceof Date ? v.toISOString() : typeof v === 'boolean' ? Number(v) : v))
        const sentencia = db.prepare(obj.sql)
        obj.response = /^\s*select/i.test(obj.sql)
            ? [sentencia.all(...args).map((f) => ({ ...f })), []]
            : [{ affectedRows: Number(sentencia.run(...args).changes) }, []]
        return obj
    }
}
global.knex = Knex({ client: ClienteMemoria, connection: {}, pool: { min: 0, max: 1 } })

function simular(ruta, exports) {
    const archivo = require.resolve(ruta)
    require.cache[archivo] = { id: archivo, filename: archivo, loaded: true, exports }
}
simular('./sso', { requirePermission: () => (req, res, next) => next() })

db.exec(`
CREATE TABLE price (id TEXT PRIMARY KEY, product_id TEXT, branch_id INTEGER, price REAL, date_time TEXT, user_id INTEGER);
CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE branch (id INTEGER PRIMARY KEY, enterprise_id INTEGER);
CREATE TABLE enterprice (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE usuarios (id INTEGER PRIMARY KEY, name TEXT, email TEXT);
CREATE VIEW v_precios_comunitarios AS SELECT price.id, price.date_time, price.price, price.product_id, price.branch_id, price.user_id, pr.name AS product_name, e.name AS empresa_name, u.name AS cargado_por, u.email AS user_email FROM price LEFT JOIN products pr ON pr.id = price.product_id LEFT JOIN branch b ON b.id = price.branch_id LEFT JOIN enterprice e ON e.id = b.enterprise_id LEFT JOIN usuarios u ON u.id = price.user_id WHERE price.user_id IS NOT NULL;
INSERT INTO price (id, price, date_time, user_id) VALUES
  ('a', 3, '2026-01-09 23:59:59', 1), ('b', 1, '2026-01-10 00:00:00', 1), ('c', 5, '2026-01-10 18:30:00', 1),
  ('d', 2, '2026-01-10 23:59:59', 1), ('e', 4, '2026-01-11 00:00:00', 1), ('x', 9, '2026-01-10 12:00:00', NULL);
`)

const app = express()
app.use(require('./routes/preciosComunitarios'))
const servidor = app.listen(0)

async function listar(params) {
    const r = await fetch(`http://127.0.0.1:${servidor.address().port}/list?${new URLSearchParams(params)}`)
    const cuerpo = await r.json()
    if (r.status !== 200) return r.status
    assert.strictEqual(cuerpo.data.totalRecords, cuerpo.data.rows.length)
    return cuerpo.data.rows.map((f) => f.id).join('')
}
const filtrar = (date_time) => listar({ filters: JSON.stringify({ date_time }) })
const D = '2026-01-10'

;(async () => {
    try {
        assert.strictEqual(await listar({}), 'edcba')
        assert.strictEqual(await listar({ sortField: '' }), 'edcba')
        assert.strictEqual(await listar({ sortOrder: 'asc' }), 'abcde')
        assert.strictEqual(await listar({ sortField: 'date_time', sortOrder: 'asc' }), 'abcde')
        assert.strictEqual(await listar({ sortField: 'price' }), 'bdaec')
        assert.strictEqual(await filtrar(D), 'dcb')
        assert.strictEqual(await filtrar({ op: 'igual', valor: D }), 'dcb')
        assert.strictEqual(await filtrar({ op: 'distinto', valor: D }), 'ea')
        assert.strictEqual(await filtrar({ op: 'en', valor: [D] }), 'dcb')
        assert.strictEqual(await filtrar({ op: 'en', valor: [D, '2026-01-09 23:59:59'] }), 'dcba')
        assert.strictEqual(await filtrar({ op: 'rango', desde: D, hasta: D }), 'dcb')
        assert.strictEqual(await filtrar({ op: 'rango', hasta: D }), 'dcba')
        assert.strictEqual(await filtrar({ op: 'rango', desde: D }), 'edcb')
        assert.strictEqual(await filtrar({ op: 'igual', valor: '2026-01-10 18:30:00' }), 'c')
        assert.strictEqual(await filtrar({ op: 'igual', valor: 'xx' }), 400)
        assert.strictEqual(await filtrar({ op: 'en', valor: [] }), 400)
        assert.strictEqual(await listar({ filters: '{mal' }), 400)
        console.log('OK')
    } catch (e) {
        process.exitCode = 1
        console.log(e)
    } finally {
        servidor.close()
        await global.knex.destroy()
    }
})()
