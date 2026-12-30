import { createSale, PAYMENT_METHODS, MAX_ITEMS, type Sale, type SaleListing, type SaleLookups } from '../domain/sale.ts';
import { receiptFileName, withReceiptNumber, type WithReceiptNumber } from '../domain/receipt.ts';
import { field } from '../domain/validation.ts';
import { findPage, type Page, type PageInput } from './pagination.ts';
import type {
  SaleRepository, ProductRepository, CustomerRepository, CompanyRepository, ReceiptRenderer,
} from './ports.ts';
import { ConflictError, NotFoundError } from '../domain/errors.ts';
import { uuidv7 } from '../shared/uuid.ts';

const notFound = () => new NotFoundError('Venda não encontrada.');
const assertOpen = (sale: Sale) => {
  if (sale.paid_at) throw new ConflictError('Venda paga está encerrada. Reabra a venda para alterá-la.');
};

/** Only the repository methods these use cases call (so test doubles stay small). */
export interface SaleServiceDeps {
  saleRepository: SaleRepository;
  productRepository: Pick<ProductRepository, 'findByIds'>;
  customerRepository: Pick<CustomerRepository, 'findById'>;
  companyRepository: Pick<CompanyRepository, 'get'>;
  receiptRenderer: ReceiptRenderer;
  /** Creates the public sale id (UUID v7 by default). */
  generateId?: () => string;
}

/** Use cases for sales and their receipts. */
export function createSaleService({
  saleRepository, productRepository, customerRepository, companyRepository, receiptRenderer, generateId = uuidv7,
}: SaleServiceDeps) {
  async function getSale(id: string): Promise<WithReceiptNumber<Sale>> {
    const sale = await saleRepository.findById(id);
    if (!sale) throw notFound();
    return withReceiptNumber(sale);
  }

  /**
   * Loads, in advance, the customer and products a sale input refers to, so the (synchronous, pure) domain
   * can look them up. Ids that aren't positive integers are skipped: the domain rejects them itself.
   * keep: the edited sale's own customer and products, which stay valid even if they were deleted (hidden) since.
   */
  async function loadLookups(
    input: unknown,
    keep: { customerId?: number; productIds?: Set<number | null> } = {},
  ): Promise<SaleLookups> {
    const validId = (v: unknown): number | null => {
      const n = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN;
      return Number.isSafeInteger(n) && n > 0 ? n : null;
    };
    const customerId = validId(field(input, 'customer_id'));
    const rawItems = field(input, 'items');
    const items: unknown[] = Array.isArray(rawItems) ? rawItems.slice(0, MAX_ITEMS) : [];
    const productIds = [...new Set(items.map((i) => validId(field(i, 'product_id'))))]
      .filter((id): id is number => id !== null);

    const [customer, products] = await Promise.all([
      customerId ? customerRepository.findById(customerId) : undefined,
      productRepository.findByIds(productIds),
    ]);
    const usableCustomer = customer && (customer.active || customer.id === keep.customerId) ? customer : undefined;
    const usableProducts = new Map(products
      .filter((p) => p.active || keep.productIds?.has(p.id))
      .map((p) => [p.id, p]));
    return {
      findActiveCustomer: (id) => (usableCustomer?.id === id ? usableCustomer : undefined),
      findActiveProduct: (id) => usableProducts.get(id),
    };
  }

  return {
    listPaymentMethods: () => [...PAYMENT_METHODS],

    listSales: async (): Promise<WithReceiptNumber<SaleListing>[]> =>
      (await saleRepository.findAll()).map((s) => withReceiptNumber(s)),

    /** One page of sales, newest first, optionally filtered by customer name or receipt number. */
    async listSalesPage(input: PageInput): Promise<Page<WithReceiptNumber<SaleListing>>> {
      const page = await findPage(input, saleRepository.findPage);
      return { ...page, items: page.items.map((s) => withReceiptNumber(s)) };
    },

    getSale,

    async registerSale(input: unknown): Promise<WithReceiptNumber<Sale>> {
      const sale = createSale(input, await loadLookups(input));
      return withReceiptNumber(await saleRepository.create({ ...sale, id: generateId() }));
    },

    /**
     * Rewrites a sale (and therefore its receipt), keeping its id and receipt number.
     * Totals are recomputed and the customer data is copied again from the customer record.
     * The sale's current customer and products stay valid even if they were deleted (hidden) since.
     */
    async updateSale(id: string, input: unknown): Promise<WithReceiptNumber<Sale>> {
      const current = await saleRepository.findById(id);
      if (!current) throw notFound();
      assertOpen(current);
      const lookups = await loadLookups(input, {
        customerId: current.customer_id,
        productIds: new Set(current.items.map((i) => i.product_id)),
      });
      const updated = await saleRepository.update(id, createSale(input, lookups));
      if (!updated) throw notFound();
      return withReceiptNumber(updated);
    },

    /** Marks the sale as paid, which closes it, or reopens it. */
    async setSalePaid(id: string, paid: boolean): Promise<WithReceiptNumber<Sale>> {
      const sale = await saleRepository.setPaid(id, paid);
      if (!sale) throw notFound();
      return withReceiptNumber(sale);
    },

    async deleteSale(id: string): Promise<void> {
      const current = await saleRepository.findById(id);
      if (!current) throw notFound();
      assertOpen(current);
      if (!(await saleRepository.delete(id))) throw notFound();
    },

    async generateReceipt(id: string): Promise<{ fileName: string; pdf: Buffer }> {
      const [sale, company] = await Promise.all([getSale(id), companyRepository.get()]);
      const pdf = await receiptRenderer.render({ company, sale });
      return { fileName: receiptFileName(sale), pdf };
    },
  };
}

export type SaleService = ReturnType<typeof createSaleService>;
