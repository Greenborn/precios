// category_alias guarda ademas el nombre de la categoria referenciada (copia de category.name).
// Se completa desde category para las filas existentes. Al renombrar una categoria,
// categoriasAdmin.js PUT /put_one actualiza tambien category_alias.category_name.
exports.up = async function (knex) {
  await knex.schema.alterTable('category_alias', function (table) {
    table.string('category_name', 255).nullable();
  });
  await knex.raw(`
    UPDATE category_alias ca
    JOIN category c ON c.id = ca.category_id
    SET ca.category_name = c.name
  `);
  await knex.schema.alterTable('category_alias', function (table) {
    table.string('category_name', 255).notNullable().alter();
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('category_alias', function (table) {
    table.dropColumn('category_name');
  });
};
