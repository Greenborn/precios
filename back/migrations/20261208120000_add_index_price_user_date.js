// Índice para el ABM de precios comunitarios y "mis precios": filtran price por user_id y
// ordenan por date_time. Sin él se recorre la tabla completa. Idempotente.
const INDICE = 'price_user_fecha_idx'

async function existe (knex) {
  const [filas] = await knex.raw('SHOW INDEX FROM price WHERE Key_name = ?', [INDICE])
  return filas.length > 0
}

exports.up = async function (knex) {
  if (await existe(knex)) return
  await knex.schema.alterTable('price', (t) => t.index(['user_id', 'date_time'], INDICE))
}

exports.down = async function (knex) {
  if (!(await existe(knex))) return
  await knex.schema.alterTable('price', (t) => t.dropIndex(['user_id', 'date_time'], INDICE))
}
