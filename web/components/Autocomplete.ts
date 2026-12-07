import { html, unwrap } from '../core/html.ts';

export interface AutocompleteOption {
  value: string | number;
  label: string;
  /** Shown at the right of the option (e.g. a price or a document). */
  hint?: string;
  /** Extra text matched by the search but not shown. */
  search?: string;
}

export interface AutocompleteProps {
  getOptions: () => AutocompleteOption[];
  /** Called with '' when the selection is cleared. */
  onSelect?: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  name?: string;
}

/** Lowercase without accents, so "joao" finds "João". */
const normalize = (text: unknown): string => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const MAX_RESULTS = 50;
let uid = 0;

/** Text input that filters a list of options as the user types (combobox). */
export class Autocomplete {
  readonly props: AutocompleteProps;
  readonly el: HTMLDivElement;
  readonly input: HTMLInputElement;
  readonly list: HTMLUListElement;
  /** Value of the selected option ('' when none). */
  private selected = '';
  /** Options listed right now. */
  private matches: AutocompleteOption[] = [];
  /** Highlighted option index (-1 when none). */
  private active = -1;
  private readonly listId = `ac-list-${++uid}`;

  constructor(props: AutocompleteProps) {
    this.props = props;

    this.el = document.createElement('div');
    this.el.className = 'autocomplete';
    this.el.innerHTML = unwrap(html`
      <input type="text" role="combobox" autocomplete="off" aria-autocomplete="list" aria-expanded="false"
        aria-controls="${this.listId}" placeholder="${props.placeholder ?? 'Digite para buscar…'}"
        ${props.ariaLabel ? html`aria-label="${props.ariaLabel}"` : ''} ${props.name ? html`name="${props.name}"` : ''}>
      <ul class="autocomplete-list" role="listbox" id="${this.listId}" hidden></ul>`);
    this.input = this.el.querySelector('input')!;
    this.list = this.el.querySelector('ul')!;

    this.input.addEventListener('input', () => {
      if (this.selected) this.setSelected('');
      this.open();
    });
    this.input.addEventListener('focus', () => { this.input.select(); this.open(); });
    this.input.addEventListener('blur', () => this.commit());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    // mousedown keeps focus on the input, so blur does not close the list before the click lands
    this.list.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const li = (e.target as Element | null)?.closest<HTMLLIElement>('li[data-index]');
      if (li) this.choose(this.matches[Number(li.dataset.index)]);
    });
  }

  get value(): string {
    return this.selected;
  }

  /** Selects an option by value without firing onSelect ('' clears). */
  set value(value: string | number | null | undefined) {
    const option = this.find(value);
    this.selected = option ? String(option.value) : '';
    this.input.value = option ? option.label : '';
  }

  find(value: string | number | null | undefined): AutocompleteOption | undefined {
    if (value === '' || value == null) return undefined;
    return this.props.getOptions().find((o) => String(o.value) === String(value));
  }

  /** Re-reads the options; keeps the selection if it still exists. */
  refresh(): void {
    const option = this.find(this.selected);
    if (option) {
      if (document.activeElement !== this.input) this.input.value = option.label;
    } else if (this.selected) {
      this.setSelected('');
    }
    if (!this.list.hidden) this.open();
  }

  focus(): void {
    this.input.focus();
  }

  private setSelected(value: string): void {
    this.selected = value;
    this.props.onSelect?.(value);
  }

  open(): void {
    const terms = normalize(this.input.value).split(/\s+/).filter(Boolean);
    const all = this.props.getOptions();
    this.matches = (this.selected ? all : all.filter((o) => {
      const text = normalize(`${o.label} ${o.hint ?? ''} ${o.search ?? ''}`);
      return terms.every((t) => text.includes(t));
    })).slice(0, MAX_RESULTS);
    this.active = this.matches.findIndex((o) => String(o.value) === this.selected);
    if (this.active < 0 && this.matches.length && terms.length) this.active = 0;

    this.list.innerHTML = unwrap(this.matches.length
      ? html`${this.matches.map((o, i) => html`
        <li role="option" id="${this.listId}-${i}" data-index="${i}" aria-selected="${i === this.active}">
          <span>${o.label}</span>${o.hint ? html`<small>${o.hint}</small>` : ''}
        </li>`)}`
      : html`<li class="autocomplete-empty">Nenhum resultado</li>`);
    this.list.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
    this.highlight();
  }

  close(): void {
    this.list.hidden = true;
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
  }

  private highlight(): void {
    this.list.querySelectorAll('li[data-index]').forEach((li, i) => li.setAttribute('aria-selected', String(i === this.active)));
    if (this.active < 0) return this.input.removeAttribute('aria-activedescendant');
    this.input.setAttribute('aria-activedescendant', `${this.listId}-${this.active}`);
    this.list.children[this.active]?.scrollIntoView({ block: 'nearest' });
  }

  private choose(option: AutocompleteOption | undefined): void {
    if (!option) return;
    this.input.value = option.label;
    this.close();
    if (String(option.value) !== this.selected) this.setSelected(String(option.value));
  }

  /** On leaving the field: accept an exact match, otherwise restore the selected label. */
  private commit(): void {
    this.close();
    const option = this.find(this.selected);
    if (option) {
      this.input.value = option.label;
      return;
    }
    const typed = normalize(this.input.value.trim());
    if (!typed) return;
    const exact = this.props.getOptions().filter((o) => normalize(o.label) === typed);
    if (exact.length === 1) this.choose(exact[0]);
  }

  private onKey(e: KeyboardEvent): void {
    const isOpen = !this.list.hidden;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        if (!isOpen) return this.open();
        if (!this.matches.length) return;
        this.active = e.key === 'ArrowDown'
          ? (this.active + 1) % this.matches.length
          : (this.active - 1 + this.matches.length) % this.matches.length;
        this.highlight();
        break;
      case 'Enter':
        if (isOpen) {
          e.preventDefault(); // never submit the form while choosing
          this.choose(this.matches[this.active]);
        }
        break;
      case 'Escape':
        if (isOpen) { e.preventDefault(); this.close(); }
        break;
      case 'Tab':
        if (isOpen && this.active >= 0 && !this.selected) this.choose(this.matches[this.active]);
        break;
    }
  }
}
