const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { summarizeBilling } = require('../utils/billing');

class SummaryService {
  /**
   * Resumo de um dia da barbearia, no total e por barbeiro
   * @param {String} date - "YYYY-MM-DD"
   * @returns {Object} { date, totals, barbers }. Um barbeiro desativado só aparece se atendeu no
   *   dia, para a soma dos barbeiros fechar com o total
   */
  static async getDay(date) {
    const barbers = await User.findByRole('barber', { includeInactive: true });
    const appointments = await Appointment.findForBilling(date);

    const summaries = barbers.map(({ id, name, photoUrl, active }) => ({
      active,
      summary: {
        id,
        name,
        photoUrl,
        ...summarizeBilling(appointments.filter((appointment) => appointment.barber_id === id))
      }
    }));

    return {
      date,
      totals: summarizeBilling(appointments),
      barbers: summaries
        .filter(({ active, summary }) => active || summary.appointments > 0)
        .map(({ summary }) => summary)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    };
  }
}

module.exports = SummaryService;
