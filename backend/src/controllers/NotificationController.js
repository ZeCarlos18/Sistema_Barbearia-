const Notification = require('../models/Notification');
const { handleError } = require('../utils/errorHandler');
const { parsePage } = require('../utils/pagination');

class NotificationController {
  static async getByUser(req, res) {
    try {
      const userId = req.userId;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Usuário não autenticado'
        });
      }

      const notifications = await Notification.findByUserId(userId, parsePage(req.query));

      res.json({ success: true, ...notifications });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar notificações:', 'NotificationController');
    }
  }

  static async getUnread(req, res) {
    try {
      const userId = req.userId;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Usuário não autenticado'
        });
      }

      const notifications = await Notification.findUnread(userId);

      res.json({
        success: true,
        unreadCount: notifications.length,
        data: notifications
      });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar notificações não lidas:', 'NotificationController');
    }
  }

  static async markAsRead(req, res) {
    try {
      const { id } = req.params;

      const notification = await Notification.findById(id);
      if (!notification) {
        return res.status(404).json({ success: false, message: 'Notificação não encontrada' });
      }
      if (String(notification.user_id) !== String(req.userId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      await Notification.markAsRead(id);

      res.json({
        success: true,
        message: 'Notificação marcada como lida'
      });
    } catch (error) {
      handleError(res, error, 'Erro ao marcar notificação como lida:', 'NotificationController');
    }
  }

  static async delete(req, res) {
    try {
      const { id } = req.params;

      const notification = await Notification.findById(id);
      if (!notification) {
        return res.status(404).json({ success: false, message: 'Notificação não encontrada' });
      }
      if (String(notification.user_id) !== String(req.userId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const deleted = await Notification.delete(id);

      res.json({
        success: deleted,
        message: deleted ? 'Notificação removida' : 'Não foi possível remover a notificação'
      });
    } catch (error) {
      handleError(res, error, 'Erro ao deletar notificação:', 'NotificationController');
    }
  }
}

module.exports = NotificationController;