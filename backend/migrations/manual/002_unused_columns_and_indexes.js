const { restoreFromBackup } = require('../helpers');

// Passaram para barbers e barber_working_hours em boot/002
const MOVED = ['avatar', 'photo_url', 'available_days', 'start_time', 'end_time', 'waitlist_priority'];

exports.up = async (knex) => {
  for (const column of MOVED) {
    if (!(await knex.schema.hasColumn('users', column))) continue;
    await knex.raw('ALTER TABLE users DROP COLUMN ??', [column]);
  }
};

exports.down = restoreFromBackup;
