import React, { useState, useEffect } from 'react';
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
  UserPlus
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
  subscribeToAllMembers,
  subscribeToKegiatanEvaluations,
  hasSubmittedKegiatanEvaluation
} from '../../services/supabaseService';
import { MenuHeaderCard } from '../common/MenuHeaderCard';

interface LatihanRutinViewProps {
  programKerjaList?: ProgramKerjaItem[];
  currentUser: UserAccount;
  isAdmin: boolean;
  selectedKegiatan?: ProgramKerjaItem | null;
  canShareReports?: boolean;
  onNavigateToProgramKerja?: () => void;
  onBack?: () => void;
  refreshSequence?: number;
}

// Koordinat Pangkalan Sanggar Gudep 10-035 & 10-036 (Maros, Sulawesi Selatan)
const PANGKALAN_COORDS = {
  lat: -5.0069,
  lng: 119.5746,
  nama: 'Sanggar Ambalan La Surullah Petta Lopo (Gudep 10-035 & 10-036)'
};


const INDONESIAN_MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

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
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [myAttendanceRecords, setMyAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [myEvaluations, setMyEvaluations] = useState<KegiatanEvaluation[]>([]);
  const [selectedPresensiTab, setSelectedPresensiTab] = useState<'active' | 'upcoming' | 'completed'>('active');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [evaluations, setEvaluations] = useState<KegiatanEvaluation[]>([]);
  const [allRegisteredMembers, setAllRegisteredMembers] = useState<UserAccount[]>([]);
  const [isTogglingSession, setIsTogglingSession] = useState(false);

  // Form Absensi Mandiri State
  const [selfStatus, setSelfStatus] = useState<'Hadir' | 'Izin' | 'Sakit'>('Hadir');
  const [selfNotes, setSelfNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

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
    if (!activeSession) {
      setRecords([]);
      return;
    }

    const localRecordsKey = `ambalan_records_${activeSession.id}`;
    const savedRecords = localStorage.getItem(localRecordsKey);
    if (savedRecords) {
      try {
        setRecords(JSON.parse(savedRecords));
      } catch {}
    }

    const unsubscribe = subscribeToSessionRecords(activeSession.id, (loadedRecords) => {
      setRecords(loadedRecords);
      localStorage.setItem(localRecordsKey, JSON.stringify(loadedRecords));
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [activeSession?.id, refreshSequence]);

  // 4. Subscribe to all members for admin manual attendance
  useEffect(() => {
    const unsubscribe = subscribeToAllMembers((members) => {
      setAllRegisteredMembers(members);
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [refreshSequence]);

  // Load evaluations and check this account's one-time submission for the active activity.
  useEffect(() => {
    const unsubscribe = subscribeToKegiatanEvaluations(setEvaluations);
    return () => { if (unsubscribe) unsubscribe(); };
  }, [refreshSequence]);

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
      } else if (showSelfAttendanceModal) {
        setShowSelfAttendanceModal(false);
        event.preventDefault();
      } else if (showAdminManualModal) {
        setShowAdminManualModal(false);
        event.preventDefault();
      }
    };
    window.addEventListener('pettalopo:back', handleNestedBack);
    return () => window.removeEventListener('pettalopo:back', handleNestedBack);
  }, [showEvaluationModal, showSelfAttendanceModal, showAdminManualModal]);

  // Find user's own existing attendance record in this session
  const userRecord = records.find(r => 
    (currentUser.uid && r.userId === currentUser.uid) || 
    r.memberName.toLowerCase() === currentUser.nama.toLowerCase()
  );

  const completedSessionIds = new Set(
    myAttendanceRecords
      .filter((record) => record.sessionId && myEvaluations.some((evaluation) => evaluation.kegiatanId === record.sessionId))
      .map((record) => record.sessionId as string)
  );
  if (activeSession && hasSubmittedEvaluation && myAttendanceRecords.some((record) => record.sessionId === activeSession.id)) {
    completedSessionIds.add(activeSession.id);
  }
  const activeActivities = attendanceSessions.filter((session) => session.isOpen && programKerjaList.some((item) => item.id === session.id) && !completedSessionIds.has(session.id));
  const completedActivities = myAttendanceRecords
    .filter((record) => record.sessionId && completedSessionIds.has(record.sessionId))
    .map((record) => {
      const session = attendanceSessions.find((item) => item.id === record.sessionId);
      const evaluation = myEvaluations.find((item) => item.kegiatanId === record.sessionId);
      return {
        id: record.sessionId as string,
        title: session?.title || programKerjaList.find((item) => item.id === record.sessionId)?.nama || 'Kegiatan',
        date: session?.date || record.date,
        status: record.status,
        rating: evaluation?.rating || 0,
        timestamp: evaluation?.timestamp || 0
      };
    })
    .sort((a, b) => b.timestamp - a.timestamp);
  const activeSessionIds = new Set(attendanceSessions.filter((session) => session.isOpen).map((session) => session.id));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcomingActivities = programKerjaList
    .filter((item) => {
      if (activeSessionIds.has(item.id) || completedSessionIds.has(item.id)) return false;
      const date = getProgramKerjaStartDate(item);
      return !!date && date >= today;
    })
    .sort((a, b) => (getProgramKerjaStartDate(a)?.getTime() || 0) - (getProgramKerjaStartDate(b)?.getTime() || 0));

  // Toggle Session (Admin Only)
  const handleToggleSession = async () => {
    if (!isAdmin) return;
    setIsTogglingSession(true);

    const now = new Date();
    const todayStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const sessionId = selectedKegiatan?.id || activeSession?.id || `sesi_${Date.now()}`;
    const selectedSessionIsOpen = activeSession?.id === sessionId && activeSession.isOpen;
    const newStatus = !selectedSessionIsOpen;
    const qrToken = `PETTALOPO-LAT-${sessionId}`;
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

  // Submit attendance using the member-selected status.
  const handleSubmitSelfAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession?.isOpen || isSubmitting) return;
    setIsSubmitting(true);
    const userId = currentUser.uid;
    const nowTime = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const newRecord: Omit<AttendanceRecord, 'id'> = {
      sessionId: activeSession.id, userId, date: activeSession.date,
      sangga: currentUser.sangga, gudep: currentUser.gudep, memberName: currentUser.nama,
      status: selfStatus, metode: 'manual', notes: selfNotes.trim() || undefined,
      timestamp: nowTime, submittedBy: 'self'
    };
    try {
      await recordAttendance(newRecord);
      setShowSelfAttendanceModal(false);
      setSelfNotes('');
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 3000);
    } catch (error) {
      console.error('Error recording attendance:', error);
      alert((error as any)?.code === '23505' ? 'Absensi untuk kegiatan ini sudah pernah dikirim.' : 'Absensi gagal disimpan. Periksa koneksi lalu coba kembali.');
    } finally {
      setIsSubmitting(false);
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
  const evaluationReportRows = sessionEvaluations.map((item, index) => `${index + 1}. ${item.sifatEvaluasi === 'rahasia' ? 'Anonim' : (item.memberName || 'Tanpa nama')} | Rating ${item.rating}/5 | Dipertahankan: ${item.kelebihan} | Diperbaiki: ${item.kekurangan} | Catatan: ${item.masukan || '-'}`);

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

  return (
    <div className="space-y-4 pb-24 font-sans">
      <MenuHeaderCard title="Presensi" subtitle="Absensi, evaluasi, dan riwayat kegiatan" onBack={onBack || (() => {})} />

      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
        <button type="button" onClick={() => setSelectedPresensiTab('active')} className={`min-w-0 rounded-xl px-1 py-3 text-[10px] font-extrabold transition-colors sm:text-xs ${selectedPresensiTab === 'active' ? 'bg-white text-[#c81e28] shadow-xs' : 'text-slate-500'}`}>Kegiatan Aktif</button>
        <button type="button" onClick={() => setSelectedPresensiTab('upcoming')} className={`min-w-0 rounded-xl px-1 py-3 text-[10px] font-extrabold transition-colors sm:text-xs ${selectedPresensiTab === 'upcoming' ? 'bg-white text-[#c81e28] shadow-xs' : 'text-slate-500'}`}>Kegiatan Mendatang</button>
        <button type="button" onClick={() => setSelectedPresensiTab('completed')} className={`min-w-0 rounded-xl px-1 py-3 text-[10px] font-extrabold transition-colors sm:text-xs ${selectedPresensiTab === 'completed' ? 'bg-white text-[#c81e28] shadow-xs' : 'text-slate-500'}`}>Kegiatan Selesai</button>
      </div>

      {selectedPresensiTab === 'active' && (
        <div className="space-y-3">
          {activeActivities.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white px-5 py-10 text-center shadow-xs">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Lock className="h-6 w-6" /></div>
              <h3 className="text-sm font-extrabold text-slate-800">Belum ada kegiatan yang aktif</h3>
            </div>
          ) : activeActivities.map((session) => {
            const attendance = myAttendanceRecords.find((record) => record.sessionId === session.id);
            const evaluation = myEvaluations.find((item) => item.kegiatanId === session.id);
            return (
              <section key={session.id} className="space-y-3 rounded-3xl border-2 border-emerald-300 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="min-w-0">
                    <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[9px] font-black uppercase tracking-wide text-emerald-800">Kegiatan Aktif</span>
                    <h3 className="mt-2 text-sm font-black leading-snug text-slate-900">{session.title}</h3>
                    <p className="mt-1 text-[11px] text-slate-500">{session.date}</p>
                  </div>
                  
                </div>
                {attendance && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    <div><p className="text-xs font-bold text-emerald-900">Absensi sudah dikirim</p><p className="text-[11px] text-emerald-700">Status: {attendance.status}</p></div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={!!attendance} onClick={() => { setActiveSession(session); setSelfStatus('Hadir'); setSelfNotes(''); setShowSelfAttendanceModal(true); }} className="rounded-xl bg-[#c81e28] px-3 py-3 text-xs font-black text-white shadow-xs disabled:bg-emerald-600">{attendance ? 'Absen Terkirim' : 'Absen'}</button>
                  <button type="button" disabled={!attendance || !!evaluation} onClick={() => { setActiveSession(session); setShowEvaluationModal(true); }} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-3 text-xs font-black text-amber-900 disabled:cursor-not-allowed disabled:opacity-50">{evaluation ? 'Evaluasi Terkirim' : 'Evaluasi'}</button>
                </div>
                {attendance && !evaluation && <p className="text-[11px] text-amber-800">Absensi tersimpan. Lengkapi evaluasi dan rating dalam satu formulir agar kegiatan masuk ke Kegiatan Selesai.</p>}
              </section>
            );
          })}
        </div>
      )}

      {selectedPresensiTab === 'upcoming' && (
        <div className="space-y-3">
          {upcomingActivities.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white px-5 py-10 text-center shadow-xs"><Clock className="mx-auto mb-3 h-7 w-7 text-slate-300" /><h3 className="text-sm font-extrabold text-slate-800">Belum ada kegiatan mendatang</h3></div>
          ) : upcomingActivities.map((item) => (
            <section key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2"><span className="rounded-full bg-amber-50 px-2 py-1 text-[9px] font-black uppercase text-amber-800">{item.tipe}</span><span className="text-[10px] font-bold text-slate-500">{getProgramKerjaStartDate(item)?.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
              <h3 className="mt-2 text-sm font-extrabold leading-snug text-slate-900">{item.nama}</h3>
              {item.deskripsi && <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.deskripsi}</p>}
              {item.tempat && <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500"><MapPin className="h-3 w-3" />{item.tempat}</p>}
            </section>
          ))}
        </div>
      )}

      {selectedPresensiTab === 'completed' && (
        <div className="space-y-3">
          {completedActivities.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white px-5 py-10 text-center shadow-xs"><CheckCircle2 className="mx-auto mb-3 h-7 w-7 text-slate-300" /><h3 className="text-sm font-extrabold text-slate-800">Belum ada kegiatan selesai</h3><p className="mt-1 text-xs text-slate-500">Kegiatan akan muncul di sini setelah absensi, evaluasi, dan rating terkirim.</p></div>
          ) : completedActivities.map((item) => (
            <section key={item.id} className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="text-sm font-extrabold leading-snug text-slate-900">{item.title}</h3><p className="mt-1 text-[11px] text-slate-500">{item.date}</p></div><span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-black text-emerald-800">Selesai</span></div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3"><span className="text-[11px] font-bold text-slate-600">Absensi: {item.status}</span><span className="text-sm" aria-label={`Rating ${item.rating} dari 5`}>{'★'.repeat(item.rating)}{'☆'.repeat(Math.max(0, 5 - item.rating))}</span></div>
              <p className="mt-2 text-[10px] font-semibold text-emerald-700">Absensi, evaluasi, dan rating sudah lengkap.</p>
            </section>
          ))}
        </div>
      )}

      {showSelfAttendanceModal && activeSession?.isOpen && !myAttendanceRecords.some((record) => record.sessionId === activeSession.id) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div><h3 className="text-sm font-black text-slate-900">Absensi Kegiatan</h3><p className="text-[11px] text-slate-500">{activeSession.title}</p></div>
              <button type="button" onClick={() => setShowSelfAttendanceModal(false)} className="text-slate-400">✕</button>
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700">Pilih status kehadiran</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Hadir', 'Izin', 'Sakit'] as const).map((status) => (
                  <button key={status} type="button" onClick={() => setSelfStatus(status)} className={`rounded-xl border px-2 py-3 text-xs font-bold ${selfStatus === status ? 'border-[#e51c24] bg-red-50 text-[#e51c24]' : 'border-slate-200 bg-white text-slate-600'}`}>{status}</button>
                ))}
              </div>
            </div>
            <form onSubmit={handleSubmitSelfAttendance} className="space-y-3">
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-700">Pilih status kehadiran</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Hadir', 'Sakit', 'Izin'] as const).map((status) => (
                    <button key={status} type="button" onClick={() => setSelfStatus(status)} className={`rounded-xl border px-2 py-3 text-xs font-bold ${selfStatus === status ? 'border-[#e51c24] bg-red-50 text-[#e51c24]' : 'border-slate-200 bg-white text-slate-600'}`}>{status}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Keterangan (opsional)</label>
                <textarea rows={3} value={selfNotes} onChange={(event) => setSelfNotes(event.target.value)} placeholder={selfStatus === 'Izin' ? 'Alasan izin (opsional)...' : selfStatus === 'Sakit' ? 'Keterangan sakit (opsional)...' : 'Tambahkan keterangan jika diperlukan...'} className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-red-400" />
              </div>
              <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-[#e51c24] py-3 text-xs font-black text-white disabled:opacity-50">{isSubmitting ? 'Menyimpan...' : 'Kirim Absensi'}</button>
            </form>
          </div>
        </div>
      )}

      {showEvaluationModal && activeSession && (
        <PresensiKegiatanModal
          isOpen={showEvaluationModal}
          onClose={() => setShowEvaluationModal(false)}
          activeKegiatan={{ kegiatanId: activeSession.id, kegiatanNama: activeSession.title, tipe: activeSession.tipe, waktuPelaksanaan: activeSession.date, isRunning: true, isPresensiOpen: true }}
          allMembers={allRegisteredMembers}
          currentUser={currentUser}
          statusKehadiran={myAttendanceRecords.find((record) => record.sessionId === activeSession.id)?.status || userRecord?.status || 'Hadir'}
          onSuccess={() => { setHasSubmittedEvaluation(true); setShowEvaluationModal(false); }}
        />
      )}


    </div>
  );
};