const pool = require('../database');

class Service {
  /**
   * Criar novo serviço no banco de dados
   * @param {Object} serviceData - Dados do serviço {name, description, price, duration}
   * @returns {Object} Dados do serviço criado
   */
  static async create(serviceData) {
    const { name, description, price, duration } = serviceData;

    const [result] = await pool.query(
      'INSERT INTO services (name, description, price, duration, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())',
      [name, description, price, duration]
    );

    return {
      id: result.insertId,
      name,
      description,
      price,
      duration,
      createdAt: new Date()
    };
  }

  /**
   * Buscar os serviços oferecidos hoje
   * @returns {Array} Lista de serviços ativos
   */
  static async findAll() {
    const [rows] = await pool.query(
      'SELECT * FROM services WHERE active = 1 ORDER BY name ASC'
    );

    return rows;
  }

  /**
   * Buscar serviço por ID, ativo ou não
   * @param {Number} id - ID do serviço
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do serviço ou null
   */
  static async findById(id, db = pool) {
    const [rows] = await db.query(
      'SELECT * FROM services WHERE id = ?',
      [id]
    );

    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Buscar serviços pelos IDs, ativos ou não
   * @param {Array} ids - IDs dos serviços
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Array} Os encontrados, na ordem de `ids`
   */
  static async findByIds(ids, db = pool) {
    const [rows] = await db.query('SELECT * FROM services WHERE id IN (?)', [ids]);

    return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  }

  /**
   * Atualizar serviço
   * @param {Number} id - ID do serviço
   * @param {Object} serviceData - Dados atualizados do serviço
   * @returns {Object} Dados do serviço atualizado
   */
  static async update(id, serviceData) {
    const { name, description, price, duration } = serviceData;

    const [result] = await pool.query(
      'UPDATE services SET name = ?, description = ?, price = ?, duration = ?, updated_at = NOW() WHERE id = ?',
      [name, description, price, duration, id]
    );

    if (result.affectedRows === 0) {
      return null;
    }

    return await this.findById(id);
  }

  /**
   * Tirar um serviço da lista ou voltar com ele. Os agendamentos já feitos continuam iguais
   * @param {Number} id - ID do serviço
   * @param {Boolean} active - Se o serviço pode ser escolhido
   * @returns {Object} Dados do serviço atualizado
   */
  static async setActive(id, active) {
    await pool.query(
      'UPDATE services SET active = ?, updated_at = NOW() WHERE id = ?',
      [active, id]
    );

    return this.findById(id);
  }

  /**
   * Deletar um serviço que nunca foi usado
   * @param {Number} id - ID do serviço
   * @returns {Boolean} False se houver agendamento ou fila de espera com ele
   */
  static async delete(id) {
    const [result] = await pool.query(
      `DELETE FROM services
       WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.service_id = services.id)
         AND NOT EXISTS (SELECT 1 FROM waitlist_entries w WHERE w.service_id = services.id)
         AND NOT EXISTS (SELECT 1 FROM appointment_extra_services e WHERE e.service_id = services.id)
         AND NOT EXISTS (SELECT 1 FROM waitlist_extra_services e WHERE e.service_id = services.id)`,
      [id]
    );

    return result.affectedRows > 0;
  }
}

module.exports = Service;