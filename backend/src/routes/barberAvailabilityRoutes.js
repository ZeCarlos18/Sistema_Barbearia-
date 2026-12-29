const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const BarberAvailabilityController = require('../controllers/BarberAvailabilityController');
const { authenticate, requireRole } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');

// Dias da semana sem repetição: 0 = domingo ... 6 = sábado
const isWeekDays = (value) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
  new Set(value).size === value.length;

const isTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

const scheduleRules = [
  body('availableDays').custom(isWeekDays).withMessage('Selecione pelo menos um dia de atendimento válido'),
  body('startTime').custom(isTime).withMessage('Horário de início inválido. Use o formato HH:MM'),
  body('endTime').custom(isTime).withMessage('Horário de término inválido. Use o formato HH:MM'),
  body('endTime')
    .custom((endTime, { req }) => endTime > req.body.startTime)
    .withMessage('O horário de término deve ser posterior ao horário de início')
];

router.put(
  '/:barberId',
  authenticate,
  requireRole('barber', 'admin'),
  validate(scheduleRules),
  BarberAvailabilityController.updateSchedule
);
router.get('/:barberId', BarberAvailabilityController.getSchedule);

module.exports = router;
