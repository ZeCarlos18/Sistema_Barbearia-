const Service = require('../models/Service');
const AppError = require('../utils/AppError');
const { handleError } = require('../utils/errorHandler');
const { isId } = require('../utils/validation');

const findService = async (id) => {
  const service = isId(id) ? await Service.findById(id) : null;
  if (!service) throw new AppError(404, 'NOT_FOUND', 'Serviço não encontrado.');
  return service;
};

class ServiceController {
  /**
   * Criar novo serviço
   */
  static async create(req, res) {
    try {
      const { name, description, price, duration } = req.body;

      if (!name || !price || !duration) {
        return res.status(400).json({
          success: false,
          message: 'Nome, preço e duração são obrigatórios'
        });
      }

      const service = await Service.create({ name, description, price, duration });

      res.status(201).json({
        success: true,
        data: service
      });
    } catch (error) {
      handleError(res, error, 'Erro ao criar serviço:', 'ServiceController');
    }
  }

  /**
   * Listar todos os serviços
   */
  static async findAll(req, res) {
    try {
      const services = await Service.findAll();

      res.json({
        success: true,
        data: services
      });
    } catch (error) {
      handleError(res, error, 'Erro ao listar serviços:', 'ServiceController');
    }
  }

  /**
   * Buscar serviço por ID
   */
  static async findById(req, res) {
    try {
      const { id } = req.params;
      const service = await Service.findById(id);

      if (!service) {
        return res.status(404).json({
          success: false,
          message: 'Serviço não encontrado'
        });
      }

      res.json({
        success: true,
        data: service
      });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar serviço:', 'ServiceController');
    }
  }

  /**
   * Atualizar serviço
   */
  static async update(req, res) {
    try {
      const { id } = req.params;
      const { name, description, price, duration } = req.body;

      const service = await Service.update(id, { name, description, price, duration });

      if (!service) {
        return res.status(404).json({
          success: false,
          message: 'Serviço não encontrado'
        });
      }

      res.json({
        success: true,
        data: service
      });
    } catch (error) {
      handleError(res, error, 'Erro ao atualizar serviço:', 'ServiceController');
    }
  }

  /**
   * Tirar um serviço da lista ou voltar com ele
   */
  static async setActive(req, res) {
    try {
      const { active } = req.body;
      if (typeof active !== 'boolean') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Informe se o serviço fica ativo.');
      }

      const { id } = await findService(req.params.id);
      res.json({ success: true, data: await Service.setActive(id, active) });
    } catch (error) {
      handleError(res, error, 'Erro ao mudar a situação do serviço:', 'ServiceController');
    }
  }

  /**
   * Deletar um serviço que nunca foi usado
   */
  static async delete(req, res) {
    try {
      const { id } = await findService(req.params.id);
      if (!(await Service.delete(id))) {
        throw new AppError(409, 'INVALID_STATUS', 'Este serviço já foi usado e faz parte do histórico. Para tirá-lo da lista, desative-o.');
      }

      res.json({
        success: true,
        message: 'Serviço deletado com sucesso'
      });
    } catch (error) {
      handleError(res, error, 'Erro ao deletar serviço:', 'ServiceController');
    }
  }
}

module.exports = ServiceController;