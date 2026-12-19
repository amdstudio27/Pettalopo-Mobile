import React, { useState, useRef } from 'react';
import { 
  Sparkles, 
  FileText, 
  BookOpen, 
  Download, 
  CheckCircle2, 
  Search, 
  FileUp, 
  Clock,
  Layers,
  FileCheck,
  Copy,
  Check,
  BookMarked,
  Eye,
  Info,
  Loader2,
  AlertCircle,
  GraduationCap
} from 'lucide-react';
import { MateriBelajar } from '../../types';
import { extractTextFromPdf, formatMateriCantik } from '../../utils/pdfExtractor';

interface RuangBelajarViewProps {
  onBack?: () => void;
}

const polmekbinPenegakMateri: MateriBelajar = {
  id: 'mat-polmekbin-penegak-2013',
  judul: 'Peta Jalan Biar Nggak Salah Arah di Ambalan',
  kategori: 'Kepramukaan',
  tipeFormat: 'ai_generated',
  jumlahHalaman: 3,
  totalKata: 430,
  estimasiMenitBaca: 4,
  isiMateriOriginal: `POLA DAN MEKANISME PEMBINAAN PRAMUKA PENEGAK (POLMEKBIN)

Memasuki usia Penegak (16–20 tahun) merupakan tahap peralihan dari peserta didik yang mengikuti kegiatan menjadi pribadi yang mulai belajar memimpin dan memikul tanggung jawab. Arah pembinaan ini dirangkum dalam Pola dan Mekanisme Pembinaan Pramuka Penegak (Polmekbin), berdasarkan Keputusan Kwartir Nasional Gerakan Pramuka Nomor 176 Tahun 2013.

Pola merupakan kerangka kegiatan pembinaan, sedangkan mekanisme adalah tahapan proses yang terarah. Pembinaan berlangsung melalui gugus depan (Ambalan), Satuan Karya Pramuka (Saka), dan kwartir dengan menerapkan Sistem Among, Prinsip Dasar Kepramukaan, serta Metode Kepramukaan.

SASARAN PEMBINAAN

Pembinaan Penegak mengembangkan lima ranah: spiritual, emosional, sosial, intelektual, dan fisik. Prosesnya didukung oleh SKU, SKK, dan SPG. Hasil pembinaan antara lain terlihat dari kemampuan untuk:
• Melaksanakan ibadah secara teratur, bersyukur, dan menghormati keyakinan orang lain.
• Membangun komunikasi yang sehat dengan keluarga dan masyarakat.
• Mengenali serta mengendalikan emosi diri sendiri dan menghargai perasaan orang lain.

TAHAPAN PERJALANAN DI AMBALAN

1. TAMU AMBALAN
Masa pengenalan dan adaptasi paling lama tiga bulan. Tamu Ambalan mengikuti latihan rutin, mengenal kehidupan Ambalan, dan menyesuaikan diri dengan adat yang berlaku.

2. CALON PENEGAK
Ditetapkan melalui upacara sederhana dan dialog. Masa calon sekurang-kurangnya enam bulan. Calon Penegak memiliki hak bicara tetapi belum memiliki hak suara, menyelesaikan SKU Bantara, serta mendapat pendamping kanan untuk penguatan moral dan pendamping kiri untuk keterampilan.

3. PENEGAK BANTARA
Dilantik setelah menyelesaikan SKU Bantara dan mengucapkan Tri Satya. Pada tahap ini Penegak mulai mengabdi, menempuh SKK, dapat mengikuti pembinaan di Saka tanpa meninggalkan gugus depan, dan mempersiapkan diri menuju tingkat Laksana.

4. PENEGAK LAKSANA
Dicapai setelah menyelesaikan SKU Laksana dan mengulang janji Tri Satya. Penegak Laksana mengembangkan kepemimpinan melalui kegiatan bakti, memperdalam SKK dan kegiatan Saka, mengikuti kursus, serta membantu membina Pramuka Siaga dan Penggalang.

PERJALANAN LANJUTAN

Pembinaan dapat berlanjut menuju Pramuka Penegak Garuda. Menjelang usia sekitar 21 tahun, seorang Penegak mulai mempersiapkan peran berikutnya di masyarakat, melanjutkan ke golongan Pandega, atau mengambil peran sebagai Pembina sesuai ketentuan dan kesiapan dirinya.

MENJAGA LATIHAN TETAP HIDUP

Tantangan zaman dijawab melalui kemitraan, pendidikan yang efektif, dan kegiatan inovatif berbasis potensi lokal. Di gugus depan, kegiatan dapat berupa kewirausahaan, pelestarian lingkungan, Pramuka Peduli, napak tilas, pengembaraan, forum Penegak, dan kegiatan prestasi.

Pada tingkat kwartir, kesempatan pengembangan dapat berupa LPK, KPDK, Raimuna, Perkemahan Wirakarya, Musppanitra, Jota-Joti, serta pelatihan SAR. Seluruh kegiatan perlu ditopang evaluasi, pemutakhiran data potensi, dan standar latihan yang terarah agar pembinaan Ambalan tetap relevan.

PENUTUP

Polmekbin bukan sekadar urutan kenaikan tingkat. Polmekbin adalah peta proses pembinaan agar setiap Penegak tumbuh bertahap: mengenal Ambalan, membentuk karakter, mengasah kecakapan, mengabdi, dan siap mengambil tanggung jawab yang lebih besar.`,
  isiMateriAi: `## Polmekbin Penegak: peta jalan pembinaan

Memasuki usia Penegak (16–20 tahun) merupakan tahap peralihan dari peserta didik yang mengikuti kegiatan menjadi pribadi yang mulai belajar memimpin dan memikul tanggung jawab. Arah pembinaan ini dirangkum dalam **Pola dan Mekanisme Pembinaan Pramuka Penegak (Polmekbin)** berdasarkan Keputusan Kwartir Nasional Gerakan Pramuka Nomor 176 Tahun 2013.

**Pola** merupakan kerangka kegiatan pembinaan, sedangkan **mekanisme** adalah tahapan proses yang terarah. Pembinaan berlangsung melalui gugus depan (Ambalan), Satuan Karya Pramuka (Saka), dan kwartir dengan menerapkan Sistem Among, Prinsip Dasar Kepramukaan, serta Metode Kepramukaan.

## Sasaran pembinaan

Pembinaan Penegak mengembangkan lima ranah: spiritual, emosional, sosial, intelektual, dan fisik. Prosesnya didukung oleh SKU, SKK, dan SPG. Hasil pembinaan antara lain terlihat dari kemampuan untuk:

- Melaksanakan ibadah secara teratur, bersyukur, dan menghormati keyakinan orang lain.
- Membangun komunikasi yang sehat dengan keluarga dan masyarakat.
- Mengenali serta mengendalikan emosi diri sendiri dan menghargai perasaan orang lain.

## Tahapan perjalanan di Ambalan

### 1. Tamu Ambalan
Masa pengenalan dan adaptasi paling lama **tiga bulan**. Tamu Ambalan mengikuti latihan rutin, mengenal kehidupan Ambalan, dan menyesuaikan diri dengan adat yang berlaku.

### 2. Calon Penegak
Ditetapkan melalui upacara sederhana dan dialog. Masa calon sekurang-kurangnya **enam bulan**. Calon Penegak memiliki hak bicara tetapi belum memiliki hak suara, menyelesaikan SKU Bantara, serta mendapat pendamping kanan untuk penguatan moral dan pendamping kiri untuk keterampilan.

### 3. Penegak Bantara
Dilantik setelah menyelesaikan SKU Bantara dan mengucapkan Tri Satya. Pada tahap ini Penegak mulai mengabdi, menempuh SKK, dapat mengikuti pembinaan di Saka tanpa meninggalkan gugus depan, dan mempersiapkan diri menuju tingkat Laksana.

### 4. Penegak Laksana
Dicapai setelah menyelesaikan SKU Laksana dan mengulang janji Tri Satya. Penegak Laksana mengembangkan kepemimpinan melalui kegiatan bakti, memperdalam SKK dan kegiatan Saka, mengikuti kursus, serta membantu membina Pramuka Siaga dan Penggalang.

## Perjalanan lanjutan

Pembinaan dapat berlanjut menuju **Pramuka Penegak Garuda**. Menjelang usia sekitar 21 tahun, seorang Penegak mulai mempersiapkan peran berikutnya di masyarakat, melanjutkan ke golongan Pandega, atau mengambil peran sebagai Pembina sesuai ketentuan dan kesiapan dirinya.

## Menjaga latihan tetap hidup

Tantangan zaman dijawab melalui kemitraan, pendidikan yang efektif, dan kegiatan inovatif berbasis potensi lokal.

Di gugus depan, kegiatan dapat berupa kewirausahaan, pelestarian lingkungan, Pramuka Peduli, napak tilas, pengembaraan, forum Penegak, dan kegiatan prestasi.

Pada tingkat kwartir, kesempatan pengembangan dapat berupa LPK, KPDK, Raimuna, Perkemahan Wirakarya, Musppanitra, Jota-Joti, serta pelatihan SAR. Seluruh kegiatan perlu ditopang evaluasi, pemutakhiran data potensi, dan standar latihan yang terarah agar pembinaan Ambalan tetap relevan.

## Penutup

Polmekbin bukan sekadar urutan kenaikan tingkat. Polmekbin adalah peta proses pembinaan agar setiap Penegak tumbuh bertahap: mengenal Ambalan, membentuk karakter, mengasah kecakapan, mengabdi, dan siap mengambil tanggung jawab yang lebih besar.`,
  ringkasan: 'Panduan tahapan pembinaan Penegak berdasarkan Polmekbin: mulai dari Tamu Ambalan, Calon Penegak, Bantara, Laksana, hingga persiapan pengabdian lanjutan.',
  poinPenting: [
    'Pembinaan Penegak mengembangkan ranah spiritual, emosional, sosial, intelektual, dan fisik.',
    'Tamu Ambalan menjalani masa pengenalan paling lama tiga bulan.',
    'Calon Penegak menjalani masa sekurang-kurangnya enam bulan dan menuntaskan SKU Bantara.',
    'Penegak Bantara dan Laksana melanjutkan pembinaan melalui pengabdian, SKK, Saka, dan kegiatan kepemimpinan.',
    'Kegiatan Ambalan perlu relevan dengan potensi lokal dan dievaluasi secara berkala.'
  ],
  tipsPramuka: [
    'Gunakan tahapan ini sebagai panduan pembinaan, bukan sekadar formalitas kenaikan tingkat.',
    'Sesuaikan kegiatan latihan dengan kebutuhan anggota dan potensi lingkungan Ambalan.'
  ],
  tanggalDibuat: '2026-12-19',
  penulis: 'Ruang Belajar Ambalan'
};

export const RuangBelajarView: React.FC<RuangBelajarViewProps> = ({ onBack }) => {
  const [materiList, setMateriList] = useState<MateriBelajar[]>(() => {
    const saved = localStorage.getItem('ambalan_ruang_belajar_v3');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as MateriBelajar[];
        return [polmekbinPenegakMateri, ...parsed.filter((item) => item.id !== polmekbinPenegakMateri.id)];
      } catch {}
    }
    return [
      polmekbinPenegakMateri,
      {
        id: 'mat-1',
        judul: 'Buku Pedoman Adat Ambalan & Kepemimpinan Penegak',
        kategori: 'Sejarah & Adat',
        tipeFormat: 'ai_generated',
        jumlahHalaman: 3,
        totalKata: 480,
        estimasiMenitBaca: 3,
        isiMateriOriginal: `ADAT AMBALAN LA SURULLAH PETTA LOPO
GUGUS DEPAN 10-035 (PUTRA) & 10-036 (PUTRI)

BAB I: DASAR HUKUM DAN PRINSIP DASAR
Adat Ambalan adalah seperangkat norma, nilai kehormatan, dan tata tertib yang disepakati secara musyawarah oleh seluruh warga Ambalan La Surullah Petta Lopo. Adat ini bertujuan membina budi pekerti luhur, kemandirian, dan keteguhan jiwa kepemimpinan kesatria.

BAB II: PENGHAYATAN FALSAFAH SIRI' NA PACCE
Setiap warga ambalan wajib menjunjung tinggi falsafah budaya Bugis-Makassar:
1. Siri' (Harga Diri & Kehormatan): Rasa malu yang mendalam jika melanggar janji Tri Satya dan Dasa Darma Pramuka, serta tekad menjaga marwah sangga dan ambalan.
2. Pacce (Solidaritas & Empati): Kepedulian tanpa pamrih kepada sesama rekan ambalan yang tertimpa kesulitan atau kesusahan. Berat sama dipikul, ringan sama dijinjing.

BAB III: TATA TERTIB UPACARA DAN SANGGAR
1. Setiap anggota yang memasuki Sanggar Bakti wajib mengenakan pakaian rapi dan mengucapkan salam ambalan.
2. Tongkat, bendera ambalan, dan pusaka adat wajib dirawat dengan penuh kehormatan oleh Pemangku Adat.
3. Seluruh perselisihan antar anggota diselesaikan melalui musyawarah dewan kehormatan dengan prinsip tabayyun dan kekeluargaan.`,
        isiMateriAi: `### BAB I: DASAR HUKUM DAN PRINSIP DASAR
Adat Ambalan adalah seperangkat norma, nilai kehormatan, dan tata tertib yang disepakati secara musyawarah oleh seluruh warga Ambalan La Surullah Petta Lopo. Adat ini bertujuan membina budi pekerti luhur, kemandirian, dan keteguhan jiwa kepemimpinan kesatria.

### BAB II: PENGHAYATAN FALSAFAH SIRI' NA PACCE
Setiap warga ambalan wajib menjunjung tinggi falsafah budaya Bugis-Makassar:

• 1. Siri' (Harga Diri & Kehormatan): Rasa malu yang mendalam jika melanggar janji Tri Satya dan Dasa Darma Pramuka, serta tekad menjaga marwah sangga dan ambalan.
• 2. Pacce (Solidaritas & Empati): Kepedulian tanpa pamrih kepada sesama rekan ambalan yang tertimpa kesulitan atau kesusahan. Berat sama dipikul, ringan sama dijinjing.

### BAB III: TATA TERTIB UPACARA DAN SANGGAR
• 1. Setiap anggota yang memasuki Sanggar Bakti wajib mengenakan pakaian rapi dan mengucapkan salam ambalan.
• 2. Tongkat, bendera ambalan, dan pusaka adat wajib dirawat dengan penuh kehormatan oleh Pemangku Adat.
• 3. Seluruh perselisihan antar anggota diselesaikan melalui musyawarah dewan kehormatan dengan prinsip tabayyun dan kekeluargaan.`,
        ringkasan: 'Adat Ambalan adalah norma kehormatan yang mengintegrasikan Tri Satya, Dasa Darma, dan falsafah kesatria Siri\' na Pacce untuk membentuk karakter kepemimpinan Pramuka Penegak.',
        poinPenting: [
          'Adat disepakati secara musyawarah mufakat demi membina keluhuran budi pekerti',
          'Siri\' menanamkan integritas moral dan pantang melanggar sumpah pramuka',
          'Pacce memupuk solidaritas, persaudaraan, dan empati tanpa pamrih di sangga',
          'Tata tertib sanggar dan pusaka dijaga dengan penuh ketertiban oleh Pemangku Adat'
        ],
        tipsPramuka: [
          'Terapkan sikap hormat kepada yang lebih tua dan ayomi adik-adik penegak',
          'Jadikan musyawarah sebagai jalan utama setiap kali terjadi silang pendapat'
        ],
        tanggalDibuat: '2026-10-28',
        penulis: 'Dewan Kehormatan Ambalan'
      },
      {
        id: 'mat-2',
        judul: 'Modul Navigasi Darat: Kompas Bidik & Peta Topografi',
        kategori: 'Kepramukaan',
        tipeFormat: 'ai_generated',
        jumlahHalaman: 2,
        totalKata: 320,
        estimasiMenitBaca: 2,
        isiMateriOriginal: `PANDUAN NAVIGASI LAPANGAN PENEGAK

1. PENGERTIAN KOMPAS BIDIK
Kompas bidik adalah alat navigasi yang digunakan untuk menentukan arah mata angin dan membidik sasaran medan di alam terbuka dengan akurasi derajat tertentu.

2. CARA MEMBIDIK SASARAN
A. Buka penutup kompas tegak lurus ke atas.
B. Masukkan jempol ke dalam cincin pengait.
C. Dekatkan lensa pembidik ke mata dan arahkan kawat pembidik tepat ke objek sasaran medan (pohon besar, puncak bukit, dll).
D. Baca angka derajat pada piringan kompas melalui prisma pembesar.

3. RUMUS BACK AZIMUTH
Jika sudut bidik (Azimuth) < 180°, maka Back Azimuth = Azimuth + 180°.
Jika sudut bidik (Azimuth) > 180°, maka Back Azimuth = Azimuth - 180°.`,
        isiMateriAi: `### 1. PENGERTIAN KOMPAS BIDIK
Kompas bidik adalah alat navigasi yang digunakan untuk menentukan arah mata angin dan membidik sasaran medan di alam terbuka dengan akurasi derajat tertentu.

### 2. CARA MEMBIDIK SASARAN
• A. Buka penutup kompas tegak lurus ke atas.
• B. Masukkan jempol ke dalam cincin pengait.
• C. Dekatkan lensa pembidik ke mata dan arahkan kawat pembidik tepat ke objek sasaran medan (pohon besar, puncak bukit, dll).
• D. Baca angka derajat pada piringan kompas melalui prisma pembesar.

### 3. RUMUS BACK AZIMUTH
• Jika sudut bidik (Azimuth) < 180°, maka Back Azimuth = Azimuth + 180°.
• Jika sudut bidik (Azimuth) > 180°, maka Back Azimuth = Azimuth - 180°.`,
        ringkasan: 'Panduan operasional penggunaan kompas bidik medan dan perhitungan sudut azimuth serta back azimuth untuk penjelajahan alam bebas.',
        poinPenting: [
          'Kompas bidik menentukan sudut derajat objek terhadap arah utara magnetis',
          'Posisi jempol pada cincin menjaga stabilitas kompas saat proses membidik',
          'Rumus Back Azimuth dipakai untuk menentukan arah pulang atau jalur balik'
        ],
        tipsPramuka: [
          'Hindarkan kompas dari benda logam, sabuk besi, atau gawai elektronik saat membidik',
          'Selalu verifikasi koordinat medan sebelum sangga memulai perjalanan malam'
        ],
        tanggalDibuat: '2026-10-29',
        penulis: 'Seksi Giat Operasional'
      }
    ];
  });

  const [activeMateri, setActiveMateri] = useState<MateriBelajar | null>(null);
  const [activeTabMode, setActiveTabMode] = useState<'ai' | 'original' | 'pdf'>('ai');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');

  // Reader Settings
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [hasCopied, setHasCopied] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReadingPdf, setIsReadingPdf] = useState(false);
  const [pdfReadProgress, setPdfReadProgress] = useState('');
  const [isProcessingAi, setIsProcessingAi] = useState(false);

  // Form Inputs
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState('Kepramukaan');
  const [tipePilihan, setTipePilihan] = useState<'ai_generated' | 'original'>('ai_generated');
  const [isiTeks, setIsTeks] = useState('');
  const [penulis, setPenulis] = useState('Dewan Ambalan');
  
  // Uploaded PDF info
  const [uploadedPdf, setUploadedPdf] = useState<{
    dataUrl: string;
    fileName: string;
    fileSize: string;
    numPages?: number;
    wordCount?: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Salin isi materi
  const handleCopyText = () => {
    if (!activeMateri) return;
    const content = activeTabMode === 'original' 
      ? (activeMateri.isiMateriOriginal || '') 
      : (activeMateri.isiMateriAi || activeMateri.isiMateriOriginal || '');
    
    navigator.clipboard.writeText(content);
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  // Handle PDF / File Selection & Instant Client-side Text Extraction
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const sizeStr = file.size > 1024 * 1024 
      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` 
      : `${Math.round(file.size / 1024)} KB`;

    // 1. Baca data URL untuk pratinjau & unduh
    const dataUrlPromise = new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });

    // 2. Baca array buffer untuk ekstraksi teks langsung
    const arrayBufferPromise = new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    });

    try {
      setIsReadingPdf(true);
      setPdfReadProgress('Membaca berkas dokumen...');

      const [dataUrl, arrayBuffer] = await Promise.all([dataUrlPromise, arrayBufferPromise]);

      setPdfReadProgress('Mengekstrak seluruh teks halaman dokumen PDF...');
      const extraction = await extractTextFromPdf(arrayBuffer);

      setUploadedPdf({
        dataUrl,
        fileName: file.name,
        fileSize: sizeStr,
        numPages: extraction.numPages,
        wordCount: extraction.wordCount,
      });

      // Otomatis masukkan isi teks yang diekstrak dari PDF
      if (extraction.text && extraction.text.trim().length > 0) {
        setIsTeks(extraction.text);
      }

      // Otomatis isi judul jika masih kosong
      if (!judul) {
        const cleanTitle = file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[-_]/g, ' ')
          .replace(/\b\w/g, l => l.toUpperCase());
        setJudul(cleanTitle);
      }

      setIsReadingPdf(false);
      setPdfReadProgress('');
    } catch (err) {
      console.error('Gagal membaca PDF:', err);
      setIsReadingPdf(false);
      setPdfReadProgress('');
    }
  };

  // Simpan Materi (AI Mempercantik Penulisan Sesuai PDF Tanpa Mengubah Makna)
  const handleSimpanMateri = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!judul.trim()) return;

    const rawSource = isiTeks.trim();

    if (tipePilihan === 'ai_generated') {
      setIsProcessingAi(true);

      // AI mempercantik penulisan tanpa mengubah isi sesuai permintaan user
      await new Promise(r => setTimeout(r, 600));

      const { formattedContent, ringkasan, poinPenting, estimasiMenitBaca } = formatMateriCantik(
        rawSource || `Materi dokumen: ${judul.trim()}`,
        judul.trim()
      );

      const wordCount = rawSource.split(/\s+/).filter(Boolean).length;

      const newMateri: MateriBelajar = {
        id: `mat-${Date.now()}`,
        judul: judul.trim(),
        kategori,
        tipeFormat: 'ai_generated',
        pdfDataUrl: uploadedPdf?.dataUrl,
        pdfFileName: uploadedPdf?.fileName,
        pdfFileSize: uploadedPdf?.fileSize,
        jumlahHalaman: uploadedPdf?.numPages || 1,
        totalKata: wordCount,
        estimasiMenitBaca: estimasiMenitBaca,
        isiMateriOriginal: rawSource,
        isiMateriAi: formattedContent,
        ringkasan: ringkasan,
        poinPenting: poinPenting,
        tipsPramuka: [
          'Materi dibaca dan dipahami langsung tanpa harus membuka atau mendownload file PDF',
          'Diskusikan materi ini bersama rekan sangga dalam latihan rutin ambalan'
        ],
        tanggalDibuat: new Date().toISOString().split('T')[0],
        penulis: penulis.trim() || 'Ambalan La Surullah'
      };

      const updated = [newMateri, ...materiList];
      setMateriList(updated);
      localStorage.setItem('ambalan_ruang_belajar_v3', JSON.stringify(updated));
      setActiveMateri(newMateri);
      setActiveTabMode('ai');
      setIsProcessingAi(false);
      handleCloseModal();
    } else {
      // Simpan Original (apa adanya)
      const wordCount = rawSource.split(/\s+/).filter(Boolean).length;
      const newMateri: MateriBelajar = {
        id: `mat-${Date.now()}`,
        judul: judul.trim(),
        kategori,
        tipeFormat: 'original',
        pdfDataUrl: uploadedPdf?.dataUrl,
        pdfFileName: uploadedPdf?.fileName,
        pdfFileSize: uploadedPdf?.fileSize,
        jumlahHalaman: uploadedPdf?.numPages || 1,
        totalKata: wordCount,
        estimasiMenitBaca: Math.max(1, Math.ceil(wordCount / 200)),
        isiMateriOriginal: rawSource,
        poinPenting: ['Naskah asli sesuai dokumen sumber'],
        tanggalDibuat: new Date().toISOString().split('T')[0],
        penulis: penulis.trim() || 'Ambalan La Surullah'
      };

      const updated = [newMateri, ...materiList];
      setMateriList(updated);
      localStorage.setItem('ambalan_ruang_belajar_v3', JSON.stringify(updated));
      setActiveMateri(newMateri);
      setActiveTabMode('original');
      handleCloseModal();
    }
  };

  const handleCloseModal = () => {
    setJudul('');
    setIsTeks('');
    setUploadedPdf(null);
    setTipePilihan('ai_generated');
    setIsReadingPdf(false);
    setIsProcessingAi(false);
    setIsModalOpen(false);
  };

  const handleDelete = (id: string) => {
    const target = materiList.find(m => m.id === id);
    if (!target || !window.confirm(`Apakah Anda yakin ingin menghapus materi ${target.judul}?`)) return;
    const updated = materiList.filter(m => m.id !== id);
    setMateriList(updated);
    localStorage.setItem('ambalan_ruang_belajar_v3', JSON.stringify(updated));
    if (activeMateri?.id === id) {
      setActiveMateri(updated[0] || null);
    }
  };

  // Filter list
  const filteredMateri = materiList.filter(item => {
    const matchCategory = selectedCategory === 'Semua' || item.kategori === selectedCategory;
    const matchSearch = item.judul.toLowerCase().includes(search.toLowerCase()) ||
                        (item.ringkasan || '').toLowerCase().includes(search.toLowerCase());
    return matchCategory && matchSearch;
  });

  const categories = ['Semua', 'Kepramukaan', 'Pionering', 'Sandi & Morse', 'Sejarah & Adat', 'P3K & Survival'];

  const fontClass = fontSize === 'sm' ? 'text-xs' : fontSize === 'lg' ? 'text-base' : 'text-sm';

  return (
    <div className="space-y-3 pb-28">
      <header className="sticky top-0 z-20 -mx-3.5 -mt-3 mb-2 flex h-14 items-center gap-3 bg-[#e51c24] px-4 text-white shadow-sm sm:-mx-4">
        <button type="button" onClick={onBack} aria-label="Kembali" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10">
          <span className="text-2xl leading-none">‹</span>
        </button>
        <h1 className="text-base font-bold">Ruang Belajar</h1>
      </header>

      {/* Filter Kategori & Pencarian */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari materi pembelajaran, modul adat, SKU, kompas..."
            className="w-full pl-10 pr-4 py-2 bg-white rounded-2xl border-2 border-slate-200 text-xs focus:outline-none focus:border-amber-400 font-medium"
          />
        </div>


      </div>

      {/* TAMPILAN PEMBACA MATERI UTAMA (LANGSUNG DIBACA TANPA BUKA PDF) */}
      {activeMateri ? (
        <div className="bg-white rounded-3xl border-2 border-amber-400 shadow-md p-4 sm:p-6 space-y-4">
          
          {/* Header Kartu Bacaan */}
          <div className="border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-red-50 text-[#e51c24] border border-red-200">
                  {activeMateri.kategori}
                </span>

                {activeMateri.tipeFormat === 'ai_generated' ? (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    Penulisan Cantik (AI) Sesuai Dokumen
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Naskah Asli PDF
                  </span>
                )}

                {activeMateri.pdfFileName && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    {activeMateri.pdfFileName}
                  </span>
                )}
              </div>

              {/* Toolbar Pembaca: Ukuran Teks & Tombol Salin */}
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1">
                <button
                  title="Ukuran Teks Kecil"
                  onClick={() => setFontSize('sm')}
                  className={`px-2 py-0.5 text-xs font-bold rounded-lg ${fontSize === 'sm' ? 'bg-amber-400 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  A-
                </button>
                <button
                  title="Ukuran Teks Sedang"
                  onClick={() => setFontSize('base')}
                  className={`px-2 py-0.5 text-xs font-bold rounded-lg ${fontSize === 'base' ? 'bg-amber-400 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  A
                </button>
                <button
                  title="Ukuran Teks Besar"
                  onClick={() => setFontSize('lg')}
                  className={`px-2 py-0.5 text-xs font-bold rounded-lg ${fontSize === 'lg' ? 'bg-amber-400 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  A+
                </button>

                <div className="w-px h-4 bg-slate-200 mx-1" />

                <button
                  onClick={handleCopyText}
                  title="Salin Teks Materi"
                  className="px-2 py-1 text-slate-600 hover:text-[#e51c24] flex items-center gap-1 text-[11px] font-bold"
                >
                  {hasCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 text-[10px]">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Salin</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <h2 className="text-base sm:text-xl font-black text-slate-900 mt-2 leading-tight">
              {activeMateri.judul}
            </h2>

            {/* Metadata Dokumen */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-2">
              <span className="flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                ± {activeMateri.estimasiMenitBaca || 3} menit baca
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                {activeMateri.jumlahHalaman || 1} Halaman Dokumen
              </span>
              <span>•</span>
              <span>Penulis: <strong className="text-slate-700">{activeMateri.penulis}</strong></span>
              <span>•</span>
              <span>Diperbarui: {activeMateri.tanggalDibuat}</span>
            </div>
          </div>

          {/* TAB NAVIGASI PEMBACA */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTabMode('ai')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${
                activeTabMode === 'ai'
                  ? 'bg-[#e51c24] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Bacaan Cantik & Rapi (AI)</span>
            </button>

            <button
              onClick={() => setActiveTabMode('original')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTabMode === 'original'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <FileCheck className="w-3.5 h-3.5" />
              <span>Teks Asli Dokumen</span>
            </button>

            {activeMateri.pdfDataUrl && (
              <button
                onClick={() => setActiveTabMode('pdf')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ml-auto ${
                  activeTabMode === 'pdf'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-red-500" />
                <span>Berkas Asli PDF</span>
              </button>
            )}
          </div>

          {/* KONTEN MODE 1: BACAAN CANTIK (AI MEMPERCANTIK PENULISAN SESUAI PDF TANPA MENGUBAH) */}
          {activeTabMode === 'ai' && (
            <div className="space-y-4">
              
              {/* Box Info: Konfirmasi Pembaca */}
              <div className="bg-amber-50/70 border border-amber-300 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
                <BookMarked className="w-4 h-4 text-[#e51c24] shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <span className="font-bold">Membaca langsung dari dokumen:</span> Materi di bawah ini ditata dengan tata letak yang indah dan nyaman dibaca langsung dari layar Anda tanpa harus membuka berkas PDF. Seluruh isi dan makna naskah tetap utuh 100%.
                </div>
              </div>

              {/* Ringkasan Intisari */}
              {activeMateri.ringkasan && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed font-medium">
                  <strong className="text-slate-900 font-bold block mb-1">
                    Ringkasan Intisari Dokumen:
                  </strong>
                  {activeMateri.ringkasan}
                </div>
              )}

              {/* Poin-Poin Penting Pembelajaran */}
              {activeMateri.poinPenting && activeMateri.poinPenting.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-300">
                  <h3 className="text-xs font-black text-amber-950 flex items-center gap-1.5 mb-2 uppercase tracking-wide">
                    <Sparkles className="w-3.5 h-3.5 text-[#e51c24]" />
                    Poin Utama Yang Harus Dikuasai:
                  </h3>
                  <ul className="space-y-1.5 text-xs text-amber-900 font-medium">
                    {activeMateri.poinPenting.map((pt, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#e51c24] font-bold text-sm leading-none">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Naskah Lengkap yang Dipercantik Tata Letaknya */}
              <div className={`text-slate-800 leading-relaxed space-y-3 font-normal p-2 rounded-2xl bg-white border border-slate-100 ${fontClass}`}>
                {activeMateri.isiMateriAi ? (
                  activeMateri.isiMateriAi.split('\n\n').map((block, idx) => {
                    const trimmed = block.trim();
                    if (trimmed.startsWith('###')) {
                      return (
                        <div key={idx} className="pt-3 pb-1 border-b border-amber-200">
                          <h3 className="font-black text-[#e51c24] tracking-wide text-xs sm:text-sm flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-[#e51c24]" />
                            <span>{trimmed.replace(/^###\s*/, '')}</span>
                          </h3>
                        </div>
                      );
                    }
                    if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
                      return (
                        <div key={idx} className="pl-3 border-l-2 border-amber-400 py-0.5 bg-amber-50/30 rounded-r-lg my-1">
                          <p className="font-medium text-slate-800">{trimmed}</p>
                        </div>
                      );
                    }
                    return (
                      <p key={idx} className="text-slate-700 leading-relaxed text-justify">
                        {trimmed}
                      </p>
                    );
                  })
                ) : (
                  <p className="whitespace-pre-line text-slate-700">
                    {activeMateri.isiMateriOriginal}
                  </p>
                )}
              </div>

              {/* Penerapan Praktik di Ambalan */}
              {activeMateri.tipsPramuka && activeMateri.tipsPramuka.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950">
                  <h4 className="font-bold flex items-center gap-1.5 text-emerald-800 mb-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Penerapan Praktik di Ambalan:
                  </h4>
                  <ul className="space-y-1 pl-4 list-disc text-emerald-900">
                    {activeMateri.tipsPramuka.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

            </div>
          )}

          {/* KONTEN MODE 2: TEKS ASLI DOKUMEN (APA ADANYA TANPA FORMATTING TAMBAHAN) */}
          {activeTabMode === 'original' && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-600" />
                  <span className="font-bold">Naskah Asli Sesuai Teks Terbaca Dari PDF</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">
                  {activeMateri.totalKata || 0} Kata
                </span>
              </div>

              <div className={`p-4 rounded-2xl bg-slate-50 border border-slate-200 font-mono whitespace-pre-wrap leading-relaxed text-slate-800 ${fontClass}`}>
                {activeMateri.isiMateriOriginal || 'Tidak ada naskah teks tersimpan.'}
              </div>
            </div>
          )}

          {/* KONTEN MODE 3: BERKAS ASLI PDF (VIEWER & DOWNLOAD) */}
          {activeTabMode === 'pdf' && activeMateri.pdfDataUrl && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#e51c24]" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">{activeMateri.pdfFileName || 'dokumen-materi.pdf'}</p>
                    <p className="text-[10px] text-slate-500">Ukuran Berkas: {activeMateri.pdfFileSize || '-'}</p>
                  </div>
                </div>

                <a
                  href={activeMateri.pdfDataUrl}
                  download={activeMateri.pdfFileName || 'materi-pramuka.pdf'}
                  className="px-3 py-1.5 rounded-xl bg-[#e51c24] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#c9141b] shadow-xs active:scale-95 transition-transform"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh File PDF</span>
                </a>
              </div>

              <div className="rounded-2xl overflow-hidden border border-slate-300 bg-slate-100 h-96 w-full">
                <object
                  data={activeMateri.pdfDataUrl}
                  type="application/pdf"
                  className="w-full h-full"
                >
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-xs text-slate-600">
                    <FileText className="w-8 h-8 text-slate-400 mb-1" />
                    <p className="font-bold">File Dokumen PDF Tersedia</p>
                    <p className="text-[11px] text-slate-500 mt-1">Anda juga dapat membaca materi ini langsung dengan format rapi melalui tab "Bacaan Cantik & Rapi (AI)" di atas.</p>
                    <a
                      href={activeMateri.pdfDataUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                    >
                      Buka Dokumen PDF
                    </a>
                  </div>
                </object>
              </div>
            </div>
          )}

        </div>
      )}

      {/* DAFTAR MATERI PERPUSTAKAAN */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-1.5">
            <BookMarked className="w-3.5 h-3.5 text-[#e51c24]" />
            Daftar Modul & Materi ({filteredMateri.length})
          </h3>
          <span className="text-[10px] text-slate-400">Sentuh untuk membaca</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredMateri.map((materi) => (
            <div
              key={materi.id}
              onClick={() => setActiveMateri(materi)}
              className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${
                activeMateri?.id === materi.id
                  ? 'border-[#e51c24] bg-red-50/40 shadow-sm ring-2 ring-red-100'
                  : 'border-slate-200 bg-white hover:border-amber-400 hover:shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {materi.kategori}
                </span>

                <div className="flex items-center gap-1">
                  {materi.tipeFormat === 'ai_generated' ? (
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                      Format Cantik
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      Asli
                    </span>
                  )}
                </div>
              </div>

              <h4 className="font-bold text-xs text-slate-900 mt-2 line-clamp-2">
                {materi.judul}
              </h4>

              {materi.ringkasan && (
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {materi.ringkasan}
                </p>
              )}

              <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-500" />
                  ± {materi.estimasiMenitBaca || 2} mnt baca
                </span>
                
                <span className="text-[#e51c24] font-bold flex items-center gap-0.5">
                  <Eye className="w-3 h-3" />
                  Baca Sekarang
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
