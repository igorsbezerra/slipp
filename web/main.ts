// Entry point: builds the pages, wires the router and loads the initial data.

import { createRouter, type Page } from './core/router.ts';
import { showToast } from './core/toast.ts';
import { initTooltips } from './core/tooltip.ts';
import { actions } from './state/appStore.ts';
import { AppHeader } from './components/AppHeader.ts';
import { HomePage } from './pages/HomePage.ts';
import { SalesPage } from './pages/SalesPage.ts';
import { SaleDetailPage } from './pages/SaleDetailPage.ts';
import { NewSalePage } from './pages/NewSalePage.ts';
import { CustomersPage } from './pages/CustomersPage.ts';
import { ProductsPage } from './pages/ProductsPage.ts';
import { CompanyPage } from './pages/CompanyPage.ts';
import { AnalyticsPage } from './pages/AnalyticsPage.ts';

// The router needs the pages and some pages need the router: the record is filled right after.
const pages: Record<string, Page> = {};
const router = createRouter({ pages, defaultRoute: 'home' });
const salesPage = new SalesPage();
const newSalePage = new NewSalePage({ router });

Object.assign(pages, {
  home: new HomePage().render(),
  sales: salesPage,
  'new-sale': newSalePage,
  'edit-sale': new NewSalePage({ router, editing: true }),
  sale: new SaleDetailPage({ router }),
  customers: new CustomersPage({
    onNewSale(customer) {
      router.navigate('new-sale');
      newSalePage.selectCustomer(customer.id);
    },
    onShowSales(customer) {
      salesPage.search(customer.name);
      router.navigate('sales');
    },
  }),
  analytics: new AnalyticsPage(),
  products: new ProductsPage(),
  company: new CompanyPage(),
});

initTooltips();
const header = new AppHeader({ router }).render();
const main = document.querySelector('#app');
if (!main) throw new Error('index.html precisa de um elemento #app.');
document.body.prepend(header.el);
for (const page of Object.values(pages)) {
  page.el.hidden = true; // the router reveals the active page once data is loaded
  main.append(page.el);
}

try {
  await actions.loadAll();
} catch (err) {
  showToast(`Falha ao carregar dados: ${err instanceof Error ? err.message : String(err)}`, 'error');
}
document.querySelector('#boot')?.remove();
router.start();
