const pool = require('../database');
const bcryptjs = require('bcryptjs');
const AppError = require('../utils/AppError');
const { photoUrl } = require('../utils/photo');

/** Traduz a recusa do banco a um e-mail ou telefone que outra pessoa acabou de usar. */
const rejectDuplicate = (error) => {
  if (error.code !== 'ER_DUP_ENTRY') throw error;
  throw new Error(/uk_phone'$/.test(error.sqlMessage) ? 'PHONE_ALREADY_EXISTS' : 'EMAIL_ALREADY_EXISTS');
};

class User {
  /**
   * Criar novo usuário no banco de dados
   * @param {Object} userData - Dados do usuário {email, password, name, phone, role}
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do usuário criado
   */

  static async create(userData, db = pool) {
    const { 
      email, 
      password, 
      name, 
      phone = null, 
      role = 'client'
    } = userData;
    
    const [existingUser] = await db.query(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );

    if (existingUser.length > 0) throw new Error('EMAIL_ALREADY_EXISTS');

    const hashedPassword = await bcryptjs.hash(password, 10);

    const [result] = await db.query(
      `INSERT INTO users (name, email, password, phone, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
      [name, email, hashedPassword, phone, role]
    ).catch(rejectDuplicate);

    return { id: result.insertId, name, email, phone, role, createdAt: new Date() };
  }

  /**
   * Criar a conta de um cliente que a barbearia já tinha registrado pelo telefone.
   * Ele fica com o mesmo cadastro e, com isso, com os agendamentos já feitos.
   * @param {Number} id - ID do cadastro sem conta
   * @param {Object} userData - {name, email, password}
   * @returns {Object} Dados do usuário
   */
  static async createAccount(id, { name, email, password }) {
    const hashedPassword = await bcryptjs.hash(password, 10);

    const [result] = await pool.query(
      `UPDATE users SET name = ?, email = ?, password = ?, updated_at = NOW()
       WHERE id = ? AND role = 'client' AND password IS NULL`,
      [name, email, hashedPassword, id]
    ).catch(rejectDuplicate);
    if (result.affectedRows === 0) throw new Error('PHONE_ALREADY_EXISTS');

    return { id, name, email };
  }

  /**
   * Buscar um cliente existente pelo telefone ou criar um cadastro sem conta para ele.
   * Usado no registro manual de agendamentos (RF26), quando o cliente agenda por
   * telefone, WhatsApp ou presencialmente e pode não possuir conta no sistema.
   * @param {Object} data - {name, phone}
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Cliente encontrado ou criado: {id, name, phone}
   */
  static async findOrCreateClient({ name, phone }, db = pool) {
    const existing = phone && (await this.findByPhone(phone, db));
    if (existing && existing.role !== 'client') {
      throw new AppError(409, 'ALREADY_EXISTS', 'Este telefone é de um profissional da barbearia. Informe o do cliente ou deixe em branco.');
    }
    if (existing) return existing;

    // Se outro registro criar o mesmo telefone neste instante, o cadastro usado é o dele
    const [result] = await db.query(
      `INSERT INTO users (name, phone, role, created_at, updated_at) VALUES (?, ?, 'client', NOW(), NOW())
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [name, phone]
    );
    return { id: result.insertId, name, phone };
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
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do usuário ou null
   */
  static async findById(id, db = pool) {
    const [users] = await db.query(
      'SELECT id, name, email, phone, role, active, created_at FROM users WHERE id = ?',
      [id]
    );

    return users.length > 0 ? users[0] : null;
  }

  /** Recusa quem excluiu a própria conta e ainda tem uma sessão aberta. */
  static assertOpen(user) {
    if (!user || (user.role === 'client' && !user.active)) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Esta conta foi excluída.');
    }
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
    let sql = `
      SELECT u.id, u.name, u.email, u.phone, u.role, u.active, u.created_at, p.hash AS photo_hash
      FROM users u
      LEFT JOIN barber_photos p ON p.barber_id = u.id
      WHERE u.role = ?
    `;
    const params = [role];

    if (role === 'barber' && !options.includeInactive) {
      sql += ' AND u.active = 1';
    }

    const [users] = await pool.query(sql, params);
    return users.map(({ photo_hash: hash, ...user }) => ({ ...user, photoUrl: photoUrl(hash) }));
  }

  static async updateActive(id, active) {
    const [result] = await pool.query(
      'UPDATE users SET active = ?, updated_at = NOW() WHERE id = ?',
      [active ? 1 : 0, id]
    );

    return result.affectedRows > 0;
  }

  /**
   * Buscar usuário por telefone
   * @param {String} phone - Telefone do usuário
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do usuário, com has_account = 0 se ele não tem login, ou null
   */
  static async findByPhone(phone, db = pool) {
    const [users] = await db.query(
      'SELECT id, name, email, phone, role, password IS NOT NULL AS has_account FROM users WHERE phone = ?',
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

    await pool.query(query, updateValues).catch(rejectDuplicate);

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
      'SELECT id, name, email, password, phone, role, active FROM users WHERE id = ?',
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
}

module.exports = User;