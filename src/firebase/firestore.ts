import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  addDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth } from './config';

// Structure of store state to be saved
export interface FirestoreAppState {
  app_meta: {
    active_theme: 'dark' | 'light';
    current_view_mode: 'recite' | 'hifdh';
    current_sub_tab: 'juz' | 'surah' | 'map';
    active_reading_page: number | null;
    is_history_view: boolean;
  };
  quran_recite_tracker: {
    current_actual_page: number;
    completed_pages_history: Array<{ actual_page: number; date: string }>;
    last_read_date: string | null;
    khatm_cycle: number;
    khatm_history: Array<{
      khatm_number: number;
      completed_date: string;
      start_date: string;
      days_taken: number;
    }>;
  };
  quran_hifdh_tracker: {
    current_surah_id: number;
    current_ayah_id: number;
    memorized_ayahs_manifest: string[];
    last_hifdh_date: string | null;
  };
  streak: {
    current_streak: number;
    last_streak_date: string | null;
    reading_days?: string[];
  };
}

export interface ThartheelProfile {
  userId: string;
  appMeta: {
    activeTheme: "dark" | "light";
    currentSubTab: string;
    currentViewMode: "recite" | "hifdh";
    isHistoryView: boolean;
    activeReadingPage: number | null;
  };
  reciteTracker: {
    currentActualPage: number;
    khatmCycle: number;
    khatmHistory: string[];
    lastReadDate: string;
    completedPagesHistory: { actualPage: number; date: string }[];
    streak: {
      currentStreak: number;
      lastStreakDate: string;
      readingDays: string[];
    };
  };
  hifdhTracker: {
    currentAyahId: number;
    currentSurahId: number;
    lastHifdhDate: string;
    memorizedAyahsManifest: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface ThartheelLog {
  logId: string;
  userId: string;
  habitId: "quran_recite" | "quran_hifdh";
  date: string;          // YYYY-MM-DD
  pagesCompleted?: number[];
  ayahsMemorized?: string[];
  durationMinutes?: number;
}

const PROFILES_COLLECTION = 'thartheelProfiles';
const LOGS_COLLECTION = 'thartheelLogs';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

/**
 * Custom Firestore permission & general error handler
 */
function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error Details:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Generates default profile for a new user
 */
export function createDefaultProfile(userId: string): ThartheelProfile {
  const todayISO = new Date().toISOString();
  return {
    userId,
    appMeta: {
      activeTheme: "dark",
      currentSubTab: "juz",
      currentViewMode: "recite",
      isHistoryView: false,
      activeReadingPage: null,
    },
    reciteTracker: {
      currentActualPage: 604,
      khatmCycle: 1,
      khatmHistory: [],
      lastReadDate: "",
      completedPagesHistory: [],
      streak: { currentStreak: 0, lastStreakDate: "", readingDays: [] },
    },
    hifdhTracker: {
      currentAyahId: 1,
      currentSurahId: 114,
      lastHifdhDate: "",
      memorizedAyahsManifest: [],
    },
    createdAt: todayISO,
    updatedAt: todayISO,
  };
}

/**
 * Maps Partial<FirestoreAppState> to the restructured camelCase ThartheelProfile
 */
function mapStateToProfile(state: Partial<FirestoreAppState>, userId: string): Partial<ThartheelProfile> {
  const profile: any = {};
  
  if (state.app_meta) {
    profile.appMeta = {
      activeTheme: state.app_meta.active_theme,
      currentSubTab: state.app_meta.current_sub_tab,
      currentViewMode: state.app_meta.current_view_mode,
      isHistoryView: state.app_meta.is_history_view,
      activeReadingPage: state.app_meta.active_reading_page,
    };
  }
  
  if (state.quran_recite_tracker || state.streak) {
    profile.reciteTracker = {};
    if (state.quran_recite_tracker) {
      if (state.quran_recite_tracker.current_actual_page !== undefined) {
        profile.reciteTracker.currentActualPage = state.quran_recite_tracker.current_actual_page;
      }
      if (state.quran_recite_tracker.khatm_cycle !== undefined) {
        profile.reciteTracker.khatmCycle = state.quran_recite_tracker.khatm_cycle;
      }
      if (state.quran_recite_tracker.khatm_history !== undefined) {
        profile.reciteTracker.khatmHistory = state.quran_recite_tracker.khatm_history.map(k => 
          typeof k === 'string' ? k : JSON.stringify(k)
        );
      }
      if (state.quran_recite_tracker.last_read_date !== undefined) {
        profile.reciteTracker.lastReadDate = state.quran_recite_tracker.last_read_date || "";
      }
      if (state.quran_recite_tracker.completed_pages_history !== undefined) {
        profile.reciteTracker.completedPagesHistory = state.quran_recite_tracker.completed_pages_history.map(item => ({
          actualPage: item.actual_page,
          date: item.date
        }));
      }
    }
    
    // Merge or nested streak mapping
    if (state.streak) {
      profile.reciteTracker.streak = {
        currentStreak: state.streak.current_streak ?? 0,
        lastStreakDate: state.streak.last_streak_date || "",
        readingDays: state.streak.reading_days || [],
      };
    }
  }
  
  if (state.quran_hifdh_tracker) {
    profile.hifdhTracker = {
      currentAyahId: state.quran_hifdh_tracker.current_ayah_id,
      currentSurahId: state.quran_hifdh_tracker.current_surah_id,
      lastHifdhDate: state.quran_hifdh_tracker.last_hifdh_date || "",
      memorizedAyahsManifest: state.quran_hifdh_tracker.memorized_ayahs_manifest || [],
    };
  }
  
  profile.updatedAt = new Date().toISOString();
  
  return profile;
}

/**
 * Maps restructured camelCase ThartheelProfile back to FirestoreAppState for client consumption
 */
function mapProfileToState(profile: ThartheelProfile): FirestoreAppState {
  return {
    app_meta: {
      active_theme: profile.appMeta?.activeTheme ?? 'dark',
      current_view_mode: profile.appMeta?.currentViewMode ?? 'recite',
      current_sub_tab: (profile.appMeta?.currentSubTab ?? 'juz') as 'juz' | 'surah' | 'map',
      active_reading_page: profile.appMeta?.activeReadingPage ?? null,
      is_history_view: profile.appMeta?.isHistoryView ?? false,
    },
    quran_recite_tracker: {
      current_actual_page: profile.reciteTracker?.currentActualPage ?? 604,
      khatm_cycle: profile.reciteTracker?.khatmCycle ?? 1,
      khatm_history: (profile.reciteTracker?.khatmHistory || []).map(s => {
        try {
          return typeof s === 'string' && s.startsWith('{') ? JSON.parse(s) : s;
        } catch {
          return s;
        }
      }),
      last_read_date: profile.reciteTracker?.lastReadDate || null,
      completed_pages_history: (profile.reciteTracker?.completedPagesHistory || []).map(item => ({
        actual_page: item.actualPage,
        date: item.date
      })),
    },
    quran_hifdh_tracker: {
      current_ayah_id: profile.hifdhTracker?.currentAyahId ?? 1,
      current_surah_id: profile.hifdhTracker?.currentSurahId ?? 114,
      last_hifdh_date: profile.hifdhTracker?.lastHifdhDate || null,
      memorized_ayahs_manifest: profile.hifdhTracker?.memorizedAyahsManifest || [],
    },
    streak: {
      current_streak: profile.reciteTracker?.streak?.currentStreak ?? 0,
      last_streak_date: profile.reciteTracker?.streak?.lastStreakDate || null,
      reading_days: profile.reciteTracker?.streak?.readingDays || [],
    }
  };
}

/**
 * Saves the global app state to Firestore under the authenticated user's id
 */
export async function saveStateToFirestore(state: Partial<FirestoreAppState>, userId?: string): Promise<void> {
  if (!db) return;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot save state to Firestore: No authenticated user session exists.');
    return;
  }
  const path = `${PROFILES_COLLECTION}/${uid}`;
  try {
    const docRef = doc(db, PROFILES_COLLECTION, uid);
    const mappedProfile = mapStateToProfile(state, uid);
    
    // Check if document exists using getDocFromServer to validate actual DB state (as per validation guidelines if desired, or standard getDoc)
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) {
      mappedProfile.createdAt = new Date().toISOString();
    }
    
    await setDoc(docRef, mappedProfile, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Loads the user-specific state from Firestore- if it doesn't exist, seeds it as a default profile first!
 */
export async function loadStateFromFirestore(userId?: string): Promise<FirestoreAppState | null> {
  if (!db) return null;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot load state from Firestore: No authenticated user session exists.');
    return null;
  }
  const path = `${PROFILES_COLLECTION}/${uid}`;
  try {
    const docRef = doc(db, PROFILES_COLLECTION, uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return mapProfileToState(docSnap.data() as ThartheelProfile);
    } else {
      // New user registration - create and seed with default profile
      const defaultProfile = createDefaultProfile(uid);
      await setDoc(docRef, defaultProfile);
      return mapProfileToState(defaultProfile);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  return null;
}

/**
 * Log a single page completion in the user's thartheelLogs collection
 */
export async function logPageCompletionToFirestore(pageRead: number, dateStr: string, userId?: string): Promise<void> {
  if (!db) return;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot log page completion: No authenticated user session exists.');
    return;
  }
  const path = LOGS_COLLECTION;
  try {
    const collectionRef = collection(db, LOGS_COLLECTION);
    const docRef = doc(collectionRef);
    const logId = docRef.id;
    const logData: ThartheelLog = {
      logId,
      userId: uid,
      habitId: 'quran_recite',
      date: dateStr,
      pagesCompleted: [pageRead]
    };
    await setDoc(docRef, logData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Log a single ayah memorization to the thartheelLogs collection
 */
export async function logHifdhCompletionToFirestore(ayahKey: string, dateStr: string, userId?: string): Promise<void> {
  if (!db) return;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot log hifdh completion: No authenticated user session exists.');
    return;
  }
  const path = LOGS_COLLECTION;
  try {
    const collectionRef = collection(db, LOGS_COLLECTION);
    const docRef = doc(collectionRef);
    const logId = docRef.id;
    const logData: ThartheelLog = {
      logId,
      userId: uid,
      habitId: 'quran_hifdh',
      date: dateStr,
      ayahsMemorized: [ayahKey]
    };
    await setDoc(docRef, logData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
