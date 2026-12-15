import PDFDocument from 'pdfkit';

export interface CertificatePdfMeta {
  recipientName: string;
  courseTitle: string;
  mentorName: string;
  mentorRole: string;
  issuedAt: Date;
  code: string;
  platform: string;
}

/** Konfigurasi template desain — semua posisi dalam PERSEN (0-100). */
export interface CertificateTemplateRenderConfig {
  namePos: { x: number; y: number };
  codePos: { x: number; y: number };
  nameFontSize?: number;
  codeFontSize?: number;
}

export const DEFAULT_NAME_FONT_SIZE = 24;
export const DEFAULT_CODE_FONT_SIZE = 12;

/** Konversi persen (0-100) ke titik PDF terhadap dimensi halaman. */
export function percentToPt(percent: number, dimension: number): number {
  return (Math.min(Math.max(percent, 0), 100) / 100) * dimension;
}

/** Baca dimensi PNG (IHDR) atau JPEG (SOF) langsung dari buffer. */
export function imageDimensionsFromBuffer(
  buffer: Buffer,
): { width: number; height: number } | null {
  // PNG: signature 8 byte + IHDR pada offset 16 (width 16-20, height 20-24).
  if (
    buffer.length > 24 &&
    buffer.readUInt32BE(0) === 0x89504e47 &&
    buffer.readUInt32BE(4) === 0x0d0a1a0a
  ) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  // JPEG: telusuri segmen hingga SOF0-SOF15 (kecuali DHT/DAC/JPG).
  if (buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      const length = buffer.readUInt16BE(offset + 2);
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        const height = buffer.readUInt16BE(offset + 5);
        const width = buffer.readUInt16BE(offset + 7);
        return { width, height };
      }
      offset += 2 + length;
    }
  }
  return null;
}

/**
 * Render sertifikat dari template desain (mentor): gambar sebagai background
 * penuh 1 halaman landscape, teks nama & kode di posisi persen yang disimpan.
 */
export async function renderCertificatePdfFromTemplate(
  meta: CertificatePdfMeta,
  templateImage: Buffer,
  config: CertificateTemplateRenderConfig,
): Promise<Buffer> {
  const dims = imageDimensionsFromBuffer(templateImage);
  // Halaman landscape mengikuti aspek rasio gambar desain (lebar tetap 842pt).
  const width = 842;
  const height =
    dims && dims.width > 0 && dims.height > 0
      ? Math.round((width * dims.height) / dims.width)
      : 595;

  const doc = new PDFDocument({
    // Catatan: layout 'landscape' akan menukar ukuran array — karena lebar/tinggi
    // sudah dihitung landscape (mengikuti aspek gambar), gunakan orientasi default.
    size: [width, height],
    margin: 0,
    info: { Title: `Sertifikat ${meta.code}` },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });

  // Background: gambar desain full-bleed.
  doc.image(templateImage, 0, 0, { width, height });

  // Nama siswa — x% = pusat horizontal teks, y% = sisi atas teks.
  const nameFontSize = config.nameFontSize ?? DEFAULT_NAME_FONT_SIZE;
  const codeFontSize = config.codeFontSize ?? DEFAULT_CODE_FONT_SIZE;

  doc.font('Times-Bold').fontSize(nameFontSize).fillColor('#12233B');
  const nameW = doc.widthOfString(meta.recipientName);
  const nameX = Math.min(
    Math.max(percentToPt(config.namePos.x, width) - nameW / 2, 0),
    width - nameW,
  );
  doc.text(meta.recipientName, nameX, percentToPt(config.namePos.y, height), {
    lineBreak: false,
  });

  doc.font('Courier').fontSize(codeFontSize).fillColor('#12233B');
  const codeW = doc.widthOfString(meta.code);
  const codeX = Math.min(
    Math.max(percentToPt(config.codePos.x, width) - codeW / 2, 0),
    width - codeW,
  );
  doc.text(meta.code, codeX, percentToPt(config.codePos.y, height), {
    lineBreak: false,
  });

  doc.end();
  return finished;
}

const BONE = '#F7F3EA';
const INK = '#12233B';
const CYAN = '#0FA3B1';
const VITAL_RED = '#E2434B';

export async function renderCertificatePdf(
  meta: CertificatePdfMeta,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: { Title: `Sertifikat ${meta.code}` },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });

  const W = doc.page.width;
  const H = doc.page.height;

  doc.rect(0, 0, W, H).fill(BONE);

  doc
    .rect(26, 26, W - 52, H - 52)
    .lineWidth(1.6)
    .stroke(INK);
  doc
    .rect(33, 33, W - 66, H - 66)
    .lineWidth(0.6)
    .strokeColor(INK)
    .stroke();

  const marks: Array<[number, number]> = [
    [26, 26],
    [W - 26, 26],
    [26, H - 26],
    [W - 26, H - 26],
  ];
  for (const [x, y] of marks) {
    doc
      .moveTo(x - 9, y)
      .lineTo(x + 9, y)
      .moveTo(x, y - 9)
      .lineTo(x, y + 9)
      .strokeColor(CYAN)
      .lineWidth(0.8)
      .stroke();
  }

  doc
    .moveTo(60, 90)
    .lineTo(W - 60, 90)
    .lineWidth(1.2)
    .strokeColor(INK)
    .stroke();

  doc
    .font('Courier')
    .fontSize(10)
    .fillColor(INK)
    .text(meta.code, 60, 60, { width: W - 120, align: 'left' });
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(VITAL_RED)
    .text('TERVERIFIKASI', W - 150, 60, { width: 90, align: 'right' });

  doc
    .font('Helvetica-Bold')
    .fontSize(34)
    .fillColor(INK)
    .text('SERTIFIKAT KELULUSAN', 0, 120, { width: W, align: 'center' });
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor(CYAN)
    .text(
      'dengan penuh rasional dan ketelitian yang tinggi, kami menyatakan bahwa',
      0,
      168,
      { width: W, align: 'center' },
    );

  doc
    .font('Times-Bold')
    .fontSize(44)
    .fillColor(INK)
    .text(meta.recipientName, 0, 205, { width: W, align: 'center' });

  doc
    .moveTo(W / 2 - 120, 275)
    .lineTo(W / 2 + 120, 275)
    .lineWidth(1)
    .strokeColor(CYAN)
    .stroke();

  doc
    .font('Helvetica')
    .fontSize(12)
    .fillColor(INK)
    .text('telah menyelesaikan seluruh materi program studi', 0, 295, {
      width: W,
      align: 'center',
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor(INK)
    .text(meta.courseTitle, 0, 318, { width: W, align: 'center' });

  const left = 70;
  const right = W - 250;
  const bottomArea = H - 120;

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(INK)
    .text(`Pelatih:`, left, bottomArea - 60);
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .text(meta.mentorName, left, bottomArea - 42);
  doc
    .font('Helvetica')
    .fontSize(9)
    .text(meta.mentorRole, left, bottomArea - 22);

  doc
    .font('Courier')
    .fontSize(10)
    .fillColor(INK)
    .text(
      `Tanggal terbit: ${meta.issuedAt.toISOString().slice(0, 10)}`,
      right,
      bottomArea - 60,
    );

  const sealCx = W / 2;
  const sealCy = H - 78;
  doc
    .circle(sealCx, sealCy, 34)
    .fillOpacity(0.08)
    .fill(CYAN)
    .fillOpacity(1)
    .fillColor(CYAN);
  doc.circle(sealCx, sealCy, 34).lineWidth(1.4).stroke(CYAN);
  doc.circle(sealCx, sealCy, 28).lineWidth(0.6).stroke(INK);
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(INK)
    .text('LMS', sealCx - 18, sealCy - 8, { width: 36, align: 'center' });
  doc
    .font('Helvetica')
    .fontSize(6)
    .text('PLATFORM BELAJAR', sealCx - 40, sealCy + 4, {
      width: 80,
      align: 'center',
    });

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(INK)
    .text(meta.platform, 0, H - 46, { width: W, align: 'center' });

  doc.end();
  return finished;
}
