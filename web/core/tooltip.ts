/**
 * Hover/focus tooltip for any element with data-tooltip="text".
 * One fixed-position bubble for the whole app, so it is never clipped by a scrolling table or card.
 * The element keeps its own aria-label for screen readers; the bubble is visual only.
 */
export function initTooltips(): void {
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  tip.setAttribute('aria-hidden', 'true');
  tip.hidden = true;
  document.body.append(tip);

  let target: HTMLElement | null = null;
  const GAP = 8;

  function show(el: HTMLElement): void {
    target = el;
    tip.textContent = el.dataset.tooltip ?? '';
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.min(Math.max(GAP, r.left + r.width / 2 - w / 2), window.innerWidth - w - GAP);
    const above = r.top - h - GAP;
    tip.classList.toggle('below', above < GAP);
    tip.style.left = `${left}px`;
    tip.style.top = `${above < GAP ? r.bottom + GAP : above}px`;
  }

  function hide(): void {
    target = null;
    tip.hidden = true;
  }

  document.addEventListener('pointerover', (e) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tooltip]');
    if (el) show(el);
    else if (target) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tooltip]');
    if (el) show(el);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  window.addEventListener('scroll', hide, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}
