const { TABLE_OPTIONS, restoreFromBackup } = require('../helpers');

/** O que já foi enviado de lembrete para cada agendamento. Antes, só a notificação dizia isso. */
exports.up = async (knex) => {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS appointment_reminders (
      appointment_id INT PRIMARY KEY,
      app_sent_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}
  `);

  await knex.raw(`
    INSERT IGNORE INTO appointment_reminders (appointment_id, app_sent_at)
    SELECT related_appointment_id, MAX(created_at)
    FROM notifications
    WHERE type = 'reminder' AND related_appointment_id IS NOT NULL
    GROUP BY related_appointment_id
  `);
};

exports.down = restoreFromBackup;
