import { Router } from 'express';
import type { CompanyService } from '../../../application/companyService.ts';

export function companyRoutes(companyService: CompanyService): Router {
  const r = Router();
  r.get('/', async (req, res) => res.json(await companyService.getCompany()));
  r.put('/', async (req, res) => res.json(await companyService.updateCompany(req.body ?? {})));
  return r;
}
