const express = require('express');
const router = express.Router();
const AvailabilityController = require('../controllers/AvailabilityController');

// GET /api/available-times?barberId=1&date=2026-05-01&serviceId=2
// serviceId é opcional: com ele, a duração do serviço entra na conta
router.get('/', AvailabilityController.getDay);

module.exports = router;
