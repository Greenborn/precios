// El precio comunitario no reemplaza al del negocio (SQLite en memoria)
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
const knex = Knex({ client: ClienteMemoria, connection: {}, pool: { min: 0, max: 1 } })
const precios_negocio = require('./controllers/precios_negocio')

async function main() {
  await knex.schema.createTable('branch', t => { t.integer('id'); t.integer('propietario_id') })
  await knex.schema.createTable('products', t => { t.string('id'); t.string('name') })
  await knex.schema.createTable('price', t => {
    for (const c of ['id', 'product_id', 'date_time', 'time', 'notas', 'url', 'user_nombre', 'user_apellido']) t.string(c)
    for (const c of ['price', 'branch_id', 'es_oferta', 'confiabilidad', 'user_id']) t.integer(c)
  })
  await knex.schema.createTable('precios_negocio', t => {
    for (const c of ['id', 'product_id', 'date_time']) t.string(c)
    for (const c of ['usuario_id', 'branch_id']) t.integer(c)
  })
  await knex('branch').insert({ id: 1, propietario_id: 10 })
  await knex('products').insert([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])
  const hoy = new Date().toISOString()
  const fila = (id, product_id, price, user_id, date_time) => ({ id, product_id, price, user_id, date_time, branch_id: 1 })
  await knex('price').insert([
    fila('1', 'a', 100, 10, '2020-01-01T00:00:00.000Z'),
    fila('2', 'a', 80, 20, hoy),
    fila('3', 'b', 50, 20, hoy),
  ])
  await knex('precios_negocio').insert({ id: '1', product_id: 'a', usuario_id: 10, branch_id: 1, date_time: '2020-01-01T00:00:00.000Z' })
  // Un precio sin autor (importado) no cuenta como precio del negocio, aunque sea más nuevo
  await knex('price').insert(fila('4', 'a', 999, null, hoy))
  await precios_negocio.cargar_ids(knex)

  const a = await precios_negocio.ultimo_precio(knex, 'a', 1)
  assert.strictEqual(a.price, 100)
  assert.strictEqual(a.comunitario.price, 80)
  const b = await precios_negocio.ultimo_precio(knex, 'b', 1)
  assert.strictEqual(b.es_comunitario, true)
  const todos = await precios_negocio.ultimos_precios(knex)
  assert.deepStrictEqual(todos.map(r => r.price).sort((x, y) => x - y), [50, 100])

  await knex('price').where('user_id', 20).update({ date_time: '2020-02-01T00:00:00.000Z' })
  assert.strictEqual((await precios_negocio.ultimo_precio(knex, 'a', 1)).comunitario, null)
  assert.strictEqual(await precios_negocio.ultimo_precio(knex, 'b', 1), undefined)
  console.log('OK')
}
main().then(() => knex.destroy()).catch(e => { console.error(e); process.exit(1) })
