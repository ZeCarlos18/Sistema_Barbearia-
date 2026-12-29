/**
 * Acrescenta appointments.end_time aos bancos criados antes dessa coluna.
 * Não altera nenhum registro e não faz nada quando a coluna já existe.
 * @param {Object} db - Pool ou conexão
 */
async function ensureAppointmentEndTime(db) {
  const [columns] = await db.query("SHOW COLUMNS FROM appointments LIKE 'end_time'");
  if (columns.length > 0) return;

  try {
    await db.query('ALTER TABLE appointments ADD COLUMN end_time TIME NULL DEFAULT NULL');
  } catch (error) {
    // Outra instância do servidor pode ter criado a coluna ao mesmo tempo
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

module.exports = { ensureAppointmentEndTime };
