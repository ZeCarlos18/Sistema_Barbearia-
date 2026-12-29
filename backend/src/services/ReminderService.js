const Notification = require('../models/Notification');
const Reminder = require('../models/Reminder');
const ReminderSetting = require('../models/ReminderSetting');
const { slotOf } = require('../utils/scheduleHelper');
const { toShopTime } = require('../utils/shopTime');
const { withTransaction } = require('../utils/withTransaction');

const DEFAULT_LEAD_TIME = 60;

class ReminderService {
  /** Envia os lembretes que estão na hora. Um que falhe volta na próxima execução; os demais seguem. */
  static async sendDue() {
    const settings = await ReminderSetting.find();
    const due = await Reminder.findDue(
      toShopTime(Date.now()),
      settings?.lead_time_minutes || DEFAULT_LEAD_TIME
    );

    for (const appointment of due) {
      try {
        await this.sendToApp(appointment);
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

  static startScheduler() {
    const run = () => this.sendDue().catch((error) => {
      console.error('[ReminderService] Erro ao enviar lembretes:', error.message);
    });

    run();
    setInterval(run, 60 * 1000);
  }
}

module.exports = ReminderService;
