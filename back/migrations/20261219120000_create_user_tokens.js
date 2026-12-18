// Tokens de sesión locales que emite el paquete SSO (localLogin) y valida sso.authMiddleware.
// Reemplaza el JWT propio (helpers/auth.js): el token es opaco, se revoca en /user/logout
// y vence según expires_at (8 h, igual que el JWT anterior).
exports.up = async function (knex) {
  if (!(await knex.schema.hasTable('user_tokens'))) {
    await knex.schema.createTable('user_tokens', (t) => {
      t.increments('id').primary()
      t.string('token', 128).notNullable().unique()
      t.integer('user_id').unsigned().notNullable()
        .references('id').inTable('usuarios').onDelete('CASCADE')
      t.boolean('is_active').notNullable().defaultTo(true)
      t.dateTime('expires_at').nullable()
      t.dateTime('last_used_at').nullable()
      t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
      t.index(['user_id'])
    })
  }
}

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('user_tokens')
}
