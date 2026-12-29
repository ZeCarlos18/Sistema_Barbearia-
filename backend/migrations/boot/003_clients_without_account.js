const { restoreFromBackup } = require('../helpers');

/** O cliente registrado pela barbearia, por telefone ou no balcão, não tem e-mail nem senha. */
exports.up = (knex) =>
  knex.raw(`
    ALTER TABLE users
      MODIFY COLUMN email VARCHAR(255) NULL,
      MODIFY COLUMN password VARCHAR(255) NULL
  `);

exports.down = restoreFromBackup;
