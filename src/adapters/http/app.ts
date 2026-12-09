import express from 'express';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { companyRoutes } from './routes/companyRoutes.ts';
import { productRoutes } from './routes/productRoutes.ts';
import { customerRoutes } from './routes/customerRoutes.ts';
import { saleRoutes } from './routes/saleRoutes.ts';
import { analyticsRoutes } from './routes/analyticsRoutes.ts';
import { errorHandler, apiNotFound } from './errorHandler.ts';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'public');

import type { Services } from '../../container.ts';

/** Inbound HTTP adapter: translates HTTP requests into use case calls. */
export function createHttpApp(
  { companyService, productService, customerService, saleService, analyticsService }: Services,
): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));

  app.use('/api/company', companyRoutes(companyService));
  app.use('/api/products', productRoutes(productService));
  app.use('/api/customers', customerRoutes(customerService));
  app.use('/api/sales', saleRoutes(saleService));
  app.use('/api/analytics', analyticsRoutes(analyticsService));
  app.get('/api/payment-methods', (req, res) => res.json(saleService.listPaymentMethods()));
  app.use('/api', apiNotFound);

  if (process.env.DEV_RELOAD === '1' && process.env.NODE_ENV !== 'production') devReload(app);
  app.use(express.static(PUBLIC_DIR));
  app.use(errorHandler);

  return app;
}

const RELOAD_SCRIPT = `<script>(() => {
  let down = false;
  const events = new EventSource('/__dev/reload');
  events.onerror = () => { down = true; };
  events.onopen = () => { if (down) location.reload(); };
})();</script>`;

/**
 * Dev only: the page keeps an event stream open to the server. When the server restarts
 * (node --watch after a change in src/ or public/) the stream drops, reconnects and the page reloads.
 */
function devReload(app: express.Express): void {
  app.get('/__dev/reload', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 300\n\n');
  });
  app.get(['/', '/index.html'], (req, res) => {
    const page = readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
    res.type('html').send(page.replace('</body>', `${RELOAD_SCRIPT}</body>`));
  });
}
