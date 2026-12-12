import React, { useState, useEffect, useRef } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Home, MoreVertical, CalendarCheck, BookOpen, UserRound, RefreshCw, Bell, Sun, Moon, ShieldCheck, CircleHelp } from 'lucide-react';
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

import { ActiveMenu, ProgramKerjaItem, UserAccount } from './types';
import { get8DewanPositions, subscribeTo8DewanPositions, Dewan8Position, isUserInDewan } from './data/dewanStructure';
import {
  subscribeToProgramKerja,
  saveProgramKerjaItem,
  syncUserProfile,
  subscribeToAllMembers,
  DEFAULT_ADMIN_ACCOUNT
} from './services/supabaseService';
import { DEFAULT_PROGRAM_KERJA_ITEMS } from './data/defaultProgramKerja';

export default function App() {
  // Pertahankan tampilan akhir aplikasi saat dibuka kembali
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>(() => {
    try {
      const saved = localStorage.getItem('pettalopo_last_active_menu');
      if (saved) return (saved === 'chat' ? 'home' : saved) as ActiveMenu;
    } catch {}
    return 'home';
  });

  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const quickMenuRef = useRef<HTMLDivElement | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try { return localStorage.getItem('pettalopo_theme') === 'dark'; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem('pettalopo_theme', isDarkMode ? 'dark' : 'light'); } catch {}
  }, [isDarkMode]);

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
  // Splash tetap tampil sampai pemeriksaan sesi login selesai.
  const [showPettalopoSplash, setShowPettalopoSplash] = useState(true);
  const [hasStoredSession, setHasStoredSession] = useState<boolean | null>(null);
  const [isSessionTimedOut, setIsSessionTimedOut] = useState(false);

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => setHasStoredSession(!!data.session))
      .catch(() => setHasStoredSession(false));
    // Batas tunggu agar splash tidak tertahan saat koneksi lambat/putus.
    const timeout = window.setTimeout(() => setIsSessionTimedOut(true), 10000);
    return () => window.clearTimeout(timeout);
  }, []);

  // Simpan tampilan aktif terakhir setiap berpindah menu
  useEffect(() => {
    if (activeMenu) {
      try {
        localStorage.setItem('pettalopo_last_active_menu', activeMenu);
      } catch {}
    }
  }, [activeMenu]);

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

  // Pertahankan login: jangan buka modal login jika user sudah login / memiliki sesi
  // Wajib validasi sesi Supabase; data akun lokal hanya cache, bukan bukti login.
  const [isAuthPortalOpen, setIsAuthPortalOpen] = useState(true);
  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const [refreshSequence, setRefreshSequence] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const pullStartY = useRef<number | null>(null);
  const pullDistance = useRef<number>(0);
  const [isPullReady, setIsPullReady] = useState(false);

  // Program Kerja List State
  const [programKerjaList, setProgramKerjaList] = useState<ProgramKerjaItem[]>(() => {
    const saved = localStorage.getItem('ambalan_program_kerja');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return DEFAULT_PROGRAM_KERJA_ITEMS;
  });

  const isAdmin = user.role === 'admin' && user.email?.toLowerCase() === 'amirmadda10@gmail.com';
  const profilePhoto = user.foto || (user as any).fotoUrl || (user as any).photoURL || (user as any).photo || (user as any).avatarUrl || '';
  const isSignedIn = !isAuthPortalOpen && !!user.uid;
  const profileName = user.nama && !['Anggota Ambalan', 'Tamu Ambalan'].includes(user.nama)
    ? user.nama
    : user.nama || 'Anggota Ambalan';
  const profileRole = isAdmin ? 'Pembina / Admin' : user.role === 'dewan'
    ? user.dewanJabatan || 'Dewan Ambalan'
    : user.jabatan && user.jabatan !== 'Pembina Gugus Depan' ? user.jabatan : 'Anggota Ambalan';

  useEffect(() => {
    setProfilePhotoFailed(false);
  }, [profilePhoto]);

  const isDewanAccount = isAdmin || user.role === 'dewan' || user.isDewan === true || isUserInDewan(user, dewanPositions);

  useEffect(() => {
    // Jangan reset menu terakhir sebelum profil selesai dimuat.
    if (!user.uid) return;
    if (activeMenu === 'ruang_kerja_dewan' && !isDewanAccount) setActiveMenu('home');
    if (activeMenu === 'kelola_aplikasi' && !isAdmin) setActiveMenu('home');
  }, [activeMenu, isDewanAccount, isAdmin, user.uid]);

  // Logout dari Supabase Auth dan kembali ke halaman login
  const handleLogout = async () => {
    if (!window.confirm('Apakah Anda yakin ingin keluar dari akun Anda?')) return;
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('SignOut error:', e);
    }
    localStorage.removeItem('ambalan_user_account_v3');
    setUser({ ...DEFAULT_ADMIN_ACCOUNT, uid: '', email: '', nama: 'Tamu Ambalan', role: 'anggota' });
    setIsAuthPortalOpen(true);
    setActiveMenu('home');
    setIsQuickMenuOpen(false);
  };

  // Pantau sesi Supabase Auth.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setIsAuthPortalOpen(true);
        setUser({ ...DEFAULT_ADMIN_ACCOUNT, uid: '', email: '', nama: 'Tamu Ambalan', role: 'anggota' });
      }
    });
    return () => subscription.unsubscribe();
  }, []);


  // Android hardware/system back button: close overlays first, then return to Home.
  // Pressing Back again while already on Home exits the native application.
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
      if (activeMenu !== 'home') {
        setActiveMenu('home');
        setSelectedAgendaId(null);
        return;
      }
      void CapacitorApp.exitApp();
    }).then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        listener = handle;
      }
    }).catch((error) => {
      console.warn('Android back button listener could not be registered:', error);
    });

    return () => {
      cancelled = true;
      if (listener) void listener.remove();
    };
  }, [activeMenu, isNotificationsOpen, isQuickMenuOpen]);



  // Remove the legacy local account cache; Supabase Auth is the only session authority.
  useEffect(() => {
    localStorage.removeItem('ambalan_user_account_v3');
  }, []);

  // Sync safe profile fields only after Supabase confirms the active session.
  useEffect(() => {
    if (!user.uid) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user.id !== user.uid) return;
      return syncUserProfile(user).catch((error) => {
        console.error('Authenticated profile sync failed:', error);
      });
    });
  }, [user]);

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
        setUser((current) => ({
          ...current,
          role: latestUser.role || current.role,
          isDewan: latestUser.isDewan === true,
          dewanJabatan: latestUser.dewanJabatan || '',
          jabatan: latestUser.jabatan || current.jabatan
        }));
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
        if (items && items.length > 0) setProgramKerjaList(items);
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
        // On the PWA, pull-to-refresh must reload the deployed web bundle,
        // not only re-fetch Supabase data. The native APK keeps its current flow.
        if (!Capacitor.isNativePlatform()) {
          try {
            const registration = 'serviceWorker' in navigator
              ? await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
              : undefined;
            if (registration) await registration.update();
          } catch (updateError) {
            console.warn('PWA update check failed; reloading the current cached app:', updateError);
          }
          window.location.reload();
          return;
        }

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
          ready={!!user.uid || hasStoredSession === false || isSessionTimedOut}
          onFinish={() => setShowPettalopoSplash(false)}
        />
      )}
      
      {/* Main Native App Container */}
      <div className={`pettalopo-app-shell w-full max-w-[480px] mx-auto h-full min-h-0 overflow-hidden bg-white flex flex-col relative ${isDarkMode ? 'theme-dark' : ''}`} data-theme={isDarkMode ? 'dark' : 'light'}>
        
        <ApkUpdater />

        {/* Dynamic Main Body Scroll View */}
        {activeMenu === 'home' && (
        <header className="pettalopo-topbar pettalopo-topbar-home">
          <button type="button" className="pettalopo-member-shortcut" onClick={() => { setIsAccountEditable(false); setActiveMenu('akun'); }} aria-label={isSignedIn ? "Buka Profil Saya" : "Masuk ke akun"}>
            <span className="pettalopo-member-avatar">
              {isSignedIn && profilePhoto && !profilePhotoFailed
                ? <img src={profilePhoto} alt="" referrerPolicy="no-referrer" onError={() => setProfilePhotoFailed(true)} />
                : <span aria-hidden="true">{isSignedIn ? profileName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() : 'M'}</span>}
            </span>
            <span className="pettalopo-member-meta">
              <strong>{isSignedIn ? profileName : 'Masuk'}</strong>
              {isSignedIn && <small>{profileRole}</small>}
            </span>
          </button>
          <div className="pettalopo-overflow-wrap" ref={quickMenuRef}>
            <button type="button" className="pettalopo-menu-button" onClick={() => setIsQuickMenuOpen((open) => !open)} aria-label="Buka menu lainnya" aria-expanded={isQuickMenuOpen}>
              <MoreVertical size={21} />
            </button>
            {isQuickMenuOpen && (
              <div className="pettalopo-overflow-menu" role="menu" aria-label="Pengaturan aplikasi">
                <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setIsAccountEditable(false); setActiveMenu('akun'); }}>
                  <UserRound size={17} /><span>Profil</span>
                </button>
                <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setIsNotificationsOpen(true); }}>
                  <Bell size={17} /><span>Notifikasi</span>
                </button>
                <button type="button" role="menuitem" aria-label={`Ubah tema, saat ini ${isDarkMode ? 'gelap' : 'terang'}`} onClick={() => setIsDarkMode((current) => !current)}>
                  {isDarkMode ? <Moon size={17} /> : <Sun size={17} />}
                  <span className="flex-1">Tema</span>
                  <small className="pettalopo-theme-value">{isDarkMode ? 'Gelap' : 'Terang'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setActiveMenu('keamanan_akun'); }}>
                  <ShieldCheck size={17} /><span>Keamanan dan Akun</span>
                </button>
                <button type="button" role="menuitem" onClick={() => { setIsQuickMenuOpen(false); setActiveMenu('pengaturan'); }}>
                  <CircleHelp size={17} /><span>Pusat Bantuan</span>
                </button>
               </div>
            )}
          </div>
        </header>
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
              showDewanWorkspace={isDewanAccount}
              onNavigateMenu={(m) => setActiveMenu(m)}
              onOpenMonthDetails={(monthIndex) => {
                setSelectedDashboardMonthIndex(monthIndex);
                setSelectedAgendaId(null);
                setActiveMenu('dashboard');
              }}
              onOpenAgenda={(id) => {
                setSelectedAgendaId(id);
                setActiveMenu('dashboard');
              }}
              programKerjaList={programKerjaList}
            />
          )}

          {(activeMenu === 'dashboard' || activeMenu === 'kegiatan_latihan') && (
            <DashboardView
              onBack={() => setActiveMenu('home')}
              programKerjaList={programKerjaList}
              onNavigateToProgramKerja={() => setActiveMenu('program_kerja')}
              initialSelectedAgendaId={selectedAgendaId}
              initialSelectedMonthIndex={selectedDashboardMonthIndex}
              onAgendaDetailOpened={() => setSelectedAgendaId(null)}
            />
          )}

          {activeMenu === 'profil_ambalan' && (
            <ProfilAmbalanView isAdmin={isAdmin} allMembers={allMembers} onBack={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'dewan_ambalan' && <DewanAmbalanRosterView allMembers={allMembers} onBack={() => setActiveMenu('home')} />}
          {activeMenu === 'mabigus' && <ComingSoonView title="Mabigus" subtitle="Informasi Majelis Pembimbing Gugus Depan sedang disiapkan." icon="🛡️" onBackToDashboard={() => setActiveMenu('home')} />}
          {activeMenu === 'anggota_ambalan' && <AnggotaAmbalanView allMembers={allMembers} onBack={() => setActiveMenu('home')} />}
          {activeMenu === 'ruang_kerja_dewan' && isDewanAccount && (
            <DewanAmbalanView currentUser={user} allMembers={allMembers} programKerjaList={programKerjaList} onUpdateProgramKerjaList={setProgramKerjaList} onSaveProgramKerjaItem={async (item) => { await saveProgramKerjaItem(item); setProgramKerjaList((current) => current.some((existing) => existing.id === item.id) ? current.map((existing) => existing.id === item.id ? item : existing) : [item, ...current]); }} canShareReports={user.role === 'dewan' || user.isDewan === true} onSelectActivity={(item) => setSelectedAttendanceActivity(item)} onNavigateMenu={(menu) => setActiveMenu(menu as ActiveMenu)} onBack={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'sangga' && (
            <SanggaView
              currentUser={user}
              allMembers={allMembers}
              onBack={() => setActiveMenu('home')}
            />
          )}

          {activeMenu === 'sku' && (
            <ComingSoonView title="SKU" subtitle="Fitur Syarat Kecakapan Umum sedang disiapkan." icon="📘" onBackToDashboard={() => setActiveMenu('home')} />
          )}
          {(activeMenu === 'skk' || activeMenu === 'sku_skk') && (
            <SkuSkkView initialTab="skk" onBack={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'ruang_belajar' && (
            <ComingSoonView title="Ruang Belajar" subtitle="Materi, panduan, dan pengetahuan kepramukaan sedang disiapkan." icon="📚" onBackToDashboard={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'quiz' && (
            <QuizPramukaView
              currentUser={user}
              onBackToHome={() => setActiveMenu('home')}
            />
          )}

          {activeMenu === 'chat' && (
            <ChatAmbalanView 
              currentUser={user} 
              programKerjaList={programKerjaList}
              onBack={() => setActiveMenu('home')}
            />
          )}

          {activeMenu === 'presensi' && (
            <LatihanRutinView programKerjaList={programKerjaList} currentUser={user} isAdmin={isAdmin || user.role === 'dewan' || !!user.isDewan} selectedKegiatan={selectedAttendanceActivity} canShareReports={user.role === 'dewan' || user.isDewan === true} onBack={() => setActiveMenu('home')} onNavigateToProgramKerja={() => setActiveMenu('program_kerja')} />
          )}

          {activeMenu === 'misi_pramuka' && (
            <ComingSoonView title="Misi Pramuka" subtitle="Tantangan bakti dan misi kepramukaan sedang disiapkan." icon="🎯" onBackToDashboard={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'games' && (
            <ComingSoonView title="Games" subtitle="Kuis dan permainan kepramukaan sedang disiapkan." icon="🎮" onBackToDashboard={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'pengumuman' && (
            <ComingSoonView title="Pengumuman" subtitle="Pusat informasi dan pengumuman Ambalan sedang disiapkan." icon="📢" onBackToDashboard={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'pengaturan' && (
            <ComingSoonView title="Pusat Bantuan" subtitle="Panduan penggunaan dan bantuan Pettalopo Mobile sedang disiapkan." icon="❔" onBackToDashboard={() => setActiveMenu('home')} />
          )}

          {activeMenu === 'program_kerja' && (
            <ProgramKerjaView
              programKerjaList={programKerjaList}
              onUpdateList={setProgramKerjaList}
              isAdmin={isAdmin}
              onBack={() => setActiveMenu('home')}
            />
          )}

          {activeMenu === 'latihan_rutin' && (
            <LatihanRutinView
              programKerjaList={programKerjaList}
              currentUser={user}
              isAdmin={isAdmin || user.role === 'dewan' || !!user.isDewan}
              selectedKegiatan={selectedAttendanceActivity}
              canShareReports={user.role === 'dewan' || user.isDewan === true}
              onBack={() => setActiveMenu('home')}
              onNavigateToProgramKerja={() => setActiveMenu('program_kerja')}
            />
          )}

          {activeMenu === 'keamanan_akun' && (
            <KeamananAkunView
              email={user.email || ''}
              userId={user.uid || ''}
              onBack={() => setActiveMenu('home')}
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
              onBack={() => { setIsAccountEditable(false); setActiveMenu('home'); }}
            />
          )}

          {activeMenu === 'kelola_aplikasi' && (
            <KelolaAplikasiView
              currentUser={user}
              onBack={() => setActiveMenu('home')}
              onTriggerReLogin={() => {
                handleLogout();
              }}
            />
          )}

          {activeMenu === 'database' && (
            <DatabaseAnggotaView
              allMembers={allMembers}
              currentUser={user}
              onBack={() => setActiveMenu('home')}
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
              onBack={() => setActiveMenu('home')}
            />
          )}

          {activeMenu === 'organisasi' && (
            <ComingSoonView
              title="Organisasi Ambalan"
              subtitle="Informasi organisasi dan tata kelola Ambalan La Surullah Petta Lopo."
              icon="🏕️"
              onBackToDashboard={() => setActiveMenu('home')}
            />
          )}
        </main>

        <nav className="pettalopo-bottom-nav pettalopo-bottom-nav-four" aria-label="Navigasi utama">
          <button type="button" onClick={() => setActiveMenu('home')} aria-label="Home" aria-current={activeMenu === 'home' ? 'page' : undefined}><Home size={27} strokeWidth={1.9}/><span>Home</span></button>
          <button type="button" onClick={() => setActiveMenu('presensi')} aria-label="Presensi" aria-current={activeMenu === 'presensi' ? 'page' : undefined}><CalendarCheck size={27} strokeWidth={1.9}/><span>Presensi</span></button>
          <button type="button" onClick={() => setActiveMenu('sku')} aria-label="SKU" aria-current={activeMenu === 'sku' || activeMenu === 'skk' || activeMenu === 'sku_skk' ? 'page' : undefined}><BookOpen size={27} strokeWidth={1.9}/><span>SKU</span></button>
          <button type="button" onClick={() => { setIsAccountEditable(false); setActiveMenu('akun'); }} aria-label="Profil" aria-current={activeMenu === 'akun' ? 'page' : undefined}><UserRound size={27} strokeWidth={1.9}/><span>Profil</span></button>
        </nav>

        <NotificationsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          notifications={[]}
        />

        {/* Portal Login Supabase: memeriksa sesi di balik splash screen */}
        <SupabaseAuthPortal
          open={isAuthPortalOpen}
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



