let container: HTMLDivElement | undefined;

export type ToastKind = 'ok' | 'error';

/** Shows a short notification. */
export function showToast(message: string, kind: ToastKind = 'ok'): void {
  if (!container) {
    container = document.createElement('div');
    container.className = 'toasts';
    container.setAttribute('aria-live', 'polite');
    document.body.append(container);
  }
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  container.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3500);
}

export const showError = (err: unknown): void =>
  showToast(err instanceof Error ? err.message : String(err), 'error');
