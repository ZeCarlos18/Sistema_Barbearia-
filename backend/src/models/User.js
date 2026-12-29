const pool = require('../database');
const bcryptjs = require('bcryptjs');
const crypto = require('crypto');

class User {
  /**
   * Criar novo usuário no banco de dados
   * @param {Object} userData - Dados do usuário {email, password, name, phone, role, availableDays, startTime, endTime, photoUrl}
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do usuário criado
   */

  static async create(userData, db = pool) {
    const { 
      email, 
      password, 
      name, 
      phone = null, 
      role = 'client',
      availableDays = null,
      startTime = null,
      endTime = null,
      photoUrl = null
    } = userData;
    
    const [existingUser] = await db.query(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );

    if (existingUser.length > 0) throw new Error('EMAIL_ALREADY_EXISTS');

    const hashedPassword = await bcryptjs.hash(password, 10);

    const [result] = await db.query(
      `INSERT INTO users
      (name, email, password, phone, role, available_days, start_time, end_time, photo_url, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [name, email, hashedPassword, phone, role, availableDays, startTime, endTime, photoUrl]
    );

    return { id: result.insertId, name, email, phone, role, createdAt: new Date() };
  }

  /**
   * Buscar um cliente existente pelo telefone ou criar um cadastro mínimo para ele.
   * Usado no registro manual de agendamentos (RF26), quando o cliente agenda por
   * telefone, WhatsApp ou presencialmente e pode não possuir conta no sistema.
   * @param {Object} data - {name, phone}
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} { user, created } - usuário encontrado/criado e se foi criado agora
   */
  static async findOrCreateClient({ name, phone }, db = pool) {
    if (phone) {
      const [existing] = await db.query(
        "SELECT id, name, email, phone, role FROM users WHERE phone = ? AND role = 'client'",
        [phone]
      );

      if (existing.length > 0) {
        return { user: existing[0], created: false };
      }
    }

    // Cliente não encontrado: cria um cadastro mínimo (login por senha não é o objetivo aqui,
    // já que o agendamento foi feito fora do sistema pelo próprio barbeiro).
    const placeholderEmail = phone ? `cliente.${phone}.${Date.now()}@barbearia.local` : `cliente.${Date.now()}@barbearia.local`;
    const randomPassword = crypto.randomBytes(16).toString('hex');

    const created = await this.create({
      name,
      email: placeholderEmail,
      password: randomPassword,
      phone,
      role: 'client'
    }, db);

    return {
      user: { id: created.id, name: created.name, email: created.email, phone, role: 'client' },
      created: true
    };
  }

  /**
   * Buscar usuário por email
   * @param {String} email - Email do usuário
   * @returns {Object} Dados do usuário ou null
   */
  static async findByEmail(email) {
    const [users] = await pool.query(
      'SELECT id, name, email, password, role FROM users WHERE email = ?',
      [email]
    );

    return users.length > 0 ? users[0] : null;
  }

  /**
   * Buscar usuário por nome exato
   * @param {String} name - Nome do usuário
   * @returns {Object} Dados do usuário ou null
   */
  static async findByName(name) {
    const [users] = await pool.query(
      'SELECT id, name FROM users WHERE name = ?',
      [name]
    );

    return users.length > 0 ? users[0] : null;
  }
  
  /**
   * Buscar usuário por ID
   * @param {Number} id - ID do usuário
   * @returns {Object} Dados do usuário ou null
   */
  static async findById(id) {
    const [users] = await pool.query(
      'SELECT id, name, email, phone, role, active, created_at FROM users WHERE id = ?',
      [id]
    );

    return users.length > 0 ? users[0] : null;
  }

  /**
   * Verificar password do usuário
   * @param {String} password - Senha em texto plano
   * @param {String} hashedPassword - Senha com hash
   * @returns {Boolean}
   */
  static async comparePassword(password, hashedPassword) {
    return await bcryptjs.compare(password, hashedPassword);
  }

  /**
   * Obter todos os usuários (apenas para testes/admin)
   * @returns {Array} Lista de usuários
   */
  static async getAll() {
    const [users] = await pool.query(
      'SELECT id, name, email, created_at FROM users'
    );

    return users;
  }

  /**
   * Buscar usuários por role
   * @param {String} role - Role do usuário (barber, client, admin)
   * @returns {Array} Lista de usuários com a role especificada
   */
  static async findByRole(role, options = {}) {
    let sql = 'SELECT id, name, email, phone, role, active, created_at FROM users WHERE role = ?';
    const params = [role];

    if (role === 'barber' && !options.includeInactive) {
      sql += ' AND active = 1';
    }

    const [users] = await pool.query(sql, params);
    return users;
  }

  static async updateActive(id, active) {
    const [result] = await pool.query(
      'UPDATE users SET active = ?, updated_at = NOW() WHERE id = ?',
      [active ? 1 : 0, id]
    );

    return result.affectedRows > 0;
  }

  /** Trocar a foto de um barbeiro. */
  static async updateAvatar(id, avatar) {
    await pool.query('UPDATE users SET avatar = ? WHERE id = ? AND role = "barber"', [avatar, id]);
  }

  /**
   * Buscar usuário por telefone
   * @param {String} phone - Telefone do usuário
   * @returns {Object} Dados do usuário ou null
   */
  static async findByPhone(phone) {
    const [users] = await pool.query(
      'SELECT id, name, email, phone FROM users WHERE phone = ?',
      [phone]
    );

    return users.length > 0 ? users[0] : null;
  }

  /**
   * Atualizar dados do usuário
   * @param {Number} id - ID do usuário
   * @param {Object} updateData - Dados para atualizar {name, email, phone, password}
   * @returns {Object} Dados atualizados do usuário
   */
  static async update(id, updateData) {
    const { name, email, phone, password } = updateData;

    // Verificar se o usuário existe
    const [existingUser] = await pool.query(
      'SELECT id, name, email, phone FROM users WHERE id = ?',
      [id]
    );

    if (existingUser.length === 0) {
      throw new Error('USER_NOT_FOUND');
    }

    // Verificar duplicatas para email e phone, excluindo o próprio usuário
    if (email) {
      const [emailCheck] = await pool.query(
        'SELECT id FROM users WHERE email = ? AND id != ?',
        [email, id]
      );
      if (emailCheck.length > 0) {
        throw new Error('EMAIL_ALREADY_EXISTS');
      }
    }

    if (phone) {
      const [phoneCheck] = await pool.query(
        'SELECT id FROM users WHERE phone = ? AND id != ?',
        [phone, id]
      );
      if (phoneCheck.length > 0) {
        throw new Error('PHONE_ALREADY_EXISTS');
      }
    }

    // Preparar query de update
    let updateFields = [];
    let updateValues = [];

    if (name !== undefined) {
      updateFields.push('name = ?');
      updateValues.push(name);
    }

    if (email !== undefined) {
      updateFields.push('email = ?');
      updateValues.push(email);
    }

    if (phone !== undefined) {
      updateFields.push('phone = ?');
      updateValues.push(phone);
    }

    if (password) {
      const hashedPassword = await bcryptjs.hash(password, 10);
      updateFields.push('password = ?');
      updateValues.push(hashedPassword);
    }

    if (updateFields.length === 0) {
      throw new Error('NO_FIELDS_TO_UPDATE');
    }

    updateFields.push('updated_at = NOW()');
    updateValues.push(id);

    const query = `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`;

    await pool.query(query, updateValues);

    // Retornar dados atualizados
    const [updatedUser] = await pool.query(
      'SELECT id, name, email, phone, updated_at FROM users WHERE id = ?',
      [id]
    );

    return updatedUser[0];
  }

  /**
   * Buscar usuário completo por ID (incluindo password para verificação)
   * @param {Number} id - ID do usuário
   * @returns {Object} Dados completos do usuário
   */
  static async findByIdWithPassword(id) {
    const [users] = await pool.query(
      'SELECT id, name, email, password, phone FROM users WHERE id = ?',
      [id]
    );

    return users.length > 0 ? users[0] : null;
  }

  /**
   * Reservar o usuário até o fim da transação, para que operações simultâneas
   * sobre a mesma conta aconteçam uma de cada vez
   * @param {Number} id - ID do usuário
   * @param {Object} connection - Conexão da transação em andamento
   */
  static async lockById(id, connection) {
    await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [id]);
  }

  /**
   * Atualizar senha usando e-mail (fluxo de recuperação)
   * @param {String} email - E-mail do usuário
   * @param {String} newPassword - Nova senha em texto plano
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Boolean} true quando atualizar com sucesso
   */
  static async updatePasswordByEmail(email, newPassword, db = pool) {
    const hashedPassword = await bcryptjs.hash(newPassword, 10);

    const [result] = await db.query(
      'UPDATE users SET password = ?, updated_at = NOW() WHERE email = ?',
      [hashedPassword, email]
    );

    return result.affectedRows > 0;
  }

  /**
   * Excluir usuário por ID
   * @param {Number} id - ID do usuário
   * @returns {Boolean} True se excluído, false se não encontrado
   */
  static async delete(id) {
    const [result] = await pool.query(
      'DELETE FROM users WHERE id = ?',
      [id]
    );

    return result.affectedRows > 0;
  }
}

module.exports = User;