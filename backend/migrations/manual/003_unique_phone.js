const { hasIndex, restoreFromBackup } = require('../helpers');

exports.up = async (knex) => {
  // Só números, como a API grava, para o mesmo telefone não passar com duas escritas
  await knex.raw(`
    UPDATE users
    SET phone = NULLIF(REGEXP_REPLACE(phone, '[^0-9]', ''), '')
    WHERE phone REGEXP '[^0-9]' OR phone = ''
  `);

  // Clientes registrados pela barbearia recebiam um e-mail e uma senha de preenchimento
  await knex.raw(`
    UPDATE users
    SET email = NULL, password = NULL
    WHERE role = 'client' AND email LIKE 'cliente.%@barbearia.local'
  `);

  const [repeated] = await knex.raw(`
    SELECT GROUP_CONCAT(id ORDER BY id) AS ids
    FROM users
    WHERE phone IS NOT NULL
    GROUP BY phone
    HAVING COUNT(*) > 1
  `);
  if (repeated.length > 0) {
    const groups = repeated.map(({ ids }) => ids).join(' | ');
    throw new Error(`Há usuários com o mesmo telefone. Corrija e rode de novo. Ids: ${groups}`);
  }

  if (await hasIndex(knex, 'users', 'uk_phone')) return;
  await knex.raw('ALTER TABLE users ADD UNIQUE KEY uk_phone (phone)');
};

exports.down = restoreFromBackup;
