import { Router } from 'express';
import type { ProductService } from '../../../application/productService.ts';
import { parseId } from '../params.ts';

export function productRoutes(productService: ProductService): Router {
  const r = Router();

  r.get('/', async (req, res) => res.json(await productService.listProducts({ includeInactive: req.query.all === '1' })));
  r.get('/:id', async (req, res) => res.json(await productService.getProduct(parseId(req.params.id))));
  r.post('/', async (req, res) => res.status(201).json(await productService.createProduct(req.body ?? {})));
  r.put('/:id', async (req, res) => res.json(await productService.updateProduct(parseId(req.params.id), req.body ?? {})));
  r.delete('/:id', async (req, res) => {
    await productService.deleteProduct(parseId(req.params.id));
    res.status(204).end();
  });

  return r;
}
