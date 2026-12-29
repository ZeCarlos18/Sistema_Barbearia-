const crypto = require('crypto');
const pool = require('../database');
const { photoUrl } = require('../utils/photo');

class BarberPhoto {
  /**
   * Trocar a foto de um barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @param {Object} photo - { type, content }, como em parsePhoto
   * @param {Object} connection - Conexão da transação em andamento
   * @returns {String} Endereço da foto
   */
  static async save(barberId, { type, content }, connection) {
    const hash = crypto.createHash('sha256').update(content).digest('hex');

    await connection.query('INSERT IGNORE INTO barbers (user_id) VALUES (?)', [barberId]);
    await connection.query(`
      INSERT INTO barber_photos (barber_id, hash, type, content) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE hash = VALUES(hash), type = VALUES(type), content = VALUES(content)
    `, [barberId, hash, type, content]);

    return photoUrl(hash);
  }

  /** Endereço da foto de um barbeiro, ou null. */
  static async findUrl(barberId) {
    const [[photo]] = await pool.query('SELECT hash FROM barber_photos WHERE barber_id = ?', [barberId]);
    return photoUrl(photo?.hash);
  }

  static async findByHash(hash) {
    const [[photo]] = await pool.query('SELECT type, content FROM barber_photos WHERE hash = ? LIMIT 1', [hash]);
    return photo || null;
  }
}

module.exports = BarberPhoto;
