/** Shows or hides the spinner on a button; a busy button can't be clicked. */
export function setLoading(button: HTMLButtonElement, loading: boolean): void {
  button.disabled = loading;
  button.setAttribute('aria-busy', String(loading));
}

/** Runs task with the button loading. Ignored while the button is already busy. The task handles its own errors. */
export async function withLoading(button: HTMLButtonElement, task: () => Promise<void>): Promise<void> {
  if (button.getAttribute('aria-busy') === 'true') return;
  setLoading(button, true);
  try {
    await task();
  } finally {
    setLoading(button, false);
  }
}
