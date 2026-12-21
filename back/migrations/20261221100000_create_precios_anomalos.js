// Precios anómalos detectados en `price` (panel admin > Precios anómalos).
// Por ahora solo se detectan y se registran: no se borra ni se modifica ningún precio.
// La eliminación se incorporará en una etapa posterior sobre esta misma tabla.
// price_id es único: volver a ejecutar la detección no duplica filas.
exports.up = async function (knex) {
  if (!(await knex.schema.hasTable('precios_anomalos'))) {
    await knex.schema.createTable('precios_anomalos', (t) => {
      t.increments('id').primary()
      t.string('price_id', 36).notNullable().unique()   // id del registro anómalo en price
      t.string('product_id', 64).notNullable()
      t.integer('branch_id').notNullable().index()
      t.integer('user_id').nullable()
      t.decimal('price', 14, 2).notNullable()           // precio anómalo
      t.decimal('precio_anterior', 14, 2).notNullable() // último precio válido previo del mismo producto+local
      t.dateTime('precio_anterior_fecha').nullable()
      t.dateTime('date_time').notNullable()             // fecha del precio anómalo
      t.double('ratio').notNullable()                   // precio / precio_anterior
      t.dateTime('detectado_en').notNullable().defaultTo(knex.fn.now())
    })
  }
}

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('precios_anomalos')
}
