const express = require('express');
const router = express.Router();
const ReminderSettingController = require('../controllers/ReminderSettingController');
const { authenticate, requireAdmin } = require('../middlewares/auth');

// Configuração geral da barbearia: apenas admin
router.get('/', authenticate, requireAdmin, ReminderSettingController.get);
router.put('/', authenticate, requireAdmin, ReminderSettingController.update);

module.exports = router;
