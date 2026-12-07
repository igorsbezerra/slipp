import { Router } from 'express';
import type { AnalyticsService } from '../../../application/analyticsService.ts';

export function analyticsRoutes(analyticsService: AnalyticsService): Router {
  const r = Router();

  // GET /api/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD (both inclusive)
  r.get('/', async (req, res) => res.json(await analyticsService.getAnalytics({ from: req.query.from, to: req.query.to })));

  return r;
}
