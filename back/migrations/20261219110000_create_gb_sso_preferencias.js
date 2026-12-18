// Tabla de preferencias de usuario que usa el paquete SSO (sso.preferencias).
// Clave/valor por usuario; el valor se guarda como JSON en texto.
// Único (user_id, clave): una sola preferencia por usuario y clave.
exports.up = async function (knex) {
  if (!(await knex.schema.hasTable('gb_sso_preferencias'))) {
    await knex.schema.createTable('gb_sso_preferencias', (t) => {
      t.increments('id').primary()
      t.integer('user_id').unsigned().notNullable()
        .references('id').inTable('usuarios').onDelete('CASCADE')
      t.string('clave', 191).notNullable()
      t.text('valor', 'longtext').notNullable()
      t.dateTime('updated_at').notNullable().defaultTo(knex.fn.now())
      t.unique(['user_id', 'clave'])
    })
  }
}

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('gb_sso_preferencias')
}
