const { TABLE_OPTIONS, addUniqueActiveSlot, restoreFromBackup } = require('../helpers');

// Estrutura anterior às migrações. Cada banco foi montado por scripts diferentes, por isso esta
// cria só o que falta e não toca no que já existe.
const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role ENUM('client', 'barber', 'admin') DEFAULT 'client',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL COMMENT 'SHA-256 do token enviado por e-mail',
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_token_hash (token_hash),
    INDEX idx_user (user_id),
    INDEX idx_expires (expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS services (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    duration INT NOT NULL COMMENT 'Duração em minutos',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_name (name)
  )`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    barber_id INT NOT NULL,
    service_id INT NOT NULL,
    price DECIMAL(10, 2) NOT NULL COMMENT 'Preço do serviço no momento do agendamento',
    date DATE NOT NULL,
    time TIME NOT NULL,
    status ENUM('pending', 'confirmed', 'completed', 'cancelled') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_barber (barber_id),
    INDEX idx_user (user_id),
    INDEX idx_date_barber (date, barber_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (barber_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS unavailabilities (
    id INT AUTO_INCREMENT PRIMARY KEY,
    barber_id INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    reason VARCHAR(255),
    action ENUM('auto_cancel', 'suggest_reschedule', 'maintenance_warning') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_barber (barber_id),
    INDEX idx_dates (start_date, end_date),
    FOREIGN KEY (barber_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    barber_id INT NOT NULL,
    type VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    related_appointment_id INT,
    status ENUM('unread', 'read') DEFAULT 'unread',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user (user_id),
    INDEX idx_status (status),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (barber_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (related_appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS waitlist_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    barber_id INT NOT NULL,
    service_id INT NOT NULL,
    date DATE NOT NULL,
    time TIME NOT NULL,
    status ENUM('waiting', 'notified', 'cancelled', 'converted', 'expired') DEFAULT 'waiting',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user (user_id),
    INDEX idx_barber_date_time (barber_id, date, time),
    INDEX idx_status (status),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (barber_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS reminder_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lead_time_minutes INT NOT NULL DEFAULT 60,
    channel ENUM('email', 'push') NOT NULL DEFAULT 'email',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`
];

const COLUMNS = [
  ['users', 'active', 'TINYINT(1) NOT NULL DEFAULT 1'],
  ['users', 'avatar', 'LONGBLOB NULL'],
  ['users', 'photo_url', 'LONGTEXT NULL'],
  ['users', 'available_days', 'VARCHAR(50) NULL DEFAULT NULL'],
  ['users', 'start_time', 'TIME NULL DEFAULT NULL'],
  ['users', 'end_time', 'TIME NULL DEFAULT NULL'],
  ['users', 'waitlist_priority', "ENUM('arrival_order', 'haircut_count') DEFAULT 'arrival_order'"],
  ['services', 'active', "TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Se o serviço pode ser escolhido'"],
  ['appointments', 'end_time', "TIME NULL DEFAULT NULL COMMENT 'Fim do atendimento, pela duração do serviço'"],
  ['appointments', 'hidden_from_history', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['notifications', 'channel', "VARCHAR(50) NOT NULL DEFAULT 'push'"],
  ['notifications', 'waitlist_entry_id', "INT NULL DEFAULT NULL COMMENT 'Oferta da fila de espera anunciada'"],
  ['waitlist_entries', 'notified_at', 'TIMESTAMP NULL DEFAULT NULL'],
  ['waitlist_entries', 'manual_position', 'INT NULL DEFAULT NULL'],
  ['waitlist_entries', 'pending_position', 'INT NULL DEFAULT NULL']
];

exports.up = async (knex) => {
  for (const table of TABLES) {
    await knex.raw(`${table} ${TABLE_OPTIONS}`);
  }

  for (const [table, column, definition] of COLUMNS) {
    if (await knex.schema.hasColumn(table, column)) continue;
    await knex.raw(`ALTER TABLE ?? ADD COLUMN ?? ${definition}`, [table, column]);
  }

  try {
    await addUniqueActiveSlot(knex);
  } catch (error) {
    // Há horários repetidos de antes. O índice fica para manual/001, depois de resolvidos
    if (error.code !== 'ER_DUP_ENTRY') throw error;
  }
};

exports.down = restoreFromBackup;
