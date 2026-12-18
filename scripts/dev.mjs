import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const server = spawn(npmCommand, ['--prefix', path.join(rootDir, 'server'), 'run', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env },
  // Windows needs cmd.exe to launch .cmd files such as npm.cmd.
  shell: process.platform === 'win32',
});

const client = spawn(npmCommand, ['--prefix', path.join(rootDir, 'client'), 'run', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env },
  shell: process.platform === 'win32',
});

function shutdown() {
  server.kill('SIGTERM');
  client.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
