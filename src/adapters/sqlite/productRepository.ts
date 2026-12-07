import { all, one, run, type Database } from './database.ts';
import type { Product } from '../../domain/product.ts';
import type { ProductRepository } from '../../application/ports.ts';

/** libSQL implementation of the ProductRepository port. */
export function createSqliteProductRepository(db: Database): ProductRepository {
  const byId = (id: number) => one<Product>(db, 'SELECT * FROM products WHERE id = ?', [id]);
  /** Reads a row just written; it exists, since this connection wrote it. */
  const written = async (id: number): Promise<Product> => (await byId(id))!;

  return {
    findAll: ({ includeInactive = false } = {}) => all<Product>(db, includeInactive
      ? 'SELECT * FROM products ORDER BY name COLLATE NOCASE'
      : 'SELECT * FROM products WHERE active = 1 ORDER BY name COLLATE NOCASE'),
    findById: byId,
    findActiveById: (id) => one<Product>(db, 'SELECT * FROM products WHERE id = ? AND active = 1', [id]),
    async findByIds(ids) {
      if (!ids.length) return [];
      return all<Product>(db, `SELECT * FROM products WHERE id IN (${ids.map(() => '?').join(', ')})`, ids);
    },
    async create(p) {
      const rs = await db.execute({
        sql: 'INSERT INTO products (name, description, price_cents) VALUES (?, ?, ?)',
        args: [p.name, p.description, p.price_cents],
      });
      return written(Number(rs.lastInsertRowid));
    },
    async update(id, p) {
      await run(db, 'UPDATE products SET name = ?, description = ?, price_cents = ? WHERE id = ?',
        [p.name, p.description, p.price_cents, id]);
      return written(id);
    },
    deactivate: async (id) => (await run(db, 'UPDATE products SET active = 0 WHERE id = ? AND active = 1', [id])) > 0,
  };
}
