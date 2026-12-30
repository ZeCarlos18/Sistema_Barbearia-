const { validationResult } = require('express-validator');
const { sendError } = require('../utils/errorHandler');

/**
 * Middleware para validar a requisição antes do controller
 * @param {Array} rules - Regras do express-validator
 */
const validate = (rules) => [
  ...rules,
  (req, res, next) => {
    const [firstError] = validationResult(req).array();
    if (firstError) {
      return sendError(res, 400, 'VALIDATION_ERROR', firstError.msg);
    }

    next();
  }
];

module.exports = { validate };
