const { TABLE_OPTIONS, restoreFromBackup } = require('../helpers');

const EMAIL_COLUMNS = [
  ['email_attempts', 'TINYINT UNSIGNED NOT NULL DEFAULT 0'],
  ['email_tried_at', 'TIMESTAMP NULL DEFAULT NULL'],
  ['email_sent_at', 'TIMESTAMP NULL DEFAULT NULL']
];

/** Como cada pessoa quer ser lembrada, e o envio por e-mail de cada lembrete. */
exports.up = async (knex) => {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS reminder_preferences (
      user_id INT PRIMARY KEY,
      lead_time_minutes SMALLINT UNSIGNED NOT NULL,
      app_reminder TINYINT(1) NOT NULL,
      email_reminder TINYINT(1) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}
  `);

  for (const [column, definition] of EMAIL_COLUMNS) {
    if (await knex.schema.hasColumn('appointment_reminders', column)) continue;
    await knex.raw(`ALTER TABLE appointment_reminders ADD COLUMN ?? ${definition}`, [column]);
  }
};

exports.down = restoreFromBackup;
