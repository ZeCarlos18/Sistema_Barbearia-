const { addUniqueActiveSlot, restoreFromBackup } = require('../helpers');

/** Chaves de appointments que, ao apagar um barbeiro ou um serviço, levariam junto o histórico. */
const findCascadingKeys = async (knex) => {
  const [keys] = await knex.raw(`
    SELECT k.CONSTRAINT_NAME AS name, k.COLUMN_NAME AS col, k.REFERENCED_TABLE_NAME AS parent
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
    JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = 'appointments'
      AND k.COLUMN_NAME IN ('barber_id', 'service_id') AND r.DELETE_RULE = 'CASCADE'
  `);
  return keys;
};

exports.up = async (knex) => {
  await knex.raw(`
    ALTER TABLE appointments
      MODIFY COLUMN status
        ENUM('pending', 'confirmed', 'completed', 'cancelled', 'no_show') DEFAULT 'pending'
  `);
  await knex.raw(`
    ALTER TABLE waitlist_entries
      MODIFY COLUMN status
        ENUM('waiting', 'notified', 'cancelled', 'converted', 'expired') DEFAULT 'waiting'
  `);

  for (const { name, col, parent } of await findCascadingKeys(knex)) {
    await knex.raw(
      `ALTER TABLE appointments
         DROP FOREIGN KEY ??,
         ADD CONSTRAINT ?? FOREIGN KEY (??) REFERENCES ?? (id) ON DELETE RESTRICT`,
      [name, `fk_appointments_${col}`, col, parent]
    );
  }

  await addUniqueActiveSlot(knex);
};

exports.down = restoreFromBackup;
