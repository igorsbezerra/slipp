import { html } from '../core/html.ts';
import { showError } from '../core/toast.ts';
import { withLoading } from '../core/loading.ts';
import type { Component } from '../core/Component.ts';
import type { Page } from '../types.ts';

/** Footer of a paginated table: "11–20 de 43" and previous/next buttons. Pair it with bindPagination(). */
export function Pagination({ items, total, page, page_size }: Page<unknown>) {
  const pages = Math.ceil(total / page_size);
  if (pages <= 1) return '';
  const first = (page - 1) * page_size + 1;
  const button = (direction: 'prev' | 'next', target: number, label: string) => html`
    <button type="button" class="btn secondary small" data-page="${target}" data-direction="${direction}"
      ${target < 1 || target > pages ? 'disabled' : ''}>${label}</button>`;
  return html`
    <nav class="pagination" aria-label="Paginação">
      <span role="status">${first}–${first + items.length - 1} de ${total}</span>
      <span class="pagination-buttons">
        ${button('prev', page - 1, 'Anterior')}
        <span>Página ${page} de ${pages}</span>
        ${button('next', page + 1, 'Próxima')}
      </span>
    </nav>`;
}

/** Loads the page of the clicked button, keeping keyboard focus on it after the table re-renders. */
export function bindPagination(table: Component, load: (page: number) => Promise<void>): void {
  table.on<'click', HTMLButtonElement>('click', '[data-page]', (e, btn) => void withLoading(btn, async () => {
    try {
      await load(Number(btn.dataset.page));
      table.el.querySelector<HTMLElement>(`[data-direction="${btn.dataset.direction}"]`)?.focus({ preventScroll: true });
    } catch (err) { showError(err); }
  }));
}
