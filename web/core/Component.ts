import { unwrap, type HtmlValue } from './html.ts';
import type { Store } from './store.ts';

/** Anything with a root element: a Component, or a plain widget such as ColumnChart. */
export interface View {
  readonly el: HTMLElement;
}

/**
 * Minimal base class for UI components.
 *
 * - `template()` returns an html`` result rendered into `this.el`.
 * - Child components are declared in `this.children` and placed where the
 *   template has `<div data-slot="name"></div>`; they keep their own element
 *   (and state) across parent re-renders.
 * - `on()` uses event delegation, so listeners survive re-renders.
 * - `subscribe()` re-runs a callback whenever the store changes.
 */
export class Component<P extends object = object> implements View {
  static tagName = 'div';
  static className = '';

  props: P;
  children: Record<string, View> = {};
  readonly el: HTMLElement;

  constructor(props: P = {} as P) {
    this.props = props;
    const ctor = this.constructor as typeof Component;
    this.el = document.createElement(ctor.tagName);
    if (ctor.className) this.el.className = ctor.className;
  }

  template(): HtmlValue {
    return '';
  }

  render(): this {
    this.el.innerHTML = unwrap(this.template());
    for (const [slot, child] of Object.entries(this.children)) {
      this.el.querySelector(`[data-slot="${slot}"]`)?.replaceWith(child.el);
    }
    this.afterRender();
    return this;
  }

  /** Hook for work that needs the rendered DOM. */
  afterRender(): void {}

  /** An element of this component's own template; a missing one is a bug, so it throws. */
  $<T extends Element = HTMLElement>(selector: string): T {
    const found = this.el.querySelector<T>(selector);
    if (!found) throw new Error(`${this.constructor.name}: "${selector}" não encontrado.`);
    return found;
  }

  $$<T extends Element = HTMLElement>(selector: string): T[] {
    return [...this.el.querySelectorAll<T>(selector)];
  }

  /** Delegated listener: handler runs when the event happens on (or inside) an element matching selector. */
  on<K extends keyof HTMLElementEventMap, T extends HTMLElement = HTMLElement>(
    type: K,
    selector: string,
    handler: (event: HTMLElementEventMap[K], target: T) => void,
  ): void {
    this.el.addEventListener(type, (event) => {
      const target = (event.target as Element | null)?.closest<T>(selector);
      if (target && this.el.contains(target)) handler(event as HTMLElementEventMap[K], target);
    });
  }

  subscribe<S>(store: Store<S>, callback: (state: S) => void = () => this.render()): void {
    store.subscribe(callback);
  }
}
