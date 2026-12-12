import React, { useState, useEffect, useRef } from 'react';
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
import QRCode from 'qrcode';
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
  const explicitYear = raw.match(/\\b(20\\d{2})\\b/)?.[1];
  const year = explicitYear ? Number(explicitYear) : now.getFullYear() + (monthIndex < now.getMonth() ? 1 : 0);
  const week = Number(raw.match(/pekan\\s*(?:ke[- ]?)?(\\d+)/i)?.[1] || 1);
  return new Date(year, monthIndex, 1 + Math.max(0, week - 1) * 7);
}

// Hitung jarak Haversine dalam meter
function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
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

  // Mode Tab Pengisian Absen: 'manual' | 'lokasi' | 'qr_code'
  const [attendanceTab, setAttendanceTab] = useState<'lokasi' | 'qr_code' | 'manual'>('qr_code');

  // Form Absensi Mandiri State
  const [selfStatus, setSelfStatus] = useState<'Hadir' | 'Izin' | 'Sakit'>('Hadir');
  const [selfNotes, setSelfNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Digital Location State
  const [isLocating, setIsLocating] = useState(false);
  const [locationResult, setLocationResult] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    distance: number;
    isWithinRadius: boolean;
  } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  // QR Code States
  const [showQrModalAdmin, setShowQrModalAdmin] = useState(false);
  const [adminQrDataUrl, setAdminQrDataUrl] = useState<string>('');
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [showSelfAttendanceModal, setShowSelfAttendanceModal] = useState(false);
  const [hasSubmittedEvaluation, setHasSubmittedEvaluation] = useState(false);
  const [manualQrInput, setManualQrInput] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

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

  // 3. Generate QR Code image when admin opens QR modal or session changes
  useEffect(() => {
    if (activeSession?.id) {
      const token = activeSession.qrToken || `PETTALOPO-LAT-${activeSession.id}`;
      QRCode.toDataURL(token, {
        width: 320,
        margin: 2,
        color: {
          dark: '#991b1b',
          light: '#ffffff'
        }
      })
        .then(url => setAdminQrDataUrl(url))
        .catch(() => {});
    }
  }, [activeSession?.id, activeSession?.qrToken]);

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
      } else if (showScannerModal) {
        setShowScannerModal(false);
        event.preventDefault();
      } else if (showQrModalAdmin) {
        setShowQrModalAdmin(false);
        event.preventDefault();
      } else if (showAdminManualModal) {
        setShowAdminManualModal(false);
        event.preventDefault();
      }
    };
    window.addEventListener('pettalopo:back', handleNestedBack);
    return () => window.removeEventListener('pettalopo:back', handleNestedBack);
  }, [showEvaluationModal, showSelfAttendanceModal, showScannerModal, showQrModalAdmin, showAdminManualModal]);

  // 5. Clean up camera stream if unmounting or modal closes
  useEffect(() => {
    if (!showScannerModal && streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, [showScannerModal]);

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
  const activeActivities = attendanceSessions.filter((session) => session.isOpen && !completedSessionIds.has(session.id));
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
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcomingActivities = programKerjaList
    .filter((item) => {
      if (item.id === activeSession?.id || completedSessionIds.has(item.id)) return false;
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
        qrToken,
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
          qrToken,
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

  // Check-in Geolocation (GPS)
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Perangkat Anda tidak mendukung fitur deteksi lokasi (GPS).');
      return;
    }

    setIsLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);
        const dist = calculateDistanceMeters(lat, lng, PANGKALAN_COORDS.lat, PANGKALAN_COORDS.lng);
        
        // Radius toleransi kehadiran di pangkalan (misal 500 meter)
        const isWithin = dist <= 500;

        setLocationResult({
          lat,
          lng,
          accuracy,
          distance: dist,
          isWithinRadius: isWithin
        });
        setIsLocating(false);
      },
      (err) => {
        console.warn('Geolocation error:', err);
        setIsLocating(false);
        setLocationError(
          err.code === 1 
            ? 'Izin akses lokasi ditolak. Silakan izinkan lokasi di pengaturan browser.'
            : 'Gagal mendeteksi koordinat GPS satelit. Coba pastikan GPS perangkat aktif.'
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };

  // Submit Kehadiran via Check-in Lokasi
  const handleConfirmLocationCheckIn = async () => {
    if (!activeSession?.isOpen || !locationResult) return;
    setIsSubmitting(true);

    const userId = currentUser.uid || `user_${currentUser.nama.replace(/\s+/g, '_').toLowerCase()}`;
    const nowTime = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    const newRecord: Omit<AttendanceRecord, 'id'> = {
      sessionId: activeSession.id,
      userId,
      date: activeSession.date,
      sangga: currentUser.sangga,
      gudep: currentUser.gudep,
      memberName: currentUser.nama,
      status: 'Hadir',
      metode: 'lokasi',
      koordinat: {
        lat: locationResult.lat,
        lng: locationResult.lng,
        akurasi: locationResult.accuracy,
        info: `Check-in GPS: Radius ${locationResult.distance}m dari pangkalan (Akurasi: ±${locationResult.accuracy}m)`
      },
      notes: `[Check-in Lokasi]: Terverifikasi di radius ${locationResult.distance} meter dari Sanggar Ambalan.`,
      timestamp: nowTime,
      submittedBy: 'self'
    };

    try {
      await recordAttendance(newRecord);
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 3000);
    } catch (e) {
      console.error('Error recording location attendance:', e);
      const localRecord: AttendanceRecord = {
        ...newRecord,
        id: `${activeSession.id}_${userId}`
      };
      setRecords(prev => [...prev.filter(r => r.userId !== userId), localRecord]);
      setSubmitSuccess(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start Camera Scanner
  const startCameraScanner = async () => {
    setShowScannerModal(true);
    setCameraError(null);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } else {
        setCameraError('Kamera tidak didukung di peramban ini. Anda bisa menggunakan token sesi langsung.');
      }
    } catch (err) {
      console.warn('Camera error:', err);
      setCameraError('Tidak dapat membuka kamera. Pastikan izin kamera telah diberikan atau masukkan token sesi di bawah.');
    }
  };

  // Submit via QR Code Scan / Token Verification
  const handleVerifyQrCode = async (tokenInput?: string) => {
    if (!activeSession?.isOpen || isSubmitting) return;

    const validToken = activeSession.qrToken || `PETTALOPO-LAT-${activeSession.id}`;
    const testedToken = (tokenInput || manualQrInput).trim();

    // Verifikasi apakah token cocok atau mengandung ID sesi
    if (testedToken !== validToken) {
      alert('Kode QR tidak sesuai dengan sesi latihan aktif hari ini!');
      return;
    }

    setIsSubmitting(true);
    const userId = currentUser.uid || `user_${currentUser.nama.replace(/\s+/g, '_').toLowerCase()}`;
    const nowTime = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    const newRecord: Omit<AttendanceRecord, 'id'> = {
      sessionId: activeSession.id,
      userId,
      date: activeSession.date,
      sangga: currentUser.sangga,
      gudep: currentUser.gudep,
      memberName: currentUser.nama,
      status: 'Hadir',
      metode: 'qr_code',
      notes: '[Scan QR Code]: Kehadiran berhasil diverifikasi melalui pemindaian QR code sesi.',
      timestamp: nowTime,
      submittedBy: 'self'
    };

    try {
      await recordAttendance(newRecord);
      setShowScannerModal(false);
      setShowSelfAttendanceModal(false);
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 3000);
    } catch (e) {
      console.error('Error recording QR attendance:', e);
      setCameraError('Presensi belum tersimpan ke server. Periksa koneksi internet lalu pindai QR kembali.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Decode QR values from the live camera stream on supported mobile browsers.
  const qrVerifyRef = useRef<(token: string) => void>(() => {});
  qrVerifyRef.current = (token) => { void handleVerifyQrCode(token); };
  useEffect(() => {
    if (!showScannerModal) return;
    const Detector = (window as any).BarcodeDetector;
    if (!Detector) {
      setCameraError('Pemindaian QR otomatis tidak didukung pada peramban ini. Masukkan token sesi secara manual.');
      return;
    }
    const detector = new Detector({ formats: ['qr_code'] });
    let active = true;
    let frame = 0;
    const scan = async () => {
      if (!active) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        try {
          const codes = await detector.detect(video);
          const value = codes?.find((code: any) => typeof code.rawValue === 'string')?.rawValue;
          if (value) { qrVerifyRef.current(value); return; }
        } catch { /* Camera frames may be temporarily unreadable. */ }
      }
      frame = requestAnimationFrame(scan);
    };
    frame = requestAnimationFrame(scan);
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [showScannerModal, activeSession?.id]);

  // Submit Izin/Sakit; Hadir wajib diverifikasi melalui QR.
  const handleSubmitSelfAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession?.isOpen || selfStatus === 'Hadir') return;
    if (!selfNotes.trim()) {
      alert('Keterangan wajib diisi untuk status Izin atau Sakit.');
      return;
    }
    setIsSubmitting(true);
    const userId = currentUser.uid;
    const nowTime = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const newRecord: Omit<AttendanceRecord, 'id'> = {
      sessionId: activeSession.id, userId, date: activeSession.date,
      sangga: currentUser.sangga, gudep: currentUser.gudep, memberName: currentUser.nama,
      status: selfStatus, metode: 'manual', notes: selfNotes.trim(),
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
      
      {/* Header Card Latihan Rutin dengan Tombol Kembali Melingkar */}
      <MenuHeaderCard
        title="Latihan Rutin"
        subtitle="Presensi digital & materi penegak mingguan"
        onBack={onBack || (() => {})}
        actionRight={
          isAdmin && onNavigateToProgramKerja ? (
            <button
              onClick={onNavigateToProgramKerja}
              className="px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold border border-white/30 transition-all shrink-0 cursor-pointer"
              title="Kelola jadwal latihan rutin di Program Kerja"
            >
              Jadwal
            </button>
          ) : undefined
        }
      />

      {/* 2. ADMIN ATTENDANCE TOGGLE BAR (Visible to Admin) */}
      {isAdmin && (
        <div className={`rounded-3xl p-4 sm:p-5 border-2 transition-all shadow-xs ${
          activeSession?.isOpen 
            ? 'bg-emerald-50/80 border-emerald-400' 
            : 'bg-slate-50 border-slate-300'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                activeSession?.isOpen 
                  ? 'bg-emerald-600 text-white border-emerald-700' 
                  : 'bg-slate-200 text-slate-600 border-slate-300'
              }`}>
                {activeSession?.isOpen ? <Radio className="w-5 h-5 animate-spin" /> : <Lock className="w-5 h-5" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Panel Kontrol Dewan
                  </h2>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    activeSession?.isOpen 
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                      : 'bg-slate-200 text-slate-700'
                  }`}>
                    {activeSession?.isOpen ? '🟢 SEDANG DIBUKA' : '🔴 DITUTUP'}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-800 mt-0.5">
                  {activeSession?.isOpen 
                    ? `Sesi aktif: ${activeSession.title}` 
                    : 'Absensi saat ini ditutup. Buka sesi agar anggota bisa melakukan presensi digital.'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeSession?.isOpen 
                    ? 'Anggota dapat check-in lokasi atau memindai QR Code sesi hari ini.' 
                    : 'Anggota tidak dapat absen saat sesi dalam status tertutup.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {activeSession?.isOpen && (
                <>
                  {/* Tombol Tampilkan QR Code Resmi */}
                  <button
                    onClick={() => setShowQrModalAdmin(true)}
                    className="px-3 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center gap-1.5 shadow-xs"
                    title="Tampilkan QR code untuk discan anggota"
                  >
                    <span>📱</span>
                    <span>Tampilkan QR Code</span>
                  </button>

                  <button
                    onClick={() => setShowAdminManualModal(true)}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:border-slate-400 text-slate-800 text-xs font-bold flex items-center gap-1.5 shadow-xs"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                    <span>Absen Manual</span>
                  </button>
                </>
              )}

              <button
                onClick={handleToggleSession}
                disabled={isTogglingSession}
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 shadow-sm transition-transform active:scale-95 ${
                  activeSession?.isOpen
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {activeSession?.isOpen ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Nonaktifkan Kegiatan</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>Aktifkan Kegiatan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. MEMBER ATTENDANCE CARD */}
      <div className={`rounded-3xl p-4 sm:p-5 border-2 shadow-xs ${activeSession?.isOpen ? 'bg-white border-amber-400' : 'bg-white border-slate-200'}`}>
        {activeSession?.isOpen ? (
          <div className="space-y-3">
            <div className="pb-3 border-b border-amber-200">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">Kegiatan Aktif</span>
              <h3 className="text-sm font-black text-slate-900 mt-1">{activeSession.title}</h3>
              <p className="text-[11px] text-slate-500">{activeSession.date}</p>
            </div>
            {userRecord ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                <div><p className="text-xs font-bold text-emerald-900">Absensi sudah dikirim</p><p className="text-[11px] text-emerald-700">Status: {userRecord.status}</p></div>
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              </div>
            ) : <p className="text-xs text-slate-600">Silakan isi absensi. Untuk status Hadir, pemindaian barcode kegiatan wajib dilakukan.</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setSelfStatus('Hadir'); setShowSelfAttendanceModal(true); }} disabled={!!userRecord} className="rounded-xl bg-[#e51c24] px-3 py-3 text-xs font-black text-white shadow-sm disabled:opacity-50">{userRecord ? 'Absen Terkirim' : 'Absen'}</button>
              <button type="button" onClick={() => setShowEvaluationModal(true)} disabled={!userRecord || hasSubmittedEvaluation} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-3 text-xs font-black text-amber-900 disabled:opacity-50">{hasSubmittedEvaluation ? 'Evaluasi Terkirim' : 'Evaluasi'}</button>
            </div>
            {submitSuccess && <p className="text-[11px] font-semibold text-emerald-700">Absensi berhasil disimpan.</p>}
            {userRecord && hasSubmittedEvaluation && <p className="text-[11px] text-emerald-700">Absensi dan evaluasi kegiatan telah lengkap.</p>}
          </div>
        ) : (
          <div className="text-center py-6 px-4 space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto border border-slate-200"><Lock className="w-6 h-6" /></div>
            <h3 className="text-sm font-extrabold text-slate-800">Belum Ada Kegiatan Aktif</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">Dewan belum mengaktifkan kegiatan untuk presensi.</p>
          </div>
        )}
      </div>

      {showSelfAttendanceModal && activeSession?.isOpen && !userRecord && (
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
            {selfStatus === 'Hadir' ? (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-600">Status Hadir diverifikasi dengan memindai barcode kegiatan.</p>
                <button type="button" onClick={() => { setShowSelfAttendanceModal(false); startCameraScanner(); }} className="w-full rounded-xl bg-blue-600 py-3 text-xs font-black text-white">Pindai Barcode</button>
              </div>
            ) : (
              <form onSubmit={handleSubmitSelfAttendance} className="space-y-3">
                <div><label className="mb-1 block text-xs font-bold text-slate-700">Keterangan {selfStatus} (wajib)</label><textarea rows={3} value={selfNotes} onChange={(event) => setSelfNotes(event.target.value)} required placeholder={selfStatus === 'Izin' ? 'Tuliskan alasan izin...' : 'Tuliskan keterangan sakit...'} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800" /></div>
                <button type="submit" disabled={isSubmitting || !selfNotes.trim()} className="w-full rounded-xl bg-[#e51c24] py-3 text-xs font-black text-white disabled:opacity-50">{isSubmitting ? 'Menyimpan...' : 'Kirim Absensi'}</button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 4. ATTENDANCE SUMMARY & LIVE ROLL CALL (When Session is Active or Records Exist) */}
      {(activeSession?.isOpen || records.length > 0) && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#e51c24]" />
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Daftar Presensi ({records.length} Anggota)
              </h3>
            </div>
            <button
              onClick={() => setShowAttendeesList(!showAttendeesList)}
              className="text-xs text-slate-500 font-bold hover:text-slate-800 flex items-center gap-1"
            >
              <span>{showAttendeesList ? 'Sembunyikan' : 'Tampilkan'}</span>
              {showAttendeesList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {canShareReports && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => printReport('Daftar Hadir - ' + (activeSession?.title || 'Kegiatan'), attendanceReportRows)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-700">Cetak Daftar Hadir</button>
                <button type="button" onClick={() => void shareReport('Daftar Hadir', attendanceReportRows.join('\\n'))} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-700">Bagikan Daftar Hadir</button>
                <button type="button" onClick={() => printReport('Evaluasi - ' + (activeSession?.title || 'Kegiatan'), evaluationReportRows)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-700">Cetak Evaluasi</button>
                <button type="button" onClick={() => void shareReport('Evaluasi Kegiatan', evaluationReportRows.join('\\n'))} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-700">Bagikan Evaluasi</button>
              </div>
            )}
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-[10px] text-emerald-800 font-bold block">Hadir</span>
              <strong className="text-sm font-black text-emerald-950">{totalHadir}</strong>
            </div>
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
              <span className="text-[10px] text-amber-800 font-bold block">Izin</span>
              <strong className="text-sm font-black text-amber-950">{totalIzin}</strong>
            </div>
            <div className="p-2 rounded-xl bg-blue-50 border border-blue-200">
              <span className="text-[10px] text-blue-800 font-bold block">Sakit</span>
              <strong className="text-sm font-black text-blue-950">{totalSakit}</strong>
            </div>
            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
              <span className="text-[10px] text-rose-800 font-bold block">Alpa</span>
              <strong className="text-sm font-black text-rose-950">{totalAlpa}</strong>
            </div>
          </div>

          {showAttendeesList && (
            <div className="space-y-3 pt-2">
              {/* Filter Sangga & Status */}
              <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                <div className="flex items-center gap-1.5 flex-1 min-w-[130px]">
                  <span className="text-[10px] font-bold text-slate-500">Sangga:</span>
                  <select
                    value={filterSangga}
                    onChange={(e) => setFilterSangga(e.target.value)}
                    className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none flex-1"
                  >
                    <option value="Semua">Semua Sangga</option>
                    <option value="Perintis">Perintis</option>
                    <option value="Penegas">Penegas</option>
                    <option value="Pendobrak">Pendobrak</option>
                    <option value="Pencoba">Pencoba</option>
                    <option value="Pelaksana">Pelaksana</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 flex-1 min-w-[130px]">
                  <span className="text-[10px] font-bold text-slate-500">Status:</span>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none flex-1"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Hadir">Hadir</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Alpa">Alpa</option>
                  </select>
                </div>
              </div>

              {/* List Records */}
              {filteredRecords.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 italic">
                  Belum ada catatan presensi pada filter ini.
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {filteredRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-slate-900 block truncate">{rec.memberName}</strong>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 font-mono">
                            {rec.sangga}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5 font-mono">
                          <span>{rec.timestamp} WITA</span>
                          <span>•</span>
                          <span>
                            {rec.metode === 'lokasi' && '📍 GPS'}
                            {rec.metode === 'qr_code' && '📷 QR'}
                            {(!rec.metode || rec.metode === 'manual') && '📝 Form'}
                          </span>
                          {rec.notes && <span className="truncate max-w-[150px]">("{rec.notes}")</span>}
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0 ${
                        rec.status === 'Hadir'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : rec.status === 'Izin'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : rec.status === 'Sakit'
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}>
                        {rec.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

            </div>
          )}

        </div>
      )}

      {/* 5. JADWAL LATIHAN RUTIN TAHUNAN */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#e51c24]" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Jadwal Silabus Latihan Rutin Penegak
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-bold">
            {latihanFromProker.length} Agenda
          </span>
        </div>

        <div className="space-y-2.5">
          {latihanFromProker.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-mono">
                  Bulan {item.bulan}
                </span>
                <span className="text-[10px] font-bold text-slate-500">
                  {item.status}
                </span>
              </div>

              <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                {item.nama}
              </h4>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                {item.deskripsi}
              </p>

              <div className="pt-1.5 border-t border-slate-200/60 flex items-center justify-between text-[10px] text-slate-500 font-medium">
                <span>📍 {item.tempat || 'Sanggar Pramuka'}</span>
                <span>👕 {item.seragam || 'Seragam Pramuka / Kaos Lapangan'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================
          MODAL 1: TAMPILKAN QR CODE SESI (ADMIN)
          ======================================================== */}
      {showQrModalAdmin && activeSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-200 text-center space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-sm">
                QR Code Presensi Sesi Latihan
              </h3>
              <button
                onClick={() => setShowQrModalAdmin(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Tunjukkan QR Code ini kepada anggota ambalan untuk dipindai saat kegiatan berlangsung.
            </p>

            {/* QR Image */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex justify-center">
              {adminQrDataUrl ? (
                <img src={adminQrDataUrl} alt="QR Code Presensi" className="w-56 h-56 rounded-xl shadow-xs" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-slate-400">
                  Membuat QR...
                </div>
              )}
            </div>

            <div className="p-2 bg-slate-100 rounded-xl text-[11px] font-mono text-slate-700">
              Token Sesi: <strong>{activeSession.qrToken || activeSession.id}</strong>
            </div>

            <button
              onClick={() => setShowQrModalAdmin(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-colors"
            >
              Tutup QR Code
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: SCANNER QR CODE ANGGOTA
          ======================================================== */}
      {showScannerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs font-sans">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                <span>📷</span>
                <span>Pindai QR Code Presensi</span>
              </h3>
              <button
                onClick={() => setShowScannerModal(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* Camera Viewfinder */}
            <div className="relative w-full h-64 bg-black rounded-2xl overflow-hidden flex items-center justify-center border-2 border-slate-800">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {/* Viewfinder Overlay Frame */}
              <div className="absolute inset-8 border-2 border-dashed border-white/70 rounded-2xl pointer-events-none flex items-center justify-center">
                <div className="w-full h-0.5 bg-red-500 animate-pulse" />
              </div>

              {cameraError && (
                <div className="absolute inset-0 bg-slate-900/90 p-4 text-center flex flex-col items-center justify-center text-xs text-white space-y-2">
                  <span>📷</span>
                  <p className="text-[11px] text-slate-300">{cameraError}</p>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              Arahkan kamera ke layar QR Code Pembina. Atau klik tombol verifikasi langsung di bawah:
            </p>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-700">Token sesi (jika kamera tidak didukung)</label>
              <input value={manualQrInput} onChange={(event) => setManualQrInput(event.target.value)} placeholder="Masukkan token dari QR Pembina" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800" />
              <button type="button" onClick={() => handleVerifyQrCode()} disabled={isSubmitting || !manualQrInput.trim()} className="w-full rounded-xl bg-[#e51c24] py-2.5 text-xs font-bold text-white disabled:opacity-50">Verifikasi Token</button>
            </div>

            <button
              onClick={() => setShowScannerModal(false)}
              className="w-full py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 transition-colors"
            >
              Batal
            </button>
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
          statusKehadiran={userRecord?.status || 'Hadir'}
          onSuccess={() => { setHasSubmittedEvaluation(true); setShowEvaluationModal(false); }}
        />
      )}

      {/* ========================================================
          MODAL 3: ADMIN MANUAL ATTENDANCE
          ======================================================== */}
      {showAdminManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-sm">
                Catat Absen Anggota Manual (Pembina)
              </h3>
              <button
                onClick={() => setShowAdminManualModal(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdminManualSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Nama Anggota:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ketik nama anggota..."
                  value={manualMemberName}
                  onChange={(e) => setManualMemberName(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Gugus Depan:
                  </label>
                  <select
                    value={manualGudep}
                    onChange={(e) => setManualGudep(e.target.value as any)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                  >
                    <option value="10-035">Putra (10-035)</option>
                    <option value="10-036">Putri (10-036)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Sangga:
                  </label>
                  <select
                    value={manualSangga}
                    onChange={(e) => setManualSangga(e.target.value as any)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                  >
                    <option value="Perintis">Perintis</option>
                    <option value="Penegas">Penegas</option>
                    <option value="Pendobrak">Pendobrak</option>
                    <option value="Pencoba">Pencoba</option>
                    <option value="Pelaksana">Pelaksana</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Status Kehadiran:
                </label>
                <select
                  value={manualStatus}
                  onChange={(e) => setManualStatus(e.target.value as any)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none"
                >
                  <option value="Hadir">🟢 Hadir</option>
                  <option value="Izin">🟡 Izin</option>
                  <option value="Sakit">🔵 Sakit</option>
                  <option value="Alpa">🔴 Alpa</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Catatan / Keterangan:
                </label>
                <input
                  type="text"
                  placeholder="Catatan dari pembina..."
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdminManualModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800"
                >
                  Simpan Absen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
