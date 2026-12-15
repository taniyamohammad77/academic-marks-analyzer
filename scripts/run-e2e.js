import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vitePath = resolve(projectRoot, 'node_modules/vite/bin/vite.js');
const playwrightPath = resolve(projectRoot, 'node_modules/@playwright/test/cli.js');
const baseUrl = 'http://127.0.0.1:4173';

async function waitForServer(server) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Vite exited early with code ${server.exitCode}.`);
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch { /* Vite is still starting. */ }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 250));
  }
  throw new Error('Vite did not become ready within 30 seconds.');
}

const server = spawn(process.execPath, [vitePath, '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  cwd: projectRoot,
  stdio: 'inherit',
});

let exitCode = 1;
try {
  await waitForServer(server);
  const tests = spawn(process.execPath, [playwrightPath, 'test', ...process.argv.slice(2)], {
    cwd: projectRoot,
    stdio: 'inherit',
  });
  const [code] = await once(tests, 'exit');
  exitCode = code ?? 1;
} catch (error) {
  console.error(error.message);
} finally {
  if (server.exitCode === null) {
    server.kill();
    await Promise.race([
      once(server, 'exit'),
      new Promise(resolveDelay => setTimeout(resolveDelay, 2_000)),
    ]);
  }
}

process.exitCode = exitCode;
