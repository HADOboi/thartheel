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

const USERS_COLLECTION = 'users';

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
 * Saves the global app state to Firestore under the authenticated user's id
 */
export async function saveStateToFirestore(state: Partial<FirestoreAppState>, userId?: string): Promise<void> {
  if (!db) return;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot save state to Firestore: No authenticated user session exists.');
    return;
  }
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const docRef = doc(db, USERS_COLLECTION, uid);
    const dataToSave = {
      app_meta: state.app_meta,
      quran_recite_tracker: state.quran_recite_tracker,
      quran_hifdh_tracker: state.quran_hifdh_tracker,
      streak: state.streak,
      updated_at: serverTimestamp(),
    };
    await setDoc(docRef, dataToSave, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Loads the user-specific state from Firestore
 */
export async function loadStateFromFirestore(userId?: string): Promise<FirestoreAppState | null> {
  if (!db) return null;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot load state from Firestore: No authenticated user session exists.');
    return null;
  }
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const docRef = doc(db, USERS_COLLECTION, uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as FirestoreAppState;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  return null;
}

/**
 * Log a single page completion in the user's nested habit_logs subcollection
 */
export async function logPageCompletionToFirestore(pageRead: number, dateStr: string, userId?: string): Promise<void> {
  if (!db) return;
  const uid = userId || auth?.currentUser?.uid;
  if (!uid) {
    console.warn('Cannot log page completion: No authenticated user session exists.');
    return;
  }
  const path = `${USERS_COLLECTION}/${uid}/habit_logs`;
  try {
    const collectionRef = collection(db, USERS_COLLECTION, uid, 'habit_logs');
    await addDoc(collectionRef, {
      habitId: 'thartheel',
      date: dateStr,
      completed: true,
      pageRead: pageRead,
      pagesCompleted: 1,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
