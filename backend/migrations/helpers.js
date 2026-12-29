const TABLE_OPTIONS = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

const hasIndex = async (knex, table, name) => {
  const [indexes] = await knex.raw('SHOW INDEX FROM ?? WHERE Key_name = ?', [table, name]);
  return indexes.length > 0;
};

/**
 * Impede no banco dois atendimentos ativos do mesmo barbeiro no mesmo horário.
 * Fora dos status ativos a expressão é nula, e o índice aceita nulos repetidos.
 */
const addUniqueActiveSlot = async (knex) => {
  if (await hasIndex(knex, 'appointments', 'uk_active_slot')) return;

  // O MariaDB, que vem no XAMPP, não tem índice sobre expressão. Lá vale só a reserva da agenda
  const [[{ version }]] = await knex.raw('SELECT VERSION() AS version');
  if (version.includes('MariaDB')) return;

  await knex.raw(`
    ALTER TABLE appointments
      ADD UNIQUE KEY uk_active_slot
        ((IF(status IN ('pending', 'confirmed'), barber_id, NULL)), date, time)
  `);
};

/** O knex exige uma volta em cada migração. Aqui ela é sempre pelo backup. */
const restoreFromBackup = async () => {
  throw new Error('Esta migração não tem volta automática: restaure o backup do banco.');
};

module.exports = { TABLE_OPTIONS, addUniqueActiveSlot, hasIndex, restoreFromBackup };
