const express = require('express');
const router = express.Router();
const BarberController = require('../controllers/BarberController');
const { authenticate } = require('../middlewares/auth');

/**
 * Rotas do Barbeiro
 * Base: /api/barber
 */

/**
 * GET /api/barber/:id/dashboard
 * Retorna todos os dados consolidados do barbeiro
 * - Dados pessoais
 * - Agendamentos (hoje, próximos, estatísticas)
 * - Indisponibilidades ativas
 * - Serviços disponíveis
 */
router.get('/:id/dashboard', authenticate, BarberController.dashboard);

/**
 * PUT /api/barber/:id/avatar
 * Atualizar a foto do barbeiro: PNG, JPG ou WebP de até 2 MB
 * Body: { avatar: "data:image/png;base64,..." }
 */
router.put('/:id/avatar', authenticate, BarberController.updateAvatar);

/**
 * GET /api/barber/photos/:hash
 * A imagem que está em photoUrl. É pública porque a tela a abre como imagem, sem enviar a sessão
 */
router.get('/photos/:hash', BarberController.getPhoto);

router.get('/:id/waitlist-priority', authenticate, BarberController.getWaitlistPriority);
router.put('/:id/waitlist-priority', authenticate, BarberController.setWaitlistPriority);

module.exports = router;
