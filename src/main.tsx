import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import { Capacitor, SystemBars, SystemBarType, SystemBarsStyle } from '@capacitor/core';
import { StatusBar } from '@capacitor/status-bar';
import './lib/customAlert'; // ganti alert() bawaan browser dengan modal kustom (harus sebelum App)
import './lib/nativeControls'; // ganti select, input tanggal, dan checkbox bawaan dengan komponen bertema
import App from './App.tsx';
import './index.css';

// Register the PWA service worker only in browsers; native Capacitor APK stays unchanged.
if (!Capacitor.isNativePlatform() && import.meta.env.BASE_URL.startsWith('/Pettalopo-Mobile/') && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none'
    }).then((registration) => {
      // Check the deployed worker on each app launch instead of waiting for
      // the browser's periodic background update interval.
      return registration.update();
    }).catch((error) => {
      console.warn('Pettalopo PWA service worker update check failed:', error);
    });
  });
}

// PWA/browser: pakai pull-to-refresh bawaan. APK tetap memakai refresh di dalam aplikasi.
if (!Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('pwa-web');
  const style = document.createElement('style');
  style.textContent = `
    html.pwa-web, html.pwa-web body {
      overflow-y: auto !important;
      overscroll-behavior-y: auto !important;
    }
    html.pwa-web #root, html.pwa-web #root > div,
    html.pwa-web .pettalopo-app-shell, html.pwa-web main {
      overscroll-behavior-y: auto !important;
    }
    html.pwa-web #root > div { height: 100dvh; }
    /* Sembunyikan indikator tarik buatan aplikasi agar tidak dobel dengan bawaan. */
    html.pwa-web main > [role="status"] { display: none !important; }
  `;
  document.head.appendChild(style);
}

// Pakai ikon/teks putih pada status bar dan navigation bar Android.
if (Capacitor.isNativePlatform()) {
  void SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch((error) => {
    console.warn('Tidak dapat mengatur ikon status bar Android:', error);
  });
  void SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.NavigationBar }).catch((error) => {
    console.warn('Tidak dapat mengatur ikon navigation bar Android:', error);
  });

  // Gunakan tinggi native hanya jika WebView tidak menyediakan safe-area atas.
  const readInset = (name: string) =>
    Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;

  if (readInset('--safe-top') === 0) {
    void StatusBar.getInfo().then(({ height }) => {
      if (height > 0 && readInset('--safe-top') === 0) {
        document.documentElement.style.setProperty('--safe-top', `${height}px`);
        if (readInset('--safe-bottom') === 0) {
          document.documentElement.style.setProperty('--safe-bottom', `${height}px`);
        }
      }
    }).catch((error) => {
      console.warn('Tidak dapat membaca tinggi status bar Android:', error);
    });
  }
}

class PreviewErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Pettalopo preview startup error:', error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <div style={{minHeight:'100vh',padding:24,background:'#e51c24',color:'#fff',fontFamily:'system-ui,sans-serif'}}>
        <h1 style={{fontSize:22,fontWeight:700}}>Pettalopo Mobile</h1>
        <p style={{marginTop:12}}>Pratinjau mengalami kendala saat dibuka.</p>
        <pre style={{marginTop:16,padding:12,background:'rgba(0,0,0,.2)',whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12}}>{this.state.error.message}</pre>
        <button onClick={() => window.location.reload()} style={{marginTop:20,padding:'12px 18px',borderRadius:10,background:'#fff',color:'#b91c1c',fontWeight:700}}>Muat ulang pratinjau</button>
      </div>;
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) {
  const app = <React.StrictMode><App /></React.StrictMode>;
  // This diagnostic wrapper is exclusive to GitHub Pages; native APK rendering remains unchanged.
  createRoot(root).render(import.meta.env.BASE_URL.startsWith('/Pettalopo-Mobile/')
    ? <PreviewErrorBoundary>{app}</PreviewErrorBoundary>
    : app
  );
}
