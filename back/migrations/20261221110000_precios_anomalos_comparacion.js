// Precios anómalos: registra también el id y la URL de ambos registros comparados
// (el anómalo y el precio anterior de referencia), para verificarlos desde la vista.
exports.up = async function (knex) {
  await knex.schema.alterTable('precios_anomalos', (t) => {
    t.string('price_id_anterior', 36).nullable()
    t.text('url').nullable()          // URL del registro anómalo
    t.text('url_anterior').nullable() // URL del registro anterior de referencia
  })
}

exports.down = async function (knex) {
  await knex.schema.alterTable('precios_anomalos', (t) => {
    t.dropColumn('price_id_anterior')
    t.dropColumn('url')
    t.dropColumn('url_anterior')
  })
}
