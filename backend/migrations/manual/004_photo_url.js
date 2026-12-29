const { restoreFromBackup } = require('../helpers');

/** As fotos passaram para barber_photos em boot/006. */
exports.up = async (knex) => {
  if (!(await knex.schema.hasColumn('barbers', 'photo_url'))) return;

  const [missing] = await knex.raw(`
    SELECT b.user_id
    FROM barbers b
    LEFT JOIN barber_photos p ON p.barber_id = b.user_id
    WHERE b.photo_url <> '' AND p.barber_id IS NULL
  `);
  if (missing.length > 0) {
    const ids = missing.map(({ user_id: id }) => id).join(', ');
    throw new Error(`Fotos que não puderam ser copiadas, dos barbeiros de id ${ids}. Envie de novo ou limpe barbers.photo_url.`);
  }

  await knex.raw('ALTER TABLE barbers DROP COLUMN photo_url');
};

exports.down = restoreFromBackup;
