// La FK de `padre` a alias_categoria_padre.alias no sirve: el alias padre solo tiene fila
// si tiene padre propio, asi que asignar un padre raiz violaba la FK (500). La existencia
// del padre la valida la ruta PUT /agrupados/padre contra category_alias.
exports.up = async function (knex) {
  await knex.schema.alterTable('alias_categoria_padre', function (table) {
    table.dropForeign('padre');
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('alias_categoria_padre', function (table) {
    table.foreign('padre').references('alias').inTable('alias_categoria_padre')
      .onUpdate('CASCADE').onDelete('SET NULL');
  });
};
