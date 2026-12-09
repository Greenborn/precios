// Vista para el listado administrativo de precios comunitarios (precios cargados por
// usuarios). ALGORITHM=MERGE: el filtro y el orden se resuelven sobre price, usando el
// índice price(user_id, date_time).
exports.up = async function (knex) {
  await knex.raw(`
    CREATE OR REPLACE ALGORITHM=MERGE SQL SECURITY INVOKER VIEW v_precios_comunitarios AS
    SELECT price.id, price.date_time, price.price, price.product_id, price.branch_id, price.user_id,
           pr.name AS product_name, e.name AS empresa_name,
           u.name AS cargado_por, u.email AS user_email
      FROM price
      LEFT JOIN products pr ON pr.id = price.product_id
      LEFT JOIN branch b ON b.id = price.branch_id
      LEFT JOIN enterprice e ON e.id = b.enterprise_id
      LEFT JOIN usuarios u ON u.id = price.user_id
     WHERE price.user_id IS NOT NULL
  `)
}

exports.down = async function (knex) {
  await knex.raw('DROP VIEW IF EXISTS v_precios_comunitarios')
}
