import React, { useState, useEffect, useRef } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Home, MoreVertical, CalendarCheck, BookOpen, UserRound, RefreshCw, Bell, ShieldCheck, CircleHelp, Users } from 'lucide-react';
import { SplashScreen } from './components/SplashScreen';
import { NotificationsModal } from './components/NotificationsModal';

// Views
import { HomeView } from './components/views/HomeView';
import { ProfilAmbalanView } from './components/views/ProfilAmbalanView';
import { DashboardView } from './components/views/DashboardView';
import { ProgramKerjaView } from './components/views/ProgramKerjaView';
import { DewanAmbalanView } from './components/views/DewanAmbalanView';
import { LatihanRutinView } from './components/views/LatihanRutinView';
import { AkunView, getScoutMemberStatus } from './components/views/AkunView';
import { KeamananAkunView } from './components/views/KeamananAkunView';
import { DatabaseAnggotaView } from './components/views/DatabaseAnggotaView';
import { AnggotaAmbalanView } from './components/views/AnggotaAmbalanView';
import { DewanAmbalanRosterView } from './components/views/DewanAmbalanRosterView';
import { SanggaView } from './components/views/SanggaView';
import { SkuSkkView } from './components/views/SkuSkkView';
import { QuizPramukaView } from './components/views/QuizPramukaView';
import { ChatAmbalanView } from './components/views/ChatAmbalanView';

import { LaporanView } from './components/views/LaporanView';
import { ComingSoonView } from './components/views/ComingSoonView';
import { KelolaAplikasiView } from './components/views/KelolaAplikasiView';
import { ApkUpdater } from './components/ApkUpdater';
import { supabase } from './lib/supabase';
import { SupabaseAuthPortal } from './components/auth/SupabaseAuthPortal';
import { GuestAttendancePublicView } from './components/views/GuestAttendancePublicView';

import { ActiveMenu, ProgramKerjaItem, UserAccount, AmbalanNotificationItem } from './types';
import { get8DewanPositions, subscribeTo8DewanPositions, Dewan8Position, isUserInDewan } from './data/dewanStructure';
import {
  subscribeToProgramKerja,
  saveProgramKerjaItem,
  syncUserProfile,
  subscribeToAllMembers,
  subscribeToAmbalanNotifications,
  markAmbalanNotificationsRead,
  DEFAULT_ADMIN_ACCOUNT
} from './services/supabaseService';

// Batas tunggu splash untuk pemeriksaan sesi login (jaringan lambat/putus).
const SESSION_CHECK_TIMEOUT_MS = 6000;
// Selama menunggu server, ulangi pemeriksaan sesi dengan jeda ini.
const SESSION_RETRY_INTERVAL_MS = 8000;

function AuthenticatedApp() {
  // Pertahankan tampilan akhir aplikasi saat dibuka kembali
  const [storedMenu, setActiveMenu] = useState<ActiveMenu>(() => {
    try {
      const saved = localStorage.getItem('pettalopo_last_active_menu');
      if (saved) return (saved === 'chat' ? 'home' : saved) as ActiveMenu;
    } catch {}
    return 'home';
  });

  const navigationStackRef = useRef<ActiveMenu[]>([]);
  const activeMenuRef = useRef<ActiveMenu>(storedMenu);

  const navigateToMenu = (menu: ActiveMenu) => {
    const current = activeMenuRef.current;
    if (menu === current) return;
    navigationStackRef.current.push(current);
    activeMenuRef.current = menu;
    setActiveMenu(menu);
    window.history.pushState({ pettalopoMenu: menu }, '', window.location.href);
  };

  const resetNavigation = (menu: ActiveMenu) => {
    navigationStackRef.current = [];
    activeMenuRef.current = menu;
    setActiveMenu(menu);
    window.history.replaceState({ pettalopoMenu: menu }, '', window.location.href);
  };

  const navigateBack = (): boolean => {
    const nestedBack = new Event('pettalopo:back', { cancelable: true });
    window.dispatchEvent(nestedBack);
    if (nestedBack.defaultPrevented) return true;
    if (navigationStackRef.current.length > 0) {
      window.history.back();
      return true;
    }
    if (activeMenuRef.current !== 'home') {
      resetNavigation('home');
      return true;
    }
    return false;
  };

  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AmbalanNotificationItem[]>([]);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const [isUserManagementMode, setIsUserManagementMode] = useState(false);
  const quickMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!isQuickMenuOpen) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(event.target as Node)) {
        setIsQuickMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsQuickMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isQuickMenuOpen]);
  const [selectedAgendaId, setSelectedAgendaId] = useState<string | null>(null);
  const [selectedAttendanceActivity, setSelectedAttendanceActivity] = useState<ProgramKerjaItem | null>(null);
  const [selectedDashboardMonthIndex, setSelectedDashboardMonthIndex] = useState<number | undefined>(undefined);
  const [isAccountEditable, setIsAccountEditable] = useState(false);
  // Splash tetap tampil sampai pemeriksaan sesi login memberi jawaban (atau batas waktu habis).
  const [showPettalopoSplash, setShowPettalopoSplash] = useState(true);
  // null: belum diketahui; true: ada sesi tersimpan di perangkat; false: tidak ada sesi.
  const [hasStoredSession, setHasStoredSession] = useState<boolean | null>(null);
  // resolved: portal sudah punya jawaban pasti (login/pending); offline: server belum terjangkau.
  const [sessionStatus, setSessionStatus] = useState<'checking' | 'offline' | 'resolved'>('checking');
  const [isSessionTimedOut, setIsSessionTimedOut] = useState(false);
  const [sessionRetryKey, setSessionRetryKey] = useState(0);

  // Baca sesi tersimpan (lokal, tanpa jaringan) dan pasang batas tunggu untuk splash.
  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => setHasStoredSession(!!data.session))
      .catch(() => setHasStoredSession(false));
    const timeout = window.setTimeout(() => setIsSessionTimedOut(true), SESSION_CHECK_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, []);

  // Simpan tampilan aktif terakhir setiap berpindah menu
  useEffect(() => {
    if (storedMenu) {
      try {
        localStorage.setItem('pettalopo_last_active_menu', storedMenu);
      } catch {}
    }
  }, [storedMenu]);

  // Live All Members in Ambalan
  const [allMembers, setAllMembers] = useState<UserAccount[]>([]);
  const [dewanPositions, setDewanPositions] = useState<Dewan8Position[]>(() => get8DewanPositions());

  // User Account State: Supabase Auth is the only source of identity
  const [user, setUser] = useState<UserAccount>(() => ({
    ...DEFAULT_ADMIN_ACCOUNT,
    uid: '',
    email: '',
    nama: 'Tamu Ambalan',
    role: 'anggota'
  }));

  // Personal notifications are scoped to the authenticated recipient.
  useEffect(() => {
    if (!user.uid) { setNotifications([]); return; }
    return subscribeToAmbalanNotifications(user.uid, setNotifications);
  }, [user.uid]);

  // Pertahankan login: jangan buka modal login jika user sudah login / memiliki sesi
  // Wajib validasi sesi Supabase; data akun lokal hanya cache, bukan bukti login.
  const [isAuthPortalOpen, setIsAuthPortalOpen] = useState(true);

  // Ada sesi tersimpan tetapi server belum menjawab (mis. jaringan lambat): tampilkan Home
  // dengan banner, bukan formulir login. Menu terakhir tetap diingat di storedMenu.
  const isSessionPending = isAuthPortalOpen && !user.uid && hasStoredSession !== false && sessionStatus !== 'resolved';
  const activeMenu: ActiveMenu = isSessionPending ? 'home' : storedMenu;

  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const [refreshSequence, setRefreshSequence] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const pullStartY = useRef<number | null>(null);
  const pullDistance = useRef<number>(0);
  const [isPullReady, setIsPullReady] = useState(false);

  // Program Kerja List State
  const [programKerjaList, setProgramKerjaList] = useState<ProgramKerjaItem[]>([]);

  const isAdmin = user.role === 'admin';
  const isPrimaryAdmin = user.adminLevel === 'utama';
  const unreadNotificationCount = notifications.filter((item) => item.unread).length;
  const profilePhoto = user.foto || (user as any).fotoUrl || (user as any).photoURL || (user as any).photo || (user as any).avatarUrl || '';
  const isSignedIn = !isAuthPortalOpen && !!user.uid;
  const profileName = user.nama && !['Anggota Ambalan', 'Tamu Ambalan'].includes(user.nama)
    ? user.nama
    : user.nama || 'Anggota Ambalan';
  const profileRole = isPrimaryAdmin ? 'Admin Utama' : isAdmin ? 'Admin 2' : user.role === 'dewan'
    ? user.dewanJabatan || 'Dewan Ambalan'
    : user.role === 'pembina' ? 'Pembina' : user.jabatan && user.jabatan !== 'Pembina Gugus Depan' ? user.jabatan : 'Anggota Ambalan';

  useEffect(() => {
    setProfilePhotoFailed(false);
  }, [profilePhoto]);

  const isDewanAccount = isAdmin || user.role === 'dewan' || user.role === 'pembina' || user.isDewan === true || isUserInDewan(user, dewanPositions);

  useEffect(() => {
    // Jangan reset menu terakhir sebelum profil selesai dimuat.
    if (!user.uid) return;
    if (activeMenu === 'ruang_kerja_dewan' && !isDewanAccount) resetNavigation('home');
    if (activeMenu === 'kelola_aplikasi' && !isAdmin) resetNavigation('home');
  }, [activeMenu, isDewanAccount, isAdmin, user.uid]);

  // Selama menunggu server, ulangi pemeriksaan sesi secara berkala dan saat koneksi pulih.
  useEffect(() => {
    if (!isSessionPending || showPettalopoSplash) return;
    const retry = () => setSessionRetryKey((current) => current + 1);
    const interval = window.setInterval(retry, SESSION_RETRY_INTERVAL_MS);
    window.addEventListener('online', retry);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', retry);
    };
  }, [isSessionPending, showPettalopoSplash]);

  // Logout dari Supabase Auth dan kembali ke halaman login
  const handleLogout = async () => {
    if (!window.confirm('Apakah Anda yakin ingin keluar dari akun Anda?')) return;
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('SignOut error:', e);
    }
    localStorage.removeItem('ambalan_user_account_v3');
    setHasStoredSession(false);
    setUser({ ...DEFAULT_ADMIN_ACCOUNT, uid: '', email: '', nama: 'Tamu Ambalan', role: 'anggota' });
    setIsAuthPortalOpen(true);
    resetNavigation('home');
    setIsQuickMenuOpen(false);
  };

  // Pantau sesi Supabase Auth.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setHasStoredSession(false);
        setIsAuthPortalOpen(true);
        setUser({ ...DEFAULT_ADMIN_ACCOUNT, uid: '', email: '', nama: 'Tamu Ambalan', role: 'anggota' });
      } else {
        setHasStoredSession(true);
      }
    });
    return () => subscription.unsubscribe();
  }, []);


  // Keep browser and Android back navigation aligned with the in-app route stack.
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const nestedBack = new Event('pettalopo:back', { cancelable: true });
      window.dispatchEvent(nestedBack);
      if (nestedBack.defaultPrevented) {
        window.history.pushState({ pettalopoMenu: activeMenuRef.current }, '', window.location.href);
        return;
      }
      if (isNotificationsOpen) {
        setIsNotificationsOpen(false);
        window.history.pushState({ pettalopoMenu: activeMenuRef.current }, '', window.location.href);
        return;
      }
      if (isQuickMenuOpen) {
        setIsQuickMenuOpen(false);
        window.history.pushState({ pettalopoMenu: activeMenuRef.current }, '', window.location.href);
        return;
      }
      const target = event.state?.pettalopoMenu as ActiveMenu | undefined;
      let nextMenu: ActiveMenu | undefined;
      if (target) {
        if (navigationStackRef.current[navigationStackRef.current.length - 1] === target) {
          navigationStackRef.current.pop();
        } else {
          navigationStackRef.current.push(activeMenuRef.current);
        }
        nextMenu = target;
      } else {
        nextMenu = navigationStackRef.current.pop();
      }
      if (!nextMenu) return;
      activeMenuRef.current = nextMenu;
      setActiveMenu(nextMenu);
      if (nextMenu === 'home') setSelectedAgendaId(null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isNotificationsOpen, isQuickMenuOpen]);

  useEffect(() => {
    let cancelled = false;
    let listener: { remove: () => Promise<void> } | undefined;

    CapacitorApp.addListener('backButton', () => {
      if (isNotificationsOpen) {
        setIsNotificationsOpen(false);
        return;
      }
      if (isQuickMenuOpen) {
        setIsQuickMenuOpen(false);
        return;
      }
      if (navigateBack()) return;
      void CapacitorApp.exitApp();
    }).then((handle) => {
      if (cancelled) void handle.remove();
      else listener = handle;
    }).catch((error) => {
      console.warn('Android back button listener could not be registered:', error);
    });

    return () => {
      cancelled = true;
      if (listener) void listener.remove();
    };
  }, [isNotificationsOpen, isQuickMenuOpen]);

  useEffect(() => {
    window.history.replaceState({ pettalopoMenu: activeMenuRef.current }, '', window.location.href);
  }, []);



  // Remove the legacy local account cache; Supabase Auth is the only session authority.
  useEffect(() => {
    localStorage.removeItem('ambalan_user_account_v3');
  }, []);

  // Sync once when the authenticated identity changes, not on every profile state update.
  useEffect(() => {
    if (!user.uid) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user.id !== user.uid) return;
      return syncUserProfile(user).catch((error) => {
        console.error('Authenticated profile sync failed:', error);
      });
    });
  }, [user.uid]);

  // Persist program kerja locally
  useEffect(() => {
    localStorage.setItem('ambalan_program_kerja', JSON.stringify(programKerjaList));
  }, [programKerjaList]);

  useEffect(() => {
    if (!user.uid) return;
    return subscribeTo8DewanPositions(setDewanPositions);
  }, [user.uid, refreshSequence]);

  // Read the approved member directory after Supabase Auth is ready.
  useEffect(() => {
    if (!user.uid) {
      setAllMembers([]);
      return;
    }

    const unsubscribe = subscribeToAllMembers((members) => {
      setAllMembers(members || []);
      const latestUser = members?.find((member) => member.uid === user.uid);
      if (latestUser) {
        setUser((current) => {
          // Role akun berasal dari member_profiles; public_members hanya direktori dan tidak boleh menurunkan role.
          const nextRole = current.role;
          const nextIsDewan = latestUser.isDewan === true;
          const nextDewanJabatan = latestUser.dewanJabatan || '';
          const nextJabatan = latestUser.jabatan || current.jabatan;

          // Realtime emits the row written by syncUserProfile. Returning the
          // same state when these values are unchanged prevents a write loop.
          if (
            current.role === nextRole
            && current.isDewan === nextIsDewan
            && current.dewanJabatan === nextDewanJabatan
            && current.jabatan === nextJabatan
          ) return current;

          return {
            ...current,
            role: nextRole,
            isDewan: nextIsDewan,
            dewanJabatan: nextDewanJabatan,
            jabatan: nextJabatan
          };
        });
      }
    }, (error) => {
      console.error('Public member directory read failed:', error);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user.uid, refreshSequence]);

  // Shared program data is read after Supabase Auth is ready.
  useEffect(() => {
    if (!user.uid) return;

    const unsubscribe = subscribeToProgramKerja(
      (items) => {
        setProgramKerjaList(items);
      },
      (err) => {
        console.error('Authenticated program kerja read failed:', err);
      }
    );

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user.uid, refreshSequence]);

  // Standard Android/WebView pull-to-refresh: refresh as soon as the user releases a 72px pull.
  const handlePullStart = (event: React.TouchEvent<HTMLElement>) => {
    if (mainScrollRef.current?.scrollTop !== 0 || isRefreshing) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, button, a')) return;
    pullStartY.current = event.touches[0]?.clientY ?? null;
    pullDistance.current = 0;
    setIsPullReady(false);
  };

  const handlePullMove = (event: React.TouchEvent<HTMLElement>) => {
    if (pullStartY.current === null || isRefreshing) return;
    const currentY = event.touches[0]?.clientY;
    if (currentY === undefined) return;
    pullDistance.current = Math.max(0, currentY - pullStartY.current);
    setIsPullReady(pullDistance.current >= 72 && mainScrollRef.current?.scrollTop === 0);
  };

  const handlePullEnd = (event: React.TouchEvent<HTMLElement>) => {
    const startY = pullStartY.current;
    const endY = event.changedTouches[0]?.clientY;
    const distance = startY !== null && endY !== undefined ? endY - startY : 0;
    const shouldRefresh = distance >= 72 && mainScrollRef.current?.scrollTop === 0 && !isRefreshing;
    pullStartY.current = null;
    pullDistance.current = 0;
    setIsPullReady(false);
    if (!shouldRefresh) return;

    setIsRefreshing(true);
    setRefreshError('');
    void (async () => {
      try {
        // Refresh live data in place; do not tear down the web app or reset its navigation.
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (session) {
          const { error: userError } = await supabase.auth.getUser();
          if (userError) throw userError;
        }
        setRefreshSequence((current) => current + 1);
      } catch (error) {
        console.error('Pull-to-refresh failed:', error);
        const message = error instanceof Error ? error.message : '';
        setRefreshError(/fetch|network|connection/i.test(message)
          ? 'Koneksi ke server tidak tersedia. Periksa internet lalu tarik untuk mencoba lagi.'
          : message || 'Pembaruan gagal. Tarik ke bawah untuk mencoba lagi.');
      } finally {
        window.setTimeout(() => setIsRefreshing(false), 650);
      }
    })();
  };

  return (
    <div className="h-screen min-h-0 overflow-hidden overscroll-y-none bg-white flex flex-col font-sans antialiased text-slate-800">
      {showPettalopoSplash && (
        <SplashScreen
          ready={!!user.uid || hasStoredSession === false || sessionStatus === 'resolved' || isSessionTimedOut}
          onFinish={() => setShowPettalopoSplash(false)}
        />
      )}
      
      {/* Main Native App Container */}
      <div className="pettalopo-app-shell w-full max-w-[480px] mx-auto h-full min-h-0 overflow-hidden bg-white flex flex-col relative">
        
        <ApkUpdater />

        {/* Dynamic Main Body Scroll View */}
        {activeMenu === 'home' && (
        <header className="pettalopo-topbar pettalopo-topbar-home">
          <button type="button" className="pettalopo-member-shortcut" onClick={() => { setIsAccountEditable(false); navigateToMenu('akun'); }} aria-label={isSignedIn ? "Buka Profil Saya" : "Masuk ke akun"}>
            <span className="pettalopo-member-avatar">
              {isSignedIn && profilePhoto && !profilePhotoFailed
                ? <img src={profilePhoto} alt="" referrerPolicy="no-referrer" onError={() => setProfilePhotoFailed(true)} />
                : <span aria-hidden="true">{isSignedIn ? profileName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() : 'M'}</span>}
            </span>
            <span className="pettalopo-member-meta">
              <strong>{isSignedIn ? profileName : isSessionPending ? 'Menghubungkan…' : 'Masuk'}</strong>
              {isSignedIn && <small>{profileRole}</small>}
            </span>
          </button>
          <div className="flex items-center gap-1">
            {isDewanAccount && (
              <button
                type="button"
                className="pettalopo-menu-button"
                onClick={() => { setIsQuickMenuOpen(false); navigateToMenu('ruang_kerja_dewan'); }}
                aria-label="Buka Ruang Kerja Dewan Ambalan"
                style={{ background: 'transparent' }}
              >
                <img
                  src={`${import.meta.env.BASE_URL}assets/20261218_112216_0000.png`}
                  alt=""
                  width={26}
                  height={26}
                  style={{ width: 26, height: 26, objectFit: 'contain', background: 'transparent', display: 'block' }}
                />
              </button>
            )}
            <div className="pettalopo-overflow-wrap" ref={quickMenuRef}>
              <button type="button" className="pettalopo-menu-button" onClick={() => setIsQuickMenuOpen((open) => !open)} aria-label="Buka menu lainnya" aria-expanded={isQuickMenuOpen}>
                <MoreVertical size={21} />
              </button>
              {isQuickMenuOpen && (
                <div className="pettalopo-overflow-menu" role="menu" aria-label="Pengaturan aplikasi">
                  <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setIsAccountEditable(false); navigateToMenu('akun'); }}>
                    <UserRound size={17} /><span>Profil</span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setIsNotificationsOpen(true); }}>
                    <Bell size={17} /><span>Notifikasi</span>
                    {unreadNotificationCount > 0 && <span className="ml-auto min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setIsUserManagementMode(false); navigateToMenu('keamanan_akun'); }}>
                    <ShieldCheck size={17} /><span>Keamanan dan Akun</span>
                  </button>
                  {isAdmin && (
                    <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setIsUserManagementMode(true); navigateToMenu('keamanan_akun'); }}>
                      <Users size={17} /><span>Kelola User</span>
                    </button>
                  )}
                  <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); navigateToMenu('pengaturan'); }}>
                    <CircleHelp size={17} /><span>Pusat Bantuan</span>
                  </button>
                 </div>
              )}
            </div>
          </div>
        </header>
        )}
        {isSessionPending && !showPettalopoSplash && (
          <div className="flex items-center justify-between gap-3 bg-amber-50 px-3.5 py-2 text-[12px] font-semibold text-amber-800" role="status" aria-live="polite">
            <span className="flex items-center gap-2">
              <RefreshCw size={14} className="animate-spin" />
              Menghubungkan ke server… Data akan muncul saat koneksi pulih.
            </span>
            <button type="button" className="shrink-0 rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 shadow-xs" onClick={() => setSessionRetryKey((current) => current + 1)}>
              Coba lagi
            </button>
          </div>
        )}
        <main ref={mainScrollRef} onTouchStart={handlePullStart} onTouchMove={handlePullMove} onTouchEnd={handlePullEnd} style={{ minHeight: 0, height: 0, flex: '1 1 0%', overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehaviorY: 'contain', touchAction: 'pan-y' }} className={`min-h-0 p-3.5 sm:p-4 pt-3 bg-white pb-28 ${activeMenu === 'home' ? 'pettalopo-main-home' : ''}`}>
          {isPullReady && !isRefreshing && (
            <div className="flex items-center justify-center gap-2 py-2 text-[11px] font-semibold text-slate-500" role="status" aria-live="polite">
              <RefreshCw size={15} className="text-[#e51c24]" />
              Lepaskan untuk memperbarui
            </div>
          )}
          {isRefreshing && (
            <div className="flex items-center justify-center gap-2 py-2 text-[11px] font-semibold text-slate-500" role="status" aria-live="polite">
              <RefreshCw size={15} className="animate-spin text-[#e51c24]" />
              Memperbarui data...
            </div>
          )}
          {refreshError && (
            <div className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
              {refreshError}
            </div>
          )}
          {activeMenu === 'home' && (
            <HomeView
              user={user}
              onNavigateMenu={(m) => navigateToMenu(m)}
              onOpenMonthDetails={(monthIndex) => {
                setSelectedDashboardMonthIndex(monthIndex);
                setSelectedAgendaId(null);
                navigateToMenu('dashboard');
              }}
              onOpenAgenda={(id) => {
                setSelectedAgendaId(id);
                navigateToMenu('dashboard');
              }}
              programKerjaList={programKerjaList}
            />
          )}

          {(activeMenu === 'dashboard' || activeMenu === 'kegiatan_latihan') && (
            <DashboardView
              onBack={navigateBack}
              programKerjaList={programKerjaList}
              onNavigateToProgramKerja={() => navigateToMenu('program_kerja')}
              initialSelectedAgendaId={selectedAgendaId}
              initialSelectedMonthIndex={selectedDashboardMonthIndex}
              onAgendaDetailOpened={() => setSelectedAgendaId(null)}
            />
          )}

          {activeMenu === 'profil_ambalan' && (
            <ProfilAmbalanView isAdmin={isAdmin} allMembers={allMembers} onBack={navigateBack} />
          )}

          {activeMenu === 'dewan_ambalan' && <DewanAmbalanRosterView allMembers={allMembers} onBack={navigateBack} />}
          {activeMenu === 'mabigus' && <ComingSoonView title="Mabigus" subtitle="Informasi Majelis Pembimbing Gugus Depan sedang disiapkan." icon="🛡️" onBackToDashboard={navigateBack} />}
          {activeMenu === 'anggota_ambalan' && <AnggotaAmbalanView allMembers={allMembers} onBack={navigateBack} />}
          {activeMenu === 'ruang_kerja_dewan' && isDewanAccount && (
            <DewanAmbalanView currentUser={user} allMembers={allMembers} programKerjaList={programKerjaList} onUpdateProgramKerjaList={setProgramKerjaList} onSaveProgramKerjaItem={async (item) => { await saveProgramKerjaItem(item); setProgramKerjaList((current) => current.some((existing) => existing.id === item.id) ? current.map((existing) => existing.id === item.id ? item : existing) : [item, ...current]); }} canShareReports={user.role === 'dewan' || user.isDewan === true} onSelectActivity={(item) => setSelectedAttendanceActivity(item)} onNavigateMenu={(menu) => navigateToMenu(menu as ActiveMenu)} onBack={navigateBack} />
          )}

          {activeMenu === 'sangga' && (
            <SanggaView
              currentUser={user}
              allMembers={allMembers}
              onBack={navigateBack}
            />
          )}

          {activeMenu === 'sku' && (
            <ComingSoonView title="SKU" subtitle="Fitur Syarat Kecakapan Umum sedang disiapkan." icon="📘" onBackToDashboard={navigateBack} />
          )}
          {(activeMenu === 'skk' || activeMenu === 'sku_skk') && (
            <SkuSkkView initialTab="skk" onBack={navigateBack} />
          )}

          {activeMenu === 'ruang_belajar' && (
            <ComingSoonView title="Ruang Belajar" subtitle="Materi, panduan, dan pengetahuan kepramukaan sedang disiapkan." icon="📚" onBackToDashboard={navigateBack} />
          )}

          {activeMenu === 'quiz' && (
            <QuizPramukaView
              currentUser={user}
              onBackToHome={() => resetNavigation('home')}
            />
          )}

          {activeMenu === 'chat' && (
            <ChatAmbalanView 
              currentUser={user} 
              programKerjaList={programKerjaList}
              onBack={navigateBack}
            />
          )}

          {activeMenu === 'presensi' && (
            <LatihanRutinView programKerjaList={programKerjaList} currentUser={user} allMembers={allMembers} isAdmin={isAdmin || user.role === 'dewan' || !!user.isDewan} refreshSequence={refreshSequence} selectedKegiatan={selectedAttendanceActivity} canShareReports={user.role === 'dewan' || user.isDewan === true} onBack={navigateBack} onNavigateToProgramKerja={() => navigateToMenu('program_kerja')} />
          )}

          {activeMenu === 'misi_pramuka' && (
            <ComingSoonView title="Misi Pramuka" subtitle="Tantangan bakti dan misi kepramukaan sedang disiapkan." icon="🎯" onBackToDashboard={navigateBack} />
          )}

          {activeMenu === 'games' && (
            <ComingSoonView title="Games" subtitle="Kuis dan permainan kepramukaan sedang disiapkan." icon="🎮" onBackToDashboard={navigateBack} />
          )}

          {activeMenu === 'pengumuman' && (
            <ComingSoonView title="Pengumuman" subtitle="Pusat informasi dan pengumuman Ambalan sedang disiapkan." icon="📢" onBackToDashboard={navigateBack} />
          )}

          {activeMenu === 'pengaturan' && (
            <ComingSoonView title="Pusat Bantuan" subtitle="Panduan penggunaan dan bantuan Pettalopo Mobile sedang disiapkan." icon="❔" onBackToDashboard={navigateBack} />
          )}

          {activeMenu === 'program_kerja' && (
            <ProgramKerjaView
              programKerjaList={programKerjaList}
              onUpdateList={setProgramKerjaList}
              isAdmin={isAdmin}
              onBack={navigateBack}
            />
          )}

          {activeMenu === 'latihan_rutin' && (
            <LatihanRutinView
              programKerjaList={programKerjaList}
              currentUser={user}
              isAdmin={isAdmin || user.role === 'dewan' || !!user.isDewan}
              refreshSequence={refreshSequence}
              selectedKegiatan={selectedAttendanceActivity}
              canShareReports={user.role === 'dewan' || user.isDewan === true}
              onBack={navigateBack}
              onNavigateToProgramKerja={() => navigateToMenu('program_kerja')}
            />
          )}

          {activeMenu === 'keamanan_akun' && (
            <KeamananAkunView
              email={user.email || ''}
              userId={user.uid || ''}
              isAdmin={isAdmin}
              isPrimaryAdmin={isPrimaryAdmin}
              mode={isUserManagementMode ? 'users' : 'security'}
              onBack={navigateBack}
              onLogout={handleLogout}
            />
          )}

          {activeMenu === 'akun' && (
            <AkunView
              user={user}
              editable={isAccountEditable}
              onEdit={() => setIsAccountEditable(true)}
              onUpdateUser={(updated) => setUser(updated)}
              onSaved={() => setIsAccountEditable(false)}
              onLogout={handleLogout}
              onBack={() => { setIsAccountEditable(false); navigateBack(); }}
            />
          )}

          {activeMenu === 'kelola_aplikasi' && (
            <KelolaAplikasiView
              currentUser={user}
              onBack={navigateBack}
              onTriggerReLogin={() => {
                handleLogout();
              }}
            />
          )}

          {activeMenu === 'database' && (
            <DatabaseAnggotaView
              allMembers={allMembers}
              currentUser={user}
              onBack={navigateBack}
              onSelectUserForTesting={(selectedUser) => {
                setUser(selectedUser);
              }}
            />
          )}

          {activeMenu === 'laporan' && (
            <LaporanView
              programKerjaList={programKerjaList}
              currentUser={user}
              allMembers={allMembers}
              onBack={navigateBack}
            />
          )}

          {activeMenu === 'organisasi' && (
            <ComingSoonView
              title="Organisasi Ambalan"
              subtitle="Informasi organisasi dan tata kelola Ambalan La Surullah Petta Lopo."
              icon="🏕️"
              onBackToDashboard={navigateBack}
            />
          )}
        </main>

        <nav className="pettalopo-bottom-nav pettalopo-bottom-nav-four" aria-label="Navigasi utama">
          <button type="button" onClick={() => resetNavigation('home')} aria-label="Home" aria-current={activeMenu === 'home' ? 'page' : undefined}><Home size={27} strokeWidth={1.9}/><span>Home</span></button>
          <button type="button" onClick={() => navigateToMenu('presensi')} aria-label="Presensi" aria-current={activeMenu === 'presensi' ? 'page' : undefined}><CalendarCheck size={27} strokeWidth={1.9}/><span>Presensi</span></button>
          <button type="button" onClick={() => navigateToMenu('sku')} aria-label="SKU" aria-current={activeMenu === 'sku' || activeMenu === 'skk' || activeMenu === 'sku_skk' ? 'page' : undefined}><BookOpen size={27} strokeWidth={1.9}/><span>SKU</span></button>
          <button type="button" onClick={() => { setIsAccountEditable(false); navigateToMenu('akun'); }} aria-label="Profil" aria-current={activeMenu === 'akun' ? 'page' : undefined}><UserRound size={27} strokeWidth={1.9}/><span>Profil</span></button>
        </nav>

        <NotificationsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          notifications={notifications}
          onMarkRead={(notificationId) => { void markAmbalanNotificationsRead(user.uid || '', notificationId).catch((error) => console.error('Mark notification read failed:', error)); }}
        />

        {/* Portal Login Supabase: pemeriksaan sesi berjalan di balik splash; formulir hanya tampil bila memang perlu login */}
        <SupabaseAuthPortal
          open={isAuthPortalOpen}
          visible={!showPettalopoSplash && !isSessionPending}
          retryKey={sessionRetryKey}
          onSessionStatus={setSessionStatus}
          onComplete={(loggedInUser) => {
            setUser(loggedInUser);
            setIsAuthPortalOpen(false);
          }}
          onLogout={handleLogout}
        />

      </div>

    </div>
  );
}

export default function App() {
  const guestToken = new URLSearchParams(window.location.search).get('presensi-tamu');
  if (guestToken) return <GuestAttendancePublicView token={guestToken} />;
  return <AuthenticatedApp />;
}
