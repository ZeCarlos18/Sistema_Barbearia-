import { vi } from 'vitest';

export function signIn({ role = 'client', id = 1, name = 'Ana Souza' } = {}) {
  localStorage.setItem('token', 'token-de-teste');
  localStorage.setItem('user', JSON.stringify({ id, name, role }));
}

/** Sem `?` no padrão, os parâmetros da chamada não importam. */
function matches(pattern, call) {
  if (pattern.endsWith('*')) return call.startsWith(pattern.slice(0, -1));
  return pattern === call || pattern === call.split('?')[0];
}

/**
 * Simula a API no formato dos contratos. Cada chave é "MÉTODO /rota" (com * no fim para prefixo)
 * e cada valor é o `data`, um erro `{ status, message, code }` ou uma função que recebe o corpo
 * e os parâmetros da URL.
 * Rotas não listadas respondem uma lista vazia. Devolve as chamadas feitas.
 */
export function mockApi(routes = {}) {
  const calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, { method = 'GET', body } = {}) => {
      const { pathname, search, searchParams } = new URL(url, 'http://localhost');
      const sent = body ? JSON.parse(body) : undefined;
      calls.push({ method, path: pathname + search, body: sent });

      const key = Object.keys(routes).find((route) => matches(route, `${method} ${pathname}${search}`));
      const found = key ? routes[key] : [];
      const result = typeof found === 'function' ? found(sent, searchParams) : found;
      const failed = result?.status >= 400;
      const payload = failed
        ? { success: false, message: result.message, error: { code: result.code } }
        : { success: true, data: result?.raw ? undefined : result, ...result?.raw };
      return new Response(JSON.stringify(payload), { status: failed ? result.status : 200 });
    }),
  );
  return calls;
}
