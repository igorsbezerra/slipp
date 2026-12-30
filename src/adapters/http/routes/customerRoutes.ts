import { Router } from 'express';
import type { CustomerService } from '../../../application/customerService.ts';
import { pageInput, parseId } from '../params.ts';

export function customerRoutes(customerService: CustomerService): Router {
  const r = Router();

  r.get('/', async (req, res) => {
    const page = pageInput(req.query);
    res.json(page ? await customerService.listCustomersPage(page) : await customerService.listCustomers({ search: req.query.q ?? '' }));
  });
  r.get('/:id', async (req, res) => res.json(await customerService.getCustomer(parseId(req.params.id))));
  r.post('/', async (req, res) => res.status(201).json(await customerService.createCustomer(req.body ?? {})));
  r.put('/:id', async (req, res) => res.json(await customerService.updateCustomer(parseId(req.params.id), req.body ?? {})));
  r.delete('/:id', async (req, res) => {
    await customerService.deleteCustomer(parseId(req.params.id));
    res.status(204).end();
  });

  return r;
}
