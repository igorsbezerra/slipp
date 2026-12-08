// Builds the Vercel deployment in the Build Output API v3 format (.vercel/output), so Vercel deploys it
// as-is: public/ becomes static files on the CDN and the API runs as one Node.js function.
// Run with `npm run build:vercel` (vercel.json sets it as the build command); expects `npm run build` first.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel', 'output');
const fn = path.join(out, 'functions', 'api.func');
const NODE_RUNTIME = 'nodejs22.x';

const writeJson = (file: string, data: unknown) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

if (!existsSync(path.join(root, 'public', 'js', 'main.js'))) {
  throw new Error('public/js não foi gerado: rode `npm run build` antes.');
}

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });

// Static files, served by the CDN.
cpSync(path.join(root, 'public'), path.join(out, 'static'), { recursive: true });

// Backend compiled to JavaScript, plus the files it reads at runtime.
execFileSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['-p', path.join(root, 'tsconfig.vercel.json')], { stdio: 'inherit' });
for (const dir of ['assets', 'fonts']) {
  cpSync(path.join(root, 'src', 'adapters', 'pdf', dir), path.join(fn, 'src', 'adapters', 'pdf', dir), { recursive: true });
}
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
writeJson(path.join(fn, 'package.json'), { name: pkg.name, private: true, type: 'module', dependencies: pkg.dependencies });

// Production dependencies only (the function must hold everything it imports).
const deps = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter((dir) => dir.includes(`${path.sep}node_modules${path.sep}`));
for (const dir of new Set(deps)) {
  cpSync(dir, path.join(fn, path.relative(root, dir)), { recursive: true, dereference: true });
}

writeJson(path.join(fn, '.vc-config.json'), {
  runtime: NODE_RUNTIME,
  handler: 'src/handler.js',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  maxDuration: 30,
});

writeJson(path.join(out, 'config.json'), {
  version: 3,
  routes: [
    { handle: 'filesystem' },
    { src: '^/api(?:/.*)?$', dest: '/api' },
  ],
});

console.log(`Vercel output pronto em ${path.relative(root, out)} (${deps.length} dependências, runtime ${NODE_RUNTIME}).`);
