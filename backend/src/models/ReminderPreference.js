const pool = require('../database');
const ReminderSetting = require('./ReminderSetting');

class ReminderPreference {
  // Antecedências que a pessoa pode escolher, em minutos
  static LEAD_TIMES = [30, 60, 120, 1440];

  /** Preferências de quem nunca salvou. A antecedência vem da configuração geral da barbearia. */
  static async getDefaults() {
    const general = (await ReminderSetting.find())?.lead_time_minutes;

    return {
      leadTimeMinutes: this.LEAD_TIMES.includes(general) ? general : 60,
      appReminder: true,
      emailReminder: false
    };
  }

  static async find(userId) {
    const [[saved]] = await pool.query('SELECT * FROM reminder_preferences WHERE user_id = ?', [userId]);
    if (!saved) return this.getDefaults();

    return {
      leadTimeMinutes: saved.lead_time_minutes,
      appReminder: Boolean(saved.app_reminder),
      emailReminder: Boolean(saved.email_reminder)
    };
  }

  static async save(userId, { leadTimeMinutes, appReminder, emailReminder }) {
    await pool.query(`
      INSERT INTO reminder_preferences (user_id, lead_time_minutes, app_reminder, email_reminder)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        lead_time_minutes = VALUES(lead_time_minutes),
        app_reminder = VALUES(app_reminder),
        email_reminder = VALUES(email_reminder)
    `, [userId, leadTimeMinutes, appReminder, emailReminder]);
  }
}

module.exports = ReminderPreference;
