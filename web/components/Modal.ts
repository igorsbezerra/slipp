import { html, unwrap, type SafeHtml } from '../core/html.ts';

export interface ModalOptions {
  title: string;
  subtitle?: string;
  body: SafeHtml;
  wide?: boolean;
}

/**
 * Opens a modal window on top of the page (native <dialog>: Esc closes it, focus stays inside
 * and returns to the opener on close). Clicking the backdrop also closes it.
 */
export function openModal({ title, subtitle, body, wide = false }: ModalOptions): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = `modal${wide ? ' wide' : ''}`;
  dialog.setAttribute('aria-labelledby', 'modal-title');
  dialog.innerHTML = unwrap(html`
    <header class="modal-header">
      <div>
        <h2 id="modal-title">${title}</h2>
        ${subtitle ? html`<p class="hint">${subtitle}</p>` : ''}
      </div>
      <button type="button" class="btn text small" data-close aria-label="Fechar">✕</button>
    </header>
    <div class="modal-body">${body}</div>`);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || (e.target as Element | null)?.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    document.body.classList.remove('modal-open');
  });

  document.body.append(dialog);
  document.body.classList.add('modal-open');
  dialog.showModal();
  return dialog;
}
