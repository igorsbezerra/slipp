import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createContainer } from '../../src/container.ts';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHttpApp } from '../../src/adapters/http/app.ts';
import type { Product } from '../../src/domain/product.ts';
import type { Customer } from '../../src/domain/customer.ts';
import type { TimelinePoint } from '../../src/application/analyticsService.ts';
import type { ProductTotal, CustomerTotal, WeekdayTotal } from '../../src/application/ports.ts';

let server: Server;
let base: string;

before(async () => {
  const { services } = await createContainer({ database: { url: ':memory:' } });
  const app = createHttpApp(services);
  await new Promise<void>((resolve) => { server = app.listen(0, () => resolve()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => server.close());

/**
 * Calls the API. The JSON body is what the server sent, read as `any`: these tests check its shape themselves.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function request(method: string, path: string, body?: unknown): Promise<{ res: Response; data: any }> {
  const res = await fetch(base + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('json') ? await res.json() : null;
  return { res, data };
}

test('a new database starts with the default company', async () => {
  const { data } = await request('GET', '/company');
  assert.deepEqual(data, {
    name: 'Gran Detail Revitalização e Higienização LTDA.', document: '66.206.948/0001-06',
    address: 'Rua Vereador Juvenal Silva, 112', city: 'São Carlos - SP', phone: '(16) 99601-4904', email: '',
  });
});

test('full flow: company → products → sale → PDF receipt', async () => {
  let r = await request('PUT', '/company', {
    name: 'Loja Exemplo Ltda', document: '12.345.678/0001-90', city: 'São Paulo - SP',
    address: 'Rua das Flores, 123', phone: '(11) 99999-0000', email: 'contato@exemplo.com',
  });
  assert.equal(r.res.status, 200);
  assert.equal(r.data.name, 'Loja Exemplo Ltda');

  r = await request('POST', '/products', { name: 'Camiseta Básica', price_cents: 4990 });
  assert.equal(r.res.status, 201);
  const shirt = r.data;
  r = await request('POST', '/products', { name: 'Calça Jeans', description: 'Azul', price_cents: 12900 });
  const jeans = r.data;

  r = await request('POST', '/customers', {
    name: 'João da Silva', document: '123.456.789-00', phone: '(11) 98888-7777', address: 'Av. Brasil, 500',
  });
  assert.equal(r.res.status, 201);
  const john = r.data;

  r = await request('POST', '/sales', {
    customer_id: john.id, date: '2026-12-06',
    payment_method: 'PIX', discount_cents: 1000,
    items: [
      { product_id: shirt.id, quantity: 2 },                           // uses catalog price
      { product_id: jeans.id, quantity: 1, unit_price_cents: 11900 },  // negotiated price
    ],
  });
  assert.equal(r.res.status, 201, JSON.stringify(r.data));
  const sale = r.data;
  assert.match(sale.id, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'public id is a UUID v7');
  assert.equal(sale.seq, undefined);
  assert.equal(sale.receipt_number, '487259');
  assert.equal(sale.subtotal_cents, 2 * 4990 + 11900);
  assert.equal(sale.total_cents, 2 * 4990 + 11900 - 1000);
  assert.equal(sale.items.length, 2);
  assert.equal(sale.items[0].description, 'Camiseta Básica');
  assert.equal(sale.customer_name, 'João da Silva');
  assert.equal(sale.customer_document, '123.456.789-00');
  assert.equal(sale.customer_address, 'Av. Brasil, 500');

  r = await request('GET', '/sales');
  assert.equal(r.data[0].item_count, 2);

  // Download (attachment)
  const pdf = await fetch(`${base}/sales/${sale.id}/receipt`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition') ?? '', /^attachment; filename="recibo-487259-joao-da-silva\.pdf"$/);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.ok(bytes.length > 1000);

  // Preview (inline)
  const inline = await fetch(`${base}/sales/${sale.id}/receipt?inline=1`);
  assert.match(inline.headers.get('content-disposition') ?? '', /^inline;/);

  // A deleted product leaves the list, but the sale keeps its item
  await request('DELETE', `/products/${shirt.id}`);
  r = await request('GET', '/products');
  assert.deepEqual(r.data.map((p: Product) => p.name), ['Calça Jeans']);
  r = await request('GET', '/products?all=1');
  assert.equal(r.data.length, 2);
  r = await request('GET', `/sales/${sale.id}`);
  assert.equal(r.data.items[0].description, 'Camiseta Básica');

  // Editing or deleting the customer keeps the sale's snapshot
  await request('PUT', `/customers/${john.id}`, { name: 'João S. Renomeado' });
  await request('DELETE', `/customers/${john.id}`);
  r = await request('GET', `/sales/${sale.id}`);
  assert.equal(r.data.customer_name, 'João da Silva');
});

test('customer register: create, search, edit, delete', async () => {
  let r = await request('POST', '/customers', { name: 'Beatriz Lima', document: '987.654.321-00', email: 'bia@ex.com' });
  assert.equal(r.res.status, 201);
  const bia = r.data;
  await request('POST', '/customers', { name: 'Carlos Melo', phone: '(21) 3333-4444' });

  r = await request('GET', '/customers?q=bia');
  assert.deepEqual(r.data.map((c: Customer) => c.name), ['Beatriz Lima']);
  r = await request('GET', '/customers?q=3333');
  assert.deepEqual(r.data.map((c: Customer) => c.name), ['Carlos Melo']);
  r = await request('GET', '/customers?q=100%25');
  assert.equal(r.data.length, 0);

  r = await request('PUT', `/customers/${bia.id}`, { name: 'Beatriz Lima Souza', email: 'bia@ex.com' });
  assert.equal(r.data.name, 'Beatriz Lima Souza');
  assert.equal(r.data.document, '');

  r = await request('POST', '/customers', { name: '' });
  assert.equal(r.res.status, 400);
  assert.match(r.data.error, /nome/);

  assert.equal((await request('DELETE', `/customers/${bia.id}`)).res.status, 204);
  assert.equal((await request('DELETE', `/customers/${bia.id}`)).res.status, 404);
  r = await request('GET', '/customers?q=beatriz');
  assert.equal(r.data.length, 0);
  assert.equal((await request('PUT', '/customers/424242', { name: 'X' })).res.status, 404);
});

test('customer list includes sales count and total', async () => {
  const { data: c } = await request('POST', '/customers', { name: 'Zé Totais' });
  const { data: p } = await request('POST', '/products', { name: 'Item', price_cents: 1000 });
  const sale = { customer_id: c.id, date: '2026-12-06', payment_method: 'PIX', items: [{ product_id: p.id, quantity: 2 }] };
  await request('POST', '/sales', sale);
  await request('POST', '/sales', sale);
  const { data } = await request('GET', '/customers?q=Zé Totais');
  assert.equal(data[0].sale_count, 2);
  assert.equal(data[0].total_cents, 4000);
});

test('sale validation errors return 400', async () => {
  const { data: p } = await request('POST', '/products', { name: 'Caneca', price_cents: 2500 });
  const { data: maria } = await request('POST', '/customers', { name: 'Maria' });
  const baseSale = { customer_id: maria.id, date: '2026-12-06', payment_method: 'Dinheiro' };
  const item = { product_id: p.id, quantity: 1 };

  let r = await request('POST', '/sales', { ...baseSale, items: [] });
  assert.equal(r.res.status, 400);
  assert.match(r.data.error, /pelo menos um item/);

  r = await request('POST', '/sales', { ...baseSale, items: [{ product_id: 9999, quantity: 1 }] });
  assert.equal(r.res.status, 400);

  r = await request('POST', '/sales', { ...baseSale, discount_cents: 5000, items: [item] });
  assert.equal(r.res.status, 400);
  assert.match(r.data.error, /desconto/);

  r = await request('POST', '/sales', { ...baseSale, date: '2026-02-30', items: [item] });
  assert.equal(r.res.status, 400);

  r = await request('POST', '/sales', { ...baseSale, payment_method: 'Bitcoin', items: [item] });
  assert.equal(r.res.status, 400);

  r = await request('POST', '/sales', { ...baseSale, customer_id: undefined, items: [item] });
  assert.equal(r.res.status, 400);
  assert.match(r.data.error, /cliente/);

  r = await request('POST', '/sales', { ...baseSale, customer_id: 9999, items: [item] });
  assert.equal(r.res.status, 400);
});

test('editing a sale rewrites its receipt', async () => {
  const { data: mug } = await request('POST', '/products', { name: 'Caneca Editável', price_cents: 2500 });
  const { data: plate } = await request('POST', '/products', { name: 'Prato', price_cents: 4000 });
  const { data: ana } = await request('POST', '/customers', { name: 'Ana Edição' });
  const { data: bruno } = await request('POST', '/customers', { name: 'Bruno Edição', document: '111.222.333-44' });
  const { data: sale } = await request('POST', '/sales', {
    customer_id: ana.id, date: '2026-12-01', payment_method: 'PIX', items: [{ product_id: mug.id, quantity: 1 }],
  });
  assert.equal(sale.updated_at, null);

  let r = await request('PUT', `/sales/${sale.id}`, {
    customer_id: bruno.id, date: '2026-12-02', payment_method: 'Boleto', notes: 'Corrigido', discount_cents: 500,
    items: [{ product_id: mug.id, quantity: 2 }, { product_id: plate.id, quantity: 1, unit_price_cents: 3500 }],
  });
  assert.equal(r.res.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.id, sale.id);
  assert.equal(r.data.receipt_number, sale.receipt_number);
  assert.equal(r.data.customer_name, 'Bruno Edição');
  assert.equal(r.data.customer_document, '111.222.333-44');
  assert.equal(r.data.items.length, 2);
  assert.equal(r.data.subtotal_cents, 2 * 2500 + 3500);
  assert.equal(r.data.total_cents, 2 * 2500 + 3500 - 500);
  assert.ok(r.data.updated_at);

  r = await request('GET', `/sales/${sale.id}`);
  assert.equal(r.data.notes, 'Corrigido');
  assert.equal(r.data.items[1].description, 'Prato');

  const pdf = await fetch(`${base}/sales/${sale.id}/receipt`);
  assert.match(pdf.headers.get('content-disposition') ?? '', new RegExp(`recibo-${sale.receipt_number}-bruno-edicao\\.pdf`));

  // Invalid edits change nothing
  r = await request('PUT', `/sales/${sale.id}`, { customer_id: bruno.id, date: '2026-12-02', payment_method: 'PIX', items: [] });
  assert.equal(r.res.status, 400);
  r = await request('GET', `/sales/${sale.id}`);
  assert.equal(r.data.items.length, 2);

  const unknown = '00000000-0000-7000-8000-000000000000';
  assert.equal((await request('PUT', `/sales/${unknown}`, { customer_id: bruno.id })).res.status, 404);
});

test('not found and malformed requests', async () => {
  assert.equal((await fetch(`${base}/sales/00000000-0000-7000-8000-000000000000/receipt`)).status, 404);
  assert.equal((await fetch(`${base}/sales/abc`)).status, 404);
  // The internal sequence never works as an address
  for (const path of ['/sales/1', '/sales/1/receipt']) assert.equal((await fetch(base + path)).status, 404, path);
  assert.equal((await request('DELETE', '/sales/1')).res.status, 404);
  assert.equal((await request('DELETE', '/products/424242')).res.status, 404);
  assert.equal((await request('GET', '/nope')).res.status, 404);

  const res = await fetch(`${base}/products`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(res.status, 400);
});

test('receipt with many items spans several pages', async () => {
  const { data: p } = await request('POST', '/products', { name: 'Parafuso sextavado M8 com porca e arruela', price_cents: 150 });
  const { data: customer } = await request('POST', '/customers', { name: 'Construtora Horizonte' });
  const items = Array.from({ length: 60 }, () => ({ product_id: p.id, quantity: 3 }));
  const { data: sale } = await request('POST', '/sales', {
    customer_id: customer.id, date: '2026-12-01', payment_method: 'Boleto',
    notes: 'Entrega na obra.', items,
  });
  const res = await fetch(`${base}/sales/${sale.id}/receipt`);
  const pdf = Buffer.from(await res.arrayBuffer()).toString('latin1');
  const pages = (pdf.match(/\/Type \/Page\b/g) ?? []).length;
  assert.ok(pages >= 2, `expected 2+ pages, got ${pages}`);
});

test('analytics aggregate the sales of a period and compare with the previous one', async () => {
  const { data: pen } = await request('POST', '/products', { name: 'Caneta Analítica', price_cents: 1000 });
  const { data: book } = await request('POST', '/products', { name: 'Livro Analítico', price_cents: 5000 });
  const { data: ana } = await request('POST', '/customers', { name: 'Ana Analítica' });
  const { data: bia } = await request('POST', '/customers', { name: 'Bia Analítica' });
  const sell = (customer: Customer, date: string, method: string, items: [Product, number][]) => request('POST', '/sales', {
    customer_id: customer.id, date, payment_method: method,
    items: items.map(([p, quantity]) => ({ product_id: p.id, quantity, unit_price_cents: p.price_cents })),
  });
  await sell(ana, '2031-05-01', 'PIX', [[pen, 2], [book, 1]]); // 7000, Thursday
  await sell(ana, '2031-05-03', 'Dinheiro', [[pen, 1]]); // 1000, Saturday
  await sell(bia, '2031-05-03', 'PIX', [[book, 2]]); // 10000, Saturday
  await sell(bia, '2031-04-30', 'PIX', [[pen, 4]]); // previous period: 4000

  const { res, data } = await request('GET', '/analytics?from=2031-05-01&to=2031-05-04');
  assert.equal(res.status, 200);
  assert.deepEqual(data.period, { from: '2031-05-01', to: '2031-05-04', days: 4 });
  assert.deepEqual(data.previous_period, { from: '2031-04-27', to: '2031-04-30', days: 4 });
  assert.deepEqual(data.summary, {
    sale_count: 3, revenue_cents: 18000, customer_count: 2, items_sold: 6, average_ticket_cents: 6000,
  });
  assert.equal(data.previous_summary.revenue_cents, 4000);

  assert.equal(data.timeline.granularity, 'day');
  assert.deepEqual(data.timeline.points.map((p: TimelinePoint) => p.revenue_cents), [7000, 0, 11000, 0]);
  assert.deepEqual(data.by_weekday.map((w: WeekdayTotal) => w.revenue_cents), [0, 0, 0, 0, 7000, 0, 11000]);
  assert.deepEqual(data.by_payment_method, [
    { name: 'PIX', sale_count: 2, revenue_cents: 17000 },
    { name: 'Dinheiro', sale_count: 1, revenue_cents: 1000 },
  ]);
  assert.deepEqual(data.top_products.map((p: ProductTotal) => [p.name, p.quantity, p.revenue_cents]),
    [['Livro Analítico', 3, 15000], ['Caneta Analítica', 3, 3000]]);
  assert.deepEqual(data.top_customers.map((c: CustomerTotal & { average_ticket_cents: number }) =>
    [c.name, c.sale_count, c.revenue_cents, c.average_ticket_cents]),
    [['Bia Analítica', 1, 10000, 10000], ['Ana Analítica', 2, 8000, 4000]]);

  const monthly = await request('GET', '/analytics?from=2031-01-01&to=2031-12-31');
  assert.equal(monthly.data.timeline.granularity, 'month');
  assert.equal(monthly.data.timeline.points.length, 12);
  assert.equal(monthly.data.timeline.points[3].revenue_cents, 4000);
  assert.equal(monthly.data.timeline.points[4].revenue_cents, 18000);

  assert.equal((await request('GET', '/analytics?from=2031-05-10&to=2031-05-01')).res.status, 400);
  assert.equal((await request('GET', '/analytics')).res.status, 400);
});

test('a paid sale is closed until it is reopened', async () => {
  const { data: c } = await request('POST', '/customers', { name: 'Paula Paga' });
  const { data: p } = await request('POST', '/products', { name: 'Serviço', price_cents: 5000 });
  const body = { customer_id: c.id, date: '2026-12-08', payment_method: 'PIX', items: [{ product_id: p.id, quantity: 1 }] };
  const { data: sale } = await request('POST', '/sales', body);
  assert.equal(sale.paid_at, null);

  let r = await request('PUT', `/sales/${sale.id}/payment`);
  assert.equal(r.res.status, 200);
  assert.ok(r.data.paid_at);
  assert.equal((await request('PUT', `/sales/${sale.id}`, body)).res.status, 409);
  assert.equal((await request('DELETE', `/sales/${sale.id}`)).res.status, 409);

  r = await request('DELETE', `/sales/${sale.id}/payment`);
  assert.equal(r.data.paid_at, null);
  assert.equal((await request('DELETE', `/sales/${sale.id}`)).res.status, 204);
  assert.equal((await request('PUT', `/sales/${sale.id}/payment`)).res.status, 404);
});

test('lists are paginated and searched on the server', async () => {
  for (let i = 1; i <= 23; i++) {
    await request('POST', '/customers', { name: `Página José ${String(i).padStart(2, '0')}`, phone: i === 23 ? '(16) 97777-1234' : '' });
    await request('POST', '/products', { name: `Página Peça ${String(i).padStart(2, '0')}`, price_cents: 100 });
  }
  const get = async (path: string) => (await request('GET', path)).data;
  const names = (page: { items: { name: string }[] }) => page.items.map((c) => c.name);

  let page = await get('/customers?page=1&q=PAGINA jose');
  assert.deepEqual([page.items.length, page.total, page.page, page.page_size], [10, 23, 1, 10]);
  assert.equal(names(page)[0], 'Página José 01');
  page = await get('/customers?page=3&q=pagina');
  assert.deepEqual(names(page), ['Página José 21', 'Página José 22', 'Página José 23']);
  page = await get('/customers?page=9&q=pagina'); // past the end: last page
  assert.deepEqual([page.page, page.items.length], [3, 3]);
  assert.deepEqual(names(await get('/customers?page=1&q=16977771234')), ['Página José 23']);
  assert.deepEqual(await get('/customers?page=1&q=100%25'), { items: [], total: 0, page: 1, page_size: 10 });

  page = await get('/products?page=2&q=peca');
  assert.deepEqual([page.items.length, page.total], [10, 23]);
  assert.equal(names(page)[0], 'Página Peça 11');

  const { items: [customer] } = await get('/customers?page=1&q=pagina');
  const { items: [product] } = await get('/products?page=1&q=pagina');
  const sales = [];
  for (let i = 0; i < 12; i++) {
    sales.push((await request('POST', '/sales', {
      customer_id: customer.id, date: '2032-01-01', payment_method: 'PIX', items: [{ product_id: product.id, quantity: 1 }],
    })).data);
  }
  page = await get('/sales?page=2&q=jose');
  assert.deepEqual([page.items.length, page.total], [2, 12]);
  assert.deepEqual(page.items.map((s: { id: string }) => s.id), [sales[1].id, sales[0].id]);
  assert.equal(page.items[0].item_count, 1);
  assert.equal('seq' in page.items[0], false);
  page = await get(`/sales?page=1&q=${sales[5].receipt_number}`);
  assert.deepEqual(page.items.map((s: { id: string }) => s.id), [sales[5].id]);
  assert.equal((await get('/sales?page=1&page_size=5')).items.length, 5);

  for (const bad of ['page=0', 'page=x', 'page=1&page_size=101']) {
    assert.equal((await request('GET', `/sales?${bad}`)).res.status, 400);
  }
});
