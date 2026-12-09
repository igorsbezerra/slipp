// Dev runner: recompiles the frontend on change and restarts the server when src/ or public/ change.
// The server (DEV_RELOAD=1) tells open browser tabs to reload once it is back up.
import { spawn, type ChildProcess } from 'node:child_process';

const run = (cmd: string, args: string[]) => spawn(cmd, args, { stdio: 'inherit', env: { ...process.env, DEV_RELOAD: '1' } });

const children: ChildProcess[] = [
  run('npx', ['tsc', '-p', 'web', '--watch', '--preserveWatchOutput']),
  run('node', ['--env-file-if-exists=.env', '--watch-path=src', '--watch-path=public', '--watch-preserve-output', 'src/server.ts']),
];

const stop = () => children.forEach((child) => child.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
// If either process dies, take the other down too.
children.forEach((child) => child.on('exit', () => { stop(); process.exit(); }));
