// products.nombre_interno: nombre interno opcional del producto (puede ser nulo).
// Al unir alias (alias_productos/agrupados/unir) pasa a ser el alias que agrupa los productos.
exports.up = async function (knex) {
  await knex.schema.alterTable('products', function (table) {
    table.string('nombre_interno', 1024).nullable();
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('products', function (table) {
    table.dropColumn('nombre_interno');
  });
};
