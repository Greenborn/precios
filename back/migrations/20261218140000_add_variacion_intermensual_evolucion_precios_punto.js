// Variacion intermensual (mediana de cocientes p1/p0) por mes, para el grafico de barras.
exports.up = async function (knex) {
  if (!(await knex.schema.hasColumn('evolucion_precios_punto', 'variacion_intermensual_pct'))) {
    await knex.schema.alterTable('evolucion_precios_punto', (t) => {
      t.double('variacion_intermensual_pct').notNullable().defaultTo(0)
    })
  }
}

exports.down = async function (knex) {
  if (await knex.schema.hasColumn('evolucion_precios_punto', 'variacion_intermensual_pct')) {
    await knex.schema.alterTable('evolucion_precios_punto', (t) => { t.dropColumn('variacion_intermensual_pct') })
  }
}
