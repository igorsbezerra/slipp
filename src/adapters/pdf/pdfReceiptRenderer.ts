import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';
import { formatBRL, formatDate, formatLongDate } from '../../shared/format.ts';
import { amountToWords } from '../../shared/numberToWords.ts';
import type { Company } from '../../domain/company.ts';
import type { Sale } from '../../domain/sale.ts';
import type { WithReceiptNumber } from '../../domain/receipt.ts';
import type { ReceiptRenderer } from '../../application/ports.ts';

type Doc = PDFKit.PDFDocument;
type ReceiptSale = WithReceiptNumber<Sale>;
type Align = 'left' | 'right' | 'center' | 'justify';

// Printed text stays in Portuguese; only identifiers are in English.

const COLOR = {
  ink: '#14161c',
  muted: '#656a74',
  rule: '#dcdde0',
  stripe: '#f5f5f6',
  accent: '#85600f', // logo gold, darkened to stay legible on paper
  header: '#020308', // same black as the logo's background, so its edges don't show
  gold: '#e8bd55',
  silver: '#c9ccd3',
};

const MARGIN = 50;

/** Company logo (dark background), printed at the left of the black header band. */
const LOGO = {
  file: fileURLToPath(new URL('./assets/logo.jpg', import.meta.url)),
  width: 220,
  height: 88, // keeps the image's 1983x793 ratio
};

const BAND_HEIGHT = 128;

/** Handwritten signature printed above the signature line (font: Herr Von Muellerhoff, SIL OFL — see fonts/OFL.txt). */
const SIGNATURE = {
  text: 'Igor de Souza Bezerra',
  font: fileURLToPath(new URL('./fonts/HerrVonMuellerhoff-Regular.ttf', import.meta.url)),
  size: 34,
  color: '#1d2b5c', // pen-blue ink
};

/** Outbound adapter implementing the ReceiptRenderer port with PDFKit. */
export function createPdfReceiptRenderer(): ReceiptRenderer {
  return { render: (data) => renderReceiptPdf(data) };
}

/** Builds the receipt PDF and resolves with a Buffer. */
export function renderReceiptPdf(
  { company, sale }: { company: Company; sale: ReceiptSale },
  { issuedAt = new Date() }: { issuedAt?: Date } = {},
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const number = sale.receipt_number;
    const doc = new PDFDocument({
      size: 'A4',
      margin: MARGIN,
      bufferPages: true,
      info: {
        Title: `Recibo nº ${number}`,
        Author: company.name || 'Slipp',
        Subject: `Recibo de venda para ${sale.customer_name}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      drawReceipt(doc, company, sale, number);
      drawFooters(doc, number, issuedAt);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function drawReceipt(doc: Doc, company: Company, sale: ReceiptSale, number: string): void {
  const L = MARGIN;
  const W = doc.page.width - MARGIN * 2;

  // ── Header: black band with logo and title; issuer and amount below ───────
  const bandTop = (BAND_HEIGHT - LOGO.height) / 2;
  doc.rect(0, 0, doc.page.width, BAND_HEIGHT).fill(COLOR.header);
  doc.rect(0, BAND_HEIGHT, doc.page.width, 3).fill(COLOR.gold);
  doc.image(LOGO.file, L, bandTop, { width: LOGO.width, height: LOGO.height });

  const leftWidth = W * 0.58;
  const rightX = L + leftWidth;
  const rightWidth = W - leftWidth;
  doc.font('Helvetica-Bold').fontSize(24).fillColor(COLOR.gold)
    .text('RECIBO', rightX, bandTop + 24, { width: rightWidth, align: 'right', characterSpacing: 2 });
  doc.font('Helvetica').fontSize(10).fillColor(COLOR.silver)
    .text(`Nº ${number}`, rightX, doc.y, { width: rightWidth, align: 'right' });

  const infoTop = BAND_HEIGHT + 21;
  doc.font('Helvetica-Bold').fontSize(15).fillColor(COLOR.ink)
    .text(company.name || 'Empresa não configurada', L, infoTop, { width: leftWidth });
  doc.moveDown(0.2).font('Helvetica').fontSize(9).fillColor(COLOR.muted);
  const companyLines: string[] = [
    company.document && `CPF/CNPJ: ${company.document}`,
    [company.phone, company.email].filter(Boolean).join('  •  '),
  ].filter((line): line is string => Boolean(line));
  for (const line of companyLines) doc.text(line, { width: leftWidth, lineGap: 1 });
  const leftBottom = doc.y;

  const boxW = 170;
  const boxH = 36;
  const boxX = L + W - boxW;
  doc.roundedRect(boxX, infoTop, boxW, boxH, 5).fill(COLOR.header);
  doc.font('Helvetica-Bold').fontSize(16).fillColor(COLOR.gold)
    .text(formatBRL(sale.total_cents), boxX, infoTop + 11, { width: boxW, align: 'center' });

  let y = Math.max(leftBottom, infoTop + boxH) + 18;
  horizontalRule(doc, y);
  y += 18;

  // ── Acknowledgement of payment ────────────────────────────────────────────
  const words = amountToWords(sale.total_cents);
  const textOptions = { width: W, lineGap: 4, align: 'left' as Align };
  const unbreakableAmount = formatBRL(sale.total_cents).replace(' ', ' ');
  doc.fillColor(COLOR.ink).fontSize(11).font('Helvetica')
    .text('Recebi(emos) de ', L, y, { ...textOptions, continued: true })
    .font('Helvetica-Bold').text(sale.customer_name, { continued: true }).font('Helvetica');
  if (sale.customer_document) {
    doc.text(`, CPF/CNPJ nº ${sale.customer_document}`, { continued: true });
  }
  doc.text(', a importância de ', { continued: true })
    .font('Helvetica-Bold').text(`${unbreakableAmount} (${words})`, { continued: true })
    .font('Helvetica').text(', referente aos itens discriminados abaixo.');

  // ── Items table ───────────────────────────────────────────────────────────
  y = doc.y + 18;
  const columns: { title: string; width: number; align: Align }[] = [
    { title: 'Descrição', width: W - 50 - 95 - 95, align: 'left' },
    { title: 'Qtd.', width: 50, align: 'right' },
    { title: 'Valor unit.', width: 95, align: 'right' },
    { title: 'Subtotal', width: 95, align: 'right' },
  ];
  const pad = 8;
  const bottomLimit = () => doc.page.height - MARGIN - 30;

  const tableHeader = (yy: number): number => {
    doc.rect(L, yy, W, 22).fill(COLOR.header);
    let x = L;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLOR.gold);
    for (const col of columns) {
      doc.text(col.title.toUpperCase(), x + pad, yy + 7, { width: col.width - pad * 2, align: col.align, characterSpacing: 0.5 });
      x += col.width;
    }
    return yy + 22;
  };

  y = tableHeader(y);
  doc.font('Helvetica').fontSize(10);
  sale.items.forEach((item, i) => {
    const cells = [
      item.description,
      String(item.quantity),
      formatBRL(item.unit_price_cents),
      formatBRL(item.subtotal_cents),
    ];
    const textHeight = doc.heightOfString(item.description, { width: columns[0].width - pad * 2 });
    const h = Math.max(textHeight, 12) + pad * 2;

    if (y + h > bottomLimit()) {
      doc.addPage();
      y = tableHeader(MARGIN);
      doc.font('Helvetica').fontSize(10);
    }
    if (i % 2 === 1) doc.rect(L, y, W, h).fill(COLOR.stripe);

    let x = L;
    doc.fillColor(COLOR.ink);
    columns.forEach((col, c) => {
      doc.text(cells[c], x + pad, y + pad, { width: col.width - pad * 2, align: col.align });
      x += col.width;
    });
    y += h;
  });
  doc.moveTo(L, y).lineTo(L + W, y).lineWidth(1).strokeColor(COLOR.gold).stroke();

  // ── Totals ────────────────────────────────────────────────────────────────
  const totals = [['Subtotal', formatBRL(sale.subtotal_cents)]];
  if (sale.discount_cents > 0) totals.push(['Desconto', `- ${formatBRL(sale.discount_cents)}`]);
  if (y + 24 * (totals.length + 1) > bottomLimit()) {
    doc.addPage();
    y = MARGIN;
  }
  y += 10;
  const labelX = L + W - 95 - 140;
  for (const [label, value] of totals) {
    doc.font('Helvetica').fontSize(10).fillColor(COLOR.muted).text(label, labelX, y, { width: 140, align: 'right' });
    doc.fillColor(COLOR.ink).text(value, L + W - 95, y, { width: 95 - pad, align: 'right' });
    y += 16;
  }
  y += 2;
  doc.roundedRect(labelX + 40, y - 4, W - (labelX + 40 - L), 24, 4).fill(COLOR.header);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(COLOR.gold)
    .text('TOTAL', labelX, y + 3, { width: 140, align: 'right' })
    .text(formatBRL(sale.total_cents), L + W - 95, y + 3, { width: 95 - pad, align: 'right' });
  y += 36;

  // ── Payment details ───────────────────────────────────────────────────────
  const details = [
    ['Data da venda', formatDate(sale.date)],
    ['Forma de pagamento', sale.payment_method === 'PIX' && company.document
      ? `PIX  •  CNPJ: ${company.document}`
      : sale.payment_method],
    sale.customer_phone && ['Telefone do cliente', sale.customer_phone],
    sale.customer_email && ['E-mail do cliente', sale.customer_email],
    sale.customer_address && ['Endereço do cliente', sale.customer_address],
    sale.notes && ['Observações', sale.notes],
  ].filter(Boolean);

  const signatureHeight = 150;
  const detailsHeight = details.reduce(
    (acc, [, v]) => acc + doc.font('Helvetica').fontSize(10).heightOfString(v, { width: W - 130 }) + 6, 0);
  if (y + detailsHeight + signatureHeight > bottomLimit()) {
    doc.addPage();
    y = MARGIN;
  }
  for (const [label, value] of details) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLOR.accent).text(label.toUpperCase(), L, y + 1, { width: 125 });
    doc.font('Helvetica').fontSize(10).fillColor(COLOR.ink).text(value, L + 130, y, { width: W - 130 });
    y = doc.y + 6;
  }

  // ── Release statement, place/date and signature ───────────────────────────
  y += 16;
  doc.font('Helvetica').fontSize(10).fillColor(COLOR.ink)
    .text('Para maior clareza, firmo(amos) o presente recibo, dando plena, geral e irrevogável quitação do valor acima.',
      L, y, { width: W, align: 'justify' });

  y = doc.y + 18;
  const placeAndDate = [company.city, formatLongDate(sale.date)].filter(Boolean).join(', ') + '.';
  doc.text(placeAndDate, L, y, { width: W, align: 'right' });

  y = doc.y + 50;
  const sigW = 260;
  const sigX = L + (W - sigW) / 2;
  drawSignature(doc, sigX, y, sigW);
  doc.moveTo(sigX, y).lineTo(sigX + sigW, y).lineWidth(0.8).strokeColor(COLOR.ink).stroke();
  doc.font('Helvetica-Bold').fontSize(10).fillColor(COLOR.ink)
    .text(company.name || 'Assinatura do emitente', sigX, y + 6, { width: sigW, align: 'center' });
  if (company.document) {
    doc.font('Helvetica').fontSize(9).fillColor(COLOR.muted)
      .text(`CPF/CNPJ: ${company.document}`, sigX, doc.y + 1, { width: sigW, align: 'center' });
  }
}

/** Writes the handwritten signature level, resting on the signature line at lineY. */
function drawSignature(doc: Doc, x: number, lineY: number, width: number): void {
  doc.font(SIGNATURE.font).fontSize(SIGNATURE.size).fillColor(SIGNATURE.color)
    .text(SIGNATURE.text, x, lineY - SIGNATURE.size * 1.15, { width, align: 'center', lineBreak: false });
}

function horizontalRule(doc: Doc, y: number): void {
  doc.moveTo(MARGIN, y).lineTo(doc.page.width - MARGIN, y).lineWidth(0.8).strokeColor(COLOR.gold).stroke();
}

function drawFooters(doc: Doc, number: string, issuedAt: Date): void {
  const { start, count } = doc.bufferedPageRange();
  const issued = issuedAt.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const originalBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // allows writing in the footer without adding a page
    const y = doc.page.height - MARGIN + 10;
    const W = doc.page.width - MARGIN * 2;
    doc.moveTo(MARGIN, y - 8).lineTo(MARGIN + W, y - 8).lineWidth(0.5).strokeColor(COLOR.gold).stroke();
    doc.font('Helvetica').fontSize(8).fillColor(COLOR.muted)
      .text(`Recibo nº ${number}  •  Emitido em ${issued}`, MARGIN, y, { width: W, align: 'left', lineBreak: false })
      .text(`Página ${i - start + 1} de ${count}`, MARGIN, y, { width: W, align: 'right', lineBreak: false });
    doc.page.margins.bottom = originalBottom;
  }
}
