// Origen del alta de cada local: 'colaborativa' (formulario comunitario), 'usuario'
// (desde su propia cuenta) o 'importacion' (carga masiva del administrador vía API key).
const NOTA_FORMULARIO = 'Precios de la Gente - cargado por formulario comunitario'

exports.up = async function (knex) {
  if (!(await knex.schema.hasColumn('branch', 'origen'))) {
    await knex.schema.alterTable('branch', (t) => {
      t.string('origen', 20).nullable().defaultTo(null)
    })
  }

  // Locales previos: el origen no quedó registrado, se deduce.
  await knex('branch').whereNull('origen').whereNotNull('propietario_id').update({ origen: 'usuario' })
  // Colaborativa: todos sus precios históricos vienen del formulario comunitario
  // Una sola pasada sobre `price` (tabla grande, sin índice por branch_id)
  await knex.raw(`
    UPDATE branch b
    JOIN (
      SELECT branch_id FROM price GROUP BY branch_id HAVING SUM(NOT (notas <=> ?)) = 0
    ) f ON f.branch_id = b.id
    SET b.origen = 'colaborativa'
    WHERE b.origen IS NULL
  `, [NOTA_FORMULARIO])
  await knex('branch').whereNull('origen').update({ origen: 'importacion' })
}

exports.down = async function (knex) {
  if (await knex.schema.hasColumn('branch', 'origen')) {
    await knex.schema.alterTable('branch', (t) => t.dropColumn('origen'))
  }
}
