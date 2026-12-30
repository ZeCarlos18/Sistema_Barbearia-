const BarberAvailability = require('../models/BarberAvailability');
const { handleError, sendError } = require('../utils/errorHandler');
class BarberAvailabilityController {
  static async updateSchedule(req, res) {
    try {
      const { barberId } = req.params;
      const { availableDays, startTime, endTime, workingHours } = req.body;

      if (!barberId) {
        return res.status(400).json({
          success: false,
          message: 'barberId é obrigatório'
        });
      }

      if (req.userRole !== 'admin' && String(req.userId) !== String(barberId)) {
        return sendError(res, 403, 'FORBIDDEN', 'Barbeiro só pode alterar sua própria disponibilidade');
      }

      const barber = await BarberAvailability.getSchedule(barberId);
      if (!barber) {
        return sendError(res, 404, 'NOT_FOUND', 'Barbeiro não encontrado');
      }

      await BarberAvailability.setSchedule(barberId, {
        availableDays: JSON.stringify(availableDays),
        startTime,
        endTime,
        workingHours
      });

      const schedule = await BarberAvailability.getSchedule(barberId);

      res.json({
        success: true,
        message: 'Horários de funcionamento atualizados',
        data: schedule
      });
    } catch (error) {
      handleError(res, error, 'Erro ao atualizar horários:', 'BarberAvailabilityController');
    }
  }

  static async getSchedule(req, res) {
    try {
      const { barberId } = req.params;

      if (!barberId) {
        return res.status(400).json({
          success: false,
          message: 'barberId é obrigatório'
        });
      }

      const schedule = await BarberAvailability.getSchedule(barberId);

      if (!schedule) {
        return res.status(404).json({
          success: false,
          message: 'Barbeiro não encontrado'
        });
      }

      res.json({
        success: true,
        data: schedule
      });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar horários:', 'BarberAvailabilityController');
    }
  }
}

module.exports = BarberAvailabilityController;
