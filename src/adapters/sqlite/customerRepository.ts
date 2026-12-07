import { all, one, run, type Database } from './database.ts';
import type { Customer, CustomerSummary } from '../../domain/customer.ts';
import type { CustomerRepository } from '../../application/ports.ts';

// Empty search matches everything; LIKE wildcards in the term are escaped.
const ACTIVE_WITH_TOTALS = `
  SELECT c.*, COUNT(s.id) AS sale_count, COALESCE(SUM(s.total_cents), 0) AS total_cents
  FROM customers c LEFT JOIN sales s ON s.customer_id = c.id
  WHERE c.active = 1 AND (
    :term = '' OR c.name LIKE :like ESCAPE '\\' OR c.document LIKE :like ESCAPE '\\'
    OR c.phone LIKE :like ESCAPE '\\' OR c.email LIKE :like ESCAPE '\\'
  )
  GROUP BY c.id
  ORDER BY c.name COLLATE NOCASE
`;
const likePattern = (term: string): string => `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** libSQL implementation of the CustomerRepository port. */
export function createSqliteCustomerRepository(db: Database): CustomerRepository {
  const byId = (id: number) => one<Customer>(db, 'SELECT * FROM customers WHERE id = ?', [id]);
  /** Reads a row just written; it exists, since this connection wrote it. */
  const written = async (id: number): Promise<Customer> => (await byId(id))!;

  return {
    findAll: ({ search = '' } = {}) => all<CustomerSummary>(db, ACTIVE_WITH_TOTALS, { term: search, like: likePattern(search) }),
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
