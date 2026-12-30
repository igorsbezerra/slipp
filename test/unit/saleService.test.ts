// Exercises the application core with in-memory fakes in place of the SQLite and PDF adapters.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSaleService, type SaleServiceDeps } from '../../src/application/saleService.ts';
import type { SaleRepository, ReceiptRenderer } from '../../src/application/ports.ts';
import type { Product } from '../../src/domain/product.ts';
import type { Customer } from '../../src/domain/customer.ts';
import type { Sale } from '../../src/domain/sale.ts';
import { NotFoundError, ValidationError } from '../../src/domain/errors.ts';
import { uuidv7, isUuid } from '../../src/shared/uuid.ts';

const UNKNOWN_ID = '00000000-0000-7000-8000-000000000000';

function setup() {
  const product = (p: Pick<Product, 'id' | 'name' | 'price_cents' | 'active'>): Product =>
    ({ description: '', created_at: '', ...p });
  const customer = (c: Omit<Customer, 'created_at'>): Customer => ({ created_at: '', ...c });
  const products = new Map<number, Product>([
    [1, product({ id: 1, name: 'Caneca', price_cents: 2500, active: 1 })],
    [2, product({ id: 2, name: 'Antigo', price_cents: 900, active: 0 })],
  ]);
  const customers = new Map<number, Customer>([
    [1, customer({ id: 1, name: 'Ana Souza', document: '123.456.789-00', phone: '', email: 'ana@exemplo.com', address: '', active: 1 })],
    [2, customer({ id: 2, name: 'Ex-cliente', document: '', phone: '', email: '', address: '', active: 0 })],
  ]);
  const sales = new Map<string, Sale>();
  let nextSeq = 1;

  const saleRepository: SaleRepository = {
    findAll: async () => [...sales.values()].map(({ items, ...s }) => ({ ...s, item_count: items.length })),
    findPage: async () => { throw new Error('not used'); },
    findById: async (id) => sales.get(id),
    create: async (sale) => {
      const saved: Sale = { ...sale, seq: nextSeq++, created_at: '', updated_at: null, paid_at: null };
      sales.set(saved.id, saved);
      return saved;
    },
    update: async (id, sale) => {
      const current = sales.get(id);
      if (!current) return undefined;
      const saved: Sale = { ...current, ...sale, id, updated_at: 'now' };
      sales.set(id, saved);
      return saved;
    },
    setPaid: async (id, paid) => {
      const current = sales.get(id);
      if (!current) return undefined;
      const saved: Sale = { ...current, paid_at: paid ? (current.paid_at ?? 'now') : null };
      sales.set(id, saved);
      return saved;
    },
    delete: async (id) => sales.delete(id),
  };
  const productRepository: SaleServiceDeps['productRepository'] = {
    findByIds: async (ids) => ids.flatMap((id) => products.get(id) ?? []),
  };
  const customerRepository: SaleServiceDeps['customerRepository'] = {
    findById: async (id) => customers.get(id),
  };
  const companyRepository: SaleServiceDeps['companyRepository'] = {
    get: async () => ({ name: 'Loja', document: '', address: '', city: '', phone: '', email: '' }),
  };
  const rendered: Parameters<ReceiptRenderer['render']>[0][] = [];
  const receiptRenderer: ReceiptRenderer = {
    render: async (data) => { rendered.push(data); return Buffer.from('%PDF-fake'); },
  };

  const service = createSaleService({
    saleRepository, productRepository, customerRepository, companyRepository, receiptRenderer,
  });
  return { service, rendered, products, customers };
}

const input = (overrides: Record<string, unknown> = {}) => ({
  customer_id: 1, date: '2026-12-06', payment_method: 'PIX',
  items: [{ product_id: 1, quantity: 3 }], ...overrides,
});

test('registers a sale with totals computed by the domain', async () => {
  const { service } = setup();
  const sale = await service.registerSale(input({ discount_cents: 500 }));
  assert.ok(isUuid(sale.id), sale.id);
  assert.ok(!('seq' in sale), 'internal sequence is not exposed');
  assert.equal(sale.subtotal_cents, 7500);
  assert.equal(sale.total_cents, 7000);
  assert.deepEqual(sale.items[0], {
    product_id: 1, description: 'Caneca', quantity: 3, unit_price_cents: 2500, subtotal_cents: 7500,
  });
});

test('copies the customer data into the sale', async () => {
  const { service } = setup();
  const sale = await service.registerSale(input({ customer_name: 'ignored' }));
  assert.equal(sale.customer_id, 1);
  assert.equal(sale.customer_name, 'Ana Souza');
  assert.equal(sale.customer_document, '123.456.789-00');
  assert.equal(sale.customer_email, 'ana@exemplo.com');
});

test('rejects missing, unknown and inactive customers', async () => {
  const { service } = setup();
  await assert.rejects(service.registerSale(input({ customer_id: undefined })), /Selecione o cliente/);
  await assert.rejects(service.registerSale(input({ customer_id: 99 })), ValidationError);
  await assert.rejects(service.registerSale(input({ customer_id: 2 })), ValidationError);
});

test('receipt numbers start at 487259 and step by 13', async () => {
  const { service } = setup();
  const numbers = [];
  for (let i = 0; i < 3; i++) numbers.push((await service.registerSale(input())).receipt_number);
  assert.deepEqual(numbers, ['487259', '487272', '487285']);
  const second = (await service.listSales())[1];
  assert.equal((await service.getSale(second.id)).receipt_number, '487272');
  assert.deepEqual((await service.listSales()).map((s) => s.receipt_number), numbers);
});

test('registers a free-text item (service) without a product', async () => {
  const { service } = setup();
  const sale = await service.registerSale(input({
    items: [{ description: '  Instalação  ', quantity: 2, unit_price_cents: 10000 }],
  }));
  assert.deepEqual(sale.items[0], {
    product_id: null, description: 'Instalação', quantity: 2, unit_price_cents: 10000, subtotal_cents: 20000,
  });
  await assert.rejects(service.registerSale(input({ items: [{ quantity: 1, unit_price_cents: 100 }] })), ValidationError);
  await assert.rejects(service.registerSale(input({ items: [{ description: 'X', quantity: 1 }] })), ValidationError);
});

test('rejects inactive products', async () => {
  const { service } = setup();
  await assert.rejects(service.registerSale(input({ items: [{ product_id: 2, quantity: 1 }] })), ValidationError);
});

test('generates a receipt through the renderer port', async () => {
  const { service, rendered } = setup();
  const sale = await service.registerSale(input());
  const { fileName, pdf } = await service.generateReceipt(sale.id);
  assert.equal(fileName, 'recibo-487259-ana-souza.pdf');
  assert.equal(pdf.toString(), '%PDF-fake');
  assert.equal(rendered[0].company.name, 'Loja');
});

test('updates a sale, keeping its id and receipt number and recomputing totals', async () => {
  const { service } = setup();
  const sale = await service.registerSale(input());
  const updated = await service.updateSale(sale.id, input({
    payment_method: 'Dinheiro', discount_cents: 100, items: [{ product_id: 1, quantity: 1, unit_price_cents: 2000 }],
  }));
  assert.equal(updated.id, sale.id);
  assert.equal(updated.receipt_number, '487259');
  assert.equal(updated.payment_method, 'Dinheiro');
  assert.equal(updated.subtotal_cents, 2000);
  assert.equal(updated.total_cents, 1900);
  assert.equal((await service.getSale(sale.id)).total_cents, 1900);
});

test('update keeps the sale\'s own customer and products valid after they are deleted', async () => {
  const { service, products, customers } = setup();
  const sale = await service.registerSale(input());
  products.get(1)!.active = 0;
  customers.get(1)!.active = 0;
  const updated = await service.updateSale(sale.id, input({ items: [{ product_id: 1, quantity: 2 }] }));
  assert.equal(updated.customer_name, 'Ana Souza');
  assert.equal(updated.items[0].description, 'Caneca');
  // but other inactive records are still rejected
  await assert.rejects(service.updateSale(sale.id, input({ customer_id: 2 })), ValidationError);
  await assert.rejects(service.updateSale(sale.id, input({ items: [{ product_id: 2, quantity: 1 }] })), ValidationError);
});

test('missing sales raise NotFoundError', async () => {
  const { service } = setup();
  await assert.rejects(service.getSale(UNKNOWN_ID), NotFoundError);
  await assert.rejects(service.updateSale(UNKNOWN_ID, input()), NotFoundError);
  await assert.rejects(service.deleteSale(UNKNOWN_ID), NotFoundError);
  await assert.rejects(service.generateReceipt(UNKNOWN_ID), NotFoundError);
});

test('uuidv7: version 7, time-ordered, unique', async () => {
  const a = uuidv7(1_700_000_000_000);
  const b = uuidv7(1_700_000_000_001);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(a < b);
  assert.equal(a.slice(0, 13).replace('-', ''), (1_700_000_000_000).toString(16).padStart(12, '0'));
  assert.equal(new Set(Array.from({ length: 1000 }, () => uuidv7())).size, 1000);
});
