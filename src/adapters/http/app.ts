import express from 'express';
import path from 'node:path';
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

  app.use(express.static(PUBLIC_DIR));
  app.use(errorHandler);

  return app;
}
