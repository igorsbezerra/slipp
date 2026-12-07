// Tagged template that escapes interpolated values by default, preventing XSS.
// Nest html`` results or wrap trusted markup with raw() to insert it unescaped.

const RAW = Symbol('raw');

/** Markup that is already safe (escaped or trusted). */
export interface SafeHtml {
  readonly [RAW]: string;
}

/** What may be interpolated into html``: text is escaped, SafeHtml is inserted as is, arrays are joined. */
export type HtmlValue = SafeHtml | string | number | boolean | null | undefined | readonly HtmlValue[];

export const raw = (markup: unknown): SafeHtml => ({ [RAW]: String(markup) });

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c] ?? c);
}

const isSafe = (value: unknown): value is SafeHtml => typeof value === 'object' && value !== null && RAW in value;

function toMarkup(value: HtmlValue): string {
  if (value == null || value === false) return '';
  if (Array.isArray(value)) return value.map(toMarkup).join('');
  if (isSafe(value)) return value[RAW];
  return escapeHtml(value);
}

export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): SafeHtml {
  return raw(strings.reduce((acc, s, i) => acc + s + (i < values.length ? toMarkup(values[i]) : ''), ''));
}

/** Returns the markup string of an html`` result. */
export const unwrap = (template: HtmlValue): string => toMarkup(template);
