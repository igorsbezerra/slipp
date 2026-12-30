import { Router } from 'express';
import type { SaleService } from '../../../application/saleService.ts';
import { pageInput, parseUuid } from '../params.ts';

export function saleRoutes(saleService: SaleService): Router {
  const r = Router();

  r.get('/', async (req, res) => {
    const page = pageInput(req.query);
    res.json(page ? await saleService.listSalesPage(page) : await saleService.listSales());
  });
  r.get('/:id', async (req, res) => res.json(await saleService.getSale(parseUuid(req.params.id))));
  r.post('/', async (req, res) => res.status(201).json(await saleService.registerSale(req.body ?? {})));
  r.put('/:id', async (req, res) => res.json(await saleService.updateSale(parseUuid(req.params.id), req.body ?? {})));
  r.put('/:id/payment', async (req, res) => res.json(await saleService.setSalePaid(parseUuid(req.params.id), true)));
  r.delete('/:id/payment', async (req, res) => res.json(await saleService.setSalePaid(parseUuid(req.params.id), false)));
  r.delete('/:id', async (req, res) => {
    await saleService.deleteSale(parseUuid(req.params.id));
    res.status(204).end();
  });

  // Receipt download. Use ?inline=1 to open it in the browser instead.
  r.get('/:id/receipt', async (req, res) => {
    const { fileName, pdf } = await saleService.generateReceipt(parseUuid(req.params.id));
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': pdf.length,
      'Content-Disposition': `${disposition}; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    });
    res.end(pdf);
  });

  return r;
}
