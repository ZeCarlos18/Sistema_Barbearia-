const Appointment = require('../models/Appointment');
const Notification = require('../models/Notification');
const ReminderSetting = require('../models/ReminderSetting');
const { slotOf } = require('../utils/scheduleHelper');
const { startOf, toShopTime } = require('../utils/shopTime');

class ReminderService {
  static async getSettings() {
    let settings = await ReminderSetting.find();
    if (!settings) {
      settings = await ReminderSetting.createDefault();
    }

    return {
      leadTimeMinutes: Number(settings.lead_time_minutes) || Number(process.env.REMINDER_LEAD_TIME_MINUTES) || 60,
      channel: settings.channel || process.env.REMINDER_CHANNEL || 'email'
    };
  }

  static async scanAndSendReminders() {
    try {
      const settings = await this.getSettings();
      const now = new Date();
      const lookAhead = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const appointments = await Appointment.findConfirmedBetween(
        toShopTime(now),
        toShopTime(lookAhead)
      );

      for (const appointment of appointments) {
        const minutesUntilAppointment = Math.round((startOf(appointment) - now) / (1000 * 60));
        if (minutesUntilAppointment < 0 || minutesUntilAppointment > settings.leadTimeMinutes) {
          continue;
        }

        const alreadySent = await Notification.findByAppointmentIdAndType(appointment.id, 'reminder');
        if (alreadySent) continue;

        await this.sendReminder(appointment, settings);
      }
    } catch (error) {
      console.error('[ReminderService] Erro ao enviar lembretes:', error);
    }
  }

  static async sendReminder(appointment, settings) {
    const title = 'Lembrete de Agendamento';
    const { date, time } = slotOf(appointment);
    const message = `Seu agendamento para ${appointment.service_name} com ${appointment.barber_name} está marcado para ${date} às ${time}.`;
    const channel = ['email', 'push'].includes(settings.channel) ? settings.channel : 'push';

    await Notification.create({
      userId: appointment.user_id,
      barberId: appointment.barber_id,
      type: 'reminder',
      channel,
      title,
      message,
      relatedAppointmentId: appointment.id,
      status: 'unread'
    });

    if (channel === 'email' && appointment.user_email) {
      this.sendEmail(appointment.user_email, title, message);
    } else {
      this.sendPush(appointment.user_id, title, message);
    }
  }

  static sendEmail(email, title, message) {
    console.log(`📧 [REMINDER EMAIL] Para: ${email} | Título: ${title} | Mensagem: ${message}`);
  }

  static sendPush(userId, title, message) {
    console.log(`📲 [REMINDER PUSH] Para usuário ${userId} | Título: ${title} | Mensagem: ${message}`);
  }

  static startScheduler() {
    this.scanAndSendReminders();
    setInterval(() => this.scanAndSendReminders(), 60 * 1000);
  }
}

module.exports = ReminderService;
