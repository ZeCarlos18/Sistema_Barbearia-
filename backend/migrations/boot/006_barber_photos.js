const { TABLE_OPTIONS, restoreFromBackup } = require('../helpers');

/**
 * As fotos dos barbeiros saem do texto em base64 e passam a ser arquivos no banco, servidos por
 * uma rota própria. barbers.photo_url fica até manual/004.
 */
exports.up = async (knex) => {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS barber_photos (
      barber_id INT PRIMARY KEY,
      hash CHAR(64) NOT NULL COMMENT 'SHA-256 do conteúdo, usado no endereço da foto',
      type VARCHAR(20) NOT NULL,
      content MEDIUMBLOB NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_hash (hash),
      FOREIGN KEY (barber_id) REFERENCES barbers(user_id) ON DELETE CASCADE
    ) ${TABLE_OPTIONS}
  `);

  await knex.raw(`
    INSERT IGNORE INTO barber_photos (barber_id, hash, type, content)
    SELECT user_id, SHA2(content, 256), type, content
    FROM (
      SELECT user_id,
             REPLACE(SUBSTRING_INDEX(SUBSTRING_INDEX(photo_url, ';', 1), ':', -1), 'image/jpg', 'image/jpeg') AS type,
             FROM_BASE64(SUBSTRING_INDEX(photo_url, ',', -1)) AS content
      FROM barbers
      WHERE LEFT(photo_url, 40) REGEXP '^data:image/(png|jpe?g|webp);base64,'
    ) AS photos
    WHERE content IS NOT NULL
  `);
};

exports.down = restoreFromBackup;
