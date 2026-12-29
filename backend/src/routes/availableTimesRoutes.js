const express = require('express');
const router = express.Router();
const AvailabilityController = require('../controllers/AvailabilityController');

// GET /api/available-times?barberId=1&date=2026-05-01&serviceIds=2,5
// serviceIds é opcional: com ele, a soma das durações entra na conta. serviceId vale para um só
router.get('/', AvailabilityController.getDay);

module.exports = router;
