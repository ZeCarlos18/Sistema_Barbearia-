const { TABLE_OPTIONS, restoreFromBackup } = require('../helpers');

const OPENING = '09:00:00';
const CLOSING = '19:00:00';
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Dias guardados em users como "[1,2,3]" ou "1,2,3". */
const parseDays = (raw) => [...new Set(String(raw ?? '').match(/[0-6]/g))].map(Number);

/** Horários de um barbeiro, um por dia. Sem nada definido, vale o horário da barbearia. */
const workingHours = ({ id, available_days: raw, start_time: start, end_time: end }) => {
  const days = parseDays(raw);
  if (days.length === 0 && !start && !end) return [];

  const [from, to] = [start || OPENING, end || CLOSING];
  return from < to ? (days.length > 0 ? days : ALL_DAYS).map((day) => [id, day, from, to]) : [];
};

exports.up = async (knex) => {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS barbers (
      user_id INT PRIMARY KEY,
      photo_url LONGTEXT NULL COMMENT 'Imagem em data URL',
      waitlist_priority ENUM('arrival_order', 'haircut_count') NOT NULL DEFAULT 'arrival_order',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_barbers_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}
  `);
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS barber_working_hours (
      id INT AUTO_INCREMENT PRIMARY KEY,
      barber_id INT NOT NULL,
      weekday TINYINT NOT NULL COMMENT '0 = domingo, 6 = sábado',
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      UNIQUE KEY uk_barber_weekday_start (barber_id, weekday, start_time),
      CONSTRAINT fk_working_hours_barber_id
        FOREIGN KEY (barber_id) REFERENCES barbers(user_id) ON DELETE CASCADE,
      CONSTRAINT ck_working_hours_weekday CHECK (weekday BETWEEN 0 AND 6),
      CONSTRAINT ck_working_hours_period CHECK (start_time < end_time)
    ) ${TABLE_OPTIONS}
  `);

  await knex.transaction(async (trx) => {
    const [barbers] = await trx.raw(
      "SELECT id, available_days, start_time, end_time FROM users WHERE role = 'barber' FOR UPDATE"
    );
    await trx.raw('DELETE FROM barbers');
    await trx.raw(`
      INSERT INTO barbers (user_id, photo_url, waitlist_priority)
      SELECT id, COALESCE(CONVERT(avatar USING utf8mb4), photo_url), COALESCE(waitlist_priority, 'arrival_order')
      FROM users
      WHERE role = 'barber'
    `);
    for (const row of barbers.flatMap(workingHours)) {
      await trx.raw(
        'INSERT INTO barber_working_hours (barber_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)',
        row
      );
    }
  });
};

exports.down = restoreFromBackup;
