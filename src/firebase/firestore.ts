import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  addDoc, 
  getDocs,
  serverTimestamp, 
  writeBatch 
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
const LEGACY_USER_STATE_COLLECTION = 'user_state';
const LEGACY_STATE_DOC_ID = 'thartheel';
const LEGACY_HABIT_LOGS_COLLECTION = 'habit_logs';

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

/**
 * Migrates existing Firestore single-user data or localStorage data to the new user's document
 */
export async function checkAndMigrateToUserAccount(userId: string): Promise<FirestoreAppState | null> {
  if (!db) return null;

  try {
    // 1. Check if user already has data at users/{userId}
    const userDocRef = doc(db, USERS_COLLECTION, userId);
    const userDocSnap = await getDoc(userDocRef);

    if (userDocSnap.exists()) {
      console.log(`User-specific document exists for UID: ${userId}. Loading current state.`);
      return userDocSnap.data() as FirestoreAppState;
    }

    // 2. Checking if any single-user data exists in the old user_state/thartheel location
    console.log(`No active data at users/${userId}. Interrogating legacy document for cloud-to-cloud migration...`);
    const legacyDocRef = doc(db, LEGACY_USER_STATE_COLLECTION, LEGACY_STATE_DOC_ID);
    const legacyDocSnap = await getDoc(legacyDocRef);

    if (!legacyDocSnap.exists()) {
      console.log('No legacy cloud single-user database state found to migrate. Triggering fallback localStorage checker...');
      return await checkAndMigrateFromLocalStorage(userId);
    }

    console.log(`Found legacy data in ${LEGACY_USER_STATE_COLLECTION}/${LEGACY_STATE_DOC_ID}. Commencing complete user account migration...`);
    const legacyState = legacyDocSnap.data() as FirestoreAppState;

    // A. Write state mapping to users/{userId}
    const dataToSave = {
      app_meta: legacyState.app_meta || {},
      quran_recite_tracker: legacyState.quran_recite_tracker || {},
      quran_hifdh_tracker: legacyState.quran_hifdh_tracker || {},
      streak: legacyState.streak || {},
      migratedFromLegacy: true,
      updated_at: serverTimestamp(),
    };
    await setDoc(userDocRef, dataToSave);

    // B. Re-route and migrate flat habit_logs to the users/{userId}/habit_logs subcollection
    const legacyLogsColRef = collection(db, LEGACY_HABIT_LOGS_COLLECTION);
    const legacyLogsSnap = await getDocs(legacyLogsColRef);
    
    if (!legacyLogsSnap.empty) {
      console.log(`Found ${legacyLogsSnap.size} legacy flat habit logs. Migrating to user's nested collection...`);
      const userLogsColRef = collection(db, USERS_COLLECTION, userId, 'habit_logs');
      
      // Execute in batches of 500 to protect limits
      let batch = writeBatch(db);
      let count = 0;
      
      for (const logDoc of legacyLogsSnap.docs) {
        const logData = logDoc.data();
        const newLogDocRef = doc(userLogsColRef);
        
        batch.set(newLogDocRef, {
          habitId: logData.habitId || 'thartheel',
          date: logData.date,
          completed: logData.completed !== undefined ? logData.completed : true,
          pageRead: logData.pageRead || 1,
          pagesCompleted: logData.pagesCompleted || 1,
          timestamp: logData.timestamp || serverTimestamp(),
        });
        
        count++;
        if (count === 480) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }
      
      if (count > 0) {
        await batch.commit();
      }
      console.log('Successfully completed nested habit log migration.');
    }

    return legacyState;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `migration_to_${userId}`);
    return null;
  }
}

/**
 * Check and perform the migration from localStorage to Firestore for user
 */
export async function checkAndMigrateFromLocalStorage(userId: string): Promise<FirestoreAppState | null> {
  if (!db) return null;

  try {
    // Checking localStorage
    const localDataRaw = localStorage.getItem('thartheel-storage');
    if (!localDataRaw) {
      console.log('No local storage data found for migration.');
      return null;
    }

    console.log('Migration trigger: Local storage exists. Commencing migration...');
    const parsed = JSON.parse(localDataRaw);
    const localState = (parsed.state || parsed) as FirestoreAppState;

    if (localState) {
      // 1. Save full state to users/{userId}
      await saveStateToFirestore(localState, userId);

      // 2. Log historical completed pages to users/{userId}/habit_logs subcollection
      const completedHistory = localState.quran_recite_tracker?.completed_pages_history || [];
      console.log(`Migrating ${completedHistory.length} historical completed pages from localStorage to users/${userId}/habit_logs...`);
      
      if (completedHistory.length > 0) {
        const batch = writeBatch(db);
        const userLogsColRef = collection(db, USERS_COLLECTION, userId, 'habit_logs');

        const itemsToMigrate = completedHistory.slice(0, 480);
        itemsToMigrate.forEach((entry) => {
          const newDocRef = doc(userLogsColRef);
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

        if (completedHistory.length > 480) {
          for (let i = 480; i < completedHistory.length; i++) {
            const entry = completedHistory[i];
            await logPageCompletionToFirestore(entry.actual_page, entry.date, userId);
          }
        }
      }

      console.log('Migration from localStorage to Firestore user account completed successfully.');
      return localState;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/migration_local_batch`);
  }
  return null;
}
