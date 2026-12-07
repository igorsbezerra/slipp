import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import type { DatabaseConfig } from './adapters/sqlite/database.ts';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export interface Config {
  port: number;
  database: DatabaseConfig;
}

/**
 * Settings read from environment variables (see .env.example; `npm start` loads .env when it exists).
 * Without TURSO_DATABASE_URL the app uses a local SQLite file, so it also runs offline.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // On Vercel the disk is read-only and wiped between instances: a local SQLite file would not work.
  if (env.VERCEL && !env.TURSO_DATABASE_URL?.trim()) {
    throw new Error('TURSO_DATABASE_URL não definido: na Vercel, configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN em Settings → Environment Variables.');
  }
  const url = env.TURSO_DATABASE_URL?.trim() || pathToFileURL(path.join(rootDir, 'data', 'slipp.db')).href;
  const isRemote = /^(libsql|https?|wss?):/.test(url);
  const authToken = env.TURSO_AUTH_TOKEN?.trim() || undefined;
  if (isRemote && !authToken) {
    throw new Error('TURSO_AUTH_TOKEN não definido: configure o token do banco Turso (arquivo .env ou variáveis de ambiente da hospedagem).');
  }
  return {
    port: Number(env.PORT ?? 3000),
    database: { url, authToken },
  };
}
