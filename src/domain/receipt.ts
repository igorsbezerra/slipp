import { slug } from '../shared/format.ts';

// Receipt numbers start at an irregular six-digit value and advance in steps of 13:
// sale 1 -> 487259, sale 2 -> 487272, sale 3 -> 487285…
// Derived from the internal AUTOINCREMENT sequence (sale.seq), so a number is never reused, even after deletions.
export const FIRST_RECEIPT_NUMBER = 487_259;
export const RECEIPT_NUMBER_STEP = 13;

/** Sale sequence -> receipt number, e.g. 2 -> "487272". */
export function receiptNumber(seq: number): string {
  return String(FIRST_RECEIPT_NUMBER + (seq - 1) * RECEIPT_NUMBER_STEP);
}

/** A sale as returned to clients: the internal sequence is replaced by the receipt number. */
export type WithReceiptNumber<T extends { seq: number }> = Omit<T, 'seq'> & { receipt_number: string };

/** Sale as returned to clients: adds the receipt number and drops the internal sequence. */
export function withReceiptNumber<T extends { seq: number }>({ seq, ...sale }: T): WithReceiptNumber<T> {
  return { ...sale, receipt_number: receiptNumber(seq) };
}

/** "recibo-487272-joao-da-silva.pdf" (file name is user-facing, so it stays in Portuguese). */
export function receiptFileName(sale: { receipt_number: string; customer_name: string }): string {
  return ['recibo', sale.receipt_number, slug(sale.customer_name)].filter(Boolean).join('-') + '.pdf';
}
