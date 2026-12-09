import { Component } from '../../core/Component.ts';
import { html } from '../../core/html.ts';
import { formatBRL } from '../../core/format.ts';
import { setLoading } from '../../core/loading.ts';

/** Total box with the submit button. Call update() to refresh values. */
export class SaleSummary extends Component<{ submitLabel?: string }> {
  static override className = 'summary sale-total';

  /** In cents. */
  values = { total: 0 };

  update({ total }: { total: number }): void {
    this.values = { total };
    this.render();
  }

  private busy = false;

  /** Shows the submit button loading while the sale is being saved. */
  setBusy(busy: boolean): void {
    this.busy = busy;
    setLoading(this.$<HTMLButtonElement>('button'), busy);
  }

  /** The store reload after saving re-renders this box: keep the button loading. */
  override afterRender(): void {
    if (this.busy) this.setBusy(true);
  }

  override template() {
    return html`
      <div class="total"><span>Total</span><span>${formatBRL(this.values.total)}</span></div>
      <button type="submit" class="btn primary block">${this.props.submitLabel ?? 'Salvar venda'}</button>`;
  }
}
