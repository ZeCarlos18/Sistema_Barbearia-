const assert = require('node:assert/strict');
const { after, before, beforeEach, describe, mock, test } = require('node:test');
const { call, createUser, query } = require('../support');
const EmailService = require('../../src/services/EmailService');

describe('Recuperação de senha', () => {
  const newPassword = 'Outra@2028';
  let sent, user;

  const login = (password) => call('POST', '/auth/login', { body: { email: user.email, password } });
  const reset = (token, password = newPassword) =>
    call('POST', '/auth/reset-password', { body: { token, newPassword: password, confirmPassword: password } });

  /** Pede o link e devolve o token que foi no e-mail. */
  async function requestToken() {
    assert.equal((await call('POST', '/auth/forgot-password', { body: { email: user.email } })).status, 200);
    const { to, resetUrl } = sent.calls.at(-1).arguments[0];
    assert.equal(to, user.email);
    return resetUrl.split(/[/=]/).at(-1);
  }

  before(() => {
    sent = mock.method(EmailService, 'sendPasswordResetEmail', async () => true).mock;
  });

  after(() => sent.restore());

  beforeEach(async () => {
    user = await createUser();
  });

  test('o link do e-mail troca a senha uma única vez', async () => {
    const token = await requestToken();
    assert.equal((await call('GET', `/auth/reset-password/${token}`)).status, 200);
    assert.equal((await reset(token)).status, 200);

    assert.equal((await login(newPassword)).status, 200);
    assert.equal((await login(user.password)).code, 'INVALID_CREDENTIALS');
    assert.equal((await reset(token, 'Mais1@2029')).status, 400);
    assert.equal((await login(newPassword)).status, 200);
  });

  test('com dois usos simultâneos do link, só um vale', async () => {
    const token = await requestToken();
    const answers = await Promise.all([reset(token, 'Uma@20281'), reset(token, 'Duas@20282')]);

    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 400]);
  });

  test('link vencido, link inventado e senha fraca não trocam a senha', async () => {
    const token = await requestToken();
    assert.equal((await reset(token, 'fraca')).status, 400);
    assert.equal((await reset('a'.repeat(64))).status, 400);

    await query('UPDATE password_resets SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE user_id = ?', [user.id]);
    assert.equal((await reset(token)).status, 400);
    assert.equal((await login(user.password)).status, 200);
  });

  test('e-mail sem conta recebe a mesma resposta, e nada é enviado', async () => {
    const known = await call('POST', '/auth/forgot-password', { body: { email: user.email } });
    const total = sent.callCount();
    const unknown = await call('POST', '/auth/forgot-password', { body: { email: 'ninguem@teste.local' } });

    assert.deepEqual([unknown.status, unknown.body], [known.status, known.body]);
    assert.equal(sent.callCount(), total);
  });
});
