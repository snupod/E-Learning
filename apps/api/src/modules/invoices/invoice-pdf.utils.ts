import PDFDocument from 'pdfkit';
import type PDFKit from 'pdfkit';
import type { Readable } from 'node:stream';
import type { Invoice } from './invoice.schema.js';

export const rupiah = (value: number): string =>
  `Rp${value.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;

/** Tulis isi invoice ke dokumen; dipakai varian buffer dan varian stream. */
function writeInvoice(doc: PDFKit.PDFDocument, invoice: Invoice): void {
  doc
    .font('Helvetica-Bold')
    .fontSize(26)
    .fillColor('#2F57EF')
    .text('MediVista');
  doc
    .moveDown()
    .fontSize(20)
    .fillColor('#12233B')
    .text('INVOICE / BUKTI PEMBAYARAN');
  doc
    .moveDown(0.5)
    .fontSize(12)
    .fillColor('#15803D')
    .text(invoice.mock ? 'LUNAS - SIMULASI' : 'LUNAS');
  doc.fillColor('#12233B').font('Helvetica').fontSize(10).moveDown();
  doc.text(`Nomor invoice: ${invoice.number}`);
  doc.text(`Nomor pesanan: ${invoice.orderId}`);
  doc.text(
    `Tanggal pembayaran: ${new Date(invoice.paidAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`,
  );
  doc.text(`Metode pembayaran: ${invoice.paymentType}`);
  doc.moveDown().font('Helvetica-Bold').text('Dibayarkan oleh');
  doc.font('Helvetica').text(invoice.buyerName).text(invoice.buyerEmail);
  doc.moveDown(2).font('Helvetica-Bold').fontSize(12).text('Rincian pembelian');
  doc.moveDown().font('Helvetica').text(invoice.itemTitle);
  doc.moveDown().fontSize(11);
  doc.text(
    `Harga sebelum diskon: ${rupiah(invoice.amount + invoice.discountAmount)}`,
  );
  if (invoice.discountAmount)
    doc.text(`Diskon: ${rupiah(invoice.discountAmount)}`);
  doc
    .moveDown()
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(`Total dibayar: ${rupiah(invoice.amount)}`);
  doc.moveDown(2).font('Helvetica').fontSize(10).fillColor('#64748B');
  doc.text('Terima kasih. Simpan dokumen ini sebagai bukti pembayaran Anda.');
  if (invoice.mock)
    doc.text(
      'Dokumen simulasi pengembangan; tidak mencatat pembayaran uang sungguhan.',
    );
}

function createInvoiceDoc(invoice: Invoice): PDFKit.PDFDocument {
  return new PDFDocument({
    size: 'A4',
    margin: 48,
    info: { Title: `Invoice ${invoice.number}` },
  });
}

/** Varian buffer — dipakai lampiran email (nodemailer membutuhkan Buffer). */
export function renderInvoicePdf(invoice: Invoice): Promise<Buffer> {
  const doc = createInvoiceDoc(invoice);
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  writeInvoice(doc, invoice);
  doc.end();
  return result;
}

/**
 * Varian stream — PDFDocument sendiri adalah Readable, jadi PDF mengalir
 * langsung ke respons tanpa disangga utuh di RAM (unduhan PDF/ekspor).
 */
export function renderInvoicePdfStream(invoice: Invoice): Readable {
  const doc = createInvoiceDoc(invoice);
  // Lindungi proses dari 'error' event yang tidak tertangani saat klien memutus.
  doc.on('error', () => doc.destroy());
  try {
    writeInvoice(doc, invoice);
  } catch (error) {
    doc.destroy(error as Error);
  }
  doc.end();
  return doc;
}
