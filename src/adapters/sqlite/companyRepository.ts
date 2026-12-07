import { one, run, type Database } from './database.ts';
import type { Company } from '../../domain/company.ts';
import type { CompanyRepository } from '../../application/ports.ts';

const SELECT = 'SELECT name, document, address, city, phone, email FROM company WHERE id = 1';

/** libSQL implementation of the CompanyRepository port. */
export function createSqliteCompanyRepository(db: Database): CompanyRepository {
  // The row always exists: openDatabase seeds it.
  const get = async (): Promise<Company> => (await one<Company>(db, SELECT))!;

  return {
    get,
    async save(c) {
      await run(db, 'UPDATE company SET name = ?, document = ?, address = ?, city = ?, phone = ?, email = ? WHERE id = 1',
        [c.name, c.document, c.address, c.city, c.phone, c.email]);
      return get();
    },
  };
}
