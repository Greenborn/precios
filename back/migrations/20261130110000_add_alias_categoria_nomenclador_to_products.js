// products.alias_categoria_nomenclador: alias de categoria (category_alias.alias) asignado
// desde la vista "Productos Cat Nominal". Nulo hasta que se relaciona.
exports.up = async function (knex) {
  await knex.schema.alterTable('products', function (table) {
    table.string('alias_categoria_nomenclador', 255).nullable();
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('products', function (table) {
    table.dropColumn('alias_categoria_nomenclador');
  });
};
