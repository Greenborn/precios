// Tablas del analisis "Evolucion de precios" (Estadisticas, panel admin).
// - evolucion_precios_job: una corrida del analisis (estado + progreso en tiempo real).
// - evolucion_precios_punto: un punto mensual de la serie resultante de cada corrida.
exports.up = async function (knex) {
  if (!(await knex.schema.hasTable('evolucion_precios_job'))) {
    await knex.schema.createTable('evolucion_precios_job', (t) => {
      t.increments('id').primary()
      // pendiente | ejecutando | finalizado | error | cancelado
      t.string('estado', 20).notNullable().defaultTo('pendiente')
      t.integer('total_periodos').notNullable().defaultTo(0)
      t.integer('periodos_procesados').notNullable().defaultTo(0)
      t.string('periodo_actual', 7).nullable()
      t.string('mensaje', 500).nullable()
      t.boolean('cancelar').notNullable().defaultTo(false)
      t.integer('usuario_id').nullable()
      t.dateTime('iniciado_en').nullable()
      t.dateTime('finalizado_en').nullable()
      t.dateTime('creado_en').notNullable().defaultTo(knex.fn.now())
    })
  }
  if (!(await knex.schema.hasTable('evolucion_precios_punto'))) {
    await knex.schema.createTable('evolucion_precios_punto', (t) => {
      t.increments('id').primary()
      t.integer('job_id').notNullable().index()
      t.string('periodo', 7).notNullable() // YYYY-MM
      t.integer('productos_comparados').notNullable().defaultTo(0)
      t.integer('productos_periodo').notNullable().defaultTo(0)
      t.double('variacion_pct').notNullable().defaultTo(0) // vs periodo anterior
      t.double('indice').notNullable().defaultTo(100)      // encadenado, base 100 = primer periodo
      t.unique(['job_id', 'periodo'])
    })
  }
}

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('evolucion_precios_punto')
  await knex.schema.dropTableIfExists('evolucion_precios_job')
}
