/** Código de cada status, para as falhas que não informam um mais específico. */
const DEFAULT_CODES = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'INVALID_STATUS',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED'
};

const formatError = (body, status) => {
  const message = body.message || 'Erro no servidor';
  const code = body.error?.code || DEFAULT_CODES[status] || 'INTERNAL_ERROR';
  return { ...body, success: false, message, error: { code, message } };
};

/**
 * Deixa toda resposta no formato combinado: `data` no sucesso, mesmo sem conteúdo, e
 * `error: { code, message }` na falha. `message` na raiz fica até a tela parar de usar.
 */
const responseFormat = (req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) =>
    sendJson(res.statusCode < 400 ? { ...body, data: body.data ?? null } : formatError(body, res.statusCode));
  next();
};

module.exports = { responseFormat };
