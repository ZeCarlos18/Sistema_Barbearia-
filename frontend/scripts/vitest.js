// No Windows, um terminal aberto em "d:\..." faz o Vitest ser carregado duas vezes
// ("d:" e "D:") e nenhum teste roda. Aqui ele sempre parte do caminho real da pasta.
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync.native(process.cwd());
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const { status } = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});

process.exit(status ?? 1);
