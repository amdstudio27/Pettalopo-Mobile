import { PDFDocument, PDFPage, PDFFont, PDFImage, StandardFonts, rgb } from 'pdf-lib';
import type { GeneratedSurat } from '../components/views/PersuratanAmbalanView';

export const LETTERHEAD_ASSET =
  'assets/aistudio/Gerakan Pramuka Gugus Depan 10-035  10-036 Pangkalan SMA Negeri 9 Maros_20261105_100015_0000.pdf';

const PT_PER_CM = 72 / 2.54;
const SIDE_MARGIN = 2.5 * PT_PER_CM;
const HEADER_RULE_FROM_TOP = 116.4;
const GAP_AFTER_HEADER = 14;
const CONTENT_TOP_FROM_TOP = HEADER_RULE_FROM_TOP + GAP_AFTER_HEADER;
const BOTTOM_SAFE_MARGIN = 42;
const BLACK = rgb(0, 0, 0);
const MUTED = rgb(0.35, 0.35, 0.35);
const STAMP_RED = rgb(0.78, 0.08, 0.1);

export type PdfAssetLoader = (assetPath: string) => Promise<Uint8Array>;
export type PdfStageCallback = (stage: string) => void;

export class PdfExportStageError extends Error {
  stage: string;
  originalName: string;
  originalMessage: string;
  savedPath?: string;

  constructor(stage: string, cause: unknown, savedPath?: string) {
    const originalName = cause instanceof Error ? cause.name : 'UnknownError';
    const originalMessage = cause instanceof Error ? cause.message : String(cause);
    super(originalMessage);
    this.name = 'PdfExportStageError';
    this.stage = stage;
    this.originalName = originalName;
    this.originalMessage = originalMessage;
    this.savedPath = savedPath;
  }
}

async function loadLocalAsset(assetPath: string): Promise<Uint8Array> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const response = await fetch(`${baseUrl}${assetPath}`, { cache: 'force-cache' });
  if (!response.ok) {
    throw new Error(`Aset lokal ${assetPath} tidak dapat dibaca (HTTP ${response.status}).`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

function cleanText(value: unknown): string {
  const normalized = String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/…/g, '...')
    .replace(/•/g, '-');

  // Standard PDF fonts use WinAnsi. Check each Unicode code point separately
  // so one unsupported symbol cannot abort the complete export.
  return Array.from(normalized, (character) => {
    if (character === '\n' || character === '\t') return character;
    // The standard Times Roman encoding is compatible with WinAnsi.
    // Unsupported glyphs are replaced individually, never as a whole paragraph.
    try {
      STANDARD_FONT_PROBE.encodeText(character);
      return character;
    } catch {
      return '?';
    }
  }).join('');
}

const STANDARD_FONT_PROBE = {
  encodeText(value: string): Uint8Array {
    // WinAnsi-compatible code point check. PDFDocEncoding covers the
    // punctuation/Latin range accepted by the built-in standard fonts.
    const code = value.codePointAt(0) ?? 0;
    if (code <= 0x7F || (code >= 0xA0 && code <= 0xFF)) return new Uint8Array([code]);
    const winAnsiExtras = new Set([0x20AC,0x201A,0x0192,0x201E,0x2026,0x2020,0x2021,0x02C6,0x2030,0x0160,0x2039,0x0152,0x017D,0x2018,0x2019,0x201C,0x201D,0x2022,0x2013,0x2014,0x02DC,0x2122,0x0161,0x203A,0x0153,0x017E,0x0178]);
    if (winAnsiExtras.has(code)) return new Uint8Array([0]);
    throw new Error(`Karakter U+${code.toString(16).toUpperCase()} tidak didukung font PDF bawaan.`);
  },
};

function splitLongWord(word: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const pieces: string[] = [];
  let current = '';
  for (const character of Array.from(word)) {
    const candidate = current + character;
    if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      pieces.push(current);
      current = character;
    } else {
      current = candidate;
    }
  }
  if (current) pieces.push(current);
  return pieces.length ? pieces : [word];
}

export function wrapPdfText(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const output: string[] = [];
  const paragraphs = cleanText(value).split('\n');

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      output.push('');
      continue;
    }

    const words = paragraph.trim().split(/\s+/);
    let line = '';

    for (const word of words) {
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        if (line) {
          output.push(line);
          line = '';
        }
        const chunks = splitLongWord(word, font, size, maxWidth);
        output.push(...chunks.slice(0, -1));
        line = chunks[chunks.length - 1] || '';
        continue;
      }

      const candidate = line ? `${line} ${word}` : word;
      if (!line || font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
      } else {
        output.push(line);
        line = word;
      }
    }

    if (line) output.push(line);
  }

  return output;
}

interface FontSet {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

class LetterLayout {
  readonly pages: PDFPage[] = [];
  readonly width: number;
  readonly height: number;
  readonly contentWidth: number;
  page!: PDFPage;
  y = 0;

  constructor(
    private readonly output: PDFDocument,
    private readonly template: PDFDocument,
    readonly fonts: FontSet,
    size: { width: number; height: number },
  ) {
    this.width = size.width;
    this.height = size.height;
    this.contentWidth = this.width - SIDE_MARGIN * 2;
  }

  async addLetterheadPage(): Promise<void> {
    const [copiedPage] = await this.output.copyPages(this.template, [0]);
    this.page = this.output.addPage(copiedPage);
    this.pages.push(this.page);
    // pdf-lib uses a bottom-left origin. This keeps the first text line
    // 14 pt below the measured bottom rule of the original PDF letterhead.
    this.y = this.height - CONTENT_TOP_FROM_TOP - 12;
  }

  async ensureSpace(requiredHeight: number): Promise<void> {
    if (this.y - requiredHeight < BOTTOM_SAFE_MARGIN) {
      await this.addLetterheadPage();
    }
  }

  drawText(
    text: string,
    x: number,
    y: number,
    font: PDFFont,
    size: number,
    color = BLACK,
  ): void {
    const safeText = cleanText(text);
    if (!safeText) return;
    this.page.drawText(safeText, { x, y, size, font, color });
  }

  drawRight(text: string, y: number, font: PDFFont, size: number): void {
    const safeText = cleanText(text);
    const width = font.widthOfTextAtSize(safeText, size);
    this.drawText(safeText, this.width - SIDE_MARGIN - width, y, font, size);
  }

  drawCentered(text: string, centerX: number, y: number, font: PDFFont, size: number): void {
    const safeText = cleanText(text);
    const width = font.widthOfTextAtSize(safeText, size);
    this.drawText(safeText, centerX - width / 2, y, font, size);
  }

  drawJustifiedLine(
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    font: PDFFont,
    size: number,
  ): void {
    const safeText = cleanText(text);
    const words = safeText.split(' ').filter(Boolean);
    if (words.length < 2) {
      this.drawText(text, x, y, font, size);
      return;
    }
    const widths = words.map((word) => font.widthOfTextAtSize(word, size));
    const usedWidth = widths.reduce((sum, width) => sum + width, 0);
    const gap = Math.max(1.5, (maxWidth - usedWidth) / (words.length - 1));
    let cursorX = x;
    words.forEach((word, index) => {
      this.drawText(word, cursorX, y, font, size);
      cursorX += widths[index] + gap;
    });
  }

  async paragraph(
    value: string,
    options: {
      x?: number;
      maxWidth?: number;
      size?: number;
      font?: PDFFont;
      lineHeight?: number;
      spacingAfter?: number;
      align?: 'left' | 'right' | 'center' | 'justify';
      color?: ReturnType<typeof rgb>;
    } = {},
  ): Promise<void> {
    const size = options.size ?? 12;
    const font = options.font ?? this.fonts.regular;
    const x = options.x ?? SIDE_MARGIN;
    const maxWidth = options.maxWidth ?? this.contentWidth;
    const lineHeight = options.lineHeight ?? size * 1.5;
    const lines = wrapPdfText(value, font, size, maxWidth);

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (!line) {
        this.y -= lineHeight;
        continue;
      }

      await this.ensureSpace(lineHeight);
      if (options.align === 'right') {
        const lineWidth = font.widthOfTextAtSize(line, size);
        this.drawText(line, x + maxWidth - lineWidth, this.y, font, size, options.color);
      } else if (options.align === 'center') {
        const lineWidth = font.widthOfTextAtSize(line, size);
        this.drawText(line, x + (maxWidth - lineWidth) / 2, this.y, font, size, options.color);
      } else if (options.align === 'justify' && index < lines.length - 1) {
        this.drawJustifiedLine(line, x, this.y, maxWidth, font, size);
      } else {
        this.drawText(line, x, this.y, font, size, options.color);
      }
      this.y -= lineHeight;
    }

    this.y -= options.spacingAfter ?? 0;
  }

  async richParagraph(value: string, options: { x?: number; size?: number; lineHeight?: number; spacingAfter?: number; align?: 'left' | 'justify' } = {}): Promise<void> {
    const size = options.size ?? 12;
    const x = options.x ?? SIDE_MARGIN;
    const lineHeight = options.lineHeight ?? 18;
    for (const rawLine of cleanText(value).split('\n')) {
      const segments: Array<{ text: string; font: PDFFont }> = [];
      let buffer = '';
      let mode: 'regular' | 'bold' | 'italic' = 'regular';
      const flush = () => {
        if (!buffer) return;
        const font = mode === 'bold' ? this.fonts.bold : mode === 'italic' ? this.fonts.italic : this.fonts.regular;
        segments.push({ text: buffer, font });
        buffer = '';
      };
      for (let index = 0; index < rawLine.length;) {
        if (rawLine.slice(index, index + 2) === '**') {
          flush();
          mode = mode === 'bold' ? 'regular' : 'bold';
          index += 2;
        } else if (rawLine[index] === '*') {
          flush();
          mode = mode === 'italic' ? 'regular' : 'italic';
          index += 1;
        } else {
          buffer += rawLine[index];
          index += 1;
        }
      }
      flush();
      const words: Array<{ text: string; font: PDFFont }> = [];
      for (const segment of segments) {
        segment.text.split(/(\s+)/).filter(Boolean).forEach((part) => words.push({ text: part, font: segment.font }));
      }
      let line: Array<{ text: string; font: PDFFont }> = [];
      let lineWidth = 0;
      const drawLine = async (justify = false) => {
        await this.ensureSpace(lineHeight);
        const spaces = line.filter((part) => /^\s+$/.test(part.text));
        const extraSpace = justify && spaces.length > 0
          ? Math.max(0, (this.contentWidth - lineWidth) / spaces.length)
          : 0;
        let drawX = x;
        for (const part of line) {
          if (/^\s+$/.test(part.text)) {
            drawX += part.font.widthOfTextAtSize(part.text, size) + extraSpace;
          } else {
            this.drawText(part.text, drawX, this.y, part.font, size);
            drawX += part.font.widthOfTextAtSize(part.text, size);
          }
        }
        this.y -= lineHeight;
        line = [];
        lineWidth = 0;
      };
      for (const word of words) {
        const width = word.font.widthOfTextAtSize(word.text, size);
        if (line.length && lineWidth + width > this.contentWidth && !/^\s+$/.test(word.text)) {
          while (line.length && /^\s+$/.test(line[line.length - 1].text)) line.pop();
          lineWidth = line.reduce((sum, part) => sum + part.font.widthOfTextAtSize(part.text, size), 0);
          await drawLine(options.align === 'justify');
        }
        line.push(word);
        lineWidth += width;
      }
      if (line.length) await drawLine();
      else await this.ensureSpace(lineHeight);
    }
    this.y -= options.spacingAfter ?? 0;
  }

  async labelValueRow(options: {
    label: string;
    value: string;
    x?: number;
    labelWidth: number;
    maxWidth: number;
    size?: number;
    lineHeight?: number;
    labelFont?: PDFFont;
    valueFont?: PDFFont;
    rowGap?: number;
  }): Promise<void> {
    const size = options.size ?? 12;
    const lineHeight = options.lineHeight ?? 16;
    const x = options.x ?? SIDE_MARGIN;
    const valueX = x + options.labelWidth + 10;
    const valueMaxWidth = Math.max(40, options.maxWidth - (valueX - x));
    const valueLines = wrapPdfText(options.value, options.valueFont ?? this.fonts.regular, size, valueMaxWidth);
    const rowHeight = Math.max(1, valueLines.length) * lineHeight + (options.rowGap ?? 3);

    await this.ensureSpace(rowHeight);
    this.drawText(options.label, x, this.y, options.labelFont ?? this.fonts.regular, size);
    this.drawText(':', x + options.labelWidth, this.y, options.valueFont ?? this.fonts.regular, size);

    for (const line of valueLines.length ? valueLines : ['']) {
      await this.ensureSpace(lineHeight);
      this.drawText(line, valueX, this.y, options.valueFont ?? this.fonts.regular, size);
      this.y -= lineHeight;
    }
    this.y -= options.rowGap ?? 3;
  }

  async addPageNumbers(): Promise<void> {
    if (this.pages.length <= 1) return;
    this.pages.forEach((page, index) => {
      const label = `${index + 1}`;
      const fontSize = 8;
      const textWidth = this.fonts.regular.widthOfTextAtSize(label, fontSize);
      page.drawText(label, {
        x: this.width - SIDE_MARGIN - textWidth,
        y: 20,
        size: fontSize,
        font: this.fonts.regular,
        color: MUTED,
      });
    });
  }
}

function bulletPrefix(style: GeneratedSurat['bulletStyle'], index: number): string {
  switch (style) {
    case 'nomor': return `${index + 1}.`;
    case 'abcd': return `${String.fromCharCode(97 + index)}.`;
    case 'strip': return '-';
    case 'titik':
    default: return '•';
  }
}

async function embedQrCode(pdf: PDFDocument, dataUrl?: string): Promise<PDFImage | undefined> {
  if (!dataUrl) return undefined;
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return pdf.embedPng(bytes);
}

function drawStamp(
  page: PDFPage,
  centerX: number,
  centerY: number,
  boldFont: PDFFont,
): void {
  page.drawCircle({
    x: centerX,
    y: centerY,
    size: 18,
    borderColor: STAMP_RED,
    borderWidth: 1,
    color: rgb(1, 1, 1),
    opacity: 0,
  });
  const lines = ['GERAKAN PRAMUKA', 'GUDEP 10-035/10-036', 'SMA NEGERI 9 MAROS'];
  lines.forEach((line, index) => {
    const size = index === 2 ? 3.5 : 4;
    const width = boldFont.widthOfTextAtSize(line, size);
    page.drawText(line, {
      x: centerX - width / 2,
      y: centerY + 5 - index * 5,
      size,
      font: boldFont,
      color: STAMP_RED,
    });
  });
}

function drawSignerBlock(
  layout: LetterLayout, x: number, columnWidth: number, topY: number,
  approval: string | undefined, title: string, name: string, identifier: string | undefined,
  qrImage: PDFImage | undefined, includeStamp: boolean, align: 'left' | 'right' = 'left',
  reservedHeaderHeight = 0,
  signatureAreaHeight = qrImage ? 42 : 15,
): number {
  const titleSize = 10.5;
  let y = topY;
  const drawAligned = (text: string, font: PDFFont, size: number, baseline: number) => {
    const safe = cleanText(text);
    const textWidth = font.widthOfTextAtSize(safe, size);
    layout.drawText(safe, align === 'right' ? x + columnWidth - textWidth : x, baseline, font, size);
  };
  if (approval) {
    drawAligned(approval, layout.fonts.regular, 10.5, y);
    y -= 13;
  }
  const titleLines = wrapPdfText(title, layout.fonts.bold, titleSize, columnWidth);
  for (const line of titleLines) {
    drawAligned(line, layout.fonts.bold, titleSize, y);
    y -= 13;
  }
  y -= 3;
  const usedHeaderHeight = (approval ? 13 : 0) + titleLines.length * 13 + 3;
  y -= Math.max(0, reservedHeaderHeight - usedHeaderHeight);
  if (qrImage) layout.page.drawImage(qrImage, { x: align === 'right' ? x + columnWidth - 34 : x, y: y - 34, width: 34, height: 34 });
  if (includeStamp) drawStamp(layout.page, x + columnWidth - 22, y - 16, layout.fonts.bold);
  // Semua penanda tangan dalam baris yang sama memakai tinggi area yang sama.
  y -= signatureAreaHeight;
  const safeName = cleanText(name);
  const nameSize = 10.5;
  const nameWidth = Math.min(columnWidth, layout.fonts.bold.widthOfTextAtSize(safeName, nameSize));
  const nameX = align === 'right' ? x + columnWidth - nameWidth : x;
  layout.drawText(safeName, nameX, y, layout.fonts.bold, nameSize);
  layout.page.drawLine({ start: { x: nameX, y: y - 1.5 }, end: { x: nameX + nameWidth, y: y - 1.5 }, thickness: 0.6, color: BLACK });
  y -= 13;
  if (identifier) { drawAligned(identifier, layout.fonts.regular, 8.5, y); y -= 11; }
  return y - 6;
}

async function drawSignatures(layout: LetterLayout, surat: GeneratedSurat, qrImage?: PDFImage): Promise<void> {
  type Signer = {
    role: string;
    approval: string;
    title: string;
    name: string;
    id?: string;
    qr?: PDFImage;
    stamp?: boolean;
  };
  const fallback = surat.approvalType || 'Mengetahui';
  const digital = new Set(surat.digitalSignerIds || []);
  const signers: Signer[] = [];

  if (surat.includeDewan && surat.dewanNama) {
    signers.push({ role: 'dewan', approval: 'Hormat kami', title: surat.dewanJabatan, name: surat.dewanNama, id: surat.dewanNta, qr: digital.has('dewan') ? qrImage : undefined });
  }
  if (surat.includePembantuPutra && surat.pembantuPutraNama) {
    signers.push({ role: 'pembantu_putra', approval: surat.pembantuPutraApprovalType ?? fallback, title: surat.pembantuPutraJabatan || 'Pembantu Pembina Putra', name: surat.pembantuPutraNama, id: surat.pembantuPutraNip, qr: digital.has('pembantu_putra') ? qrImage : undefined });
  }
  if (surat.includePembantuPutri && surat.pembantuPutriNama) {
    signers.push({ role: 'pembantu_putri', approval: surat.pembantuPutriApprovalType ?? fallback, title: surat.pembantuPutriJabatan || 'Pembantu Pembina Putri', name: surat.pembantuPutriNama, id: surat.pembantuPutriNip, qr: digital.has('pembantu_putri') ? qrImage : undefined });
  }
  if (surat.includePembina && surat.pembinaNama) {
    signers.push({ role: 'pembina_putra', approval: surat.pembinaApprovalType ?? fallback, title: surat.pembinaJabatan || 'Pembina Putra', name: surat.pembinaNama, id: surat.pembinaNip, qr: digital.has('pembina_putra') ? qrImage : undefined, stamp: surat.includeStempel });
  }
  if (surat.includePembinaTambahan && surat.pembinaTambahanNama) {
    signers.push({ role: 'pembina_putri', approval: surat.pembinaTambahanApprovalType ?? fallback, title: surat.pembinaTambahanJabatan || 'Pembina Putri', name: surat.pembinaTambahanNama, id: surat.pembinaTambahanNip, qr: digital.has('pembina_putri') ? qrImage : undefined, stamp: surat.includeStempel });
  }
  if (surat.includeKetuaGudep && surat.ketuaGudepNama) {
    signers.push({ role: 'kepala_sekolah', approval: surat.ketuaGudepApprovalType ?? fallback, title: surat.ketuaGudepJabatan || 'Kepala Sekolah / Ketua Mabigus', name: surat.ketuaGudepNama, id: surat.ketuaGudepNip, qr: digital.has('kepala_sekolah') ? qrImage : undefined, stamp: surat.includeStempel });
  }

  if (!signers.length) return;

  // Susun tanda tangan berdasarkan hierarki: pelaksana/anggota,
  // Pembantu Pembina, Pembina, lalu Kepala Sekolah.
  // Penandatangan pada tingkat yang sama boleh sejajar dalam satu baris.
  const dewan = signers.find((signer) => signer.role === 'dewan');
  const pembantuPutra = signers.find((signer) => signer.role === 'pembantu_putra');
  const pembantuPutri = signers.find((signer) => signer.role === 'pembantu_putri');
  const pembinaPutra = signers.find((signer) => signer.role === 'pembina_putra');
  const pembinaPutri = signers.find((signer) => signer.role === 'pembina_putri');
  const kepalaSekolah = signers.find((signer) => signer.role === 'kepala_sekolah');

  const columnWidth = (layout.contentWidth - 18) / 2;
  const rows: Signer[][] = [];
  if (dewan) rows.push([dewan]);
  if (pembantuPutra && pembantuPutri) rows.push([pembantuPutra, pembantuPutri]);
  else if (pembantuPutra) rows.push([pembantuPutra]);
  else if (pembantuPutri) rows.push([pembantuPutri]);
  if (pembinaPutra && pembinaPutri) rows.push([pembinaPutra, pembinaPutri]);
  else if (pembinaPutra) rows.push([pembinaPutra]);
  else if (pembinaPutri) rows.push([pembinaPutri]);
  if (kepalaSekolah) rows.push([kepalaSekolah]);

  // Lebar yang sama dipakai untuk menghitung baris jabatan dan menggambarnya.
  const signerRows = rows.map((members) => {
    const sharedApproval = members.length === 2 && Boolean(members[0].approval) && members[0].approval === members[1].approval;
    const entries = members.map((signer) => {
      const initialTitleLines = wrapPdfText(signer.title, layout.fonts.bold, 10.5, columnWidth - 8);
      const titleWidth = initialTitleLines.reduce(
        (max, line) => Math.max(max, layout.fonts.bold.widthOfTextAtSize(cleanText(line), 10.5)),
        0,
      );
      const nameWidth = layout.fonts.bold.widthOfTextAtSize(cleanText(signer.name), 10.5);
      const signerWidth = Math.min(columnWidth, Math.max(titleWidth, nameWidth, 72));
      const titleLines = wrapPdfText(signer.title, layout.fonts.bold, 10.5, signerWidth);
      const headerHeight = (sharedApproval ? 0 : (signer.approval ? 13 : 0)) + titleLines.length * 13 + 3;
      return { signer, signerWidth, headerHeight };
    });
    const headerHeight = Math.max(...entries.map((entry) => entry.headerHeight));
    // Area tanda tangan selalu sama untuk digital maupun basah agar jarak jabatan-nama konsisten.
    const signatureAreaHeight = 42;
    const height = (sharedApproval ? 13 : 0) + headerHeight + signatureAreaHeight + 13
      + (members.some((signer) => signer.id) ? 11 : 0) + 6;
    return { entries, sharedApproval, headerHeight, signatureAreaHeight, height };
  });

  // Periksa ruang per baris, bukan untuk seluruh blok sekaligus. Jika baris
  // berikutnya tidak muat, baris itu pindah ke halaman kop baru.
  const bottoms: number[] = [];

  for (const row of signerRows) {
    await layout.ensureSpace(row.height + 5);
    const y = layout.y;
    const rowBottoms: number[] = [];
    if (row.sharedApproval) {
      layout.drawCentered(row.entries[0].signer.approval + ',', layout.width / 2, y, layout.fonts.regular, 10.5);
    }

    row.entries.forEach(({ signer, signerWidth }) => {
      let side: 'left' | 'right' = 'left';
      if (row.entries.length === 2) {
        if (signer.role === 'pembina_putra' || signer.role === 'pembantu_putra') side = 'left';
        else if (signer.role === 'pembina_putri' || signer.role === 'pembantu_putri') side = 'right';
      }
      const x = side === 'right' ? layout.width - SIDE_MARGIN - signerWidth : SIDE_MARGIN;
      const bottom = drawSignerBlock(
        layout,
        x,
        signerWidth,
        row.sharedApproval ? y - 13 : y,
        row.sharedApproval ? undefined : signer.approval + ',',
        signer.title,
        signer.name,
        signer.id,
        signer.qr,
        Boolean(signer.stamp),
        'left',
        row.headerHeight,
        row.signatureAreaHeight,
      );
      bottoms.push(bottom);
      rowBottoms.push(bottom);
    });
    layout.y = Math.min(...rowBottoms) - 5;
  }
  if (bottoms.length) layout.y = Math.min(...bottoms) - 5;
}

async function drawTembusan(layout: LetterLayout, surat: GeneratedSurat): Promise<void> {
  if (!surat.includeTembusan || !surat.tembusanList?.length) return;

  const fontSize = 8.5;
  const lineHeight = 9;
  const entries = surat.tembusanList.map((item, index) => `${index + 1}. ${item}`);
  const headingLines = wrapPdfText('Tembusan:', layout.fonts.regular, fontSize, layout.contentWidth);
  const entryLineCount = entries.reduce(
    (total, entry) => total + wrapPdfText(entry, layout.fonts.regular, fontSize, layout.contentWidth).length,
    0,
  );
  const totalLines = headingLines.length + entryLineCount;
  const blockHeight = totalLines * lineHeight;
  const bottomPosition = BOTTOM_SAFE_MARGIN + lineHeight;
  const blockTop = bottomPosition + (totalLines - 1) * lineHeight;
  const gapBeforeBlock = 10;

  // Tembusan ditempatkan di bagian bawah halaman. Jika ruang setelah isi dan
  // seluruh tanda tangan tidak cukup, pindahkan satu blok utuh ke halaman kop baru.
  if (layout.y - gapBeforeBlock < blockTop || blockHeight > layout.height - CONTENT_TOP_FROM_TOP - BOTTOM_SAFE_MARGIN) {
    await layout.addLetterheadPage();
  }

  layout.y = blockTop;
  await layout.paragraph('Tembusan:', {
    size: fontSize,
    font: layout.fonts.regular,
    lineHeight,
    spacingAfter: 0,
  });

  for (const entry of entries) {
    await layout.paragraph(entry, {
      x: SIDE_MARGIN,
      maxWidth: layout.contentWidth,
      size: fontSize,
      lineHeight,
      spacingAfter: 0,
    });
  }
}

export async function createLetterPdf(
  surat: GeneratedSurat,
  assetLoader: PdfAssetLoader = loadLocalAsset,
  onStage: PdfStageCallback = () => undefined,
): Promise<Uint8Array> {
  let stage = 'Memuat PDF kop surat asli';
  try {
    onStage(stage);
    const templateBytes = await assetLoader(LETTERHEAD_ASSET);

    stage = 'Membaca ukuran dan struktur PDF kop surat';
    onStage(stage);
    const templatePdf = await PDFDocument.load(templateBytes);
    const sourcePage = templatePdf.getPage(0);
    const pageSize = sourcePage.getSize();

    stage = 'Menyiapkan dokumen dan menyalin halaman kop';
    onStage(stage);
    const outputPdf = await PDFDocument.create();

    stage = 'Menyiapkan font bawaan PDF (Times Roman)';
    onStage(stage);
    const [regular, bold, italic, boldItalic] = await Promise.all([
      outputPdf.embedFont(StandardFonts.TimesRoman),
      outputPdf.embedFont(StandardFonts.TimesRomanBold),
      outputPdf.embedFont(StandardFonts.TimesRomanItalic),
      outputPdf.embedFont(StandardFonts.TimesRomanBoldItalic),
    ]);

    const layout = new LetterLayout(
      outputPdf,
      templatePdf,
      { regular, bold, italic, boldItalic },
      pageSize,
    );

    stage = 'Membuat halaman pertama dengan kop asli';
    onStage(stage);
    await layout.addLetterheadPage();

    stage = 'Menata identitas surat dan tanggal';
    onStage(stage);
    const identityRows: Array<{ label: string; value: string; bold?: boolean }> = [];
    if (surat.includeNomor) identityRows.push({ label: 'Nomor', value: surat.nomorSurat });
    if (surat.includeLampiran) identityRows.push({ label: 'Lampiran', value: surat.lampiran });
    if (surat.includePerihal) identityRows.push({ label: 'Perihal', value: surat.perihal, bold: true });
    if (surat.includeKeteranganIdentitas) {
      identityRows.push({ label: 'Keterangan', value: surat.keteranganIdentitas });
    }

    if (surat.includeTanggal) {
      layout.drawRight(`${surat.kotaPengesahan || 'Maros'}, ${surat.tanggalSurat}`, layout.y, regular, 12);
    }
    for (const row of identityRows) {
      await layout.labelValueRow({
        label: row.label,
        value: row.value,
        labelWidth: 72,
        maxWidth: layout.contentWidth * 0.58,
        size: 12,
        lineHeight: 16,
        labelFont: regular,
        valueFont: regular,
        rowGap: 2,
      });
    }
    if (!identityRows.length) layout.y -= 16;

    stage = 'Menata penerima dan salam pembuka';
    onStage(stage);
    if (surat.includeKepadaYth && surat.penerimaNama?.trim()) {
      await layout.paragraph('Kepada Yth.', { size: 12, lineHeight: 16, spacingAfter: 0 });
      await layout.richParagraph(surat.penerimaNama.split('\n').map((line) => `**${line}**`).join('\n'), {
        size: 12, lineHeight: 16, spacingAfter: 0,
      });
      await layout.paragraph('di-', { size: 12, lineHeight: 16, spacingAfter: 0 });
      const tempatTujuan = cleanText(surat.penerimaTempat).replace(/^di\s*-?\s*/i, '').replace(/[,\s]+$/, '') || 'Tempat';
      await layout.paragraph(tempatTujuan, {
        x: SIDE_MARGIN + 22, size: 12, lineHeight: 16, spacingAfter: 0,
      });
      layout.y -= 8;
    }

    await layout.paragraph("Assalamu'alaikum warahmatullahi wabarakatuh", {
      size: 12, font: italic, lineHeight: 16, spacingAfter: 2, align: 'center',
    });
    await layout.paragraph('Salam Pramuka,', {
      size: 12, font: regular, lineHeight: 16, spacingAfter: 9, align: 'left',
    });

    stage = 'Menata paragraf isi dan rincian kegiatan';
    onStage(stage);
    await layout.richParagraph(surat.isiParagraf, {
      size: 12, lineHeight: 18, spacingAfter: 9, align: 'justify',
    });

    const bulletRows = [
      { label: 'Hari / Tanggal', value: surat.rincianHariTanggal },
      { label: 'Waktu', value: surat.rincianWaktu },
    ];
    if (surat.includeTempat) {
      bulletRows.push({ label: 'Tempat', value: surat.rincianTempat });
    }
    if (surat.includeKeteranganAcara) {
      bulletRows.push({ label: 'Keterangan', value: surat.rincianKeteranganAcara });
    }
    if (surat.includeKeteranganDetail && surat.rincianKeteranganDetail) {
      bulletRows.push({ label: 'Keterangan', value: surat.rincianKeteranganDetail });
    }

    for (const row of bulletRows) {
      await layout.labelValueRow({
        label: row.label,
        value: row.value,
        x: SIDE_MARGIN,
        labelWidth: 78,
        maxWidth: layout.contentWidth,
        size: 12,
        lineHeight: 17,
        labelFont: regular,
        valueFont: regular,
        rowGap: 2,
      });
    }

    layout.y -= 7;
    await layout.richParagraph(surat.penutupParagraf, {
      size: 12, lineHeight: 18, spacingAfter: 8, align: 'justify',
    });
    await layout.paragraph("Wassalamu'alaikum warahmatullahi wabarakatuh", {
      size: 12, font: italic, lineHeight: 16, spacingAfter: 8, align: 'center',
    });

    stage = 'Menata tanggal pengesahan';
    onStage(stage);
    layout.y -= 8;

    stage = 'Menyematkan QR dan menata tanda tangan';
    onStage(stage);
    const qrImage = surat.digitalSignerIds?.length ? await embedQrCode(outputPdf, surat.qrCodeDataUrl) : undefined;
    await drawSignatures(layout, surat, qrImage);

    stage = 'Menata tembusan surat';
    onStage(stage);
    await drawTembusan(layout, surat);

    stage = 'Menambahkan nomor halaman dan menyimpan PDF';
    onStage(stage);
    await layout.addPageNumbers();
    outputPdf.setTitle(`Surat Pramuka ${surat.nomorSurat}`);
    outputPdf.setAuthor('Pettalopo Mobile');
    outputPdf.setSubject(surat.perihal);
    return await outputPdf.save();
  } catch (error) {
    if (error instanceof PdfExportStageError) throw error;
    throw new PdfExportStageError(stage, error);
  }
}
