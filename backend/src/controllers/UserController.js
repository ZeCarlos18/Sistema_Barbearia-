const User = require('../models/User');
const AppError = require('../utils/AppError');
const { handleError } = require('../utils/errorHandler'); // <-- Importação do utilitário
const { STRONG_PASSWORD_RULE, isStrongPassword } = require('../utils/passwordPolicy');
const AccountService = require('../services/AccountService');

class UserController {
  /**
   * Atualizar perfil do usuário
   */
  static async updateProfile(req, res) {
    try {
      const userId = req.userId;
      const { name, email, phone, oldPassword, newPassword } = req.body;

      // Buscar usuário atual com senha
      const currentUser = await User.findByIdWithPassword(userId);
      if (!currentUser) {
        return res.status(404).json({ success: false, message: 'Usuário não encontrado' });
      }
      User.assertOpen(currentUser);

      // Preparar dados para atualização
      const updateData = {};

      if (name !== undefined) {
        if (!name.trim()) return res.status(400).json({ success: false, message: 'Nome não pode estar vazio' });
        updateData.name = name.trim();
      }

      if (email !== undefined) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) return res.status(400).json({ success: false, message: 'Formato de email inválido' });
        updateData.email = email.toLowerCase().trim();
      }

      if (phone !== undefined) {
        const phoneRegex = /^\d{10,11}$/;
        if (phone && !phoneRegex.test(phone.replace(/\D/g, ''))) {
          return res.status(400).json({ success: false, message: 'Formato de telefone inválido (deve conter 10-11 dígitos)' });
        }
        updateData.phone = phone ? phone.replace(/\D/g, '') : null;
      }

      // Se está tentando alterar senha
      if (newPassword) {
        if (!oldPassword) return res.status(400).json({ success: false, message: 'Senha antiga é obrigatória para alterar a senha' });

        const isOldPasswordValid = await User.comparePassword(oldPassword, currentUser.password);
        if (!isOldPasswordValid) return res.status(400).json({ success: false, message: 'Senha antiga incorreta' });

        if (!isStrongPassword(newPassword)) {
          return res.status(400).json({ success: false, message: `Nova senha ${STRONG_PASSWORD_RULE}` });
        }
        updateData.password = newPassword;
      }

      // Verificar se há pelo menos um campo para atualizar
      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ success: false, message: 'Nenhum campo para atualizar' });
      }

      // Atualizar usuário
      const updatedUser = await User.update(userId, updateData);

      const user = {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone,
        updatedAt: updatedUser.updated_at
      };
      return res.status(200).json({
        success: true,
        message: 'Perfil atualizado com sucesso',
        data: user,
        user
      });
      
    } catch (error) {
      // 1. Dicionário de erros conhecidos mapeados para os seus status e mensagens
      const errorMap = {
        'USER_NOT_FOUND': { status: 404, code: 'NOT_FOUND', msg: 'Usuário não encontrado' },
        'EMAIL_ALREADY_EXISTS': { status: 409, code: 'ALREADY_EXISTS', msg: 'Este email já está sendo usado por outro usuário' },
        'PHONE_ALREADY_EXISTS': { status: 409, code: 'ALREADY_EXISTS', msg: 'Este telefone já está sendo usado por outro usuário' },
        'NO_FIELDS_TO_UPDATE': { status: 400, code: 'VALIDATION_ERROR', msg: 'Nenhum campo válido para atualizar' }
      };

      // 2. Procura se a mensagem de erro do Model existe no nosso dicionário
      const knownError = errorMap[error.message];

      // 3. Se existir, usa as configurações do dicionário
      if (knownError) {
        const { status, code, msg } = knownError;
        return handleError(res, new AppError(status, code, msg));
      }

      // 4. Se for um erro inesperado, usa o padrão 500
      return handleError(res, error, 'Erro ao atualizar perfil', 'UserController');
    }
  }

  /**
   * Obter perfil do usuário autenticado
   * GET /api/users/profile
   */
  static async getProfile(req, res) {
    try {
      const userId = req.userId;
      const found = await User.findById(userId);

      if (!found) {
        return res.status(404).json({ success: false, message: 'Usuário não encontrado' });
      }
      User.assertOpen(found);

      const user = {
        id: found.id,
        name: found.name,
        email: found.email,
        phone: found.phone,
        createdAt: found.created_at
      };
      return res.status(200).json({ success: true, data: user, user });
    } catch (error) {
      return handleError(res, error, 'Erro ao obter perfil do usuário', 'UserController');
    }
  }

  /** GET /api/users/profile/export */
  static async exportData(req, res) {
    try {
      const data = await AccountService.exportData(req.userId);
      res.set('Cache-Control', 'no-store').json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Erro ao reunir os seus dados', 'UserController');
    }
  }

  /** DELETE /api/users/profile */
  static async deleteAccount(req, res) {
    try {
      await AccountService.close(req.userId, req.body.password);
      res.json({ success: true, message: 'Sua conta foi excluída.' });
    } catch (error) {
      handleError(res, error, 'Erro ao excluir a conta', 'UserController');
    }
  }
}

module.exports = UserController;