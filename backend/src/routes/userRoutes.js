const express = require('express');
const router = express.Router();
const User = require('../models/User');
const UserController = require('../controllers/UserController');
const ReminderPreferenceController = require('../controllers/ReminderPreferenceController');
const { authenticate, requireAdmin } = require('../middlewares/auth');
const { handleError } = require('../utils/errorHandler');

// Buscar todos os barbeiros (requer login; usado na tela de agendamento)
router.get('/barbers', authenticate, async (req, res) => {
  try {
    const barbers = await User.findByRole('barber');
    
    res.json({
      success: true,
      data: barbers.map(({ id, name, photoUrl }) => ({ id, name, photoUrl: photoUrl || null }))
    });
  } catch (error) {
    handleError(res, error, 'Erro ao buscar barbeiros');
  }
});

/**
 * Rota para obter perfil do usuário autenticado
 */
router.get('/profile',
  authenticate,
  UserController.getProfile
);

/**
 * Rota para atualizar perfil do usuário
 *
 * Headers requeridos:
 * Authorization: Bearer JWT_TOKEN
 *
 * Body esperado (campos opcionais):
 * {
 *   "name": "Novo Nome",
 *   "email": "novoemail@example.com",
 *   "phone": "11999999999",
 *   "oldPassword": "senhaAntiga", // obrigatório se newPassword fornecido
 *   "newPassword": "NovaSenha123!"
 * }
 */
router.put('/profile',
  authenticate,
  UserController.updateProfile
);

// Excluir a própria conta: { password }. O histórico fica sem identificação, para o faturamento
router.delete('/profile', authenticate, UserController.deleteAccount);

// Tudo o que o sistema guarda sobre a pessoa, para ela baixar
router.get('/profile/export', authenticate, UserController.exportData);

// Como a pessoa quer ser lembrada dos agendamentos: { leadTimeMinutes, appReminder, emailReminder }
router.get('/profile/preferences', authenticate, ReminderPreferenceController.get);
router.put('/profile/preferences', authenticate, ReminderPreferenceController.update);

// Buscar usuário por ID (dados de outra pessoa: restrito a administradores)
router.get('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Usuário não encontrado'
      });
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    handleError(res, error, 'Erro ao buscar usuário');
  }
});

module.exports = router;