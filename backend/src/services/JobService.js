const AppointmentCompletionService = require('./AppointmentCompletionService');
const ReminderService = require('./ReminderService');
const RetentionService = require('./RetentionService');
const WaitlistExpiryService = require('./WaitlistExpiryService');
const { runAlone } = require('../utils/runAlone');

// Os lembretes ficam por último: o envio de e-mails é o que mais demora
const JOBS = {
  waitlist: () => WaitlistExpiryService.processExpiredOffers(),
  completion: () => AppointmentCompletionService.completeFinished(),
  cleanup: () => RetentionService.clean(),
  reminders: () => ReminderService.sendDue()
};

class JobService {
  /**
   * Executa as rotinas automáticas. Repetir a chamada não repete avisos nem conclusões.
   * @returns {Object} O resultado de cada rotina: 'done', 'busy' (outro servidor está nela) ou 'failed'
   */
  static async runAll() {
    const results = {};

    for (const [name, job] of Object.entries(JOBS)) {
      try {
        results[name] = (await runAlone(name, job)) ? 'done' : 'busy';
      } catch (error) {
        console.error(`[JobService] Erro na rotina ${name}:`, error.message);
        results[name] = 'failed';
      }
    }

    return results;
  }

  /** Executa agora e a cada minuto, enquanto o servidor estiver no ar. */
  static start() {
    this.runAll();
    setInterval(() => this.runAll(), 60 * 1000);
  }
}

module.exports = JobService;
