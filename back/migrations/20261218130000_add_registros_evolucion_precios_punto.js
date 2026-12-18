// Cantidad de registros de price por mes y marca de mes valido (con muestra suficiente
// para entrar al indice). Los meses no validos se guardan igual para el grafico de registros.
exports.up = async function (knex) {
  if (!(await knex.schema.hasColumn('evolucion_precios_punto', 'registros'))) {
    await knex.schema.alterTable('evolucion_precios_punto', (t) => {
      t.bigInteger('registros').notNullable().defaultTo(0)
      t.boolean('valido').notNullable().defaultTo(true)
    })
  }
}

exports.down = async function (knex) {
  if (await knex.schema.hasColumn('evolucion_precios_punto', 'registros')) {
    await knex.schema.alterTable('evolucion_precios_punto', (t) => { t.dropColumn('registros'); t.dropColumn('valido') })
  }
}
