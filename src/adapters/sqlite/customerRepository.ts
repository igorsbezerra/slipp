import { all, one, pageOf, run, type Database } from './database.ts';
import { digitsPattern, digitsSql, textPattern } from './search.ts';
import type { Customer, CustomerSummary } from '../../domain/customer.ts';
import type { CustomerRepository } from '../../application/ports.ts';

const MATCHES = `
  c.active = 1 AND (
    c.name GLOB :text OR c.email GLOB :text
    OR ${digitsSql('c.document')} GLOB :digits OR ${digitsSql('c.phone')} GLOB :digits
  )
`;
const ACTIVE_WITH_TOTALS = `
  SELECT c.*, COUNT(s.id) AS sale_count, COALESCE(SUM(s.total_cents), 0) AS total_cents
  FROM customers c LEFT JOIN sales s ON s.customer_id = c.id
  WHERE ${MATCHES}
  GROUP BY c.id
  ORDER BY c.name COLLATE NOCASE, c.id
`;
const COUNT = `SELECT COUNT(*) AS total FROM customers c WHERE ${MATCHES}`;
const searchArgs = (search: string) => ({ text: textPattern(search), digits: digitsPattern(search) });

/** libSQL implementation of the CustomerRepository port. */
export function createSqliteCustomerRepository(db: Database): CustomerRepository {
  const byId = (id: number) => one<Customer>(db, 'SELECT * FROM customers WHERE id = ?', [id]);
  /** Reads a row just written; it exists, since this connection wrote it. */
  const written = async (id: number): Promise<Customer> => (await byId(id))!;

  return {
    findAll: ({ search = '' } = {}) => all<CustomerSummary>(db, ACTIVE_WITH_TOTALS, searchArgs(search)),
    findPage: ({ search, limit, offset }) => pageOf<CustomerSummary>(db, {
      rows: `${ACTIVE_WITH_TOTALS} LIMIT :limit OFFSET :offset`, count: COUNT, args: searchArgs(search), limit, offset,
    }),
    findById: byId,
    findActiveById: (id) => one<Customer>(db, 'SELECT * FROM customers WHERE id = ? AND active = 1', [id]),
    async create(c) {
      const rs = await db.execute({
        sql: 'INSERT INTO customers (name, document, phone, email, address) VALUES (?, ?, ?, ?, ?)',
        args: [c.name, c.document, c.phone, c.email, c.address],
      });
      return written(Number(rs.lastInsertRowid));
    },
    async update(id, c) {
      await run(db, 'UPDATE customers SET name = ?, document = ?, phone = ?, email = ?, address = ? WHERE id = ?',
        [c.name, c.document, c.phone, c.email, c.address, id]);
      return written(id);
    },
    deactivate: async (id) => (await run(db, 'UPDATE customers SET active = 0 WHERE id = ? AND active = 1', [id])) > 0,
  };
}
