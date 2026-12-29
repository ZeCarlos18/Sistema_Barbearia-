const AvailabilityService = require('../services/AvailabilityService');
const { findServices } = require('../services/bookingRules');
const AppError = require('../utils/AppError');
const { combineServices } = require('../utils/combineServices');
const { handleError } = require('../utils/errorHandler');
const { isDate, isId } = require('../utils/validation');

class AvailabilityController {
  /** GET /api/available-times: situação dos horários de um barbeiro numa data. */
  static async getDay(req, res) {
    try {
      const { barberId, date, serviceIds, serviceId } = req.query;
      if (!isId(barberId) || !isDate(date)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Informe barberId e uma date válida, no formato YYYY-MM-DD.');
      }

      // Vale também o serviço que saiu da lista, para remarcar quem já tinha agendado com ele
      const visit = serviceIds || serviceId
        ? combineServices(await findServices({ serviceIds: String(serviceIds || serviceId).split(',') }))
        : undefined;

      const { closed, slots, availableTimes } = await AvailabilityService.getDay(barberId, date, visit);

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
