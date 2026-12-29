/** Acrescenta appointments.end_time aos bancos criados antes dessa coluna. */
async function ensureAppointmentEndTime(db) {
  const [columns] = await db.query("SHOW COLUMNS FROM appointments LIKE 'end_time'");
  if (columns.length > 0) return;

  await db.query('ALTER TABLE appointments ADD COLUMN end_time TIME NULL DEFAULT NULL');
}

/**
 * Impede no banco dois atendimentos ativos do mesmo barbeiro no mesmo horário.
 * Fora dos status ativos a expressão é nula, e o índice aceita nulos repetidos.
 */
async function ensureUniqueActiveSlot(db) {
  const [indexes] = await db.query("SHOW INDEX FROM appointments WHERE Key_name = 'uk_active_slot'");
  if (indexes.length > 0) return;

  await db.query(`
    ALTER TABLE appointments
      ADD UNIQUE KEY uk_active_slot
        ((IF(status IN ('pending', 'confirmed'), barber_id, NULL)), date, time)
  `);
}

/** Liga a notificação à oferta da fila de espera que ela anuncia. */
async function ensureNotificationWaitlistEntry(db) {
  const [columns] = await db.query("SHOW COLUMNS FROM notifications LIKE 'waitlist_entry_id'");
  if (columns.length > 0) return;

  await db.query('ALTER TABLE notifications ADD COLUMN waitlist_entry_id INT NULL DEFAULT NULL');
}

/** Permite tirar um serviço da lista sem apagar os agendamentos dele. */
async function ensureServiceActive(db) {
  const [columns] = await db.query("SHOW COLUMNS FROM services LIKE 'active'");
  if (columns.length > 0) return;

  await db.query('ALTER TABLE services ADD COLUMN active TINYINT(1) NOT NULL DEFAULT 1');
}

/**
 * Impede no banco que apagar um barbeiro ou um serviço leve junto os agendamentos. Troca chaves de
 * uma tabela em uso, por isso só roda no `npm run setup`, e não na partida do servidor.
 */
async function ensureAppointmentsAreKept(db) {
  const [keys] = await db.query(`
    SELECT k.CONSTRAINT_NAME AS name, k.COLUMN_NAME AS col, k.REFERENCED_TABLE_NAME AS parent
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
    JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = 'appointments'
      AND k.COLUMN_NAME IN ('barber_id', 'service_id') AND r.DELETE_RULE = 'CASCADE'
  `);

  for (const { name, col, parent } of keys) {
    await db.query(
      `ALTER TABLE appointments
         DROP FOREIGN KEY ??,
         ADD CONSTRAINT ?? FOREIGN KEY (??) REFERENCES ?? (id) ON DELETE RESTRICT`,
      [name, `fk_appointments_${col}`, col, parent]
    );
  }
}

/**
 * Aceita o status de falta nos bancos criados antes dele. Muda uma coluna em uso, por isso só roda
 * no `npm run setup`, e não na partida do servidor.
 */
async function ensureNoShowStatus(db) {
  await db.query(`
    ALTER TABLE appointments
      MODIFY COLUMN status
        ENUM('pending', 'confirmed', 'completed', 'cancelled', 'no_show') DEFAULT 'pending'
  `);
}

/**
 * Acrescenta ao banco o que o código espera encontrar. Não altera nenhum registro e não faz nada
 * no que já existe. Se um passo falhar, avisa e segue para os outros.
 * @param {Object} db - Pool ou conexão
 */
async function prepareDatabase(db) {
  const steps = [
    ensureAppointmentEndTime,
    ensureUniqueActiveSlot,
    ensureNotificationWaitlistEntry,
    ensureServiceActive
  ];

  for (const step of steps) {
    try {
      await step(db);
    } catch (error) {
      // Outra instância do servidor pode ter feito o mesmo ao mesmo tempo
      if (error.code === 'ER_DUP_FIELDNAME') continue;
      console.error(`⚠️  Preparação do banco incompleta em ${step.name}:`, error.message);
    }
  }
}

module.exports = { ensureAppointmentsAreKept, ensureNoShowStatus, prepareDatabase };
