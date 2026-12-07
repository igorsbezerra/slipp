/** What the router needs from a page. */
export interface Page {
  readonly el: HTMLElement;
  onShow?(param?: string): void;
}

export interface Router {
  navigate(path: string): void;
  start(): void;
  readonly current: string | null;
  /** Returns a function that removes the listener. */
  subscribe(fn: (route: string) => void): () => void;
}

/**
 * Hash-based router. Pages are created once and shown/hidden, so a half-filled
 * form survives navigation. Any element with data-go="route" navigates on click.
 * A route may carry one parameter ("sale/12"), passed to the page's onShow(param).
 */
export function createRouter({ pages, defaultRoute }: { pages: Record<string, Page>; defaultRoute: string }): Router {
  const listeners = new Set<(route: string) => void>();
  let current: string | null = null;

  function navigate(path: string): void {
    let [route, param]: (string | undefined)[] = String(path).split('/');
    if (!route || !pages[route]) [route, param] = [defaultRoute, undefined];
    for (const [name, page] of Object.entries(pages)) page.el.hidden = name !== route;
    current = route;
    const hash = param ? `${route}/${param}` : route;
    history.replaceState(null, '', route === defaultRoute ? location.pathname : `#${hash}`);
    window.scrollTo(0, 0);
    pages[route]!.onShow?.(param);
    listeners.forEach((fn) => fn(route));
  }

  document.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest<HTMLElement>('[data-go]');
    if (link?.dataset.go) navigate(link.dataset.go);
  });

  return {
    navigate,
    start: () => navigate(location.hash.slice(1) || defaultRoute),
    get current() { return current; },
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
}
