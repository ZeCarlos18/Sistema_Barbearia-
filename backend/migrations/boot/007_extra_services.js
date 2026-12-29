const { TABLE_OPTIONS, restoreFromBackup } = require('../helpers');

/**
 * Um atendimento pode ter vários serviços. O primeiro continua em service_id, do agendamento ou da
 * entrada na fila; os demais ficam aqui, na ordem em que foram escolhidos.
 */
exports.up = async (knex) => {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS appointment_extra_services (
      appointment_id INT NOT NULL,
      service_id INT NOT NULL,
      position TINYINT UNSIGNED NOT NULL,
      PRIMARY KEY (appointment_id, service_id),
      INDEX idx_service (service_id),
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
      FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT
    ) ${TABLE_OPTIONS}
  `);
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS waitlist_extra_services (
      entry_id INT NOT NULL,
      service_id INT NOT NULL,
      position TINYINT UNSIGNED NOT NULL,
      PRIMARY KEY (entry_id, service_id),
      INDEX idx_service (service_id),
      FOREIGN KEY (entry_id) REFERENCES waitlist_entries(id) ON DELETE CASCADE,
      FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT
    ) ${TABLE_OPTIONS}
  `);
};

exports.down = restoreFromBackup;
