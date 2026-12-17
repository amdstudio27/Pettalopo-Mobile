import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { GeneratedSurat } from '../src/components/views/PersuratanAmbalanView';
import { createLetterPdf, type PdfAssetLoader } from '../src/services/pdfLetterGenerator';
import { createActivityReportPdf } from '../src/services/activityReportPdfGenerator';

const loadTestAsset: PdfAssetLoader = async (assetPath) =>
  new Uint8Array(await readFile(path.join(process.cwd(), 'public', assetPath)));

const base: GeneratedSurat = {
  id: 'pdf-self-test',
  nomorSurat: '001/10.035/C/2026',
  nomorUrut: '001',
  perihal: 'Pengujian PDF Surat Resmi',
  lampiran: '1 (Satu) Berkas',
  keteranganIdentitas: '',
  tanggalSurat: '5 November 2026',
  gudepType: '10.035-10.036',
  includeNomor: true,
  includeTanggal: true,
  includePerihal: true,
  includeLampiran: true,
  includeKeteranganIdentitas: false,
  includeKepadaYth: true,
  penerimaNama: 'Kepala SMA Negeri 9 Maros',
  penerimaTempat: 'di - Tempat',
  isiParagraf: 'Dengan hormat, kami mengundang Bapak/Ibu untuk menghadiri kegiatan Pramuka. Mohon kehadiran tepat waktu.',
  bulletStyle: 'titik',
  rincianHariTanggal: 'Sabtu, 21 November 2026',
  rincianWaktu: '08.00 WITA s.d. Selesai',
  includeTempat: true,
  rincianTempat: 'Sanggar Bakti Pramuka SMA Negeri 9 Maros',
  includeKeteranganAcara: true,
  rincianKeteranganAcara: 'Pengujian ekspor PDF',
  penutupParagraf: 'Demikian surat ini kami sampaikan. Terima kasih.',
  includeDewan: true,
  dewanJabatan: 'Pradana Putra',
  dewanNama: 'Amiruddin S.',
  dewanNta: 'NTA. 10.035.001',
  includePembina: true,
  pembinaJabatan: 'Pembina Gugus Depan 10.035',
  pembinaNama: 'Pembina Putra',
  pembinaNip: 'NIP. 19800101 200501 1 001',
  includeKetuaGudep: true,
  ketuaGudepNama: 'Kepala Sekolah',
  ketuaGudepJabatan: 'Kepala Sekolah / Ketua Mabigus (Mabigus Test)',
  ketuaGudepNip: 'NIP. 19700101 199501 1 001',
  metodeTtd: 'biasa',
  digitalSigner: 'pembina_putra',
  digitalSignerName: 'Pembina Putra',
  digitalSignerTitle: 'Pembina Putra Gugus Depan 10.035',
  includeStempel: true,
  includeTembusan: true,
  tembusanList: ['Kepala UPT SMA Negeri 9 Maros', 'Kwartir Ranting Gerakan Pramuka Marusu', 'Arsip Ambalan'],
  createdAt: new Date().toISOString(),
};

async function inspectPdf(bytes: Uint8Array, expectedPages: number, label: string) {
  const document = await PDFDocument.load(bytes);
  assert.equal(document.getPageCount(), expectedPages, label + ': jumlah halaman tidak sesuai');
  for (const page of document.getPages()) {
    const size = page.getSize();
    assert.ok(Math.abs(size.width - 571.5) < 0.1, label + ': lebar halaman berubah');
    assert.ok(Math.abs(size.height - 828) < 0.1, label + ': tinggi halaman berubah');
  }

  const parsed = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pageTexts: string[] = [];
  for (let pageNumber = 1; pageNumber <= parsed.numPages; pageNumber += 1) {
    const page = await parsed.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items.map((item) => ('str' in item ? item.str : '')).join(' ');
    pageTexts.push(text);
    assert.ok(text.includes('GERAKAN PRAMUKA'), label + ': kop tidak ditemukan pada halaman ' + pageNumber);
  }
  assert.ok(pageTexts.join(' ').includes('Pengujian PDF Surat Resmi'), label + ': teks isi tidak bisa diekstrak');
  assert.ok(pageTexts.join(' ').includes('Kepala Sekolah / Ketua Mabigus (Mabigus Test)'), label + ': jabatan Kepala Sekolah harus mengikuti pengaturan Mabigus');
  return pageTexts;

}

const shortBytes = await createLetterPdf(base, loadTestAsset);
const shortPages = await inspectPdf(shortBytes, 2, 'Surat pendek dengan tiga penandatangan');
assert.ok(shortPages[0].includes('Amiruddin S.'), 'Dewan harus tetap berada di halaman pertama');
assert.ok(shortPages[0].includes('Pembina Putra'), 'Pembina harus tetap berada di halaman pertama');
assert.ok(shortPages[1].includes('Kepala Sekolah'), 'Kepala Sekolah harus dapat berpindah sendiri ke halaman berikutnya');
console.log('PASS Uji alur tanda tangan: Dewan dan Pembina di halaman pertama, Kepala Sekolah di halaman berikutnya.');

// Test unsupported characters in fields that are drawn directly (date,
// recipient, signer names), not only in wrapped body paragraphs.
const unicodeBytes = await createLetterPdf({
  ...base,
  tanggalSurat: '5 November 2026 📅',
  penerimaNama: 'Kepala SMA Negeri 9 Maros 😀',
  dewanNama: 'Amiruddin 🧭',
  pembinaNama: 'Pembina Putra 🚀',
  ketuaGudepNama: 'Kepala Sekolah 🎓',
}, loadTestAsset);
const unicodePdf = await pdfjsLib.getDocument({ data: unicodeBytes }).promise;
const unicodeTextParts: string[] = [];
for (let pageNumber = 1; pageNumber <= unicodePdf.numPages; pageNumber += 1) {
  const page = await unicodePdf.getPage(pageNumber);
  const content = await page.getTextContent();
  unicodeTextParts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
}
const unicodeText = unicodeTextParts.join(' ');
assert.ok(unicodeText.includes('Kepala SMA Negeri 9 Maros ?'), 'Karakter tidak didukung pada penerima harus diganti ?');
assert.ok(unicodeText.includes('Amiruddin ?'), 'Karakter tidak didukung pada nama dewan harus diganti ?');
assert.ok(unicodeText.includes('Pembina Putra ?'), 'Karakter tidak didukung pada nama pembina harus diganti ?');
assert.ok(unicodeText.includes('Kepala Sekolah ?'), 'Karakter tidak didukung pada nama ketua gudep harus diganti ?');
console.log('PASS Uji karakter identitas dan tanda tangan: simbol non-WinAnsi diganti ? tanpa menggagalkan ekspor.');

const longBody = Array.from({ length: 70 }, (_, index) =>
  'Paragraf uji nomor ' + (index + 1) + '. Pettalopo Mobile menyusun surat dengan teks asli, ukuran font terukur, dan pergantian halaman otomatis agar setiap baris tetap berada di dalam margin dokumen.'
).join('\n\n');
const longBytes = await createLetterPdf({ ...base, isiParagraf: longBody }, loadTestAsset);
const longDocument = await PDFDocument.load(longBytes);
assert.ok(longDocument.getPageCount() >= 2, 'Surat panjang harus menjadi minimal dua halaman');
await inspectPdf(longBytes, longDocument.getPageCount(), 'Surat panjang dua halaman');
console.log('PASS Uji karakter: font bawaan PDF dan sanitasi karakter non-WinAnsi terpasang pada mesin ekspor.');


const activityReportBase = {
  activityTitle: 'Latihan Gabungan Ambalan',
  activityDate: 'Sabtu, 12 Desember 2026',
  attendanceRows: [
    { memberName: 'Andi Putra', jabatan: 'Pradana', sangga: 'Perintis', attendanceDateTime: '12 Desember 2026, 08.30 WITA', satuan: 'Putra' as const },
    { memberName: 'Siti Putri', jabatan: 'Pemangku Adat', sangga: 'Pelaksana', attendanceDateTime: '12 Desember 2026, 08.45 WITA', satuan: 'Putri' as const },
  ],
  evaluationRows: [
    { memberName: 'Andi Putra', evaluation: 'Materi dan kerja sama berjalan baik. Waktu praktik perlu ditambah.', satuan: 'Putra' as const },
    { memberName: 'Siti Putri', evaluation: 'Kegiatan tertib dan bermanfaat. Perlu lebih banyak praktik lapangan.', satuan: 'Putri' as const },
  ],
};

async function inspectActivityReport(bytes: Uint8Array, kind: 'attendance' | 'evaluation') {
  const document = await PDFDocument.load(bytes);
  assert.equal(document.getPageCount(), 2, kind + ': laporan harus selalu terdiri dari dua halaman Putra dan Putri');
  for (const page of document.getPages()) {
    const size = page.getSize();
    assert.ok(Math.abs(size.width - 595.28) < 0.1, kind + ': lebar halaman harus A4');
    assert.ok(Math.abs(size.height - 841.89) < 0.1, kind + ': tinggi halaman harus A4');
  }
  const parsed = await pdfjsLib.getDocument({ data: bytes }).promise;
  const texts: string[] = [];
  for (let pageNumber = 1; pageNumber <= parsed.numPages; pageNumber += 1) {
    const page = await parsed.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
    texts.push(text);
    assert.ok(text.includes('GERAKAN PRAMUKA'), kind + ': kop surat wajib ada pada kedua halaman');
    assert.ok(text.includes('Latihan Gabungan Ambalan'), kind + ': judul kegiatan wajib dicetak');
    assert.ok(text.includes('Sabtu, 12 Desember 2026'), kind + ': tanggal pelaksanaan wajib dicetak');
  }
  assert.ok(texts[0].includes('Putra'), kind + ': halaman pertama harus Putra');
  assert.ok(texts[1].includes('Putri'), kind + ': halaman kedua harus Putri');
  if (kind === 'attendance') {
    assert.ok(texts[0].includes('DAFTAR HADIR PUTRA'), 'Judul tabel halaman Putra harus DAFTAR HADIR PUTRA');
    assert.ok(texts[1].includes('DAFTAR HADIR PUTRI'), 'Judul tabel halaman Putri harus DAFTAR HADIR PUTRI');
  }
  return texts;
}

const attendanceReportBytes = await createActivityReportPdf({
  kind: 'attendance',
  activityTitle: activityReportBase.activityTitle,
  activityDate: activityReportBase.activityDate,
  attendanceRows: activityReportBase.attendanceRows,
}, loadTestAsset);
const attendanceReportTexts = await inspectActivityReport(attendanceReportBytes, 'attendance');
assert.ok(attendanceReportTexts[0].includes('Andi Putra'), 'Daftar hadir Putra harus masuk halaman pertama');
assert.ok(!attendanceReportTexts[0].includes('Siti Putri'), 'Daftar hadir Putri tidak boleh tercampur pada halaman pertama');
assert.ok(attendanceReportTexts[1].includes('Siti Putri'), 'Daftar hadir Putri harus masuk halaman kedua');
assert.ok(!attendanceReportTexts[1].includes('Andi Putra'), 'Daftar hadir Putra tidak boleh tercampur pada halaman kedua');
assert.ok(attendanceReportTexts[0].includes('Jabatan') && attendanceReportTexts[0].includes('No. HP'), 'Daftar hadir wajib memiliki kolom Jabatan dan No. HP');
assert.ok(attendanceReportTexts[0].includes('Waktu Presensi'), 'Daftar hadir wajib memiliki kolom Waktu Presensi');
console.log('PASS Uji PDF daftar hadir: kop surat, metadata kegiatan, tabel, dan pemisahan Putra/Putri dua halaman.');

const evaluationReportBytes = await createActivityReportPdf({
  kind: 'evaluation',
  activityTitle: activityReportBase.activityTitle,
  activityDate: activityReportBase.activityDate,
  evaluationRows: activityReportBase.evaluationRows,
}, loadTestAsset);
const evaluationReportTexts = await inspectActivityReport(evaluationReportBytes, 'evaluation');
assert.ok(evaluationReportTexts[0].includes('Andi Putra') && evaluationReportTexts[0].includes('Materi dan kerja sama'), 'Evaluasi Putra harus berada pada halaman pertama');
assert.ok(!evaluationReportTexts[0].includes('Siti Putri'), 'Evaluasi Putri tidak boleh tercampur pada halaman pertama');
assert.ok(evaluationReportTexts[1].includes('Siti Putri') && evaluationReportTexts[1].includes('Kegiatan tertib'), 'Evaluasi Putri harus berada pada halaman kedua');
assert.ok(!evaluationReportTexts[1].includes('Andi Putra'), 'Evaluasi Putra tidak boleh tercampur pada halaman kedua');
assert.ok(evaluationReportTexts[0].includes('Nama Lengkap') && evaluationReportTexts[0].includes('Evaluasi'), 'Evaluasi wajib memiliki kolom Nama Lengkap dan Evaluasi');
console.log('PASS Uji PDF evaluasi: kop surat, metadata kegiatan, tabel, dan pemisahan Putra/Putri dua halaman.');

const guestAttendanceRows = [
  { memberName: 'Anggota Putra 1', jabatan: 'Pradana', nomorHp: '081111111111', attendanceDateTime: '17 Desember 2026, 08.00 WITA', satuan: 'Putra' as const },
  { memberName: 'Anggota Putra 2', jabatan: 'Kerani', nomorHp: '081111111112', attendanceDateTime: '17 Desember 2026, 08.01 WITA', satuan: 'Putra' as const },
  { memberName: 'Anggota Putra 3', jabatan: 'Anggota', nomorHp: '081111111113', attendanceDateTime: '17 Desember 2026, 08.02 WITA', satuan: 'Putra' as const },
  { memberName: 'Anggota Putra 4', jabatan: 'Anggota', nomorHp: '081111111114', attendanceDateTime: '17 Desember 2026, 08.03 WITA', satuan: 'Putra' as const },
  { memberName: 'Anggota Putri 1', jabatan: 'Pemangku Adat', nomorHp: '081111111115', attendanceDateTime: '17 Desember 2026, 08.04 WITA', satuan: 'Putri' as const },
  { memberName: 'Anggota Putri 2', jabatan: 'Anggota', nomorHp: '081111111116', attendanceDateTime: '17 Desember 2026, 08.05 WITA', satuan: 'Putri' as const },
  { memberName: 'Anggota Putri 3', jabatan: 'Anggota', nomorHp: '081111111117', attendanceDateTime: '17 Desember 2026, 08.06 WITA', satuan: 'Putri' as const },
  { memberName: 'Tamu Putra 1', jabatan: 'Ketua Panitia', nomorHp: '082222222221', attendanceDateTime: '17 Desember 2026, 08.07 WITA', satuan: 'Putra' as const },
  { memberName: 'Tamu Putra 2', jabatan: 'Pembina', nomorHp: '082222222222', attendanceDateTime: '17 Desember 2026, 08.08 WITA', satuan: 'Putra' as const },
  { memberName: 'Tamu Putri 1', jabatan: 'Orang Tua/Wali', nomorHp: '082222222223', attendanceDateTime: '17 Desember 2026, 08.09 WITA', satuan: 'Putri' as const },
];
const guestAttendanceBytes = await createActivityReportPdf({
  kind: 'attendance',
  activityTitle: 'Rapat Tamu Undangan',
  activityDate: 'Kamis, 17 Desember 2026',
  attendanceRows: guestAttendanceRows,
}, loadTestAsset);
const guestAttendanceParsed = await pdfjsLib.getDocument({ data: guestAttendanceBytes }).promise;
assert.equal(guestAttendanceParsed.numPages, 2, 'Tamu harus digabung dalam dua halaman Putra dan Putri, bukan halaman Tamu terpisah');
const guestPageTexts: string[] = [];
for (let pageNumber = 1; pageNumber <= guestAttendanceParsed.numPages; pageNumber += 1) {
  const page = await guestAttendanceParsed.getPage(pageNumber);
  const content = await page.getTextContent();
  guestPageTexts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
}
assert.ok(guestPageTexts[0].includes('Anggota Putra 1') && guestPageTexts[0].includes('Tamu Putra 1') && guestPageTexts[0].includes('Tamu Putra 2'), 'Anggota dan tamu Putra harus berada dalam tabel Putra yang sama');
assert.ok(guestPageTexts[1].includes('Anggota Putri 1') && guestPageTexts[1].includes('Tamu Putri 1'), 'Anggota dan tamu Putri harus berada dalam tabel Putri yang sama');
assert.ok(!guestPageTexts[0].includes('Tamu Putri 1') && !guestPageTexts[1].includes('Tamu Putra 1'), 'Data Putra dan Putri tidak boleh tercampur');
assert.ok(guestPageTexts[0].includes('No. HP') && guestPageTexts[0].includes('Waktu Presensi'), 'Kolom laporan gabungan harus mengikuti standar daftar hadir');
console.log('PASS Uji PDF gabungan anggota dan QR: 7 anggota + 3 tamu masuk dua tabel Putra/Putri dengan kolom seragam.');

const combinedAttendanceBytes = await createActivityReportPdf({
  kind: 'attendance',
  activityTitle: 'Daftar Hadir Terpilih',
  activityDate: '-',
  activities: [
    {
      activityTitle: 'Rapat Dewan Ambalan',
      activityDate: 'Senin, 14 Desember 2026',
      attendanceRows: [
        { memberName: 'Anggota Rapat', jabatan: 'Pradana', sangga: 'Perintis', attendanceDateTime: '14 Desember 2026, 08.00 WITA', satuan: 'Putra' },
      ],
    },
    {
      activityTitle: 'Rapat Sangga',
      activityDate: 'Selasa, 15 Desember 2026',
      attendanceRows: [
        { memberName: 'Anggota Sangga', jabatan: 'Anggota', sangga: 'Pelaksana', attendanceDateTime: '15 Desember 2026, 09.00 WITA', satuan: 'Putri' },
      ],
    },
  ],
}, loadTestAsset);
const combinedAttendanceDocument = await PDFDocument.load(combinedAttendanceBytes);
assert.equal(combinedAttendanceDocument.getPageCount(), 4, 'Dua presensi terpilih harus digabung menjadi satu PDF empat halaman');
const combinedAttendanceParsed = await pdfjsLib.getDocument({ data: combinedAttendanceBytes }).promise;
const combinedAttendanceTexts: string[] = [];
for (let pageNumber = 1; pageNumber <= combinedAttendanceParsed.numPages; pageNumber += 1) {
  const page = await combinedAttendanceParsed.getPage(pageNumber);
  const content = await page.getTextContent();
  combinedAttendanceTexts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
}
assert.ok(combinedAttendanceTexts[0].includes('Rapat Dewan Ambalan') && combinedAttendanceTexts[1].includes('Rapat Dewan Ambalan'), 'Presensi pertama harus memiliki halaman Putra dan Putri');
assert.ok(combinedAttendanceTexts[2].includes('Rapat Sangga') && combinedAttendanceTexts[3].includes('Rapat Sangga'), 'Presensi kedua harus memiliki halaman Putra dan Putri');
assert.ok(combinedAttendanceTexts.every((text) => text.includes('GERAKAN PRAMUKA')), 'Setiap halaman PDF gabungan harus memiliki kop surat');
console.log('PASS Uji PDF gabungan: beberapa presensi tercetak dalam satu berkas dengan halaman Putra/Putri masing-masing.');
