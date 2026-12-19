export type ActiveMenu = 
  | 'home'
  | 'dashboard'
  | 'profil_ambalan'
  | 'dewan_ambalan'
  | 'ruang_kerja_dewan'
  | 'mabigus'
  | 'anggota_ambalan'
  | 'laporan'
  | 'kegiatan_latihan'
  | 'sangga'
  | 'organisasi'
  | 'program_kerja'
  | 'presensi'
  | 'sku'
  | 'skk'
  | 'pengumuman'
  | 'misi_pramuka'
  | 'games'
  | 'sku_skk'
  | 'ruang_belajar'
  | 'quiz'
  | 'chat'
  | 'pengaturan'
  | 'latihan_rutin'
  | 'akun'
  | 'keamanan_akun'
  | 'database'
  | 'kelola_aplikasi';

export interface KegiatanEvaluation {
  id: string;
  kegiatanId: string;
  kegiatanNama: string;
  kegiatanTipe?: 'Kegiatan' | 'Latihan Rutin';
  memberUid?: string;
  memberName?: string;
  sifatEvaluasi: 'biasa' | 'rahasia';
  satuan: 'Putra' | 'Putri';
  sangga: string;
  tingkat?: string;
  statusKehadiran: 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';
  rating: number; // 1 to 5
  kelebihan: string; // Evaluasi kelebihan
  kekurangan: string; // Evaluasi kekurangan
  masukan?: string;
  submittedAt: string;
  timestamp: number;
}

export interface ActiveKegiatanSession {
  kegiatanId: string;
  kegiatanNama: string;
  tipe: 'Kegiatan' | 'Latihan Rutin';
  waktuPelaksanaan: string;
  tempat?: string;
  isRunning: boolean;
  isPresensiOpen: boolean;
  requiresCode?: boolean;
  sharedAt?: string;
  startedAt?: string;
}

export interface AmbalanNotificationItem {
  id: string;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  type?: 'general' | 'presensi';
  kegiatanId?: string;
  kegiatanNama?: string;
  createdAtNumber?: number;
}

export interface ChatListItem {
  id: string;
  name: string;
  userId?: string;
  userGudep?: string;
  userSangga?: string;
  addedAt: string;
  note?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  senderGudep?: string;
  senderSangga?: string;
  senderRole?: UserRole;
  type: 'text' | 'list';
  text?: string;
  timestamp: string;
  createdAtNumber: number;
  listTitle?: string;
  listItems?: ChatListItem[];
  listClosed?: boolean;
}

export type BottomNavTab = 'dashboard' | 'program_kerja' | 'latihan_rutin' | 'akun';

export type ProgramKerjaStatus = 
  | 'Direncanakan' 
  | 'Berjalan' 
  | 'Terlaksana' 
  | 'Tidak Terlaksana' 
  | 'Selesai' 
  | 'Menunggu' 
  | 'Belum Terlaksana';

export interface ProgramKerjaItem {
  id: string;
  tipe: 'Kegiatan' | 'Latihan Rutin' | 'Kegiatan Partisipasi';
  nama: string;
  waktuPelaksanaan: string;
  bulan: string; // e.g. 'Juli', 'Agustus', 'September', 'Oktober', etc.
  bulanUrutan: number; // 1 to 12 (Juli = 1 ... Juni = 12)
  sasaran: string;
  anggaran?: string;
  penanggungJawab: string;
  status: ProgramKerjaStatus;
  deskripsi: string;
  tempat?: string;
  seragam?: string;
  createdAt?: number;
  updatedAt?: number;
  isNonProker?: boolean;
}

export interface MateriBelajar {
  id: string;
  judul: string;
  kategori: string;
  tipeFormat: 'original' | 'ai_generated';
  pdfDataUrl?: string; // Data URL for uploaded PDF
  pdfFileName?: string;
  pdfFileSize?: string;
  jumlahHalaman?: number;
  totalKata?: number;
  estimasiMenitBaca?: number;
  isiMateriOriginal?: string;
  isiMateriAi?: string;
  ringkasan?: string;
  poinPenting: string[];
  tipsPramuka?: string[];
  tanggalDibuat: string;
  penulis: string;
}

export type UserRole = 'admin' | 'dewan' | 'pembina' | 'anggota';

export interface UserAccount {
  uid?: string;
  username: string; // Internal Ambalan username
  email?: string;
  nama: string;
  role: UserRole;
  adminLevel?: 'utama' | 'kedua' | null;
  isDewan?: boolean; // Tanda keanggotaan Dewan Ambalan
  dewanJabatan?: string; // Jabatan spesifik Dewan Ambalan (e.g. Pradana, Kerani, Hartaka, Pemangku Adat)
  gudep: '10-035' | '10-036';
  satuan: 'Putra' | 'Putri';
  tingkat: 'Tamu Ambalan' | 'Calon Bantara' | 'Penegak Bantara' | 'Penegak Laksana' | 'Penegak Garuda';
  sangga: 'Perintis' | 'Penegas' | 'Pendobrak' | 'Pencoba' | 'Pelaksana';
  jabatan: string;
  nomorKta: string;
  foto?: string; // Avatar/profile picture data URL
  usia?: number; // Usia anggota (tahun)
  namaPanggilan?: string;
  ttl?: string; // Tempat, Tanggal Lahir
  tanggalLahir?: string;
  statusKeanggotaan?: string;
  motto?: string;
  progresSku?: string; // e.g. '19/23 Butir Bantara Teruji'
  keaktifan?: 'Sangat Aktif' | 'Aktif' | 'Cukup Aktif' | 'Pasif'; // Status keaktifan latihan & kegiatan
  createdAt?: string;
}

export interface AttendanceSession {
  id: string;
  title: string;
  date: string;
  isOpen: boolean;
  openedAt?: string;
  closedAt?: string;
  openedBy: string;
  tipe: 'Latihan Rutin' | 'Kegiatan';
  collectRating?: boolean;
  collectEvaluation?: boolean;
  requiresCode?: boolean;
  qrToken?: string;
  lokasiPangkalan?: string;
}

// Supporting & Reference Types
export type NavigationTab = 
  | 'home' 
  | 'sku' 
  | 'sandi' 
  | 'lontara' 
  | 'pionering' 
  | 'agenda' 
  | 'presensi' 
  | 'profil' 
  | 'logbook'
  | 'dasadarma';

export type SkuLevel = 'bantara' | 'laksana';

export interface SkuItem {
  id: number;
  code: string;
  level: SkuLevel;
  category: 'Spiritual / Agama' | 'Patriotisme & Kebangsaan' | 'Sosial & Kepribadian' | 'Keterampilan & Teknologi' | 'Jasmani & Lingkungan';
  title: string;
  description: string;
  guide: string;
  completed: boolean;
  completedDate?: string;
  verifiedBy?: string;
  notes?: string;
}

export interface SkkItem {
  id: string;
  name: string;
  category: 'Agama & Mental' | 'Patriotisme & Seni' | 'Keterampilan' | 'Ketangkasan & Kesehatan' | 'Sosial & Kemanusiaan';
  level: 'Purwa' | 'Madya' | 'Utama';
  icon: string;
  description: string;
  completed: boolean;
}

export interface AgendaEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  category: 'Latihan Rutin' | 'Perkemahan' | 'Ujian SKU' | 'Bakti Masyarakat' | 'Rapat Dewan';
  description: string;
  uniform: 'Seragam Pramuka Lengkap' | 'Kaos Lapangan Ambalan' | 'Bebas Rapi';
  completed?: boolean;
}

export interface AttendanceRecord {
  id: string;
  sessionId?: string;
  userId?: string;
  date: string;
  sangga: 'Perintis' | 'Penegas' | 'Pendobrak' | 'Pencoba' | 'Pelaksana';
  gudep: '10-035' | '10-036';
  memberName: string;
  status: 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';
  notes?: string;
  timestamp?: string;
  createdAt?: string;
  submittedBy?: 'self' | 'admin';
  metode?: 'manual' | 'lokasi' | 'qr_code';
  koordinat?: {
    lat: number;
    lng: number;
    akurasi?: number;
    info?: string;
  };
}

export interface LogbookEntry {
  id: string;
  date: string;
  title: string;
  category: string;
  content: string;
  author: string;
  sangga: string;
  rating?: number;
}

export interface UserProfile {
  name: string;
  gender: 'putra' | 'putri';
  gudep: '10-035' | '10-036';
  sangga: 'Perintis' | 'Penegas' | 'Pendobrak' | 'Pencoba' | 'Pelaksana';
  level: 'Tamu Ambalan' | 'Calon Bantara' | 'Penegak Bantara' | 'Penegak Laksana' | 'Penegak Garuda';
  jabatan: string;
  ktaNumber: string;
  joinYear: string;
}

