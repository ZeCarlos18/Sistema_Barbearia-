const Appointment = require('../models/Appointment');
const PersonalData = require('../models/PersonalData');
const ReminderPreference = require('../models/ReminderPreference');
const User = require('../models/User');
const Waitlist = require('../models/Waitlist');
const WaitlistService = require('./WaitlistService');
const { withAgenda } = require('./withAgenda');
const AppError = require('../utils/AppError');
const { slotOf } = require('../utils/scheduleHelper');
const { shopNow } = require('../utils/shopTime');

class AccountService {
  /** Os dados da pessoa, para ela baixar. */
  static async exportData(userId) {
    const user = await User.findById(userId);
    User.assertOpen(user);

    return {
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        createdAt: user.created_at
      },
      reminderPreferences: await ReminderPreference.find(userId),
      ...(await PersonalData.collect(userId))
    };
  }

  /**
   * Excluir a conta de um cliente: cancela o que está marcado, sai das filas e apaga o que o
   * identifica. Os horários liberados vão para quem espera por eles.
   * @param {Number} userId - ID do cliente
   * @param {String} password - Senha atual, para confirmar
   */
  static async close(userId, password) {
    const user = await User.findByIdWithPassword(userId);
    User.assertOpen(user);
    if (user.role !== 'client') {
      throw new AppError(403, 'FORBIDDEN', 'Só o cliente pode excluir a própria conta. Fale com a barbearia.');
    }
    if (typeof password !== 'string' || !(await User.comparePassword(password, user.password))) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Senha incorreta.');
    }

    // Os horários da pessoa podem estar em qualquer agenda, e nenhuma pode mudar no meio
    const barbers = await User.findByRole('barber', { includeInactive: true });
    await withAgenda([userId, ...barbers.map(({ id }) => id)], async (connection) => {
      User.assertOpen(await User.findById(userId, connection));

      const appointments = await Appointment.findNextOfClient(userId, shopNow(), connection);
      const entries = await Waitlist.findOpenByUserId(userId, connection);

      // Primeiro a saída das filas, para nenhuma vaga ser oferecida a quem está saindo
      for (const { id } of entries) await Waitlist.updateStatus(id, 'cancelled', connection);
      for (const { id } of appointments) await Appointment.updateStatus(id, 'cancelled', connection);
      await PersonalData.erase(userId, connection);

      const offers = entries.filter(({ status }) => status === 'notified');
      const freed = [...appointments, ...offers].map((item) => [`${item.barber_id} ${slotOf(item).date}`, item]);
      for (const item of new Map(freed).values()) {
        await WaitlistService.offerFreeSlots(item.barber_id, slotOf(item).date, connection);
      }
    });
  }
}

module.exports = AccountService;
