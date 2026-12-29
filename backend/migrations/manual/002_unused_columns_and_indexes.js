const { hasIndex, restoreFromBackup } = require('../helpers');

// Passaram para barbers e barber_working_hours em boot/002
const MOVED = ['avatar', 'photo_url', 'available_days', 'start_time', 'end_time', 'waitlist_priority'];

// Já cobertos pelo índice único de email e por idx_date_barber
const REPEATED = [['users', 'idx_email'], ['appointments', 'idx_date']];

exports.up = async (knex) => {
  for (const column of MOVED) {
    if (!(await knex.schema.hasColumn('users', column))) continue;
    await knex.raw('ALTER TABLE users DROP COLUMN ??', [column]);
  }

  for (const [table, index] of REPEATED) {
    if (!(await hasIndex(knex, table, index))) continue;
    await knex.raw('ALTER TABLE ?? DROP INDEX ??', [table, index]);
  }
};

exports.down = restoreFromBackup;
