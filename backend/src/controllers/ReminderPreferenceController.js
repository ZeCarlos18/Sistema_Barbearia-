const ReminderPreference = require('../models/ReminderPreference');
const AppError = require('../utils/AppError');
const { handleError } = require('../utils/errorHandler');

class ReminderPreferenceController {
  static async get(req, res) {
    try {
      res.json({ success: true, data: await ReminderPreference.find(req.userId) });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar as preferências de lembrete', 'ReminderPreferenceController');
    }
  }

  static async update(req, res) {
    try {
      const { leadTimeMinutes, appReminder, emailReminder } = req.body;

      if (!ReminderPreference.LEAD_TIMES.includes(leadTimeMinutes)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Escolha 30 minutos, 1 hora, 2 horas ou 1 dia de antecedência.');
      }
      if (typeof appReminder !== 'boolean' || typeof emailReminder !== 'boolean') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Informe se quer o lembrete no aplicativo e por e-mail.');
      }

      const preferences = { leadTimeMinutes, appReminder, emailReminder };
      await ReminderPreference.save(req.userId, preferences);

      res.json({ success: true, data: preferences });
    } catch (error) {
      handleError(res, error, 'Erro ao salvar as preferências de lembrete', 'ReminderPreferenceController');
    }
  }
}

module.exports = ReminderPreferenceController;
