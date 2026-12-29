const AppError = require('./AppError');

const MAX_BYTES = 2 * 1024 * 1024;

// Os primeiros bytes dizem o que o arquivo é, qualquer que seja o tipo declarado
const SIGNATURES = [
  ['image/png', (bytes) => bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))],
  ['image/jpeg', (bytes) => bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))],
  ['image/webp', (bytes) => bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP']
];

/**
 * Ler uma foto enviada em data URL
 * @param {String} dataUrl - "data:image/webp;base64,...", em PNG, JPG ou WebP
 * @returns {Object} { type, content }
 */
function parsePhoto(dataUrl) {
  const [, base64] = /^data:image\/(?:png|jpe?g|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl) || [];
  const content = Buffer.from(base64 || '', 'base64');

  const [type] = SIGNATURES.find(([, matches]) => matches(content)) || [];
  if (!type) throw new AppError(400, 'VALIDATION_ERROR', 'Envie uma foto PNG, JPG ou WebP.');
  if (content.length > MAX_BYTES) throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'A foto passa do limite de 2 MB.');

  return { type, content };
}

/** Endereço público de uma foto, ou null. Muda quando a foto muda, então pode ficar em cache. */
function photoUrl(hash) {
  if (!hash) return null;

  // O Render informa o endereço do serviço em RENDER_EXTERNAL_URL
  const api = process.env.API_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 3001}`;
  return `${api.replace(/\/+$/, '')}/api/barber/photos/${hash}`;
}

module.exports = { parsePhoto, photoUrl };
