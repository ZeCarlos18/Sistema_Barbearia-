/** Regra única de senha nova, usada no cadastro, na recuperação e no perfil. */
export const PASSWORD_RULES = [
  { id: 'length', label: '8 caracteres ou mais', test: (value) => value.length >= 8 },
  { id: 'upper', label: 'Uma letra maiúscula', test: (value) => /[A-Z]/.test(value) },
  { id: 'symbol', label: 'Um símbolo: ! @ # $ % ^ & *', test: (value) => /[!@#$%^&*]/.test(value) },
];

export function isValidPassword(value) {
  return PASSWORD_RULES.every((rule) => rule.test(value));
}
