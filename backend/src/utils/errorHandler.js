// backend/src/utils/errorHandler.js
const AppError = require('./AppError');

/**
 * Função global para padronizar as respostas de erro
 * @param {Object} res - O objeto de resposta (response) do Express
 * @param {Error} error - O objeto de erro capturado no catch
 * @param {String} defaultMessage - A mensagem amigável para o utilizador
 * @param {String} context - O nome do controlador para o log (ex: 'AppointmentController')
 * @param {Number} defaultStatusCode - O status HTTP padrão se não houver outro (ex: 500)
 */
const handleError = (res, error, defaultMessage, context = 'Server', defaultStatusCode = 500) => {
  // Regra de negócio não atendida: a pessoa recebe o motivo, e não há falha para registrar
    if (error instanceof AppError && !res.headersSent) {
    const { status, code, message } = error;
    return res.status(status).json({ success: false, message, error: { code, message } });
    }

  // Imprime o erro no terminal para o programador ver
    console.error(`[${context}] ${defaultMessage}:`, error);

  // Verifica se a resposta já foi enviada ao cliente.
    if (res.headersSent) {
    return console.error(`[${context}] Aviso crítico: Tentativa de enviar erro após a resposta já ter sido enviada.`);
    }

  // 2. Tenta obter o status do próprio objeto de erro (error.status).
    const finalStatus = error.statusCode || error.status || defaultStatusCode;

  // 3. Envia a resposta limpa para o cliente
    return res.status(finalStatus).json({
    success: false,
    message: defaultMessage,
    error: error.message
    });
};

/**
 * Responde uma falha esperada no formato padrão da API
 * @param {Object} res - O objeto de resposta (response) do Express
 * @param {Number} status - O status HTTP
 * @param {String} code - O código que a tela usa para decidir o que fazer (ex: 'NOT_FOUND')
 * @param {String} message - O texto para a pessoa
 */
const sendError = (res, status, code, message) =>
  res.status(status).json({ success: false, message, error: { code, message } });

module.exports = { handleError, sendError };