import { useState, useEffect } from 'react';
import { useQuranStore } from './store/useQuranStore';

// Components
import Sidebar from './components/sidebar/Sidebar';
import MapCanvas from './components/dashboard/MapCanvas';
import ReadingCanvas from './components/reader/ReadingCanvas';
import KhatmHistoryView from './components/dashboard/KhatmHistoryView';
import SettingsView from './components/dashboard/SettingsView';

export default function App() {
  const currentViewMode = useQuranStore((state) => state.app_meta.current_view_mode);
  const toggleViewMode = useQuranStore((state) => state.toggleViewMode);
  const activeReadingPage = useQuranStore((state) => state.app_meta.active_reading_page);
  const openReader = useQuranStore((state) => state.openReader);
  const setSubTab = useQuranStore((state) => state.setSubTab);
  const checkStreakOnAppLoad = useQuranStore((state) => state.checkStreakOnAppLoad);

  const isFirebaseLoading = useQuranStore((state) => state.isFirebaseLoading);
  const firebaseError = useQuranStore((state) => state.firebaseError);
  const initFirestoreStore = useQuranStore((state) => state.initFirestoreStore);
  const user = useQuranStore((state) => state.user);
  const signInWithGoogle = useQuranStore((state) => state.signInWithGoogle);

  // Active section inside the Sidebar
  const [activeSection, setActiveSection] = useState<'recitation' | 'dashboard' | 'hifdh' | 'khatm' | 'settings'>('recitation');

  // Load database from Firestore upon app startup
  useEffect(() => {
    initFirestoreStore();
  }, [initFirestoreStore]);

  // Once loading completes, calibrate active sidebar section from state
  useEffect(() => {
    if (!isFirebaseLoading && user) {
      const persistedMode = useQuranStore.getState().app_meta?.current_view_mode;
      if (persistedMode === 'hifdh') {
        setActiveSection('hifdh');
      } else {
        setActiveSection('recitation');
      }
    }
  }, [isFirebaseLoading, user]);

  const currentSubTab = useQuranStore((state) => state.app_meta.current_sub_tab);

  // Clean, robust unified selection handler that gets triggered when clicking the sidebar links
  const handleNavigateSection = (sec: 'recitation' | 'dashboard' | 'hifdh' | 'khatm' | 'settings') => {
    // Reset reading page first to exit overlay if swapping sidebar tabs
    if (activeReadingPage !== null) {
      useQuranStore.getState().closeReader();
    }
    setActiveSection(sec);
    
    // Explicitly update store states on click to avoid complex bidirectional useEffect triggers
    if (sec === 'recitation') {
      if (currentViewMode !== 'recite') {
        toggleViewMode();
      }
      if (currentSubTab !== 'juz' && currentSubTab !== 'map') {
        setSubTab('juz');
      }
    } else if (sec === 'hifdh') {
      if (currentViewMode !== 'hifdh') {
        toggleViewMode();
      }
      if (currentSubTab !== 'surah') {
        setSubTab('surah');
      }
    }
  };

  // Safe, one-way alignment when the reading layout is closed
  useEffect(() => {
    if (activeReadingPage === null) {
      if (activeSection === 'recitation') {
        if (currentViewMode !== 'recite') {
          toggleViewMode();
        }
        if (currentSubTab !== 'juz' && currentSubTab !== 'map') {
          setSubTab('juz');
        }
      } else if (activeSection === 'hifdh') {
        if (currentViewMode !== 'hifdh') {
          toggleViewMode();
        }
        if (currentSubTab !== 'surah') {
          setSubTab('surah');
        }
      }
    }
    // We intentionally do NOT include currentViewMode or currentSubTab here to prevent loop recursion
  }, [activeReadingPage, activeSection]);

  // Global Tab Key listener to toggle Recite vs Hifdh mode cleanly
  useEffect(() => {
    const handleTabKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        
        const nextMode = currentViewMode === 'recite' ? 'hifdh' : 'recite';
        toggleViewMode();
        
        if (nextMode === 'recite') {
          setActiveSection('recitation');
          setSubTab('juz');
        } else {
          setActiveSection('hifdh');
          setSubTab('surah');
        }
      }
    };
    window.addEventListener('keydown', handleTabKey);
    return () => window.removeEventListener('keydown', handleTabKey);
  }, [currentViewMode, toggleViewMode, setSubTab]);

  if (isFirebaseLoading) {
    return (
      <div className="flex flex-col items-center justify-center w-screen h-screen bg-[#0a0a0a] text-[#e5e2e1] font-sans antialiased">
        <div className="flex flex-col items-center space-y-6 max-w-sm px-6 text-center">
          <div className="relative">
            <span className="font-arabic font-bold text-6xl text-neon-green tracking-wide block animate-pulse">ترتيل</span>
            <div className="absolute inset-0 bg-[#39ff14]/10 blur-xl rounded-full"></div>
          </div>
          <div className="space-y-2">
            <h1 className="font-display font-black text-2xl tracking-tight text-white select-none">Thartheel</h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#85967c] font-bold select-none">Synchronizing with Firestore Database</p>
          </div>
          {firebaseError ? (
            <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/30 text-red-400 text-xs font-mono">
              {firebaseError}
            </div>
          ) : (
            <div className="flex items-center space-x-2 text-[#39ff14]/80 text-xs font-mono pt-4 justify-center">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-neon-green animate-ping"></span>
              <span>Reading cloud records...</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center w-screen h-screen bg-[#0a0a0a] text-[#e5e2e1] font-sans antialiased relative">
        <div className="absolute inset-0 pointer-events-none opacity-[0.03] grid-bg z-0" />
        
        <div className="flex flex-col items-center space-y-8 max-w-sm px-6 text-center z-10">
          <div className="relative">
            <span className="font-arabic font-bold text-7xl text-neon-green tracking-wide block animate-pulse">ترتيل</span>
            <div className="absolute inset-0 bg-[#39ff14]/15 blur-2xl rounded-full"></div>
          </div>
          
          <div className="space-y-3">
            <h1 className="font-display font-black text-3xl tracking-tight text-white select-none">Thartheel</h1>
            <p className="text-xs text-dark-muted font-mono leading-relaxed max-w-xs">
              A distraction-free, high-performance environment for serious Quranic recitation and memorization.
            </p>
          </div>

          <div className="w-full pt-4 space-y-4">
            <button
              onClick={signInWithGoogle}
              className="w-full flex items-center justify-center space-x-3 py-3 px-4 bg-[#111111] hover:bg-[#161616] border border-dark-border hover:border-neon-green text-xs font-mono font-bold text-white rounded-xl cursor-pointer transition-all duration-300 shadow-lg group"
            >
              <svg className="w-4 h-4 transition-transform group-hover:scale-110" viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
                <g transform="matrix(1, 0, 0, 1, 0, 0)">
                  <path d="M21.35,11.1H12v2.7h5.38c-0.24,1.28 -0.96,2.37 -2.04,3.1v2.58h3.3c1.93,-1.78 3.04,-4.4 3.04,-7.48c0,-0.64 -0.06,-1.26 -0.17,-1.9Z" fill="#4285F4" />
                  <path d="M12,20.6c2.59,0 4.77,-0.86 6.36,-2.3l-3.3,-2.58c-0.92,0.62 -2.1,0.98 -3.06,0.98c-2.35,0 -4.35,-1.59 -5.06,-3.72H3.5v2.66c1.57,3.12 4.79,5.28 8.5,5.28Z" fill="#34A853" />
                  <path d="M6.94,12.98c-0.18,-0.54 -0.28,-1.11 -0.28,-1.7c0,-0.59 0.1,-1.16 0.28,-1.7V6.92H3.5a10,10,0,0,0,0,8.72l3.44,-2.66Z" fill="#FBBC05" />
                  <path d="M12,6.12c1.41,0 2.68,0.49 3.68,1.44l2.76,-2.76C16.77,3.22 14.59,2.4 12,2.4C8.29,2.4 5.07,4.56 3.5,7.68l3.44,2.66c0.71,-2.13 2.71,-3.72 5.06,-3.72Z" fill="#EA4335" />
                </g>
              </svg>
              <span>Continue with Google</span>
            </button>

            {firebaseError && (
              <div className="p-3.5 rounded-xl bg-red-955/20 border border-red-500/30 text-red-400 text-xs font-mono text-left leading-relaxed">
                <span className="font-bold block mb-1">Authentication Error:</span>
                {firebaseError}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-screen h-screen overflow-hidden bg-[#0a0a0a] text-[#e5e2e1] select-none font-sans antialiased">
      {/* 1. Left Sidebar Navigation */}
      <Sidebar 
        activeSection={activeSection} 
        setActiveSection={handleNavigateSection} 
      />

      {/* 2. Fluid Right Panel Area */}
      <div className="flex-1 h-full relative flex flex-col min-w-0 overflow-hidden">
        
        {/* Render main view based on active section */}
        {activeSection === 'recitation' && (
          <MapCanvas onOpenReader={openReader} />
        )}

        {activeSection === 'hifdh' && (
          <MapCanvas onOpenReader={openReader} />
        )}

        {activeSection === 'dashboard' && (
          <KhatmHistoryView />
        )}

        {activeSection === 'settings' && (
          <SettingsView />
        )}

        {/* 3. Full-Screen Reading Overlay overlay (rendered on top of the fluid workspace) */}
        {activeReadingPage !== null && (
          <ReadingCanvas />
        )}
      </div>
    </div>
  );
}
