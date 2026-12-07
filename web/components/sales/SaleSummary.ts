import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL } from '../../core/format.ts';

/** Total box with the submit button. Call update() to refresh values. */
export class SaleSummary extends Component<{ submitLabel?: string }> {
  static override className = 'card summary';

  /** In cents. */
  values = { total: 0 };

  update({ total }: { total: number }): void {
    this.values = { total };
    this.render();
  }

  /** Disables the submit button while the sale is being saved. */
  setBusy(busy: boolean): void {
    this.$$<HTMLButtonElement>('button').forEach((b) => { b.disabled = busy; });
  }

  override template() {
    return html`
      <div class="total"><span>Total</span><span>${formatBRL(this.values.total)}</span></div>
      <button type="submit" class="btn primary block">${this.props.submitLabel ?? 'Salvar venda'}</button>`;
  }
}
