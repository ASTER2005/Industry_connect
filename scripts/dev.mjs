import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const server = spawn('npm', ['--prefix', path.join(rootDir, 'server'), 'run', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env },
});

const client = spawn('npm', ['--prefix', path.join(rootDir, 'client'), 'run', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env },
});

function shutdown() {
  server.kill('SIGTERM');
  client.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
