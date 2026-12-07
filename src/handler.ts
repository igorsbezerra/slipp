import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadConfig } from './config.ts';
import { createContainer } from './container.ts';
import { createHttpApp } from './adapters/http/app.ts';

type App = ReturnType<typeof createHttpApp>;

/** Built once per function instance and reused by the requests it serves. */
let app: Promise<App> | undefined;

async function build(): Promise<App> {
  const { services } = await createContainer(loadConfig());
  return createHttpApp(services);
}

/**
 * Serverless entry point (Vercel): the same Express app as src/server.ts, without app.listen.
 * A failed start (e.g. database unreachable) is not cached, so the next request tries again.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  app ??= build().catch((err: unknown) => {
    app = undefined;
    throw err;
  });
  try {
    (await app)(req, res);
  } catch (err) {
    console.error('Falha ao iniciar a aplicação:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Falha ao iniciar a aplicação. Verifique a configuração do banco.' }));
  }
}
