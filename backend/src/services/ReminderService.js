const Notification = require('../models/Notification');
const Reminder = require('../models/Reminder');
const ReminderPreference = require('../models/ReminderPreference');
const EmailService = require('./EmailService');
const { slotOf } = require('../utils/scheduleHelper');
const { toShopTime } = require('../utils/shopTime');
const { withTransaction } = require('../utils/withTransaction');

class ReminderService {
  /** Envia os lembretes que estão na hora. Um que falhe volta em outra execução; os demais seguem. */
  static async sendDue() {
    const due = await Reminder.findDue(toShopTime(Date.now()), await ReminderPreference.getDefaults());

    for (const appointment of due) {
      try {
        if (appointment.app_due) await this.sendToApp(appointment);
        if (appointment.email_due) await this.sendEmail(appointment);
      } catch (error) {
        console.error(`[ReminderService] Erro no lembrete do agendamento ${appointment.id}:`, error.message);
      }
    }
  }

  static async sendToApp(appointment) {
    const { date, time } = slotOf(appointment);

    await withTransaction(async (connection) => {
      if (!(await Reminder.markApp(appointment, connection))) return;

      await Notification.create({
        userId: appointment.user_id,
        barberId: appointment.barber_id,
        type: 'reminder',
        title: 'Lembrete de Agendamento',
        message: `Seu agendamento para ${appointment.service_name} com ${appointment.barber_name} está marcado para ${date} às ${time}.`,
        relatedAppointmentId: appointment.id
      }, connection);
    });
  }

  static async sendEmail(appointment) {
    if (!(await Reminder.startEmail(appointment))) return;

    const sent = await EmailService.sendReminderEmail({
      to: appointment.user_email,
      name: appointment.user_name,
      serviceName: appointment.service_name,
      barberName: appointment.barber_name,
      ...slotOf(appointment)
    });
    if (sent) await Reminder.finishEmail(appointment);
  }

  static startScheduler() {
    const run = () => this.sendDue().catch((error) => {
      console.error('[ReminderService] Erro ao enviar lembretes:', error.message);
    });

    run();
    setInterval(run, 60 * 1000);
  }
}

module.exports = ReminderService;
