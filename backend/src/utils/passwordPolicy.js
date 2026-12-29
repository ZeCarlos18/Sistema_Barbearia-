const MIN_LENGTH = 6;
const STRONG_PASSWORD = new RegExp(`^(?=.*[A-Z])(?=.*[!@#$%^&*])(?=.{${MIN_LENGTH},})`);

// Textos das regras, para completar mensagens como "Nova senha ..."
const MIN_LENGTH_RULE = `deve ter no mínimo ${MIN_LENGTH} caracteres`;
const STRONG_PASSWORD_RULE = `${MIN_LENGTH_RULE}, uma letra maiúscula e um caractere especial`;

/**
 * Regra do cadastro de clientes: tamanho mínimo
 * @param {String} password - Senha em texto plano
 * @returns {Boolean}
 */
function hasMinLength(password) {
  return !(password.length < MIN_LENGTH);
}

/**
 * Regra da troca de senha, da redefinição por link e do cadastro de barbeiros
 * @param {String} password - Senha em texto plano
 * @returns {Boolean}
 */
function isStrongPassword(password) {
  return STRONG_PASSWORD.test(password);
}

module.exports = { MIN_LENGTH_RULE, STRONG_PASSWORD_RULE, hasMinLength, isStrongPassword };
