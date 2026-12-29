/** Regra de negócio não atendida: vira uma resposta com status, código e mensagem para a pessoa. */
class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

module.exports = AppError;
