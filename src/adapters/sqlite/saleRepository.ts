import { all, one, pageOf, type Database } from './database.ts';
import type { InStatement } from '@libsql/client';
import { textPattern } from './search.ts';
import { FIRST_RECEIPT_NUMBER, RECEIPT_NUMBER_STEP } from '../../domain/receipt.ts';
import type { NewSale, Sale, SaleItem, SaleListing } from '../../domain/sale.ts';
import type { SaleRepository } from '../../application/ports.ts';

// Rows expose the public UUID as `id`; the integer primary key stays internal as `seq`
// (it only feeds the receipt number).
const COLUMNS = `s.uuid AS id, s.id AS seq, s.customer_id, s.customer_name, s.customer_document, s.customer_phone,
  s.customer_email, s.customer_address, s.date, s.payment_method, s.notes, s.subtotal_cents, s.discount_cents,
  s.total_cents, s.created_at, s.updated_at, s.paid_at`;

// The receipt number isn't stored: this is receiptNumber() (domain/receipt.ts) in SQL.
const MATCHES = `(
  s.customer_name GLOB :text
  OR CAST(${FIRST_RECEIPT_NUMBER} + (s.id - 1) * ${RECEIPT_NUMBER_STEP} AS TEXT) GLOB :text
)`;
const list = (where = '') => `
  SELECT ${COLUMNS}, COUNT(i.id) AS item_count
  FROM sales s LEFT JOIN sale_items i ON i.sale_id = s.id
  ${where}
  GROUP BY s.id
  ORDER BY s.date DESC, s.id DESC
`;
const ITEMS = `
  SELECT product_id, description, quantity, unit_price_cents, subtotal_cents
  FROM sale_items WHERE sale_id = ? ORDER BY id
`;
const INSERT = `
  INSERT INTO sales (customer_id, customer_name, customer_document, customer_phone, customer_email, customer_address, date,
    payment_method, notes, subtotal_cents, discount_cents, total_cents, uuid)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;
const UPDATE = `
  UPDATE sales SET customer_id = ?, customer_name = ?, customer_document = ?, customer_phone = ?, customer_email = ?,
    customer_address = ?, date = ?, payment_method = ?, notes = ?, subtotal_cents = ?, discount_cents = ?, total_cents = ?,
    updated_at = datetime('now')
  WHERE uuid = ?
`;
// Items find their sale by UUID, so a sale and its items are written in one batch (one transaction)
// without a round trip for the new id. Nothing is inserted if the sale doesn't exist.
const INSERT_ITEM = `
  INSERT INTO sale_items (sale_id, product_id, description, quantity, unit_price_cents, subtotal_cents)
  SELECT id, ?, ?, ?, ?, ? FROM sales WHERE uuid = ?
`;
const DELETE_ITEMS = 'DELETE FROM sale_items WHERE sale_id = (SELECT id FROM sales WHERE uuid = ?)';

/** libSQL implementation of the SaleRepository port. */
export function createSqliteSaleRepository(db: Database): SaleRepository {
  const headerValues = (s: NewSale) => [
    s.customer_id, s.customer_name, s.customer_document, s.customer_phone, s.customer_email, s.customer_address, s.date,
    s.payment_method, s.notes, s.subtotal_cents, s.discount_cents, s.total_cents,
  ];
  const itemStatements = (uuid: string, items: SaleItem[]): InStatement[] => items.map((i) => ({
    sql: INSERT_ITEM,
    args: [i.product_id, i.description, i.quantity, i.unit_price_cents, i.subtotal_cents, uuid],
  }));

  async function findById(id: string): Promise<Sale | undefined> {
    const row = await one<Omit<Sale, 'items'>>(db, `SELECT ${COLUMNS} FROM sales s WHERE s.uuid = ?`, [id]);
    if (!row) return undefined;
    return { ...row, items: await all<SaleItem>(db, ITEMS, [row.seq]) };
  }
  /** Reads a sale just written; it exists, since this connection wrote it. */
  const written = async (id: string): Promise<Sale> => (await findById(id))!;

  return {
    findAll: () => all<SaleListing>(db, list()),

    findPage: ({ search, limit, offset }) => pageOf<SaleListing>(db, {
      rows: `${list(`WHERE ${MATCHES}`)} LIMIT :limit OFFSET :offset`,
      count: `SELECT COUNT(*) AS total FROM sales s WHERE ${MATCHES}`,
      args: { text: textPattern(search) },
      limit,
      offset,
    }),

    findById,

    async create(s) {
      await db.batch([{ sql: INSERT, args: [...headerValues(s), s.id] }, ...itemStatements(s.id, s.items)], 'write');
      return written(s.id);
    },

    async update(id, s) {
      const [updated] = await db.batch([
        { sql: UPDATE, args: [...headerValues(s), id] },
        { sql: DELETE_ITEMS, args: [id] },
        ...itemStatements(id, s.items),
      ], 'write');
      return updated.rowsAffected > 0 ? findById(id) : undefined;
    },

    async setPaid(id, paid) {
      await db.execute({
        sql: `UPDATE sales SET paid_at = CASE WHEN ? THEN COALESCE(paid_at, datetime('now')) END WHERE uuid = ?`,
        args: [paid ? 1 : 0, id],
      });
      return findById(id);
    },

    async delete(id) {
      const [, deleted] = await db.batch([
        { sql: DELETE_ITEMS, args: [id] },
        { sql: 'DELETE FROM sales WHERE uuid = ?', args: [id] },
      ], 'write');
      return deleted.rowsAffected > 0;
    },
  };
}
