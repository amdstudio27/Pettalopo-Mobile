import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { LETTERHEAD_ASSET, type PdfAssetLoader } from './pdfLetterGenerator';

export interface ActivityAttendanceReportRow {
  memberName: string;
  jabatan: string;
  sangga: string;
  attendanceDateTime: string;
  nomorHp?: string;
  satuan: 'Putra' | 'Putri' | 'Tamu';
}

export interface ActivityEvaluationReportRow {
  memberName: string;
  evaluation: string;
  satuan: 'Putra' | 'Putri';
}

export interface ActivityReportInput {
  kind: 'attendance' | 'evaluation';
  activityTitle: string;
  activityDate: string;
  attendanceRows?: ActivityAttendanceReportRow[];
  evaluationRows?: ActivityEvaluationReportRow[];
  unclassifiedCount?: number;
  activities?: Array<{
    activityTitle: string;
    activityDate: string;
    attendanceRows?: ActivityAttendanceReportRow[];
    evaluationRows?: ActivityEvaluationReportRow[];
    unclassifiedCount?: number;
  }>;
}

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const SIDE_MARGIN = 2.5 * 72 / 2.54;
const TOP_CONTENT = 144;
const BOTTOM_MARGIN = 34;
const BLACK = rgb(0, 0, 0);
const GRID = rgb(0.25, 0.25, 0.25);
const HEADER_FILL = rgb(0.93, 0.94, 0.95);

async function loadLetterhead(assetPath: string): Promise<Uint8Array> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const response = await fetch(`${baseUrl}${assetPath}`, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`Kop surat gagal dimuat (HTTP ${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

function safePdfText(value: string): string {
  return String(value || '-')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\xFF]/g, '?');
}

function wrapText(value: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const paragraphs = safePdfText(value).split(/\r?\n/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : ['-'];
}

function drawCellText(
  page: ReturnType<PDFDocument['addPage']>,
  text: string,
  x: number,
  topY: number,
  width: number,
  font: PDFFont,
  size: number,
  lineHeight: number,
  padding = 4,
): string[] {
  const lines = wrapText(text, font, size, width - padding * 2);
  lines.forEach((line, index) => {
    page.drawText(line, {
      x: x + padding,
      y: topY - padding - size - index * lineHeight,
      size,
      font,
      color: BLACK,
    });
  });
  return lines;
}

export async function createActivityReportPdf(
  input: ActivityReportInput,
  assetLoader: PdfAssetLoader = loadLetterhead,
): Promise<Uint8Array> {
  const template = await PDFDocument.load(await assetLoader(LETTERHEAD_ASSET));
  const output = await PDFDocument.create();
  const [regular, bold] = await Promise.all([
    output.embedFont(StandardFonts.TimesRoman),
    output.embedFont(StandardFonts.TimesRomanBold),
  ]);
  const sourcePage = template.getPage(0);
  const sourceSize = sourcePage.getSize();
  const width = A4_WIDTH;
  const height = A4_HEIGHT;
  const scale = Math.min(width / sourceSize.width, height / sourceSize.height);
  const letterheadWidth = sourceSize.width * scale;
  const letterheadHeight = sourceSize.height * scale;
  const [letterhead] = await output.embedPdf(template, [0]);
  const contentWidth = width - SIDE_MARGIN * 2;
  const heading = input.kind === 'attendance' ? 'DAFTAR HADIR' : 'EVALUASI KEGIATAN';
  const reportItems = input.activities?.length ? input.activities.map((activity) => ({ ...input, ...activity })) : [input];
  const reportUnits = reportItems.map((report) =>
    input.kind === 'attendance' && (report.attendanceRows || []).some((row) => row.satuan === 'Tamu')
      ? ['Putra', 'Putri', 'Tamu'] as const
      : ['Putra', 'Putri'] as const
  );
  const totalPages = reportUnits.reduce((total, units) => total + units.length, 0);
  let pageNumber = 0;

  for (let reportIndex = 0; reportIndex < reportItems.length; reportIndex += 1) {
  const report = reportItems[reportIndex];
  for (const satuan of reportUnits[reportIndex]) {
    pageNumber += 1;
    const page = output.addPage([width, height]);
    page.drawPage(letterhead, {
      x: (width - letterheadWidth) / 2,
      y: (height - letterheadHeight) / 2,
      width: letterheadWidth,
      height: letterheadHeight
    });
    let y = height - TOP_CONTENT;

    const headingSize = 14;
    const headingWidth = bold.widthOfTextAtSize(heading, headingSize);
    page.drawText(heading, {
      x: (width - headingWidth) / 2,
      y,
      size: headingSize,
      font: bold,
      color: BLACK,
    });
    y -= 26;

    const metadata = [
      ['Kegiatan', report.activityTitle],
      ['Hari/Tanggal', report.activityDate],
      ['Satuan', satuan],
    ];
    for (const [label, value] of metadata) {
      const safeValue = safePdfText(value);
      page.drawText(`${label} :`, { x: SIDE_MARGIN, y, size: 9, font: bold, color: BLACK });
      const labelWidth = bold.widthOfTextAtSize(`${label} :`, 9);
      const valueLines = wrapText(safeValue, regular, 9, contentWidth - labelWidth - 8);
      valueLines.forEach((line, index) => {
        page.drawText(line, {
          x: SIDE_MARGIN + labelWidth + 8,
          y: y - index * 11,
          size: 9,
          font: regular,
          color: BLACK,
        });
      });
      y -= Math.max(14, valueLines.length * 11 + 2);
    }
    y -= 7;

    const rows = input.kind === 'attendance'
      ? (report.attendanceRows || []).filter((row) => row.satuan === satuan).map((row, index) => [
          String(index + 1), row.memberName, row.jabatan, row.sangga, row.nomorHp || '-', row.attendanceDateTime,
        ])
      : (report.evaluationRows || []).filter((row) => row.satuan === satuan).map((row, index) => [
          String(index + 1), row.memberName, row.evaluation,
        ]);

    const columns = input.kind === 'attendance'
      ? [
          { title: 'No.', width: 25 },
          { title: 'Nama Lengkap', width: 95 },
          { title: 'Jabatan', width: 70 },
          { title: 'Sangga', width: 55 },
          { title: 'Nomor HP', width: 70 },
          { title: 'Waktu Absensi (Tanggal dan Jam)', width: contentWidth - 315 },
        ]
      : [
          { title: 'No.', width: 25 },
          { title: 'Nama Lengkap', width: 125 },
          { title: 'Evaluasi', width: contentWidth - 150 },
        ];

    const drawTable = (fontSize: number) => {
      const lineHeight = fontSize * 1.18;
      const padding = 4;
      const headerLines = columns.map((column) => wrapText(column.title, bold, 7.5, column.width - padding * 2));
      const headerHeight = Math.max(24, ...headerLines.map((lines) => lines.length * 9 + 8));
      page.drawRectangle({
        x: SIDE_MARGIN,
        y: y - headerHeight,
        width: contentWidth,
        height: headerHeight,
        color: HEADER_FILL,
        borderColor: GRID,
        borderWidth: 0.6,
      });
      let x = SIDE_MARGIN;
      columns.forEach((column, index) => {
        drawCellText(page, column.title, x, y, column.width, bold, 7.5, 9, padding);
        x += column.width;
        if (index < columns.length - 1) {
          page.drawLine({ start: { x, y }, end: { x, y: y - headerHeight }, thickness: 0.5, color: GRID });
        }
      });
      y -= headerHeight;

      const tableRows = rows.length ? rows : [['-', 'Belum ada data', ...(input.kind === 'attendance' ? ['-', '-', '-', '-'] : [''])]];
      for (const row of tableRows) {
        const wrapped = row.map((value, index) => wrapText(value, regular, fontSize, columns[index].width - padding * 2));
        const rowHeight = Math.max(19, ...wrapped.map((lines) => lines.length * lineHeight + padding * 2));
        let cellX = SIDE_MARGIN;
        row.forEach((value, index) => {
          page.drawRectangle({
            x: cellX,
            y: y - rowHeight,
            width: columns[index].width,
            height: rowHeight,
            borderColor: GRID,
            borderWidth: 0.45,
          });
          drawCellText(page, value, cellX, y, columns[index].width, regular, fontSize, lineHeight, padding);
          cellX += columns[index].width;
        });
        y -= rowHeight;
      }
    };

    const availableHeight = y - BOTTOM_MARGIN;
    let fontSize = input.kind === 'attendance' ? 8.5 : 8;
    const estimateHeight = (size: number) => {
      const lineHeight = size * 1.18;
      const padding = 8;
      const header = Math.max(24, ...columns.map((column) => wrapText(column.title, bold, 7.5, column.width - 8).length * 9 + 8));
      const dataRows = rows.length ? rows : [['-', 'Belum ada data', ...(input.kind === 'attendance' ? ['-', '-', '-', '-'] : [''])]];
      return header + dataRows.reduce((total, row) => total + Math.max(19, ...row.map((value, index) =>
        wrapText(value, regular, size, columns[index].width - 8).length * lineHeight + padding
      )), 0);
    };
    while (estimateHeight(fontSize) > availableHeight && fontSize > 4.5) fontSize -= 0.25;
    drawTable(fontSize);

    if (report.unclassifiedCount) {
      page.drawText(
        `Catatan: ${report.unclassifiedCount} data tidak dapat dikelompokkan karena satuan anggota tidak tersedia.`,
        { x: SIDE_MARGIN, y: BOTTOM_MARGIN - 12, size: 6.5, font: regular, color: BLACK },
      );
    }
    page.drawText(`Halaman ${pageNumber} dari ${totalPages}`, {
      x: width - SIDE_MARGIN - 58,
      y: 20,
      size: 7,
      font: regular,
      color: BLACK,
    });
  }
  }

  output.setTitle(`${heading} - ${reportItems.length === 1 ? reportItems[0].activityTitle : reportItems.length + ' Presensi'}`);
  output.setAuthor('Pettalopo Mobile');
  output.setSubject(`Laporan resmi kegiatan ${input.activityTitle}`);
  return output.save();
}
