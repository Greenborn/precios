// Jerarquia de alias de categorias. Un alias (nombre) se comparte entre N categorias
// (filas de `category_alias`), por eso la jerarquia se guarda a nivel de nombre de alias:
// una fila por alias que tiene padre. Sin fila = alias raiz.
// `padre` referencia a otro alias (mismo nombre exacto). Al borrar el padre, los hijos
// quedan en raiz (SET NULL). Los ciclos se validan en la ruta, no en la base.
exports.up = async function (knex) {
  await knex.schema.createTable('alias_categoria_padre', function (table) {
    table.string('alias', 255).primary();
    table.string('padre', 255).nullable();
    table.foreign('padre').references('alias').inTable('alias_categoria_padre')
      .onUpdate('CASCADE').onDelete('SET NULL');
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('alias_categoria_padre');
};
