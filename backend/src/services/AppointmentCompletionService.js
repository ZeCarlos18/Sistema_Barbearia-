const Appointment = require('../models/Appointment');
const { toDateTime } = require('../utils/scheduleHelper');

const HOUR = 60 * 60 * 1000;
// Tempo para o barbeiro marcar a falta antes de o atendimento contar como realizado
const WAIT_HOURS = 24;

/** Conclui os atendimentos confirmados que terminaram e ninguém marcou. */
class AppointmentCompletionService {
  static async completeFinished() {
    // Sem o status de falta no banco, quem não veio contaria como atendido
    if (!(await Appointment.supportsNoShow())) return 0;

    return Appointment.completeFinishedBefore(toDateTime(new Date(Date.now() - WAIT_HOURS * HOUR)));
  }

  static startScheduler() {
    const run = () => this.completeFinished().catch((err) => {
      console.error('[AppointmentCompletionService] Erro ao concluir atendimentos:', err.message);
    });

    run();
    setInterval(run, HOUR);
  }
}

module.exports = AppointmentCompletionService;
