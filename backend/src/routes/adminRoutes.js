const express = require('express');
const router = express.Router();
const AdminController = require('../controllers/AdminController');
const { authenticate, requireAdmin } = require('../middlewares/auth');

/**
 * Rotas de Administração - Painel do Barbeiro Chefe
 * Todas as rotas requerem autenticação e autorização de administrador
 */

/**
 * Resumo do dia da barbearia, no total e por barbeiro
 * GET /api/admin/summary?date=YYYY-MM-DD
 */
router.get('/summary',
  authenticate,
  requireAdmin,
  AdminController.getSummary
);

/**
 * Criar novo barbeiro
 */
router.post('/barbers',
  authenticate,
  requireAdmin,
  AdminController.createBarber
);

/**
 * Listar todos os barbeiros
 */
router.get('/barbers',
  authenticate,
  requireAdmin,
  AdminController.getBarbers
);

/**
 * Obter detalhes de um barbeiro específico
 * GET /api/admin/barbers/:id
 */
router.get('/barbers/:id',
  authenticate,
  requireAdmin,
  AdminController.getBarberById
);

/**
 * Desativar barbeiro
 * PUT /api/admin/barbers/:id/deactivate
 */
router.put('/barbers/:id/deactivate',
  authenticate,
  requireAdmin,
  AdminController.deactivateBarber
);

/**
 * Excluir barbeiro
 * DELETE /api/admin/barbers/:id
 */
router.delete('/barbers/:id',
  authenticate,
  requireAdmin,
  AdminController.deleteBarber
);

module.exports = router;