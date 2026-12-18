import React, { useState, useMemo, useEffect } from 'react';
import { UserAccount, ProgramKerjaItem, ActiveKegiatanSession, AmbalanNotificationItem, AttendanceSession } from '../../types';
import { MenuHeaderCard } from '../common/MenuHeaderCard';
import { ProgramKerjaView } from './ProgramKerjaView';
import { CalendarDays, Dumbbell, ChevronRight, Crown, Users, Settings, RotateCcw, Check, Plus, Pencil, Save, X } from 'lucide-react';
import { PersuratanAmbalanView } from './PersuratanAmbalanView';
import { KelolaInventarisView } from './KelolaInventarisView';
import { ComingSoonView } from './ComingSoonView';
import { activateAttendanceSessionForProgramKerja, deleteProgramKerjaItem, subscribeToAttendanceSessions } from '../../services/supabaseService';
import { createActivityReportPdf } from '../../services/activityReportPdfGenerator';
import { deliverPdfFile } from '../../services/pdfFileDelivery';
import { supabase } from '../../lib/supabase';

interface DewanAmbalanViewProps {
  currentUser?: UserAccount;
  allMembers?: UserAccount[];
  programKerjaList?: ProgramKerjaItem[];
  onNavigateMenu?: (menu: string) => void;
  onBack?: () => void;
  activeKegiatan?: ActiveKegiatanSession | null;
  onStartKegiatan?: (item: ProgramKerjaItem) => void;
  onStopKegiatan?: () => void;
  onSharePresensi?: (item: ProgramKerjaItem) => void;
  onUpdateProgramKerjaList?: (items: ProgramKerjaItem[]) => void;
  onSaveProgramKerjaItem?: (item: ProgramKerjaItem) => Promise<void>;
  onSelectActivity?: (item: ProgramKerjaItem) => void;
  canShareReports?: boolean;
  onListScreenChange?: (isListScreen: boolean) => void;
}

type DewanMenuId = 'proker' | 'anggota_sangga' | 'persuratan' | 'inventaris' | 'keuangan' | 'laporan';

interface SuratKeluarItem {
  id: string;
  nomorSurat: string;
  jenis: 'Undangan' | 'Tugas' | 'Dispensasi' | 'Peminjaman' | 'Keterangan';
  perihal: string;
  penerima: string;
  tanggalSurat: string;
  tanggalKegiatan?: string;
  tempat?: string;
  anggotaTerlibat?: string;
  keperluan?: string;
}

interface MasaBaktiArchive {
  archive_id: string;
  period_name: string;
  archived_at: string;
}

interface IuranRecord {
  memberUid: string;
  nama: string;
  satuan: 'Putra' | 'Putri';
  sangga: string;
  nominal: number;
  isLunas: boolean;
  bulan: string;
}

type AttendanceMemberSortDetails = {
  role?: string;
  member_type?: string;
  dewan_jabatan?: string;
};

const attendancePositionPriority = (position: string, member?: UserAccount, details?: AttendanceMemberSortDetails) => {
  const role = details?.role || member?.role;
  const dewanJabatan = details?.dewan_jabatan || member?.dewanJabatan || "";
  const normalizedPosition = String(position || "").toLocaleLowerCase("id");
  const memberStatus = String(details?.member_type || (member as any)?.statusKeanggotaan || (member as any)?.memberType || (member as any)?.member_type || "").toLocaleLowerCase("id");
  if (role === "admin" || normalizedPosition.includes("admin pettalopo")) return 0;
  if (role === "pembina" || normalizedPosition === "pembina" || normalizedPosition === "pembantu pembina") return 1;
  if (role === "dewan" || member?.isDewan) {
    return dewanJabatan.toLocaleLowerCase("id").includes("bidang") || normalizedPosition.includes("bidang") ? 3 : 2;
  }
  if (memberStatus.includes("purna") || normalizedPosition === "purna") return 5;
  if (normalizedPosition.includes("tamu") || normalizedPosition.includes("undangan")) return 6;
  if (normalizedPosition.includes("bidang")) return 3;
  if (normalizedPosition.includes("dewan")) return 2;
  return 4;
};

const attendanceMemberPosition = (member?: UserAccount, fallback = "", details?: AttendanceMemberSortDetails) => {
  const role = details?.role || member?.role;
  const dewanJabatan = details?.dewan_jabatan || member?.dewanJabatan || "";
  const memberStatus = String(details?.member_type || (member as any)?.statusKeanggotaan || (member as any)?.memberType || (member as any)?.member_type || "").toLocaleLowerCase("id");
  if (role === "admin") return "Admin Pettalopo Mobile";
  if (role === "pembina") return "Pembina";
  if (role === "dewan" || member?.isDewan) return dewanJabatan || "Dewan Ambalan";
  if (memberStatus.includes("purna")) return "Purna";
  if (!member) return fallback || "Anggota";
  return member.jabatan && member.jabatan !== "-" ? member.jabatan : "Anggota";
};

const attendanceGuestPositionLabel = (position: string) =>
  position === "Tamu/Undangan" ? "Tamu Undangan" : position;

export const DewanAmbalanView: React.FC<DewanAmbalanViewProps> = ({
  currentUser,
  allMembers = [],
  programKerjaList = [],
  onNavigateMenu,
  onBack,
  activeKegiatan,
  onStartKegiatan,
  onStopKegiatan,
  onSharePresensi,
  onUpdateProgramKerjaList,
  onSaveProgramKerjaItem,
  onSelectActivity,
  canShareReports = false,
  onListScreenChange
}) => {
  // Navigation State: 'menu' (tampilan utama 5 menu dewan) atau salah satu menu terpilih
  const [activeMenu, setActiveMenu] = useState<DewanMenuId | 'menu'>('menu');
  const [selectedProkerType, setSelectedProkerType] = useState<'Kegiatan' | 'Latihan Rutin' | null>(null);
  const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const [selectedMonthlyProker, setSelectedMonthlyProker] = useState<ProgramKerjaItem | null>(null);
  const [activityActionLoading, setActivityActionLoading] = useState(false);
  const [showMonthlyProkerForm, setShowMonthlyProkerForm] = useState(false);
  const [editingMonthlyProker, setEditingMonthlyProker] = useState<ProgramKerjaItem | null>(null);
  const [monthlyProkerNama, setMonthlyProkerNama] = useState('');
  const [monthlyProkerBulan, setMonthlyProkerBulan] = useState(MONTH_NAMES[new Date().getMonth()]);
  const [monthlyProkerPekan, setMonthlyProkerPekan] = useState('1');
  const [monthlyProkerPJ, setMonthlyProkerPJ] = useState('');
  const [monthlyProkerTipe, setMonthlyProkerTipe] = useState<ProgramKerjaItem['tipe']>('Kegiatan');
  const [savingMonthlyProker, setSavingMonthlyProker] = useState(false);
  const [monthlyProkerError, setMonthlyProkerError] = useState('');
  const canManageProker = currentUser?.role === 'admin' || currentUser?.role === 'dewan';
  const isAdminUser = currentUser?.role === 'admin';
  const [activeAttendanceSessions, setActiveAttendanceSessions] = useState<AttendanceSession[]>([]);
  const defaultMasaBaktiName = `Masa Bakti ${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;
  const [currentMasaBaktiName, setCurrentMasaBaktiName] = useState(() => localStorage.getItem('pettalopo_current_masa_bakti') || defaultMasaBaktiName);
  const [endingMasaBaktiName, setEndingMasaBaktiName] = useState(currentMasaBaktiName);
  const [showEndMasaBakti, setShowEndMasaBakti] = useState(false);
  const [showMasaBaktiHistory, setShowMasaBaktiHistory] = useState(false);
  const [selectedMasaBaktiArchive, setSelectedMasaBaktiArchive] = useState<MasaBaktiArchive | null>(null);
  const [masaBaktiArchives, setMasaBaktiArchives] = useState<MasaBaktiArchive[]>([]);
  const [masaBaktiBusy, setMasaBaktiBusy] = useState(false);
  const [masaBaktiError, setMasaBaktiError] = useState('');

  useEffect(() => {
    localStorage.setItem('pettalopo_current_masa_bakti', currentMasaBaktiName);
  }, [currentMasaBaktiName]);

  useEffect(() => subscribeToAttendanceSessions(setActiveAttendanceSessions), []);


  const activateSelectedActivity = async () => {
    if (!selectedMonthlyProker || !canManageProker) return;
    setActivityActionLoading(true);
    try {
      await activateAttendanceSessionForProgramKerja(selectedMonthlyProker);
      onSelectActivity?.(selectedMonthlyProker);
      setSelectedMonthlyProker(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Kegiatan gagal diaktifkan. Periksa koneksi dan hak akses Dewan.');
    } finally {
      setActivityActionLoading(false);
    }
  };

  const isSelectedActivityActive = Boolean(
    selectedMonthlyProker &&
    activeAttendanceSessions.some((session) => session.id === selectedMonthlyProker.id && session.isOpen)
  );

  const updateSelectedActivityStatus = async (status: 'Terlaksana' | 'Tidak Terlaksana') => {
    if (!selectedMonthlyProker) return;
    const updated = { ...selectedMonthlyProker, status, updatedAt: Date.now() };
    setActivityActionLoading(true);
    try {
      await onSaveProgramKerjaItem?.(updated);
      const next = prokers.map(item => item.id === updated.id ? updated : item);
      setProkers(next);
      onUpdateProgramKerjaList?.(next);
      setSelectedMonthlyProker(updated);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Status kegiatan gagal disimpan.');
    } finally { setActivityActionLoading(false); }
  };
  const deleteSelectedActivity = async () => {
    if (!selectedMonthlyProker || !window.confirm(`Apakah Anda yakin ingin menghapus ${selectedMonthlyProker.nama}?`)) return;
    setActivityActionLoading(true);
    try {
      await deleteProgramKerjaItem(selectedMonthlyProker.id);
      const next = prokers.filter(item => item.id !== selectedMonthlyProker.id);
      setProkers(next);
      onUpdateProgramKerjaList?.(next);
      setSelectedMonthlyProker(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Kegiatan gagal dihapus.');
    } finally { setActivityActionLoading(false); }
  };
  const printActivityReport = async (kind: 'attendance' | 'evaluation') => {
    if (!selectedMonthlyProker) return;
    setActivityActionLoading(true);
    try {
      const title = selectedMonthlyProker.nama;
      const membersByUid = new Map(
        allMembers.filter((member) => member.uid).map((member) => [member.uid as string, member] as const)
      );
      const findMember = (userId: string | null | undefined, name?: string) =>
        (userId ? membersByUid.get(userId) : undefined) ||
        allMembers.find((member) => name && member.nama.toLocaleLowerCase() === name.toLocaleLowerCase());

      let attendanceRows: Array<{
        memberName: string;
        jabatan: string;
        sangga: string;
        attendanceDateTime: string;
        satuan: 'Putra' | 'Putri';
        sortPriority: number;
      }> = [];
      let evaluationRows: Array<{
        memberName: string;
        evaluation: string;
        satuan: 'Putra' | 'Putri';
      }> = [];
      let unclassifiedCount = 0;
      let sourceCount = 0;

      if (kind === 'attendance') {
        const { data, error } = await supabase
          .from('attendance_records')
          .select('user_id,payload,created_at')
          .eq('session_id', selectedMonthlyProker.id);
        if (error) throw error;
        const { data: guestData, error: guestError } = await supabase
          .from('attendance_guest_records')
          .select('full_name,position,phone,satuan,created_at')
          .eq('session_id', selectedMonthlyProker.id);
        if (guestError) throw guestError;
        const attendanceUserIds = [...new Set((data || []).map((row: any) => row.user_id).filter(Boolean))];
        const { data: memberSortRows, error: memberSortError } = attendanceUserIds.length
          ? await supabase.rpc('get_attendance_member_sort_details', { p_user_ids: attendanceUserIds })
          : { data: [], error: null };
        if (memberSortError) throw memberSortError;
        const memberSortDetails = new Map<string, AttendanceMemberSortDetails>();
        (memberSortRows || []).forEach((item: any) => memberSortDetails.set(item.user_id, item));
        sourceCount = (data?.length || 0) + (guestData?.length || 0);
        attendanceRows = (data || []).flatMap((row: any) => {
          const record = row.payload || {};
          const member = findMember(row.user_id, record.memberName);
          const satuan = record.satuan === 'Putra' || record.satuan === 'Putri' ? record.satuan : member?.satuan;
          if (satuan !== 'Putra' && satuan !== 'Putri') {
            unclassifiedCount += 1;
            return [];
          }
          const createdAt = row.created_at ? new Date(row.created_at) : null;
          const attendanceDateTime = createdAt && !Number.isNaN(createdAt.getTime())
            ? createdAt.toLocaleString('id-ID', {
                timeZone: 'Asia/Makassar',
                day: '2-digit',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              }) + ' WITA'
            : `${selectedMonthlyProker.waktuPelaksanaan} ${record.timestamp || '-'}`;
          const details = memberSortDetails.get(row.user_id);
          const jabatan = attendanceMemberPosition(member, record.jabatan || '', details);
          return [{
            memberName: record.memberName || member?.nama || 'Anggota',
            jabatan,
            sangga: record.sangga || member?.sangga || '-',
            attendanceDateTime,
            satuan,
            sortPriority: attendancePositionPriority(jabatan, member, details)
          }];
        });
        attendanceRows.push(...(guestData || []).flatMap((guest: any) => {
          if (guest.satuan !== 'Putra' && guest.satuan !== 'Putri') {
            unclassifiedCount += 1;
            return [];
          }
          const createdAt = guest.created_at ? new Date(guest.created_at) : null;
          const attendanceDateTime = createdAt && !Number.isNaN(createdAt.getTime())
            ? createdAt.toLocaleString('id-ID', {
                timeZone: 'Asia/Makassar',
                day: '2-digit',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              }) + ' WITA'
            : '-';
          const jabatan = attendanceGuestPositionLabel(guest.position);
          return [{
            memberName: guest.full_name,
            jabatan,
            sangga: '-',
            attendanceDateTime,
            satuan: guest.satuan,
            sortPriority: attendancePositionPriority(jabatan)
          }];
        }));
        attendanceRows.sort((a, b) => a.sortPriority - b.sortPriority || a.memberName.localeCompare(b.memberName, 'id'));
      } else {
        const { data, error } = await supabase
          .from('kegiatan_evaluations')
          .select('user_id,payload')
          .filter('payload->>kegiatanId', 'eq', selectedMonthlyProker.id);
        if (error) throw error;
        sourceCount = data?.length || 0;
        evaluationRows = (data || []).flatMap((row: any) => {
          const item = row.payload || {};
          const member = findMember(row.user_id, item.memberName);
          const satuan = item.satuan === 'Putra' || item.satuan === 'Putri' ? item.satuan : member?.satuan;
          if (satuan !== 'Putra' && satuan !== 'Putri') {
            unclassifiedCount += 1;
            return [];
          }
          const isLegacyAnonymous = item.sifatEvaluasi === 'rahasia';
          return [{
            memberName: isLegacyAnonymous ? 'Anonim' : item.memberName || member?.nama || 'Tanpa nama',
            evaluation: [item.kelebihan, item.kekurangan, item.masukan].filter(Boolean).join('\n\n') || '-',
            satuan
          }];
        });
        evaluationRows.sort((a, b) => a.memberName.localeCompare(b.memberName, 'id'));
      }

      if (!sourceCount) {
        alert(kind === 'attendance' ? 'Belum ada anggota yang mengisi presensi.' : 'Belum ada evaluasi untuk kegiatan ini.');
        return;
      }

      const pdfBytes = await createActivityReportPdf({
        kind,
        activityTitle: title,
        activityDate: selectedMonthlyProker.waktuPelaksanaan,
        attendanceRows,
        evaluationRows,
        unclassifiedCount
      });
      const safeTitle = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60);
      const fileName = `${kind === 'attendance' ? 'Daftar_Hadir' : 'Evaluasi_Kegiatan'}_${safeTitle || 'Kegiatan'}.pdf`;
      const delivery = await deliverPdfFile(pdfBytes, fileName);
      alert(delivery.message);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Laporan gagal dibuat.');
    } finally {
      setActivityActionLoading(false);
    }
  };
  const shareActivityReport = async (kind: 'attendance' | 'evaluation') => {
    if (!selectedMonthlyProker) return;
    setActivityActionLoading(true);
    try {
      const membersByUid = new Map(
        allMembers.filter((member) => member.uid).map((member) => [member.uid as string, member] as const)
      );
      const findMember = (userId: string | null | undefined, name?: string) =>
        (userId ? membersByUid.get(userId) : undefined) ||
        allMembers.find((member) => name && member.nama.toLocaleLowerCase() === name.toLocaleLowerCase());
      let rows: string[] = [];
      if (kind === 'attendance') {
        const [{ data, error }, { data: guestData, error: guestError }] = await Promise.all([
          supabase.from('attendance_records').select('user_id,payload').eq('session_id', selectedMonthlyProker.id),
          supabase.from('attendance_guest_records').select('full_name,position,satuan').eq('session_id', selectedMonthlyProker.id)
        ]);
        if (error) throw error;
        if (guestError) throw guestError;
        const attendanceUserIds = [...new Set((data || []).map((row: any) => row.user_id).filter(Boolean))];
        const { data: memberSortRows, error: memberSortError } = attendanceUserIds.length
          ? await supabase.rpc('get_attendance_member_sort_details', { p_user_ids: attendanceUserIds })
          : { data: [], error: null };
        if (memberSortError) throw memberSortError;
        const memberSortDetails = new Map<string, AttendanceMemberSortDetails>();
        (memberSortRows || []).forEach((item: any) => memberSortDetails.set(item.user_id, item));
        const attendanceItems = [
          ...(data || []).map((row: any) => {
            const record = row.payload || {};
            const member = findMember(row.user_id, record.memberName);
            const details = memberSortDetails.get(row.user_id);
            const position = attendanceMemberPosition(member, record.jabatan || '', details);
            return {
              priority: attendancePositionPriority(position, member, details),
              name: record.memberName || member?.nama || 'Anggota',
              position,
              detail: record.sangga || member?.sangga || '-'
            };
          }),
          ...(guestData || []).map((guest: any) => ({
            priority: attendancePositionPriority(attendanceGuestPositionLabel(guest.position)),
            name: guest.full_name,
            position: attendanceGuestPositionLabel(guest.position),
            detail: guest.satuan || '-'
          }))
        ].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name, 'id'));
        rows = attendanceItems.map((item, index) => `${index + 1}. ${item.name} — ${item.position} — ${item.detail}`);
      } else {
        const { data, error } = await supabase.from('kegiatan_evaluations').select('payload').filter('payload->>kegiatanId', 'eq', selectedMonthlyProker.id);
        if (error) throw error;
        rows = (data || []).map((row: any, index: number) => {
          const item = row.payload || {};
          return `${index + 1}. ${item.sifatEvaluasi === 'rahasia' ? 'Anonim' : (item.memberName || 'Tanpa nama')} | Pertahankan: ${item.kelebihan || '-'} | Perbaiki: ${item.kekurangan || '-'} | Catatan: ${item.masukan || '-'}`;
        });
      }
      if (!rows.length) { alert('Belum ada data untuk dibagikan.'); return; }
      const title = (kind === 'attendance' ? 'Daftar Hadir - ' : 'Evaluasi - ') + selectedMonthlyProker.nama;
      const text = title + '\n' + rows.join('\n');
      if (navigator.share) await navigator.share({ title, text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); alert('Laporan disalin untuk dibagikan.'); }
      else alert('Fitur berbagi tidak tersedia pada perangkat ini.');
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') alert(error instanceof Error ? error.message : 'Laporan gagal dibagikan.');
    } finally { setActivityActionLoading(false); }
  };


  useEffect(() => {
    onListScreenChange?.(activeMenu === 'menu' && selectedProkerType === null);
  }, [activeMenu, selectedProkerType, onListScreenChange]);

  // ==========================================
  // 1. KELOLA PROGRAM KERJA STATE
  // ==========================================
  const [prokerTab, setProkerTab] = useState<'rencana' | 'jalankan' | 'evaluasi'>('rencana');
  const [prokers, setProkers] = useState<ProgramKerjaItem[]>(() => {
    return programKerjaList;
  });

  useEffect(() => {
    setProkers(programKerjaList);
  }, [programKerjaList]);

  // Filter untuk Menjalankan Kegiatan & Latihan
  const [jalankanFilterTipe, setJalankanFilterTipe] = useState<'Semua' | 'Kegiatan' | 'Latihan Rutin'>('Semua');
  const [jalankanFilterBulan, setJalankanFilterBulan] = useState<string>('Semua');

  // Form Tambah Program Kerja
  const [isAddingProker, setIsAddingProker] = useState(false);
  const [newProkerNama, setNewProkerNama] = useState('');
  const [newProkerTipe, setNewProkerTipe] = useState<'Kegiatan' | 'Latihan Rutin'>('Kegiatan');
  const [newProkerBulan, setNewProkerBulan] = useState('Oktober');
  const [newProkerWaktu, setNewProkerWaktu] = useState('');
  const [newProkerSasaran, setNewProkerSasaran] = useState('Seluruh Penegak Ambalan');
  const [newProkerAnggaran, setNewProkerAnggaran] = useState('');

  const handleAddProker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProkerNama.trim()) return;

    const newItem: ProgramKerjaItem = {
      id: `proker_dewan_${Date.now()}`,
      nama: newProkerNama.trim(),
      tipe: newProkerTipe,
      bulan: newProkerBulan,
      bulanUrutan: 4,
      waktuPelaksanaan: newProkerWaktu.trim() || `Bulan ${newProkerBulan}`,
      sasaran: newProkerSasaran.trim(),
      anggaran: newProkerAnggaran.trim() || undefined,
      penanggungJawab: 'Dewan Ambalan La Surullah',
      status: 'Direncanakan',
      deskripsi: 'Program kerja hasil perencanaan Dewan Ambalan.'
    };

    setProkers([newItem, ...prokers]);
    setIsAddingProker(false);
    setNewProkerNama('');
    setNewProkerWaktu('');
    setNewProkerAnggaran('');
  };

  // ==========================================
  const openMonthlyProkerForm = (item?: ProgramKerjaItem) => {
    setEditingMonthlyProker(item || null);
    setMonthlyProkerNama(item?.nama || '');
    setMonthlyProkerBulan(item?.bulan || MONTH_NAMES[new Date().getMonth()]);
    const weekMatch = item?.waktuPelaksanaan.match(/pekan\s+ke-?(\d+)/i);
    setMonthlyProkerPekan(weekMatch?.[1] || '1');
    setMonthlyProkerPJ(item?.penanggungJawab || '');
    setMonthlyProkerTipe(item?.tipe || 'Kegiatan');
    setMonthlyProkerError('');
    setShowMonthlyProkerForm(true);
  };

  const handleSaveMonthlyProker = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!monthlyProkerNama.trim() || !monthlyProkerPJ.trim()) {
      setMonthlyProkerError('Nama dan penanggung jawab wajib diisi.');
      return;
    }
    if (!onSaveProgramKerjaItem) {
      setMonthlyProkerError('Penyimpanan program kerja belum tersedia.');
      return;
    }

    const now = Date.now();
    const item: ProgramKerjaItem = {
      ...(editingMonthlyProker || {}),
      id: editingMonthlyProker?.id || `proker_dewan_${now}`,
      nama: monthlyProkerNama.trim(),
      tipe: monthlyProkerTipe,
      bulan: monthlyProkerBulan,
      bulanUrutan: MONTH_NAMES.indexOf(monthlyProkerBulan) + 1,
      waktuPelaksanaan: `Pekan ke-${monthlyProkerPekan} ${monthlyProkerBulan}`,
      penanggungJawab: monthlyProkerPJ.trim(),
      sasaran: editingMonthlyProker?.sasaran || 'Seluruh Penegak Ambalan',
      status: editingMonthlyProker?.status || 'Direncanakan',
      deskripsi: editingMonthlyProker?.deskripsi || 'Program kerja Dewan Ambalan.',
      createdAt: editingMonthlyProker?.createdAt || now,
      updatedAt: now
    };

    setSavingMonthlyProker(true);
    setMonthlyProkerError('');
    try {
      await onSaveProgramKerjaItem(item);
      setShowMonthlyProkerForm(false);
      setEditingMonthlyProker(null);
      setMonthlyProkerNama('');
      setMonthlyProkerPJ('');
    } catch (error) {
      setMonthlyProkerError(error instanceof Error ? error.message : 'Program kerja gagal disimpan.');
    } finally {
      setSavingMonthlyProker(false);
    }
  };

  // 2. KELOLA ANGGOTA DAN SANGGA STATE
  // ==========================================
  const [selectedMember, setSelectedMember] = useState<UserAccount | null>(null);
  const [anggotaSatuanFilter, setAnggotaSatuanFilter] = useState<'Semua' | 'Putra' | 'Putri'>('Semua');

  const filteredMembers = useMemo(() => {
    if (anggotaSatuanFilter === 'Semua') return allMembers;
    return allMembers.filter((m) => m.satuan === anggotaSatuanFilter);
  }, [allMembers, anggotaSatuanFilter]);

  // ==========================================
  // 3. KELOLA PERSURATAN (SURAT OTOMATIS) STATE
  // ==========================================
  const [suratList, setSuratList] = useState<SuratKeluarItem[]>(() => {
    const saved = localStorage.getItem('pettalopo_surat_keluar_v2');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return [
      {
        id: 'surat_01',
        nomorSurat: '010/10.035-10.036/C/2026',
        jenis: 'Undangan',
        perihal: 'Undangan Rapat Kerja Dewan Ambalan',
        penerima: 'Seluruh Anggota Dewan Ambalan',
        tanggalSurat: '15 Oktober 2026',
        tanggalKegiatan: '18 Oktober 2026',
        tempat: 'Sanggar Pramuka SMPI Al-Wasi Maros',
        keperluan: 'Koordinasi pemantapan agenda dan latihan rutin penegak'
      },
      {
        id: 'surat_02',
        nomorSurat: '011/10.035-10.036/C/2026',
        jenis: 'Tugas',
        perihal: 'Surat Tugas Delegasi Temu Penegak',
        penerima: 'Delegasi Terpilih Anggota Ambalan',
        tanggalSurat: '20 Oktober 2026',
        tanggalKegiatan: '24-25 Oktober 2026',
        tempat: 'Bumi Perkemahan Maros Baru',
        keperluan: 'Mengikuti perkemahan perwakilan ambalan'
      }
    ];
  });

  useEffect(() => {
    localStorage.setItem('pettalopo_surat_keluar_v2', JSON.stringify(suratList));
  }, [suratList]);

  const [isCreatingSurat, setIsCreatingSurat] = useState(false);
  const [suratJenis, setSuratJenis] = useState<'Undangan' | 'Tugas' | 'Dispensasi' | 'Peminjaman' | 'Keterangan'>('Undangan');
  const [suratPerihal, setSuratPerihal] = useState('');
  const [suratPenerima, setSuratPenerima] = useState('');
  const [suratTanggalKegiatan, setSuratTanggalKegiatan] = useState('');
  const [suratTempat, setSuratTempat] = useState('Sanggar Pramuka SMPI Al-Wasi Maros');
  const [suratKeperluan, setSuratKeperluan] = useState('');
  const [suratMemberTerkait, setSuratMemberTerkait] = useState('');
  const [previewSurat, setPreviewSurat] = useState<SuratKeluarItem | null>(null);

  const handleCreateSurat = (e: React.FormEvent) => {
    e.preventDefault();
    const nextNomor = (suratList.length + 12).toString().padStart(3, '0');
    const autoNomor = `${nextNomor}/10.035-10.036/C/2026`;
    const todayStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    let finalPerihal = suratPerihal.trim();
    if (!finalPerihal) {
      if (suratJenis === 'Undangan') finalPerihal = 'Undangan Rapat Koordinasi Dewan Ambalan';
      else if (suratJenis === 'Tugas') finalPerihal = 'Surat Tugas Mandat Peserta Kegiatan';
      else if (suratJenis === 'Dispensasi') finalPerihal = 'Permohonan Dispensasi Izin Belajar Siswa';
      else if (suratJenis === 'Peminjaman') finalPerihal = 'Permohonan Peminjaman Ruang dan Sarana';
      else finalPerihal = 'Surat Keterangan Aktif Pramuka Penegak';
    }

    const item: SuratKeluarItem = {
      id: `surat_${Date.now()}`,
      nomorSurat: autoNomor,
      jenis: suratJenis,
      perihal: finalPerihal,
      penerima: suratPenerima.trim() || 'Yth. Yang Bersangkutan',
      tanggalSurat: todayStr,
      tanggalKegiatan: suratTanggalKegiatan.trim() || 'Sesuai Jadwal Kegiatan',
      tempat: suratTempat.trim() || 'Sanggar Pramuka SMPI Al-Wasi Maros',
      anggotaTerlibat: suratMemberTerkait || undefined,
      keperluan: suratKeperluan.trim() || 'Menjalankan tugas kepramukaan ambalan.'
    };

    setSuratList([item, ...suratList]);
    setPreviewSurat(item);
    setIsCreatingSurat(false);
    setSuratPerihal('');
    setSuratPenerima('');
    setSuratTanggalKegiatan('');
    setSuratKeperluan('');
  };

  // ==========================================
  // 4. KELOLA KEUANGAN STATE
  // ==========================================
  const [iuranData, setIuranData] = useState<IuranRecord[]>(() => {
    const saved = localStorage.getItem('pettalopo_iuran_anggota_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return allMembers.map((m, idx) => ({
      memberUid: m.uid || `member_${idx}`,
      nama: m.nama,
      satuan: m.satuan,
      sangga: m.sangga || 'Perintis',
      nominal: 10000,
      isLunas: idx % 2 === 0,
      bulan: 'Oktober 2026'
    }));
  });

  useEffect(() => {
    localStorage.setItem('pettalopo_iuran_anggota_v2', JSON.stringify(iuranData));
  }, [iuranData]);

  const handleToggleIuran = (memberUid: string) => {
    setIuranData((prev) =>
      prev.map((item) =>
        item.memberUid === memberUid ? { ...item, isLunas: !item.isLunas } : item
      )
    );
  };

  const totalKasTerkumpul = useMemo(() => {
    return iuranData.filter((i) => i.isLunas).reduce((sum, curr) => sum + curr.nominal, 0);
  }, [iuranData]);

  const totalAnggotaLunas = useMemo(() => iuranData.filter((i) => i.isLunas).length, [iuranData]);

  // ==========================================
  // 5. KELOLA LAPORAN STATE
  // ==========================================
  const [laporanPeriode, setLaporanPeriode] = useState<'perkegiatan' | 'pertriwulan' | 'masa_bakti'>('pertriwulan');
  const [selectedTriwulan, setSelectedTriwulan] = useState<number>(2);
  const [selectedProkerForLaporan, setSelectedProkerForLaporan] = useState<string>(prokers[0]?.id || '');

  const readLocalArchiveData = () => ({
    suratList,
    iuranData,
    currentMasaBaktiName
  });

  const openMasaBaktiHistory = async () => {
    setShowMasaBaktiHistory(true);
    setMasaBaktiError('');
    setMasaBaktiBusy(true);
    try {
      const { data, error } = await supabase.rpc('list_masa_bakti_archives');
      if (error) throw error;
      setMasaBaktiArchives((data || []) as MasaBaktiArchive[]);
    } catch (error) {
      setMasaBaktiError(error instanceof Error ? error.message : 'Riwayat masa bakti gagal dimuat.');
    } finally {
      setMasaBaktiBusy(false);
    }
  };

  const handleEndMasaBakti = async () => {
    if (!endingMasaBaktiName.trim()) {
      setMasaBaktiError('Nama masa bakti wajib diisi.');
      return;
    }
    setMasaBaktiBusy(true);
    setMasaBaktiError('');
    try {
      const { error } = await supabase.rpc('archive_current_masa_bakti', {
        p_period_name: endingMasaBaktiName.trim(),
        p_local_data: readLocalArchiveData()
      });
      if (error) throw error;
      setProkers([]);
      onUpdateProgramKerjaList?.([]);
      setSuratList([]);
      setIuranData([]);
      localStorage.setItem('pettalopo_surat_keluar_v2', '[]');
      localStorage.setItem('pettalopo_iuran_anggota_v2', '[]');
      localStorage.setItem('pettalopo_evaluations_list', '[]');
      localStorage.setItem('pettalopo_notifications_list', '[]');
      localStorage.removeItem('pettalopo_active_kegiatan');
      const nextStartYear = new Date().getFullYear() + 1;
      const nextName = `Masa Bakti ${nextStartYear}/${nextStartYear + 1}`;
      setCurrentMasaBaktiName(nextName);
      setEndingMasaBaktiName(nextName);
      setShowEndMasaBakti(false);
      alert('Masa bakti berhasil diakhiri dan seluruh data kegiatan telah diarsipkan. Ruang kerja siap untuk masa bakti baru.');
    } catch (error) {
      setMasaBaktiError(error instanceof Error ? error.message : 'Masa bakti gagal diakhiri. Data aktif tidak diubah.');
    } finally {
      setMasaBaktiBusy(false);
    }
  };

  const handleRestoreMasaBakti = async () => {
    if (!selectedMasaBaktiArchive) return;
    setMasaBaktiBusy(true);
    setMasaBaktiError('');
    try {
      const { data, error } = await supabase.rpc('restore_masa_bakti', {
        p_archive_id: selectedMasaBaktiArchive.archive_id,
        p_local_data: readLocalArchiveData()
      });
      if (error) throw error;
      const restored = data as { period_name: string; local_data?: { suratList?: SuratKeluarItem[]; iuranData?: IuranRecord[] }; program_kerja?: Array<{ id: string; payload: ProgramKerjaItem }> };
      const localData = restored.local_data || {};
      const restoredSurat = Array.isArray(localData.suratList) ? localData.suratList : [];
      const restoredIuran = Array.isArray(localData.iuranData) ? localData.iuranData : [];
      setSuratList(restoredSurat);
      setIuranData(restoredIuran);
      localStorage.setItem('pettalopo_surat_keluar_v2', JSON.stringify(restoredSurat));
      localStorage.setItem('pettalopo_iuran_anggota_v2', JSON.stringify(restoredIuran));
      localStorage.setItem('pettalopo_evaluations_list', '[]');
      localStorage.setItem('pettalopo_notifications_list', '[]');
      localStorage.removeItem('pettalopo_active_kegiatan');
      const restoredProkers = (restored.program_kerja || []).map((item) => ({ ...item.payload, id: item.id }));
      setProkers(restoredProkers);
      onUpdateProgramKerjaList?.(restoredProkers);
      setCurrentMasaBaktiName(restored.period_name);
      setSelectedMasaBaktiArchive(null);
      setShowMasaBaktiHistory(false);
      setActiveMenu('menu');
      alert(`Arsip ${restored.period_name} berhasil dimuat. Data masa bakti aktif sebelumnya sudah disimpan sebagai cadangan otomatis.`);
    } catch (error) {
      setMasaBaktiError(error instanceof Error ? error.message : 'Arsip gagal dimuat. Data aktif tidak diubah.');
    } finally {
      setMasaBaktiBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 font-sans">

      {/* Header untuk Submenu (Anggota Sangga, Keuangan, Laporan) dengan Panah Kembali */}
      {activeMenu !== 'menu' && activeMenu !== 'proker' && activeMenu !== 'persuratan' && activeMenu !== 'inventaris' && (
        <MenuHeaderCard
          title="Ruang Kerja Dewan Ambalan"
          subtitle={
            activeMenu === 'anggota_sangga'
              ? 'Kelola Anggota & Sangga Penegak'
              : activeMenu === 'keuangan'
              ? 'Kelola Kas & Iuran Ambalan'
              : 'Kelola Rekap Laporan Dewan'
          }
          onBack={() => {
            setActiveMenu('menu');
            setSelectedProkerType(null);
          }}
        />
      )}

      {/* ========================================================
          TAMPILAN MENU UTAMA (5 MENU DEWAN AMBALAN)
          ======================================================== */}
      {activeMenu === 'menu' && (
        <div className="space-y-4">
          {/* Header Menu Utama: Judul di Tengah Tanpa Panah Kembali dan Tanpa Banner */}
          <MenuHeaderCard
            title="Ruang Kerja Dewan Ambalan"
            subtitle="Pengelolaan & administrasi masa bakti"
            onBack={onBack || (() => {})}
          />
          
          {/* 5 Menu Dewan Ambalan dengan Ukuran Seragam */}
          <div className="space-y-2.5">
            {[
              { id: 'proker', num: 1, title: 'Kelola Program Kerja', desc: 'Rencana, pelaksanaan, dan evaluasi program' },
              { id: 'anggota_sangga', num: 2, title: 'Kelola Anggota dan Sangga', desc: 'Data anggota, tingkatan, SKU, dan sangga' },
              { id: 'persuratan', num: 3, title: 'Kelola Persuratan', desc: 'Surat resmi dan arsip ambalan' },
              ...(currentUser?.role === 'admin' || currentUser?.role === 'dewan' ? [{ id: 'inventaris', num: 4, title: 'Kelola Inventaris', desc: 'Pendataan perlengkapan Ambalan' }] : []),
              { id: 'keuangan', num: 5, title: 'Kelola Keuangan', desc: 'Kas dan iuran anggota' },
              { id: 'laporan', num: 6, title: 'Kelola Laporan', desc: 'Rekap kegiatan dan laporan masa bakti' },
              { id: 'akhiri_masa_bakti', num: 7, title: 'Akhiri Masa Bakti', desc: 'Arsipkan seluruh data kegiatan periode ini' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'akhiri_masa_bakti') {
                    setEndingMasaBaktiName(currentMasaBaktiName);
                    setMasaBaktiError('');
                    setShowEndMasaBakti(true);
                    return;
                  }
                  if (item.id === 'proker') setSelectedProkerType(null);
                  setActiveMenu(item.id as any);
                }}
                className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left hover:border-red-300 active:bg-slate-50 transition-all cursor-pointer shadow-xs"
              >
                <span className="w-8 h-8 rounded-xl bg-red-50 text-[#e51c24] flex items-center justify-center text-xs font-black shrink-0 border border-red-100">
                  {item.num}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-900">{item.title}</span>
                  <span className="block text-[11px] text-slate-500 truncate mt-0.5">{item.desc}</span>
                </div>
                <ChevronRight size={16} className="text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void openMasaBaktiHistory()} className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-left text-xs font-bold text-slate-800 hover:bg-slate-100">
            Riwayat Masa Bakti <span className="float-right text-slate-500">Lihat arsip →</span>
          </button>

        </div>
      )}

      {/* ========================================================
          HALAMAN KELOLA PROGRAM KERJA
          ======================================================== */}
      {activeMenu === 'proker' && !selectedProkerType && (
        <div className="space-y-3">
          <MenuHeaderCard
            title="Kelola Program Kerja"
            subtitle="Rencana program kerja per bulan"
            onBack={() => {
              setActiveMenu('menu');
              setShowMonthlyProkerForm(false);
            }}
          />

          {canManageProker && (
            <button type="button" onClick={() => openMonthlyProkerForm()} className="w-full rounded-2xl border border-red-200 bg-white p-4 flex items-center gap-3 text-left shadow-xs hover:border-[#e51c24] active:scale-[0.99] transition-all">
              <span className="w-11 h-11 rounded-xl bg-red-50 text-[#e51c24] flex items-center justify-center shrink-0"><Plus className="w-6 h-6" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-900">Tambah Program Kerja</span><span className="block text-[11px] text-slate-500 mt-0.5">Buat dan jadwalkan program baru</span></span>
              <ChevronRight className="w-5 h-5 text-slate-400" />
            </button>
          )}

          {showMonthlyProkerForm && (
            <form onSubmit={handleSaveMonthlyProker} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-extrabold text-slate-900">{editingMonthlyProker ? 'Ubah Program Kerja' : 'Tambah Program Kerja'}</h2><button type="button" onClick={() => setShowMonthlyProkerForm(false)} className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center" aria-label="Tutup formulir"><X className="w-4 h-4" /></button></div>
              <label className="block space-y-1"><span className="text-xs font-bold text-slate-700">Nama</span><input value={monthlyProkerNama} onChange={(event) => setMonthlyProkerNama(event.target.value)} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-400" placeholder="Nama program kerja" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1"><span className="text-xs font-bold text-slate-700">Bulan</span><select value={monthlyProkerBulan} onChange={(event) => setMonthlyProkerBulan(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none">{MONTH_NAMES.map((month) => <option key={month} value={month}>{month}</option>)}</select></label>
                <label className="block space-y-1"><span className="text-xs font-bold text-slate-700">Pekan ke-</span><select value={monthlyProkerPekan} onChange={(event) => setMonthlyProkerPekan(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none">{[1, 2, 3, 4, 5].map((week) => <option key={week} value={week}>{week}</option>)}</select></label>
              </div>
              <label className="block space-y-1"><span className="text-xs font-bold text-slate-700">Penanggung Jawab</span><input value={monthlyProkerPJ} onChange={(event) => setMonthlyProkerPJ(event.target.value)} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-400" placeholder="Nama penanggung jawab" /></label>
              <fieldset className="space-y-2"><legend className="text-xs font-bold text-slate-700">Pilih Jenis Program Kerja</legend>{(['Kegiatan', 'Latihan Rutin', 'Kegiatan Partisipasi'] as const).map((type) => <label key={type} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700"><input type="radio" name="monthly-proker-type" value={type} checked={monthlyProkerTipe === type} onChange={() => setMonthlyProkerTipe(type)} className="accent-[#e51c24]" />{type}</label>)}</fieldset>
              {monthlyProkerError && <p role="alert" className="text-xs text-red-600">{monthlyProkerError}</p>}
              <button type="submit" disabled={savingMonthlyProker} className="w-full rounded-xl bg-[#e51c24] text-white py-3 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"><Save className="w-4 h-4" />{savingMonthlyProker ? 'Menyimpan...' : 'Simpan Program Kerja'}</button>
            </form>
          )}

          <div className="space-y-5">
            {MONTH_NAMES.map((month) => {
              const monthItems = prokers
                .filter((item) => item.bulan === month)
                .sort((a, b) => {
                  const weekA = Number(a.waktuPelaksanaan.match(/pekan\s+ke-?(\d+)/i)?.[1] || 99);
                  const weekB = Number(b.waktuPelaksanaan.match(/pekan\s+ke-?(\d+)/i)?.[1] || 99);
                  return weekA - weekB || a.nama.localeCompare(b.nama, 'id');
                });
              return (
                <section key={month} className="space-y-2">
                  <h2 className="text-sm font-extrabold text-slate-900">{month}</h2>
                  {monthItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMonthlyProker(item)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-bold text-slate-900 shadow-xs transition-colors hover:border-red-200 active:bg-slate-50"
                    >
                      {item.nama}
                    </button>
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      )}
      {selectedMonthlyProker && activeMenu === 'proker' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
          <section className="w-full max-w-md space-y-3 rounded-2xl bg-white p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2"><div><h2 className="text-sm font-extrabold text-slate-900">{selectedMonthlyProker.nama}</h2><p className="mt-1 text-[11px] text-slate-500">{selectedMonthlyProker.waktuPelaksanaan} · {selectedMonthlyProker.penanggungJawab}</p></div><button type="button" onClick={() => setSelectedMonthlyProker(null)} className="rounded-lg bg-slate-100 p-2" aria-label="Tutup"><X className="h-4 w-4" /></button></div>
            <div className="rounded-xl bg-slate-50 p-3 space-y-1.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Keterangan</p>
              <p className="text-xs leading-relaxed text-slate-700">{selectedMonthlyProker.deskripsi || 'Belum ada keterangan untuk program kerja ini.'}</p>
              <p className="pt-1 text-[11px] text-slate-500">Pelaksanaan: {selectedMonthlyProker.waktuPelaksanaan}</p>
              <p className="text-[11px] text-slate-500">Penanggung Jawab: {selectedMonthlyProker.penanggungJawab}</p>
            </div>
            {canManageProker && (
              <button
                type="button"
                onClick={() => {
                  openMonthlyProkerForm(selectedMonthlyProker);
                  setSelectedMonthlyProker(null);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700"
              >
                Ubah Kegiatan
              </button>
            )}
            {canManageProker && (
              <button
                type="button"
                disabled={activityActionLoading || isSelectedActivityActive}
                onClick={() => void activateSelectedActivity()}
                className="w-full rounded-xl bg-[#e51c24] px-3 py-3 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:bg-emerald-600"
              >
                {activityActionLoading ? 'Mengaktifkan...' : isSelectedActivityActive ? 'Kegiatan Sedang Aktif' : 'Aktifkan Kegiatan'}
              </button>
            )}
{canShareReports && (
            <div className="grid grid-cols-2 gap-2"><button type="button" disabled={activityActionLoading} onClick={() => void printActivityReport('attendance')} className="rounded-lg border border-slate-200 px-2 py-2 text-[10px] font-bold text-slate-700 disabled:opacity-50">Cetak Daftar Hadir</button><button type="button" disabled={activityActionLoading} onClick={() => void printActivityReport('evaluation')} className="rounded-lg border border-slate-200 px-2 py-2 text-[10px] font-bold text-slate-700 disabled:opacity-50">Cetak Evaluasi</button><button type="button" disabled={activityActionLoading} onClick={() => void shareActivityReport('attendance')} className="rounded-lg border border-slate-200 px-2 py-2 text-[10px] font-bold text-slate-700 disabled:opacity-50">Bagikan Daftar Hadir</button><button type="button" disabled={activityActionLoading} onClick={() => void shareActivityReport('evaluation')} className="rounded-lg border border-slate-200 px-2 py-2 text-[10px] font-bold text-slate-700 disabled:opacity-50">Bagikan Evaluasi</button></div>
            )}
            <button type="button" disabled={activityActionLoading} onClick={() => void deleteSelectedActivity()} className="w-full rounded-xl border border-red-200 px-3 py-2.5 text-xs font-bold text-[#c8202b] disabled:opacity-50">Hapus Kegiatan</button>
          </section>
        </div>
      )}

      {activeMenu === 'proker' && selectedProkerType && (
        <ProgramKerjaView
          programKerjaList={prokers.filter((item) =>
            selectedProkerType === 'Kegiatan'
              ? (item.tipe || 'Kegiatan') === 'Kegiatan'
              : item.tipe === 'Latihan Rutin'
          )}
          onUpdateList={(updatedItems) => {
            const mergedItems = [
              ...prokers.filter((item) =>
                selectedProkerType === 'Kegiatan'
                  ? (item.tipe || 'Kegiatan') !== 'Kegiatan'
                  : item.tipe !== 'Latihan Rutin'
              ),
              ...updatedItems
            ];
            setProkers(mergedItems);
            onUpdateProgramKerjaList?.(mergedItems);
          }}
          isAdmin={currentUser?.role === 'admin' || currentUser?.role === 'dewan' || !!currentUser?.isDewan}
          fixedTipe={selectedProkerType}
          headerTitle={selectedProkerType}
          onBack={() => setSelectedProkerType(null)}
        />
      )}

      {/* ========================================================
          2. HALAMAN KELOLA ANGGOTA DAN SANGGA
          ======================================================== */}
      {activeMenu === 'anggota_sangga' && (
        <div className="space-y-3">
          
          {/* Filter Satuan Putra/Putri */}
          <div className="bg-white rounded-2xl p-2 border border-slate-200 shadow-xs flex items-center justify-between text-xs">
            <span className="text-slate-600 font-bold px-2">Filter Anggota:</span>
            <div className="flex gap-1">
              {(['Semua', 'Putra', 'Putri'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setAnggotaSatuanFilter(s)}
                  className={`py-1 px-3 rounded-xl text-xs font-bold transition-all ${
                    anggotaSatuanFilter === s ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* List Semua Anggota (Klik nama untuk melihat rincian) */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-900 uppercase">
                Data Anggota ({filteredMembers.length} Orang)
              </h3>
              <span className="text-[10px] text-slate-400">Klik nama untuk rincian lengkap</span>
            </div>

            <div className="space-y-1.5">
              {filteredMembers.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Belum ada anggota terdaftar di satuan ini.
                </div>
              ) : (
                filteredMembers.map((m) => {
                  const isDewan = m.role === 'dewan' || m.role === 'admin' || Boolean(m.isDewan);
                  return (
                    <div
                      key={m.uid || m.nama}
                      onClick={() => setSelectedMember(m)}
                      className="bg-slate-50 hover:bg-slate-100 p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer transition-all"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 block truncate">{m.nama}</span>
                          {isDewan && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-100 text-[#e51c24] border border-red-200">
                              🏛️ {m.dewanJabatan || m.jabatan || 'Dewan Ambalan'}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {m.satuan} • Sangga {m.sangga} • {m.tingkat}
                        </span>
                      </div>
                      <span className="text-slate-400 text-xs font-bold">Rincian →</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* MODAL / PANEL RINCIAN ANGGOTA */}
          {selectedMember && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans">
              <div className="bg-white w-full max-w-md rounded-3xl p-5 border border-slate-200 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-900">Rincian Data Anggota</h3>
                  <button
                    type="button"
                    onClick={() => setSelectedMember(null)}
                    className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-2.5 text-xs text-slate-700">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Nama Lengkap</span>
                    <p className="text-sm font-bold text-slate-900">{selectedMember.nama}</p>
                  </div>

                  {/* KELOLA STATUS DEWAN AMBALAN */}
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-amber-900 uppercase">Status Kepengurusan Dewan</span>
                        <p className="font-bold text-slate-900 text-xs">
                          {(selectedMember.role === 'dewan' || Boolean(selectedMember.isDewan))
                            ? `🏛️ ${selectedMember.dewanJabatan || selectedMember.jabatan || 'Pengurus Dewan'}`
                            : '⚜️ Anggota Sangga'}
                        </p>
                      </div>


                    </div>

                    {(selectedMember.role === 'dewan' || Boolean(selectedMember.isDewan)) && (
                      <div className="pt-2 border-t border-amber-200/80 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-slate-600 shrink-0">Jabatan Dewan:</span>
                        <strong className="text-[11px] text-slate-900 text-right">
                          {selectedMember.dewanJabatan || selectedMember.jabatan || 'Dewan Ambalan'}
                        </strong>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Nama Panggilan</span>
                      <p className="font-bold text-slate-900">{selectedMember.namaPanggilan || selectedMember.nama.split(' ')[0]}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Tempat, Tanggal Lahir</span>
                      <p className="font-bold text-slate-900">{selectedMember.ttl || 'Maros, 12 Juli 2009'}</p>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Motto Hidup</span>
                    <p className="italic text-slate-800">&ldquo;{selectedMember.motto || 'Ikhlas Bakti Bina Bangsa, Berbudi Bawa Laksana'}&rdquo;</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Tingkatan</span>
                      <p className="font-bold text-slate-900">{selectedMember.tingkat}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Sangga & Satuan</span>
                      <p className="font-bold text-slate-900">Sangga {selectedMember.sangga} ({selectedMember.satuan})</p>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-0.5">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase">Progres Pengujian SKU Bantara / Laksana</span>
                    <p className="font-bold text-emerald-950">{selectedMember.progresSku || '0/23 Butir SKU Penegak'}</p>
                  </div>

                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 space-y-0.5">
                    <span className="text-[10px] font-bold text-blue-800 uppercase">Keaktifan (Berdasarkan Absensi)</span>
                    <p className="font-bold text-blue-950">{selectedMember.keaktifan || 'Aktif'}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Tutup Rincian
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================
          3. HALAMAN KELOLA PERSURATAN RESMI AMBALAN
          ======================================================== */}
      {activeMenu === 'persuratan' && (
        <PersuratanAmbalanView
          currentUser={currentUser}
          allMembers={allMembers}
          programKerjaList={prokers}
          onBack={() => setActiveMenu('menu')}
        />
      )}

      {activeMenu === 'inventaris' && (
        <KelolaInventarisView onBack={() => setActiveMenu('menu')} />
      )}

      {/* ========================================================
          4. HALAMAN KELOLA KEUANGAN
          ======================================================== */}
      {activeMenu === 'keuangan' && (
        <ComingSoonView title="Kelola Keuangan" subtitle="Pengelolaan kas dan iuran anggota sedang disiapkan." icon="💰" onBackToDashboard={() => setActiveMenu('menu')} />
      )}
      {activeMenu === 'keuangan' && false && (
        <div className="space-y-3">
          
          {/* Ringkasan Kas Keuangan */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2">
            <h3 className="text-xs font-bold text-slate-900 uppercase">Rekapitulasi Keuangan Ambalan</h3>
            
            <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] text-slate-500 block">Kas Terkumpul</span>
                <strong className="text-sm font-bold text-slate-900">
                  Rp {totalKasTerkumpul.toLocaleString('id-ID')}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] text-slate-500 block">Anggota Lunas</span>
                <strong className="text-sm font-bold text-emerald-800">
                  {totalAnggotaLunas} / {iuranData.length}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] text-slate-500 block">Iuran Per Anggota</span>
                <strong className="text-sm font-bold text-slate-900">Rp 10.000 / bln</strong>
              </div>
            </div>
          </div>

          {/* Daftar Iuran & Update Status Bayar Anggota */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-900 uppercase">
                Data Iuran Anggota (Klik untuk update)
              </h3>
              <span className="text-[10px] text-slate-400">Oktober 2026</span>
            </div>

            <div className="space-y-1.5">
              {iuranData.map((item) => (
                <div
                  key={item.memberUid}
                  className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 block truncate">{item.nama}</span>
                    <span className="text-[10px] text-slate-500">{item.satuan} • Sangga {item.sangga} • Rp {item.nominal.toLocaleString('id-ID')}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleIuran(item.memberUid)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      item.isLunas
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : 'bg-red-100 text-red-900 border border-red-300'
                    }`}
                  >
                    {item.isLunas ? 'Lunas' : 'Belum Bayar'}
                  </button>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* ========================================================
          5. HALAMAN KELOLA LAPORAN (REKAP 4 MENU)
          ======================================================== */}

      {activeMenu === 'laporan' && (
        <ComingSoonView title="Kelola Laporan" subtitle="Rekap kegiatan dan laporan masa bakti sedang disiapkan." icon="📊" onBackToDashboard={() => setActiveMenu('menu')} />
      )}
      {activeMenu === 'laporan' && false && (
        <div className="space-y-3">
          
          {/* Pilihan Periode Laporan */}
          <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-xs flex text-xs font-bold">
            <button
              onClick={() => setLaporanPeriode('perkegiatan')}
              className={`flex-1 py-2 rounded-xl transition-all ${
                laporanPeriode === 'perkegiatan' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Perkegiatan
            </button>
            <button
              onClick={() => setLaporanPeriode('pertriwulan')}
              className={`flex-1 py-2 rounded-xl transition-all ${
                laporanPeriode === 'pertriwulan' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Pertriwulan
            </button>
            <button
              onClick={() => setLaporanPeriode('masa_bakti')}
              className={`flex-1 py-2 rounded-xl transition-all ${
                laporanPeriode === 'masa_bakti' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Satu Masa Bakti
            </button>
          </div>

          {/* Sub-Selector Periode */}
          {laporanPeriode === 'perkegiatan' && (
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-xs space-y-1">
              <label className="text-[11px] font-bold text-slate-600 block">Pilih Kegiatan:</label>
              <select
                value={selectedProkerForLaporan}
                onChange={(e) => setSelectedProkerForLaporan(e.target.value)}
                className="w-full text-xs p-2 rounded-xl bg-slate-50 border border-slate-200 outline-none"
              >
                {prokers.map((p) => (
                  <option key={p.id} value={p.id}>{p.nama} ({p.waktuPelaksanaan})</option>
                ))}
              </select>
            </div>
          )}

          {laporanPeriode === 'pertriwulan' && (
            <div className="bg-white rounded-xl p-2 border border-slate-200 shadow-xs grid grid-cols-4 gap-1 text-center text-xs font-bold">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  onClick={() => setSelectedTriwulan(num)}
                  className={`py-1.5 rounded-lg ${
                    selectedTriwulan === num ? 'bg-[#e51c24] text-white' : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  Triwulan {num}
                </button>
              ))}
            </div>
          )}

          {/* DOKUMEN REKAPITULASI DARI KEEMPAT MENU */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
            <div className="border-b border-slate-200 pb-3 text-center space-y-0.5">
              <span className="text-[10px] font-bold uppercase text-slate-500">
                {laporanPeriode === 'perkegiatan' && 'Laporan Realisasi Perkegiatan'}
                {laporanPeriode === 'pertriwulan' && `Laporan Triwulan ${selectedTriwulan} Dewan Ambalan`}
                {laporanPeriode === 'masa_bakti' && 'Laporan Pertanggungjawaban Akhir Masa Bakti (LPJ)'}
              </span>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Rekapitulasi Dewan Ambalan La Surullah Petta Lopo
              </h3>
              <p className="text-[11px] text-slate-500">Gudep 10-035 & 10-036 SMPI Al-Wasi Maros</p>
            </div>

            {/* 1. Rekap Program Kerja */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <h4 className="text-xs font-bold text-slate-900">1. Rekapitulasi Program Kerja</h4>
              <p className="text-xs text-slate-700 leading-relaxed">
                Tercatat sebanyak <strong>{prokers.filter((item) => !item.isNonProker).length} program kerja</strong> telah direncanakan dan dijadwalkan secara tertib. Keterlaksanaan kegiatan berjalan sesuai target ambalan dengan dukungan penuh seluruh sangga penegak.
              </p>
            </div>

            {/* 2. Rekap Anggota & Sangga */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <h4 className="text-xs font-bold text-slate-900">2. Rekapitulasi Keanggotaan & Sangga</h4>
              <p className="text-xs text-slate-700 leading-relaxed">
                Total keanggotaan aktif berjumlah <strong>{allMembers.length} penegak</strong>, terbagi dalam 5 Sangga (Perintis, Penegas, Pendobrak, Pencoba, Pelaksana) di Gugus Depan 10-035 Putra dan 10-036 Putri. Seluruh anggota terpantau aktif dan berdisiplin tinggi.
              </p>
            </div>

            {/* 3. Rekap Persuratan */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <h4 className="text-xs font-bold text-slate-900">3. Rekapitulasi Persuratan Resmi</h4>
              <p className="text-xs text-slate-700 leading-relaxed">
                Telah diterbitkan sebanyak <strong>{suratList.length} surat resmi keluar</strong>, meliputi surat undangan rapat pleno, surat tugas delegasi kegiatan, surat dispensasi belajar, dan surat keterangan aktif ambalan.
              </p>
            </div>

            {/* 4. Rekap Keuangan */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <h4 className="text-xs font-bold text-slate-900">4. Rekapitulasi Keuangan & Iuran</h4>
              <p className="text-xs text-slate-700 leading-relaxed">
                Penerimaan kas iuran anggota ambalan mencapai <strong>Rp {totalKasTerkumpul.toLocaleString('id-ID')}</strong> dengan tingkat pelunasan sebesar <strong>{iuranData.length > 0 ? Math.round((totalAnggotaLunas / iuranData.length) * 100) : 0}%</strong>. Pembukuan kas dikelola secara tertib, transparan, dan dapat dipertanggungjawabkan.
              </p>
            </div>

            {/* Tombol Aksi Cetak PDF */}
            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs transition-all"
              >
                Cetak / Unduh PDF Laporan
              </button>
            </div>
          </div>

        </div>
      )}


      {showEndMasaBakti && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
            <div>
              <h3 className="text-base font-black text-slate-900">Akhiri Masa Bakti?</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">Data program kerja, kegiatan, presensi, evaluasi, notifikasi, persuratan, dan keuangan periode ini akan disimpan ke arsip. Data operasional akan dikosongkan untuk memulai masa bakti baru. Arsip lama tidak dihapus.</p>
            </div>
            <label className="block space-y-1 text-xs font-bold text-slate-700">Nama masa bakti yang akan diakhiri
              <input value={endingMasaBaktiName} onChange={(event) => setEndingMasaBaktiName(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium outline-none focus:border-red-400" placeholder="Masa Bakti 2026/2027" />
            </label>
            {masaBaktiError && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{masaBaktiError}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={masaBaktiBusy} onClick={() => setShowEndMasaBakti(false)} className="flex-1 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 disabled:opacity-50">Batal</button>
              <button type="button" disabled={masaBaktiBusy} onClick={() => void handleEndMasaBakti()} className="flex-1 rounded-xl bg-red-700 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50">{masaBaktiBusy ? 'Menyimpan...' : 'Arsipkan & Akhiri'}</button>
            </div>
          </div>
        </div>
      )}

      {showMasaBaktiHistory && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Riwayat Masa Bakti</h3>
              <button type="button" onClick={() => setShowMasaBaktiHistory(false)} className="rounded-lg px-2 py-1 text-lg font-bold text-slate-500" aria-label="Tutup">×</button>
            </div>
            <p className="text-xs text-slate-600">Pilih arsip untuk memuat kembali data periode tersebut. Masa bakti yang sedang aktif akan dibuatkan cadangan otomatis sebelum diganti.</p>
            {masaBaktiError && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{masaBaktiError}</p>}
            {masaBaktiBusy && <p className="py-4 text-center text-xs text-slate-500">Memuat riwayat...</p>}
            {!masaBaktiBusy && masaBaktiArchives.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Belum ada arsip masa bakti.</p>}
            {masaBaktiArchives.map((archive) => (
              <div key={archive.archive_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">{archive.period_name}</p>
                  <p className="mt-1 text-[10px] text-slate-500">Diakhiri: {new Date(archive.archived_at).toLocaleString('id-ID')}</p>
                </div>
                <button type="button" disabled={masaBaktiBusy} onClick={() => { setSelectedMasaBaktiArchive(archive); setMasaBaktiError(''); }} className="shrink-0 rounded-lg bg-emerald-700 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50">Muat</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedMasaBaktiArchive && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Muat Masa Bakti?</h3>
            <p className="text-xs leading-relaxed text-slate-600">Muat kembali arsip <strong>{selectedMasaBaktiArchive.period_name}</strong>? Data periode aktif saat ini akan disimpan sebagai arsip cadangan otomatis, lalu data arsip pilihan dipulihkan.</p>
            {masaBaktiError && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{masaBaktiError}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={masaBaktiBusy} onClick={() => setSelectedMasaBaktiArchive(null)} className="flex-1 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700">Batal</button>
              <button type="button" disabled={masaBaktiBusy} onClick={() => void handleRestoreMasaBakti()} className="flex-1 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50">{masaBaktiBusy ? 'Memuat...' : 'Muat Masa Bakti'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
