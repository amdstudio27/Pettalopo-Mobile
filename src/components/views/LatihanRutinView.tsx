import React, { useState, useEffect, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import QRCode from 'qrcode';
import { 
  Flame, 
  Clock, 
  MapPin, 
  Shirt, 
  Plus, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Radio, 
  Users, 
  UserCheck, 
  Send, 
  ShieldAlert, 
  Check, 
  ChevronDown, 
  ChevronUp, 
  Lock, 
  Unlock,
  Filter,
  UserPlus,
  Printer,
  Eye,
  MoreVertical,
  Pencil,
  Trash2,
  QrCode,
  Download,
  Copy
} from 'lucide-react';
import { PresensiKegiatanModal } from '../dashboard/PresensiKegiatanModal';
import { ProgramKerjaItem, AttendanceSession, AttendanceRecord, UserAccount, KegiatanEvaluation } from '../../types';
import { 
  subscribeToActiveSession, 
  subscribeToAttendanceSessions,
  subscribeToMyAttendanceRecords,
  subscribeToMyKegiatanEvaluations,
  toggleAttendanceSession, 
  subscribeToSessionRecords, 
  recordAttendance,
  subscribeToKegiatanEvaluations,
  hasSubmittedKegiatanEvaluation,
  saveProgramKerjaItem,
  activateAttendanceSessionForProgramKerja,
  activateAdhocAttendanceSession,
  updateAttendanceSession,
  deleteAttendanceSession,
  setAttendanceSessionCode,
  getAttendanceSessionCode
} from '../../services/supabaseService';
import { supabase } from '../../lib/supabase';
import { createActivityReportPdf } from '../../services/activityReportPdfGenerator';
import { deliverPdfFile } from '../../services/pdfFileDelivery';
import { MenuHeaderCard } from '../common/MenuHeaderCard';
import { confirmDialog } from '../../lib/confirmDialog';

interface LatihanRutinViewProps {
  programKerjaList?: ProgramKerjaItem[];
  currentUser: UserAccount;
  allMembers?: UserAccount[];
  isAdmin: boolean;
  selectedKegiatan?: ProgramKerjaItem | null;
  canShareReports?: boolean;
  onNavigateToProgramKerja?: () => void;
  onBack?: () => void;
  refreshSequence?: number;
}

// Koordinat Pangkalan Sanggar Gudep 10-035 & 10-036 (Maros, Sulawesi Selatan)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const PANGKALAN_COORDS = {
  lat: -5.0069,
  lng: 119.5746,
  nama: 'Sanggar Ambalan La Surullah Petta Lopo (Gudep 10-035 & 10-036)'
};


const INDONESIAN_MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function toDateInputValue(value: string): string {
  const iso = value.match(/^(20\d{2})-(\d{2})-(\d{2})$/);
  if (iso) return value;
  const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const localized = value.match(/(\d{1,2})(?:\s*[-–]\s*\d{1,2})?\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(20\d{2})/i);
  if (localized) {
    const month = monthNames.findIndex((name) => name.toLowerCase() === localized[2].toLowerCase());
    if (month >= 0) return `${localized[3]}-${String(month + 1).padStart(2, '0')}-${String(Number(localized[1])).padStart(2, '0')}`;
  }
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return '';
}

function getProgramKerjaStartDate(item: ProgramKerjaItem): Date | null {
  const raw = item.waktuPelaksanaan || '';
  const monthPattern = INDONESIAN_MONTH_NAMES.join('|');
  const explicitDate = raw.match(new RegExp('(\\d{1,2})(?:\\s*[-–]\\s*\\d{1,2})?\\s+(' + monthPattern + ')\\s+(20\\d{2})', 'i'));
  if (explicitDate) {
    const monthIndex = INDONESIAN_MONTH_NAMES.findIndex((month) => month.toLowerCase() === explicitDate[2].toLowerCase());
    return new Date(Number(explicitDate[3]), monthIndex, Number(explicitDate[1]));
  }

  const monthName = raw.match(new RegExp(monthPattern, 'i'))?.[0] || item.bulan;
  const monthIndex = INDONESIAN_MONTH_NAMES.findIndex((month) => month.toLowerCase() === String(monthName || '').toLowerCase());
  if (monthIndex < 0) return null;

  const now = new Date();
  const explicitYear = raw.match(/\b(20\d{2})\b/)?.[1];
  const year = explicitYear ? Number(explicitYear) : now.getFullYear() + (monthIndex < now.getMonth() ? 1 : 0);
  const week = Number(raw.match(/pekan\s*(?:ke[- ]?)?(\d+)/i)?.[1] || 1);
  return new Date(year, monthIndex, 1 + Math.max(0, week - 1) * 7);
}

export const LatihanRutinView: React.FC<LatihanRutinViewProps> = ({
  programKerjaList = [],
  currentUser,
  allMembers = [],
  isAdmin,
  selectedKegiatan,
  canShareReports = false,
  onNavigateToProgramKerja,
  onBack,
  refreshSequence = 0
}) => {
  const latihanFromProker = programKerjaList.filter(p => p.tipe === 'Latihan Rutin');

  // Firebase Real-time Session & Records
  const [activeSession, setActiveSession] = useState<AttendanceSession | null>(null);
  const [viewingAttendanceSession, setViewingAttendanceSession] = useState<AttendanceSession | null>(null);
  const [attendancePreviewUrl, setAttendancePreviewUrl] = useState<string | null>(null);
  const [isPreparingAttendancePreview, setIsPreparingAttendancePreview] = useState(false);
  const [attendancePreviewError, setAttendancePreviewError] = useState('');
  const [attendancePreviewPdf, setAttendancePreviewPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [attendancePreviewPageCount, setAttendancePreviewPageCount] = useState(0);
  const attendancePreviewCanvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const attendanceDataSession = viewingAttendanceSession || activeSession;

  useEffect(() => {
    return () => {
      if (attendancePreviewUrl) URL.revokeObjectURL(attendancePreviewUrl);
    };
  }, [attendancePreviewUrl]);

  useEffect(() => {
    if (!attendancePreviewUrl) {
      setAttendancePreviewPdf(null);
      setAttendancePreviewPageCount(0);
      return;
    }

    let cancelled = false;
    const loadingTask = pdfjsLib.getDocument({ url: attendancePreviewUrl });
    loadingTask.promise.then((pdf) => {
      if (cancelled) return;
      setAttendancePreviewPdf(pdf);
      setAttendancePreviewPageCount(pdf.numPages);
    }).catch((error) => {
      if (cancelled) return;
      console.error('Gagal membaca PDF daftar hadir:', error);
      setAttendancePreviewError(error instanceof Error ? error.message : 'PDF gagal dibaca untuk pratinjau.');
    });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [attendancePreviewUrl]);

  useEffect(() => {
    if (!attendancePreviewPdf || attendancePreviewPageCount === 0) return;

    let cancelled = false;
    const renderTasks: Array<{ cancel: () => void }> = [];
    const renderPages = async () => {
      for (let pageNumber = 1; pageNumber <= attendancePreviewPageCount; pageNumber += 1) {
        if (cancelled) return;
        const canvas = attendancePreviewCanvasRefs.current[pageNumber - 1];
        if (!canvas) continue;

        const page = await attendancePreviewPdf.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(280, window.innerWidth - 48);
        const scale = Math.min(1.5, availableWidth / baseViewport.width);
        const viewport = page.getViewport({ scale });
        const outputScale = window.devicePixelRatio || 1;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas pratinjau PDF tidak tersedia.');

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.maxWidth = '100%';
        canvas.style.height = 'auto';

        const renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined
        });
        renderTasks.push(renderTask);
        await renderTask.promise;
      }
    };

    renderPages().catch((error) => {
      if (cancelled || error?.name === 'RenderingCancelledException') return;
      console.error('Gagal merender halaman PDF daftar hadir:', error);
      setAttendancePreviewError(error instanceof Error ? error.message : 'Halaman PDF gagal ditampilkan.');
    });

    return () => {
      cancelled = true;
      renderTasks.forEach((task) => task.cancel());
    };
  }, [attendancePreviewPdf, attendancePreviewPageCount]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [myAttendanceRecords, setMyAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [myEvaluations, setMyEvaluations] = useState<KegiatanEvaluation[]>([]);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [evaluations, setEvaluations] = useState<KegiatanEvaluation[]>([]);
  const [isTogglingSession, setIsTogglingSession] = useState(false);
  const [showCreateAttendanceForm, setShowCreateAttendanceForm] = useState(false);
  const [selectedCreateActivityId, setSelectedCreateActivityId] = useState('');
  const [newAttendanceActivityName, setNewAttendanceActivityName] = useState('');
  const [newAttendanceCodeEnabled, setNewAttendanceCodeEnabled] = useState(false);
  const [newAttendanceCode, setNewAttendanceCode] = useState('');
  const [newAttendanceDate, setNewAttendanceDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [newAttendanceCollectRating, setNewAttendanceCollectRating] = useState(true);
  const [newAttendanceCollectEvaluation, setNewAttendanceCollectEvaluation] = useState(true);
  const [isCreatingAttendance, setIsCreatingAttendance] = useState(false);
  const [showAttendanceHistory, setShowAttendanceHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [printingSessionId, setPrintingSessionId] = useState<string | null>(null);
  const [selectedPrintSessionIds, setSelectedPrintSessionIds] = useState<string[]>([]);
  const [openSessionMenuId, setOpenSessionMenuId] = useState<string | null>(null);
  const [editingSession, setEditingSession] = useState<AttendanceSession | null>(null);
  const [editSessionTitle, setEditSessionTitle] = useState('');
  const [editSessionDate, setEditSessionDate] = useState('');
  const [editCollectRating, setEditCollectRating] = useState(true);
  const [editCollectEvaluation, setEditCollectEvaluation] = useState(true);
  const [isSavingSessionEdit, setIsSavingSessionEdit] = useState(false);
  const [guestQrSession, setGuestQrSession] = useState<AttendanceSession | null>(null);
  const [guestQrDataUrl, setGuestQrDataUrl] = useState('');
  const [guestQrUrl, setGuestQrUrl] = useState('');
  const [isGuestQrBusy, setIsGuestQrBusy] = useState(false);
  const [guestQrError, setGuestQrError] = useState('');
  const [guestRecords, setGuestRecords] = useState<Array<{ id: string; full_name: string; position: string; phone: string; satuan: 'Putra' | 'Putri' | null; created_at: string }>>([]);
  const [memberDetails, setMemberDetails] = useState<Record<string, { full_name: string; jabatan: string; nomor_hp: string; satuan: 'Putra' | 'Putri' | null }>>({});
  const [memberDetailsLoading, setMemberDetailsLoading] = useState(false);

  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [hasSubmittedEvaluation, setHasSubmittedEvaluation] = useState(false);

  // Admin Manual Attendance Form State
  const [showAdminManualModal, setShowAdminManualModal] = useState(false);
  const [manualMemberName, setManualMemberName] = useState('');
  const [manualGudep, setManualGudep] = useState<'10-035' | '10-036'>('10-035');
  const [manualSangga, setManualSangga] = useState<'Perintis' | 'Penegas' | 'Pendobrak' | 'Pencoba' | 'Pelaksana'>('Perintis');
  const [manualStatus, setManualStatus] = useState<'Hadir' | 'Izin' | 'Sakit' | 'Alpa'>('Hadir');
  const [manualNotes, setManualNotes] = useState('');

  // Filter for Attendee List
  const [filterSangga, setFilterSangga] = useState<string>('Semua');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [showAttendeesList, setShowAttendeesList] = useState(true);

  // Sesi kegiatan dibaca dari server; setiap kegiatan aktif tetap tersedia sampai anggota menyelesaikan kewajibannya.
  useEffect(() => {
    const unsubscribe = subscribeToAttendanceSessions((sessions) => {
      setAttendanceSessions(sessions);
      setActiveSession((current) => {
        if (current && sessions.some((session) => session.id === current.id && session.isOpen)) {
          return sessions.find((session) => session.id === current.id) || current;
        }
        return sessions.find((session) => session.isOpen) || null;
      });
    });
    return () => { if (unsubscribe) unsubscribe(); };
  }, [refreshSequence]);

  useEffect(() => {
    const unsubscribe = subscribeToMyAttendanceRecords(currentUser.uid || '', setMyAttendanceRecords);
    return () => { if (unsubscribe) unsubscribe(); };
  }, [currentUser.uid, refreshSequence]);

  useEffect(() => {
    const unsubscribe = subscribeToMyKegiatanEvaluations(currentUser.uid || '', setMyEvaluations);
    return () => { if (unsubscribe) unsubscribe(); };
  }, [currentUser.uid, refreshSequence]);

  // 2. Subscribe to Records when active session exists
  useEffect(() => {
    if (!attendanceDataSession || !['admin', 'dewan', 'pembina'].includes(currentUser.role)) {
      setRecords([]);
      return;
    }

    setRecords([]);
    const localRecordsKey = `ambalan_records_${attendanceDataSession.id}`;
    const savedRecords = localStorage.getItem(localRecordsKey);
    if (savedRecords) {
      try {
        setRecords(JSON.parse(savedRecords));
      } catch {}
    }

    const unsubscribe = subscribeToSessionRecords(attendanceDataSession.id, (loadedRecords) => {
      setRecords(loadedRecords);
      localStorage.setItem(localRecordsKey, JSON.stringify(loadedRecords));
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [attendanceDataSession?.id, currentUser.role, refreshSequence]);

  useEffect(() => {
    if (!attendanceDataSession || !['admin', 'dewan', 'pembina'].includes(currentUser.role)) {
      setGuestRecords([]);
      return;
    }
    let active = true;
    setGuestRecords([]);
    const loadGuestRecords = async () => {
      const { data, error } = await supabase.from('attendance_guest_records')
        .select('id,full_name,position,phone,satuan,created_at')
        .eq('session_id', attendanceDataSession.id)
        .order('created_at', { ascending: true });
      if (!active) return;
      if (error) { console.error('Gagal memuat presensi tamu:', error); return; }
      setGuestRecords((data || []) as typeof guestRecords);
    };
    const channel = supabase.channel(`attendance-guests-${attendanceDataSession.id}-${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attendance_guest_records', filter: `session_id=eq.${attendanceDataSession.id}` }, () => { void loadGuestRecords(); })
      .subscribe();
    void loadGuestRecords();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [attendanceDataSession?.id, currentUser.role, refreshSequence]);

  useEffect(() => {
    let active = true;
    const userIds = [...new Set(records
      .filter((record) => record.status === 'Hadir' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(record.userId || ''))
      .map((record) => record.userId as string))];
    if (!attendanceDataSession || !['admin', 'dewan', 'pembina'].includes(currentUser.role) || userIds.length === 0) {
      setMemberDetails({});
      setMemberDetailsLoading(false);
      return;
    }
    setMemberDetailsLoading(true);
    void supabase.rpc('get_attendance_member_details', { p_user_ids: userIds }).then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error('Gagal memuat identitas anggota untuk daftar hadir:', error);
        setMemberDetails({});
      } else {
        const next: typeof memberDetails = {};
        (data || []).forEach((row: any) => { next[row.user_id] = { full_name: row.full_name, jabatan: row.jabatan, nomor_hp: row.nomor_hp, satuan: row.satuan }; });
        setMemberDetails(next);
      }
      setMemberDetailsLoading(false);
    });
    return () => { active = false; };
  }, [attendanceDataSession?.id, records, currentUser.role, refreshSequence]);

  // Load evaluations and check this account's one-time submission for the active activity.
  useEffect(() => {
    if (!['admin', 'dewan', 'pembina'].includes(currentUser.role)) {
      setEvaluations([]);
      return;
    }
    const unsubscribe = subscribeToKegiatanEvaluations(setEvaluations);
    return () => { if (unsubscribe) unsubscribe(); };
  }, [currentUser.role, refreshSequence]);

  useEffect(() => {
    let cancelled = false;
    setHasSubmittedEvaluation(false);
    if (!activeSession?.id || !currentUser.uid) return;
    void hasSubmittedKegiatanEvaluation(activeSession.id)
      .then((submitted) => { if (!cancelled) setHasSubmittedEvaluation(submitted); })
      .catch((error) => console.error('Gagal memeriksa status evaluasi:', error));
    return () => { cancelled = true; };
  }, [activeSession?.id, currentUser.uid, refreshSequence]);

  // Close the topmost attendance dialog before leaving the presensi route.
  useEffect(() => {
    const handleNestedBack = (event: Event) => {
      if (showEvaluationModal) {
        setShowEvaluationModal(false);
        event.preventDefault();
      } else if (showAdminManualModal) {
        setShowAdminManualModal(false);
        event.preventDefault();
      } else if (viewingAttendanceSession) {
        setViewingAttendanceSession(null);
        event.preventDefault();
      }
    };
    window.addEventListener('pettalopo:back', handleNestedBack);
    return () => window.removeEventListener('pettalopo:back', handleNestedBack);
  }, [showEvaluationModal, showAdminManualModal, viewingAttendanceSession]);

  // Catatan presensi yang sudah tersimpan adalah sumber kebenaran status selesai.
  // Evaluasi tetap ditampilkan bila tersedia, tetapi kegagalan memuat evaluasi tidak
  // boleh menghilangkan riwayat atau membuka presensi ulang.
  const completedSessionIds = new Set(
    myAttendanceRecords
      .filter((record) => record.sessionId)
      .map((record) => record.sessionId as string)
  );
  if (activeSession && hasSubmittedEvaluation && myAttendanceRecords.some((record) => record.sessionId === activeSession.id)) {
    completedSessionIds.add(activeSession.id);
  }
  const sortByNewest = (a: AttendanceSession, b: AttendanceSession) =>
    (Date.parse(b.openedAt || '') || 0) - (Date.parse(a.openedAt || '') || 0);
  const pendingActivities = attendanceSessions
    .filter((session) => session.isOpen && !completedSessionIds.has(session.id))
    .sort(sortByNewest);
  const historyActivities = attendanceSessions
    .filter((session) => !session.isOpen || completedSessionIds.has(session.id))
    .sort(sortByNewest);

  const currentMonthIndex = new Date().getMonth();
  const attendanceActivityOptions = [...programKerjaList].sort((a, b) => {
    const aIsCurrentMonth = getProgramKerjaStartDate(a)?.getMonth() === currentMonthIndex;
    const bIsCurrentMonth = getProgramKerjaStartDate(b)?.getMonth() === currentMonthIndex;
    return Number(bIsCurrentMonth) - Number(aIsCurrentMonth);
  });

  const handleCreateAttendance = async (event: React.FormEvent) => {
    event.preventDefault();
    if (currentUser.role !== 'admin' && currentUser.role !== 'dewan') return;
    const isOtherActivity = selectedCreateActivityId === 'lainnya';
    const otherName = newAttendanceActivityName.trim();
    if (!selectedCreateActivityId || (isOtherActivity && !otherName)) return;

    const now = new Date();
    const selectedDate = new Date(`${newAttendanceDate}T12:00:00`);
    if (!newAttendanceDate || Number.isNaN(selectedDate.getTime())) {
      alert('Tanggal pelaksanaan wajib dipilih.');
      return;
    }
    if (newAttendanceCodeEnabled && newAttendanceCode.trim().length < 4) {
      alert('Kode presensi harus terdiri dari minimal 4 karakter.');
      return;
    }
    const selectedDateStr = selectedDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const selectedItem = isOtherActivity
      ? null
      : programKerjaList.find((item) => item.id === selectedCreateActivityId) || null;
    if (!isOtherActivity && !selectedItem) {
      alert('Kegiatan yang dipilih tidak ditemukan. Muat ulang halaman lalu coba kembali.');
      return;
    }

    const activityId = selectedItem?.id || `non-proker-${now.getTime()}`;
    const duplicateActiveSession = attendanceSessions.some((session) => session.isOpen && (
      session.id === activityId || (isOtherActivity && session.title.trim().toLocaleLowerCase() === otherName.toLocaleLowerCase())
    ));
    if (duplicateActiveSession) {
      alert('Presensi untuk kegiatan ini sudah aktif. Tidak dibuat duplikat.');
      return;
    }

    const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const monthIndex = now.getMonth();
    const bulanUrutan = (monthIndex + 6) % 12 + 1;
    const activityIdForSession = selectedItem?.id || `rapat-${now.getTime()}`;

    setIsCreatingAttendance(true);
    let sessionActivated = false;
    try {
      if (isOtherActivity) {
        await activateAdhocAttendanceSession({
          id: activityIdForSession,
          title: otherName,
          date: selectedDateStr,
          collectRating: newAttendanceCollectRating,
          collectEvaluation: newAttendanceCollectRating && newAttendanceCollectEvaluation,
          requiresCode: newAttendanceCodeEnabled
        });
      } else if (selectedItem) {
        await activateAttendanceSessionForProgramKerja({ ...selectedItem, waktuPelaksanaan: selectedDateStr }, newAttendanceCodeEnabled);
      }
      sessionActivated = true;
      await setAttendanceSessionCode(activityIdForSession, newAttendanceCodeEnabled ? newAttendanceCode.trim() : null);
      setShowCreateAttendanceForm(false);
      setSelectedCreateActivityId('');
      setNewAttendanceActivityName('');
      setNewAttendanceCollectRating(true);
      setNewAttendanceCollectEvaluation(true);
      setNewAttendanceCodeEnabled(false);
      setNewAttendanceCode('');
      setNewAttendanceDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
      alert('Presensi berhasil dibuat dan diaktifkan.');
    } catch (error) {
      console.error('Gagal membuat presensi baru:', error);
      if (sessionActivated && newAttendanceCodeEnabled) {
        try { await toggleAttendanceSession(activityIdForSession, false); }
        catch (closeError) { console.error('Gagal menutup sesi setelah kode tidak tersimpan:', closeError); }
      }
      alert(error instanceof Error ? error.message : 'Presensi gagal dibuat. Periksa koneksi dan hak akses.');
    } finally {
      setIsCreatingAttendance(false);
    }
  };

  // Toggle Session (Admin Only)
  const handleToggleSession = async () => {
    if (!isAdmin) return;
    setIsTogglingSession(true);

    const now = new Date();
    const todayStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const sessionId = selectedKegiatan?.id || activeSession?.id || `sesi_${Date.now()}`;
    const selectedSessionIsOpen = activeSession?.id === sessionId && activeSession.isOpen;
    const newStatus = !selectedSessionIsOpen;
    const sessionTitle = selectedKegiatan?.nama || `Latihan Rutin Pramuka Penegak - ${todayStr}`;
    const sessionDate = selectedKegiatan?.waktuPelaksanaan || todayStr;
    const sessionTipe = selectedKegiatan?.tipe === 'Latihan Rutin' ? 'Latihan Rutin' : 'Kegiatan';

    try {
      // Close a different open session before opening the selected activity.
      if (newStatus && activeSession?.isOpen && activeSession.id !== sessionId) {
        await toggleAttendanceSession(activeSession.id, false);
      }
      await toggleAttendanceSession(sessionId, newStatus, {
        id: sessionId,
        title: sessionTitle,
        date: sessionDate,
        tipe: sessionTipe,
        lokasiPangkalan: PANGKALAN_COORDS.nama
      });

      if (!newStatus) {
        setActiveSession(null);
      } else {
        setActiveSession({
          id: sessionId,
          title: sessionTitle,
          date: sessionDate,
          isOpen: true,
          openedAt: now.toISOString(),
          openedBy: currentUser.nama,
          tipe: sessionTipe,
          lokasiPangkalan: PANGKALAN_COORDS.nama
        });
      }
    } catch (e) {
      console.error('Error toggling session:', e);
      alert('Sesi presensi gagal diperbarui di server. Periksa koneksi atau hak akses, lalu coba kembali.');
    } finally {
      setIsTogglingSession(false);
    }
  };

  // Submit Admin Manual Attendance
  const handleAdminManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession?.isOpen || !manualMemberName.trim()) return;

    const dummyId = `manual_${Date.now()}`;
    const nowTime = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    const newRecord: Omit<AttendanceRecord, 'id'> = {
      sessionId: activeSession.id,
      userId: dummyId,
      date: activeSession.date,
      sangga: manualSangga,
      gudep: manualGudep,
      memberName: manualMemberName.trim(),
      status: manualStatus,
      metode: 'manual',
      notes: manualNotes.trim() ? `[Diisi Pembina]: ${manualNotes}` : '[Diisi oleh Pembina/Admin]',
      timestamp: nowTime,
      submittedBy: 'admin'
    };

    try {
      await recordAttendance(newRecord, `${activeSession.id}_${dummyId}`);
      setShowAdminManualModal(false);
      setManualMemberName('');
      setManualNotes('');
    } catch (e) {
      console.error('Error recording manual attendance:', e);
      const localRecord: AttendanceRecord = {
        ...newRecord,
        id: `${activeSession.id}_${dummyId}`
      };
      setRecords(prev => [...prev, localRecord]);
      setShowAdminManualModal(false);
    }
  };

  const sessionEvaluations = evaluations.filter(item => item.kegiatanId === activeSession?.id);
  const isPembina = currentUser.role === 'pembina';
  const canPrintHistory = currentUser.role === 'admin' || currentUser.role === 'dewan' || currentUser.isDewan === true || isPembina;

  const handlePrintSelectedAttendanceHistory = async () => {
    const selectedSessions = attendanceSessions.filter((session) => selectedPrintSessionIds.includes(session.id));
    if (!selectedSessions.length) {
      setHistoryError('Pilih minimal satu presensi untuk dicetak.');
      return;
    }
    setPrintingSessionId('selected');
    setHistoryError('');
    try {
      const sessionIds = selectedSessions.map((session) => session.id);
      const { data, error } = await supabase
        .from('attendance_records')
        .select('id,session_id,user_id,payload,created_at')
        .in('session_id', sessionIds)
        .order('created_at', { ascending: true });
      if (error) throw error;
      const { data: guestData, error: guestError } = await supabase
        .from('attendance_guest_records')
        .select('session_id,full_name,position,phone,satuan,created_at')
        .in('session_id', sessionIds)
        .order('created_at', { ascending: true });
      if (guestError) throw guestError;

      const recordsBySession = new Map<string, typeof data>();
      (data || []).forEach((row) => {
        const current = recordsBySession.get(row.session_id) || [];
        current.push(row);
        recordsBySession.set(row.session_id, current);
      });
      const guestsBySession = new Map<string, typeof guestData>();
      (guestData || []).forEach((row) => {
        const current = guestsBySession.get(row.session_id) || [];
        current.push(row);
        guestsBySession.set(row.session_id, current);
      });
      const memberUserIds = [...new Set((data || []).map((row) => row.user_id))];
      const { data: memberDetailRows, error: memberDetailsError } = await supabase.rpc('get_attendance_member_details', { p_user_ids: memberUserIds });
      if (memberDetailsError) throw memberDetailsError;
      const membersById = new Map((memberDetailRows || []).map((member: any) => [member.user_id, member]));
      const activities = selectedSessions.map((session) => {
        let unclassifiedCount = 0;
        const memberAttendanceRows = (recordsBySession.get(session.id) || []).flatMap((row) => {
          const record = row.payload as AttendanceRecord;
          if (record.status !== 'Hadir') return [];
          const member = membersById.get(row.user_id) as any;
          const satuan = member?.satuan;
          if (satuan !== 'Putra' && satuan !== 'Putri') {
            unclassifiedCount += 1;
            return [];
          }
          return [{
            memberName: member?.full_name || record.memberName || 'Nama tidak tersedia',
            jabatan: member?.jabatan || '-',
            nomorHp: member?.nomor_hp || '-',
            attendanceDateTime: new Date(row.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
            satuan,
            createdAt: row.created_at
          }];
        });
        const guestAttendanceRows = (guestsBySession.get(session.id) || []).flatMap((guest) => {
          if (guest.satuan !== 'Putra' && guest.satuan !== 'Putri') { unclassifiedCount += 1; return []; }
          return [{
            memberName: guest.full_name,
            jabatan: guest.position,
            nomorHp: guest.phone,
            attendanceDateTime: new Date(guest.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
            satuan: guest.satuan,
            createdAt: guest.created_at
          }];
        });
        const attendanceRows = [...memberAttendanceRows, ...guestAttendanceRows]
          .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
          .map(({ createdAt, ...row }) => row);
        return { activityTitle: session.title, activityDate: session.date, attendanceRows, unclassifiedCount };
      });

      const pdf = await createActivityReportPdf({
        kind: 'attendance',
        activityTitle: selectedSessions.length === 1 ? selectedSessions[0].title : 'Daftar Hadir Terpilih',
        activityDate: selectedSessions.length === 1 ? selectedSessions[0].date : '-',
        activities
      });
      const safeTitle = selectedSessions.length === 1
        ? selectedSessions[0].title.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'Kegiatan'
        : `${selectedSessions.length}-Presensi-Terpilih`;
      const result = await deliverPdfFile(pdf, `Daftar-Hadir-${safeTitle}.pdf`);
      setHistoryError(result.message);
    } catch (error) {
      console.error('Gagal mencetak riwayat presensi:', error);
      setHistoryError(error instanceof Error ? error.message : 'PDF daftar hadir gagal dibuat.');
    } finally {
      setPrintingSessionId(null);
    }
  };

  const canManageAttendance = currentUser.role === 'admin' || currentUser.role === 'dewan';
  const handleViewSessionCode = async (session: AttendanceSession) => {
    setOpenSessionMenuId(null);
    try {
      const code = await getAttendanceSessionCode(session.id);
      window.alert(`Kode Presensi\n${session.title}\n\n${code}`);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Kode presensi gagal ditampilkan.');
    }
  };
  const beginViewAttendance = async (session: AttendanceSession) => {
    setViewingAttendanceSession(session);
    setOpenSessionMenuId(null);
    setAttendancePreviewUrl(null);
    setAttendancePreviewError('');
    setIsPreparingAttendancePreview(true);
    try {
      const { data: memberRows, error: memberError } = await supabase
        .from('attendance_records')
        .select('id,session_id,user_id,payload,created_at')
        .eq('session_id', session.id)
        .order('created_at', { ascending: true });
      if (memberError) throw memberError;

      const { data: guestRows, error: guestError } = await supabase
        .from('attendance_guest_records')
        .select('full_name,position,phone,satuan,created_at')
        .eq('session_id', session.id)
        .order('created_at', { ascending: true });
      if (guestError) throw guestError;

      const memberUserIds = [...new Set((memberRows || []).map((row) => row.user_id))];
      const { data: memberDetailsRows, error: detailsError } = await supabase.rpc(
        'get_attendance_member_details',
        { p_user_ids: memberUserIds }
      );
      if (detailsError) throw detailsError;
      const detailsById = new Map((memberDetailsRows || []).map((member: any) => [member.user_id, member]));

      let unclassifiedCount = 0;
      const memberAttendanceRows = (memberRows || []).flatMap((row) => {
        const record = row.payload as AttendanceRecord;
        if (record.status !== 'Hadir') return [];
        const member = detailsById.get(row.user_id) as any;
        const satuan = member?.satuan;
        if (satuan !== 'Putra' && satuan !== 'Putri') {
          unclassifiedCount += 1;
          return [];
        }
        return [{
          memberName: member?.full_name || record.memberName || 'Nama tidak tersedia',
          jabatan: member?.jabatan || '-',
          nomorHp: member?.nomor_hp || '-',
          attendanceDateTime: new Date(row.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
          satuan,
          createdAt: row.created_at
        }];
      });
      const guestAttendanceRows = (guestRows || []).flatMap((guest) => {
        if (guest.satuan !== 'Putra' && guest.satuan !== 'Putri') {
          unclassifiedCount += 1;
          return [];
        }
        return [{
          memberName: guest.full_name,
          jabatan: guest.position,
          nomorHp: guest.phone,
          attendanceDateTime: new Date(guest.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
          satuan: guest.satuan,
          createdAt: guest.created_at
        }];
      });
      const attendanceRows = [...memberAttendanceRows, ...guestAttendanceRows]
        .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
        .map(({ createdAt, ...row }) => row);
      const pdf = await createActivityReportPdf({
        kind: 'attendance',
        activityTitle: session.title,
        activityDate: session.date,
        attendanceRows,
        unclassifiedCount
      });
      const pdfBuffer = new Uint8Array(pdf.byteLength);
      pdfBuffer.set(pdf);
      const blob = new Blob([pdfBuffer.buffer], { type: 'application/pdf' });
      setAttendancePreviewUrl(URL.createObjectURL(blob));
    } catch (error) {
      console.error('Gagal menyiapkan pratinjau daftar hadir:', error);
      setAttendancePreviewError(error instanceof Error ? error.message : 'Pratinjau daftar hadir gagal dimuat.');
    } finally {
      setIsPreparingAttendancePreview(false);
    }
  };

  const handlePrintAttendancePreview = () => {
    if (!attendancePreviewUrl) return;
    const printWindow = window.open(attendancePreviewUrl, '_blank');
    if (!printWindow) {
      setAttendancePreviewError('Izinkan pop-up browser untuk mencetak dokumen.');
      return;
    }
    printWindow.addEventListener('load', () => printWindow.print(), { once: true });
  };
  const beginEditSession = (session: AttendanceSession) => {
    setEditingSession(session);
    setEditSessionTitle(session.title);
    setEditSessionDate(toDateInputValue(session.date));
    setEditCollectRating(session.collectRating !== false);
    setEditCollectEvaluation(session.collectRating !== false && session.collectEvaluation !== false);
    setOpenSessionMenuId(null);
  };

  const handleSaveSessionEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingSession || !editSessionTitle.trim() || !editSessionDate) return;
    setIsSavingSessionEdit(true);
    try {
      const updated: AttendanceSession = {
        ...editingSession,
        title: editSessionTitle.trim(),
        date: editSessionDate === toDateInputValue(editingSession.date)
          ? editingSession.date
          : new Date(`${editSessionDate}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
        collectRating: editCollectRating,
        collectEvaluation: editCollectRating && editCollectEvaluation
      };
      await updateAttendanceSession(updated);
      setAttendanceSessions((previous) => previous.map((session) => session.id === updated.id ? updated : session));
      setEditingSession(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Perubahan presensi gagal disimpan.');
    } finally {
      setIsSavingSessionEdit(false);
    }
  };

  const handleDeleteSession = async (session: AttendanceSession) => {
    setOpenSessionMenuId(null);
    const confirmed = await confirmDialog({
      title: 'Hapus presensi?',
      message: `"${session.title}" beserta seluruh daftar hadir yang terkait akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Hapus',
      cancelText: 'Batal',
      destructive: true
    });
    if (!confirmed) return;
    try {
      await deleteAttendanceSession(session.id);
      setAttendanceSessions((previous) => previous.filter((item) => item.id !== session.id));
      setSelectedPrintSessionIds((previous) => previous.filter((id) => id !== session.id));
      if (viewingAttendanceSession?.id === session.id) setViewingAttendanceSession(null);
      if (activeSession?.id === session.id) {
        setActiveSession(null);
        setRecords([]);
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Presensi gagal dihapus.');
    }
  };

  const handleCreateGuestQr = async (session: AttendanceSession) => {
    if (!canManageAttendance || !session.isOpen) return;
    setGuestQrSession(session);
    setGuestQrDataUrl('');
    setGuestQrUrl('');
    setGuestQrError('');
    setIsGuestQrBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('guest-attendance', {
        body: { action: 'create', sessionId: session.id }
      });
      if (error) throw error;
      if (!data?.token) throw new Error(data?.error || 'QR Code gagal dibuat.');
      // Always generate the public GitHub Pages URL, including when the QR is created from the APK.
      const url = new URL('https://amdstudio27.github.io/Pettalopo-Mobile/');
      url.searchParams.set('presensi-tamu', data.token);
      const publicUrl = url.toString();
      const image = await QRCode.toDataURL(publicUrl, { width: 640, margin: 2, errorCorrectionLevel: 'H' });
      setGuestQrUrl(publicUrl);
      setGuestQrDataUrl(image);
    } catch (error) {
      setGuestQrError(error instanceof Error ? error.message : 'QR Code gagal dibuat.');
    } finally {
      setIsGuestQrBusy(false);
    }
  };

  const handleCopyGuestLink = async () => {
    if (!guestQrUrl) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(guestQrUrl);
      else {
        const field = document.createElement('textarea');
        field.value = guestQrUrl;
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Perangkat tidak mendukung penyalinan link.');
      }
      setGuestQrError('Link presensi berhasil disalin.');
    } catch (error) {
      setGuestQrError(error instanceof Error ? error.message : 'Link presensi gagal disalin.');
    }
  };

  const handleCloseGuestQr = async () => {
    if (!guestQrSession) return;
    setIsGuestQrBusy(true);
    setGuestQrError('');
    try {
      const { error } = await supabase.functions.invoke('guest-attendance', {
        body: { action: 'close', sessionId: guestQrSession.id }
      });
      if (error) throw error;
      setGuestQrDataUrl('');
      setGuestQrUrl('');
      setGuestQrError('QR tamu telah dinonaktifkan. Presensi anggota tetap berjalan.');
    } catch (error) {
      setGuestQrError(error instanceof Error ? error.message : 'QR tamu gagal dinonaktifkan.');
    } finally {
      setIsGuestQrBusy(false);
    }
  };

  const shareReport = async (title: string, text: string) => {
    try {
      if (navigator.share) await navigator.share({ title, text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); alert('Laporan disalin. Silakan bagikan melalui aplikasi pilihan Anda.'); }
      else alert('Fitur berbagi tidak tersedia pada perangkat ini.');
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') alert('Laporan gagal dibagikan.');
    }
  };
  const printReport = (title: string, rows: string[]) => {
    const popup = window.open('', '_blank', 'width=800,height=700');
    if (!popup) { alert('Izinkan pop-up untuk mencetak laporan.'); return; }
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
    popup.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>body{font:12px Arial,sans-serif;padding:28px;color:#111}h1{font-size:18px}li{margin:8px 0;line-height:1.5}</style></head><body><h1>${escapeHtml(title)}</h1><ol>${rows.map(row => `<li>${escapeHtml(row)}</li>`).join('')}</ol></body></html>`);
    popup.document.close(); popup.focus(); popup.print();
  };
  const attendanceReportRows = records.map((record, index) => `${index + 1}. ${record.memberName} — ${record.sangga} — ${record.status} — ${record.timestamp || '-'}`);
  const evaluationReportRows = sessionEvaluations.map((item, index) => `${index + 1}. ${item.memberName || 'Tanpa nama'} | Rating ${item.rating}/5 | Evaluasi: ${[item.kelebihan, item.kekurangan, item.masukan].filter(Boolean).join(' — ')}`);
  const sortedAttendanceSessions = [...attendanceSessions].sort(sortByNewest);
  const allAttendanceSessionsSelected = sortedAttendanceSessions.length > 0
    && sortedAttendanceSessions.every((session) => selectedPrintSessionIds.includes(session.id));

  // Stats
  const totalHadir = records.filter(r => r.status === 'Hadir').length;
  const totalIzin = records.filter(r => r.status === 'Izin').length;
  const totalSakit = records.filter(r => r.status === 'Sakit').length;
  const totalAlpa = records.filter(r => r.status === 'Alpa').length;

  // Filtered Attendees
  const filteredRecords = records.filter(r => {
    const matchSangga = filterSangga === 'Semua' || r.sangga === filterSangga;
    const matchStatus = filterStatus === 'Semua' || r.status === filterStatus;
    return matchSangga && matchStatus;
  });
  const unifiedAttendanceRows = [
    ...records.filter((record) => record.status === 'Hadir').flatMap((record) => {
      const detail = memberDetails[record.userId || ''];
      if (!detail || (detail.satuan !== 'Putra' && detail.satuan !== 'Putri')) return [];
      return [{ id: record.id, nama: detail.full_name || record.memberName, jabatan: detail.jabatan || '-', nomorHp: detail.nomor_hp || '-', satuan: detail.satuan, createdAt: record.createdAt || '', waktu: record.createdAt ? new Date(record.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) : [record.date || attendanceDataSession?.date || '', record.timestamp || ''].filter(Boolean).join(', ') }];
    }),
    ...guestRecords.flatMap((guest) => {
      if (guest.satuan !== 'Putra' && guest.satuan !== 'Putri') return [];
      return [{ id: guest.id, nama: guest.full_name, jabatan: guest.position, nomorHp: guest.phone, satuan: guest.satuan, createdAt: guest.created_at, waktu: new Date(guest.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) }];
    })
  ].sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0));
  const unclassifiedAttendanceCount = records.filter((record) => record.status === 'Hadir' && (!memberDetails[record.userId || ''] || !['Putra', 'Putri'].includes(memberDetails[record.userId || ''].satuan || ''))).length
    + guestRecords.filter((guest) => guest.satuan !== 'Putra' && guest.satuan !== 'Putri').length;

  const renderSessionCard = (session: AttendanceSession, isHistory: boolean) => {
    const alreadySubmitted = completedSessionIds.has(session.id);
    return (
      <section key={session.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-black leading-snug text-slate-900">{session.title}</h4>
            <p className="mt-1 text-[11px] text-slate-500">{session.date}</p>
            {canManageAttendance && session.isOpen && (
              <button type="button" onClick={() => void handleCreateGuestQr(session)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50">
                <QrCode className="h-3.5 w-3.5" /> QR Presensi Tamu
              </button>
            )}
          </div>
          {canPrintHistory && (
            <div className="relative shrink-0">
              <button type="button" onClick={() => setOpenSessionMenuId((current) => current === session.id ? null : session.id)} aria-label={`Menu presensi ${session.title}`} className="grid h-8 w-8 place-items-center rounded-full text-slate-600 hover:bg-slate-100">
                <MoreVertical className="h-5 w-5" />
              </button>
              {openSessionMenuId === session.id && (
                <div className="absolute right-0 top-9 z-20 w-36 min-w-[9rem] whitespace-nowrap rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                  <button type="button" onClick={() => beginViewAttendance(session)} className="flex w-full flex-nowrap items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Eye className="h-3.5 w-3.5" /> Lihat
                  </button>
                  {session.requiresCode === true && (
                    <button type="button" onClick={() => void handleViewSessionCode(session)} className="flex w-full flex-nowrap items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      <Lock className="h-3.5 w-3.5" /> Lihat Kode
                    </button>
                  )}
                  {canManageAttendance && (
                    <>
                      <button type="button" onClick={() => beginEditSession(session)} className="flex w-full flex-nowrap items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button type="button" onClick={() => void handleDeleteSession(session)} className="flex w-full flex-nowrap items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50">
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        {isHistory ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-center text-xs font-bold text-slate-600">
            {alreadySubmitted ? 'Presensi sudah diisi' : 'Presensi ditutup'}
          </p>
        ) : (
          <button type="button" onClick={() => { setActiveSession(session); setShowEvaluationModal(true); }} className="w-full rounded-xl bg-[#e51c24] px-4 py-3 text-sm font-black text-white shadow-xs">
            Isi Presensi
          </button>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4 pb-24 font-sans">
      <MenuHeaderCard
        title="Presensi"
        subtitle="Isi presensi kegiatan"
        onBack={onBack || (() => {})}
        actionRight={canPrintHistory ? (
          <button type="button" onClick={() => { setShowAttendanceHistory(true); setHistoryError(''); }} aria-label="Riwayat dan cetak presensi" title="Riwayat dan cetak presensi" className="grid h-10 w-10 place-items-center rounded-full text-white">
            <Printer className="h-5 w-5" />
          </button>
        ) : undefined}
      />

      {(currentUser.role === 'admin' || currentUser.role === 'dewan') && (
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          {!showCreateAttendanceForm ? (
            <button
              type="button"
              onClick={() => setShowCreateAttendanceForm(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c81e28] px-4 py-3 text-xs font-black text-white"
            >
              <Plus className="h-4 w-4" /> Buat Presensi Baru
            </button>
          ) : (
            <form onSubmit={handleCreateAttendance} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900">Buat Presensi Baru</h3>
                <button type="button" onClick={() => { setShowCreateAttendanceForm(false); setSelectedCreateActivityId(''); setNewAttendanceActivityName(''); }} className="text-xs font-bold text-slate-500">Batal</button>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">Pilih kegiatan</label>
                <select
                  required
                  value={selectedCreateActivityId}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSelectedCreateActivityId(value);
                    const item = programKerjaList.find((entry) => entry.id === value);
                    const plannedDate = item ? getProgramKerjaStartDate(item) : null;
                    const date = plannedDate && !Number.isNaN(plannedDate.getTime()) ? plannedDate : new Date();
                    setNewAttendanceDate(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-800"
                >
                  <option value="">Pilih kegiatan...</option>
                  {attendanceActivityOptions.map((item) => (
                    <option key={item.id} value={item.id}>{item.nama}{item.isNonProker ? ' (Non-proker)' : ''}</option>
                  ))}
                  <option value="lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">Tanggal pelaksanaan *</label>
                <input
                  type="date"
                  required
                  value={newAttendanceDate}
                  onChange={(event) => setNewAttendanceDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-800"
                />
              </div>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="mb-1 block text-[11px] font-bold text-slate-700">Kode Presensi</label>
                <select
                  value={newAttendanceCodeEnabled ? 'on' : 'off'}
                  onChange={(event) => {
                    const enabled = event.target.value === 'on';
                    setNewAttendanceCodeEnabled(enabled);
                    if (!enabled) setNewAttendanceCode('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800"
                >
                  <option value="off">OFF — Tanpa kode</option>
                  <option value="on">ON — Gunakan kode</option>
                </select>
                {newAttendanceCodeEnabled && (
                  <input
                    required
                    minLength={4}
                    maxLength={80}
                    value={newAttendanceCode}
                    onChange={(event) => setNewAttendanceCode(event.target.value)}
                    placeholder="Buat kode sendiri (minimal 4 karakter)"
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800"
                  />
                )}
              </div>
              {selectedCreateActivityId === 'lainnya' && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-700">Nama presensi *</label>
                    <input
                      required
                      value={newAttendanceActivityName}
                      onChange={(event) => setNewAttendanceActivityName(event.target.value)}
                      placeholder="Contoh: Rapat di sekolah"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800"
                    />
                  </div>
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-bold text-slate-700">Form yang diaktifkan</p>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input type="checkbox" checked={newAttendanceCollectRating} onChange={(event) => { setNewAttendanceCollectRating(event.target.checked); if (!event.target.checked) setNewAttendanceCollectEvaluation(false); }} />
                      Rating kegiatan
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input type="checkbox" checked={newAttendanceCollectEvaluation} disabled={!newAttendanceCollectRating} onChange={(event) => setNewAttendanceCollectEvaluation(event.target.checked)} />
                      Evaluasi kegiatan
                    </label>
                    <p className="text-[10px] text-slate-500">Evaluasi hanya dapat diaktifkan bersama rating.</p>
                  </div>
                </>
              )}
              {selectedCreateActivityId && selectedCreateActivityId !== 'lainnya' && attendanceSessions.some((session) => session.id === selectedCreateActivityId && session.isOpen) && (
                <p className="text-[11px] font-semibold text-amber-700">Presensi kegiatan ini sudah aktif.</p>
              )}
              <button
                type="submit"
                disabled={isCreatingAttendance || !selectedCreateActivityId || !newAttendanceDate || (newAttendanceCodeEnabled && newAttendanceCode.trim().length < 4) || (selectedCreateActivityId === 'lainnya' && !newAttendanceActivityName.trim()) || attendanceSessions.some((session) => session.id === selectedCreateActivityId && session.isOpen)}
                className="w-full rounded-xl bg-[#c81e28] px-4 py-3 text-xs font-black text-white disabled:opacity-50"
              >
                {isCreatingAttendance ? 'Membuat...' : 'Buat'}
              </button>
            </form>
          )}
        </section>
      )}

      <div className="space-y-5">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Presensi Belum Diisi</h3>
            <span className="text-[10px] font-bold text-slate-500">{pendingActivities.length} presensi</span>
          </div>
          {pendingActivities.length ? pendingActivities.map((session) => renderSessionCard(session, false)) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
              Tidak ada presensi yang menunggu diisi.
            </div>
          )}
        </section>
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Riwayat Presensi</h3>
            <span className="text-[10px] font-bold text-slate-500">{historyActivities.length} presensi</span>
          </div>
          {historyActivities.length ? historyActivities.map((session) => renderSessionCard(session, true)) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
              Belum ada riwayat presensi.
            </div>
          )}
        </section>
      </div>

      {viewingAttendanceSession && canPrintHistory && (
        <div className="fixed inset-2 z-[110] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-4">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-black text-slate-900">Pratinjau Daftar Hadir</h3>
              <p className="truncate text-[11px] text-slate-500">{viewingAttendanceSession.title} • {viewingAttendanceSession.date}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handlePrintAttendancePreview}
                disabled={!attendancePreviewUrl || isPreparingAttendancePreview}
                className="inline-flex items-center gap-2 rounded-lg bg-[#e51c24] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                <Printer className="h-4 w-4" /> Cetak
              </button>
              <button
                type="button"
                onClick={() => { setViewingAttendanceSession(null); setAttendancePreviewUrl(null); setAttendancePreviewError(''); }}
                aria-label="Tutup pratinjau"
                className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
          </header>
          <div className="min-h-0 flex-1 bg-slate-100">
            {isPreparingAttendancePreview ? (
              <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-600">Menyiapkan dokumen daftar hadir...</div>
            ) : attendancePreviewError ? (
              <div role="alert" className="flex h-full items-center justify-center px-6 text-center text-sm text-red-700">{attendancePreviewError}</div>
            ) : attendancePreviewUrl ? (
              <div className="h-full overflow-y-auto px-3 py-4">
                <div className="mx-auto flex w-full max-w-[900px] flex-col items-center gap-4">
                  {Array.from({ length: attendancePreviewPageCount }, (_, index) => (
                    <canvas
                      key={index + 1}
                      ref={(canvas) => { attendancePreviewCanvasRefs.current[index] = canvas; }}
                      aria-label={`Halaman ${index + 1} dari ${attendancePreviewPageCount}`}
                      className="h-auto max-w-full bg-white shadow-md"
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">Dokumen belum tersedia.</div>
            )}
          </div>
        </div>
      )}

      {showAttendanceHistory && canPrintHistory && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4">
          <section className="max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900">Cetak Daftar Hadir</h3>
                <p className="mt-1 text-[11px] text-slate-500">Pilih satu, beberapa, atau semua presensi. Hasilnya digabung dalam satu PDF.</p>
              </div>
              <button type="button" onClick={() => setShowAttendanceHistory(false)} aria-label="Tutup" className="rounded-lg p-2 text-slate-500"><XCircle className="h-5 w-5" /></button>
            </div>
            {historyError && <p role="status" className="rounded-lg bg-slate-100 p-2.5 text-xs text-slate-700">{historyError}</p>}
            {sortedAttendanceSessions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Belum ada presensi.</p>
            ) : (
              <>
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-bold text-slate-800">
                  <input type="checkbox" checked={allAttendanceSessionsSelected} onChange={(event) => setSelectedPrintSessionIds(event.target.checked ? sortedAttendanceSessions.map((session) => session.id) : [])} />
                  Pilih semua presensi
                </label>
                <div className="space-y-2">
                  {sortedAttendanceSessions.map((session) => (
                    <label key={session.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                      <input type="checkbox" checked={selectedPrintSessionIds.includes(session.id)} onChange={(event) => setSelectedPrintSessionIds((previous) => event.target.checked ? [...previous, session.id] : previous.filter((id) => id !== session.id))} />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-slate-900">{session.title}</span>
                        <span className="mt-1 block text-[10px] text-slate-500">{session.date}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <button type="button" disabled={printingSessionId !== null || selectedPrintSessionIds.length === 0} onClick={() => void handlePrintSelectedAttendanceHistory()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e51c24] px-4 py-3 text-xs font-black text-white disabled:opacity-50">
                  <Printer className="h-4 w-4" />{printingSessionId ? 'Menyiapkan PDF...' : `Cetak ${selectedPrintSessionIds.length} Presensi`}
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {guestQrSession && canManageAttendance && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
          <section className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900">QR Presensi Tamu</h3>
                <p className="mt-1 text-[11px] text-slate-500">{guestQrSession.title}</p>
              </div>
              <button type="button" onClick={() => setGuestQrSession(null)} aria-label="Tutup" className="rounded-lg p-2 text-slate-500"><XCircle className="h-5 w-5" /></button>
            </div>
            {isGuestQrBusy && <p className="py-8 text-center text-xs text-slate-500">Menyiapkan QR Code...</p>}
            {guestQrDataUrl && (
              <div className="space-y-3 text-center">
                <img src={guestQrDataUrl} alt="QR Code presensi tamu" className="mx-auto h-64 w-64 max-w-full rounded-xl border border-slate-200 p-2" />
                <a href={guestQrDataUrl} download={`QR-Presensi-${guestQrSession.id}.png`} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e51c24] px-4 py-3 text-xs font-black text-white">
                  <Download className="h-4 w-4" /> Download QR Code
                </a>
                <p className="break-all text-[10px] text-slate-500">{guestQrUrl}</p>
                <button type="button" disabled={isGuestQrBusy || !guestQrUrl} onClick={() => void handleCopyGuestLink()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-700 disabled:opacity-50">
                  <Copy className="h-4 w-4" /> Salin Link Presensi
                </button>
                <button type="button" disabled={isGuestQrBusy} onClick={() => void handleCloseGuestQr()} className="w-full rounded-xl border border-red-200 px-4 py-3 text-xs font-bold text-red-700 disabled:opacity-50">
                  Tutup Presensi Tamu
                </button>
              </div>
            )}
            {guestQrError && <p role="status" className="rounded-lg bg-slate-100 p-3 text-xs text-slate-700">{guestQrError}</p>}
          </section>
        </div>
      )}

      {editingSession && canManageAttendance && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSaveSessionEdit} className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">Edit Presensi</h3>
              <button type="button" onClick={() => setEditingSession(null)} aria-label="Tutup" className="rounded-lg p-2 text-slate-500"><XCircle className="h-5 w-5" /></button>
            </div>
            <label className="block text-[11px] font-bold text-slate-700">Nama presensi
              <input required value={editSessionTitle} onChange={(event) => setEditSessionTitle(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium" />
            </label>
            <label className="block text-[11px] font-bold text-slate-700">Tanggal pelaksanaan
              <input required type="date" value={editSessionDate} onChange={(event) => setEditSessionDate(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium" />
            </label>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-bold text-slate-700">Form yang diaktifkan</p>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={editCollectRating} onChange={(event) => { setEditCollectRating(event.target.checked); if (!event.target.checked) setEditCollectEvaluation(false); }} />
                Rating kegiatan
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={editCollectEvaluation} disabled={!editCollectRating} onChange={(event) => setEditCollectEvaluation(event.target.checked)} />
                Evaluasi kegiatan
              </label>
            </div>
            <button type="submit" disabled={isSavingSessionEdit || !editSessionTitle.trim() || !editSessionDate} className="w-full rounded-xl bg-[#e51c24] px-4 py-3 text-xs font-black text-white disabled:opacity-50">
              {isSavingSessionEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </form>
        </div>
      )}

      {showEvaluationModal && activeSession && (
        <PresensiKegiatanModal
          isOpen={showEvaluationModal}
          onClose={() => setShowEvaluationModal(false)}
          activeKegiatan={{ kegiatanId: activeSession.id, kegiatanNama: activeSession.title, tipe: activeSession.tipe, waktuPelaksanaan: activeSession.date, isRunning: true, isPresensiOpen: true, requiresCode: activeSession.requiresCode === true }}
          currentUser={currentUser}
          collectRating={activeSession.collectRating !== false}
          collectEvaluation={activeSession.collectRating !== false && activeSession.collectEvaluation !== false}
          onSuccess={(evaluation) => {
            if (evaluation) {
              setHasSubmittedEvaluation(true);
              setMyEvaluations((previous) => [evaluation, ...previous.filter((item) => item.kegiatanId !== activeSession.id)]);
            }
            setShowEvaluationModal(false);
            const attendanceRecord: AttendanceRecord = {
              id: `${activeSession.id}_${currentUser.uid}`,
              sessionId: activeSession.id,
              userId: currentUser.uid,
              date: activeSession.date,
              sangga: currentUser.sangga,
              gudep: currentUser.gudep,
              memberName: currentUser.nama,
              status: 'Hadir',
              metode: 'manual',
              submittedBy: 'self'
            };
            setMyAttendanceRecords((previous) => [attendanceRecord, ...previous.filter((record) => record.sessionId !== activeSession.id)]);
          }}
        />
      )}


    </div>
  );
};
