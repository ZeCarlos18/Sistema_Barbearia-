const Notification = require('../models/Notification');
const PasswordReset = require('../models/PasswordReset');
const Waitlist = require('../models/Waitlist');
const { shopNow } = require('../utils/shopTime');

let cleanedOn = null;

class RetentionService {
  /**
   * Apagar, uma vez por dia, o que já não serve: notificações e filas de mais de RETENTION_DAYS
   * dias e links de senha vencidos. Sem RETENTION_DAYS, nada é apagado.
   */
  static async clean() {
    const days = Number(process.env.RETENTION_DAYS);
    const { date: today } = shopNow();
    if (!Number.isInteger(days) || days <= 0 || cleanedOn === today) return;

    await Notification.deleteOlderThan(days);
    await Waitlist.deleteOlderThan(days);
    await PasswordReset.deleteExpired();
    cleanedOn = today;
  }
}

module.exports = RetentionService;
