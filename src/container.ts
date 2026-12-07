// Composition root: the only place that knows which adapter implements each port.

import { openDatabase } from './adapters/sqlite/database.ts';
import { createSqliteCompanyRepository } from './adapters/sqlite/companyRepository.ts';
import { createSqliteProductRepository } from './adapters/sqlite/productRepository.ts';
import { createSqliteCustomerRepository } from './adapters/sqlite/customerRepository.ts';
import { createSqliteSaleRepository } from './adapters/sqlite/saleRepository.ts';
import { createSqliteAnalyticsRepository } from './adapters/sqlite/analyticsRepository.ts';
import { createPdfReceiptRenderer } from './adapters/pdf/pdfReceiptRenderer.ts';
import { createCompanyService, type CompanyService } from './application/companyService.ts';
import { createProductService, type ProductService } from './application/productService.ts';
import { createCustomerService, type CustomerService } from './application/customerService.ts';
import { createSaleService, type SaleService } from './application/saleService.ts';
import { createAnalyticsService, type AnalyticsService } from './application/analyticsService.ts';

import type { DatabaseConfig, Database } from './adapters/sqlite/database.ts';

export interface Services {
  companyService: CompanyService;
  productService: ProductService;
  customerService: CustomerService;
  saleService: SaleService;
  analyticsService: AnalyticsService;
}

/** Opens the database and wires every service. */
export async function createContainer({ database }: { database: DatabaseConfig }): Promise<{ db: Database; services: Services }> {
  const db = await openDatabase(database);

  const companyRepository = createSqliteCompanyRepository(db);
  const productRepository = createSqliteProductRepository(db);
  const customerRepository = createSqliteCustomerRepository(db);
  const saleRepository = createSqliteSaleRepository(db);
  const analyticsRepository = createSqliteAnalyticsRepository(db);
  const receiptRenderer = createPdfReceiptRenderer();

  return {
    db,
    services: {
      companyService: createCompanyService({ companyRepository }),
      productService: createProductService({ productRepository }),
      customerService: createCustomerService({ customerRepository }),
      saleService: createSaleService({
        saleRepository, productRepository, customerRepository, companyRepository, receiptRenderer,
      }),
      analyticsService: createAnalyticsService({ analyticsRepository }),
    },
  };
}
