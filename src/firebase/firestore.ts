import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  addDoc, 
  serverTimestamp, 
  writeBatch 
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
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

const STATE_DOC_ID = 'thartheel';
const USER_STATE_COLLECTION = 'user_state';
const HABIT_LOGS_COLLECTION = 'habit_logs';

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
    isAnonymous?: boolean | null;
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
      isAnonymous: auth?.currentUser?.isAnonymous || null,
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
 * Ensures silent background Anonymous Authentication occurs on client startup.
 * Maintains session persistence automatically.
 */
export async function ensureAnonymousAuth(): Promise<string | null> {
  if (!auth) {
    console.warn('Firebase auth client is not initialized.');
    return null;
  }
  if (auth.currentUser) {
    return auth.currentUser.uid;
  }
  try {
    const userCredential = await signInAnonymously(auth);
    console.log('Successfully authenticated anonymously inside background session. UID:', userCredential.user.uid);
    return userCredential.user.uid;
  } catch (error) {
    console.error('Silent Firebase Anonymous authentication failed. Check if Anonymous sign-in provider is enabled in your Firebase Console.', error);
    return null;
  }
}

/**
 * Saves the global app state to Firestore
 */
export async function saveStateToFirestore(state: Partial<FirestoreAppState>): Promise<void> {
  if (!db) return;
  const path = `${USER_STATE_COLLECTION}/${STATE_DOC_ID}`;
  try {
    await ensureAnonymousAuth();
    const docRef = doc(db, USER_STATE_COLLECTION, STATE_DOC_ID);
    // Standardize saved state to include only relevant data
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
 * Loads the global app state from Firestore
 */
export async function loadStateFromFirestore(): Promise<FirestoreAppState | null> {
  if (!db) return null;
  const path = `${USER_STATE_COLLECTION}/${STATE_DOC_ID}`;
  try {
    await ensureAnonymousAuth();
    const docRef = doc(db, USER_STATE_COLLECTION, STATE_DOC_ID);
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
 * Log a single page completion in the raw activity habit_logs collection
 */
export async function logPageCompletionToFirestore(pageRead: number, dateStr: string): Promise<void> {
  if (!db) return;
  const path = HABIT_LOGS_COLLECTION;
  try {
    await ensureAnonymousAuth();
    const collectionRef = collection(db, HABIT_LOGS_COLLECTION);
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

/**
 * Check if Firestore already has saved state
 */
export async function isFirestoreEmpty(): Promise<boolean> {
  if (!db) return true;
  const path = `${USER_STATE_COLLECTION}/${STATE_DOC_ID}`;
  try {
    await ensureAnonymousAuth();
    const docRef = doc(db, USER_STATE_COLLECTION, STATE_DOC_ID);
    const docSnap = await getDoc(docRef);
    return !docSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return true;
  }
}

/**
 * Check and perform the migration from localStorage to Firestore
 * If localStorage data exists and Firestore is empty: Import localStorage data into Firestore once.
 * Then switch to Firestore as the source of truth.
 */
export async function checkAndMigrateFromLocalStorage(): Promise<FirestoreAppState | null> {
  if (!db) return null;

  try {
    await ensureAnonymousAuth();
    const emptyInFirestore = await isFirestoreEmpty();
    if (!emptyInFirestore) {
      console.log('Firestore already has data. Skipping migration.');
      return await loadStateFromFirestore();
    }

    // Checking localStorage
    const localDataRaw = localStorage.getItem('thartheel-storage');
    if (!localDataRaw) {
      console.log('No local storage data found for migration.');
      return null;
    }

    console.log('Migration trigger: Local storage exists but Firestore is empty. Commencing migration...');
    const parsed = JSON.parse(localDataRaw);
    const localState = (parsed.state || parsed) as FirestoreAppState;

    if (localState) {
      // 1. Save full state to Firestore thartheel document
      await saveStateToFirestore(localState);

      // 2. Log historical completed pages to `habit_logs` collection
      const completedHistory = localState.quran_recite_tracker?.completed_pages_history || [];
      console.log(`Migrating ${completedHistory.length} historical completed pages to habit_logs...`);
      
      // Batch write or sequential writes for raw completed logs
      // Note: Since batch limits to 500 writes, if they have under 500 pages we can do a batch
      if (completedHistory.length > 0) {
        const batch = writeBatch(db);
        const logsCol = collection(db, HABIT_LOGS_COLLECTION);

        // Keep batch size to 500
        const itemsToMigrate = completedHistory.slice(0, 480);
        itemsToMigrate.forEach((entry) => {
          const newDocRef = doc(logsCol);
          batch.set(newDocRef, {
            habitId: 'thartheel',
            date: entry.date,
            completed: true,
            pageRead: entry.actual_page,
            pagesCompleted: 1,
            timestamp: serverTimestamp(),
          });
        });
        await batch.commit();

        // If there are more than 480 items, add them in individual requests
        if (completedHistory.length > 480) {
          for (let i = 480; i < completedHistory.length; i++) {
            const entry = completedHistory[i];
            await logPageCompletionToFirestore(entry.actual_page, entry.date);
          }
        }
      }

      console.log('Migration to Firestore completed successfully.');
      return localState;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${HABIT_LOGS_COLLECTION}/migration_batch`);
  }
  return null;
}
