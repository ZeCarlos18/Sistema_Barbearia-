const Service = require('../models/Service');
const AvailabilityService = require('../services/AvailabilityService');
const AppError = require('../utils/AppError');
const { handleError } = require('../utils/errorHandler');
const { isDate, isId } = require('../utils/validation');

class AvailabilityController {
  /** GET /api/available-times: situação dos horários de um barbeiro numa data. */
  static async getDay(req, res) {
    try {
      const { barberId, date, serviceId } = req.query;
      if (!isId(barberId) || !isDate(date)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Informe barberId e uma date válida, no formato YYYY-MM-DD.');
      }

      const service = serviceId ? await Service.findById(serviceId) : null;
      if (serviceId && !service) throw new AppError(404, 'NOT_FOUND', 'Serviço não encontrado.');

      const { closed, slots, availableTimes } = await AvailabilityService.getDay(barberId, date, service?.duration);

      res.json({
        success: true,
        data: {
          barberId: Number(barberId),
          date,
          availableTimes,
          totalAvailable: availableTimes.length,
          totalSlots: slots.length,
          closed,
          slots
        }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar horários disponíveis', 'AvailabilityController');
    }
  }
}

module.exports = AvailabilityController;
