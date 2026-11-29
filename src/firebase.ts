import { initializeApp } from 'firebase/app';
import {
  ConfirmationResult,
  FacebookAuthProvider,
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { QuizOutcome } from './components/twitest/QuizScreen';
import { BestieChapterId } from './data/bestieBookData';
import { CHARACTER_ASSETS } from './data/twitestData';
import { CustomLookPreset, MediaType } from './types/editor';
import { inferGenderFromProfile, TwinGender } from './utils/accountDisplay';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const facebookProvider = new FacebookAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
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
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  gender?: TwinGender;
}

export interface SavedQuizResult {
  id: string;
  testId: string;
  testTitle: string;
  winner: 'A' | 'B' | 'tie';
  scoreA: number;
  scoreB: number;
}

export interface EditHistoryItem {
  id: string;
  mediaType: MediaType;
  fileName: string;
  summary: string;
  thumbnailUrl: string;
  sourceUrl: string;
  presetId: string;
  updatedMs: number;
}

export async function signInWithGoogleAccount(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signInWithFacebookAccount(): Promise<User> {
  const credential = await signInWithPopup(auth, facebookProvider);
  return credential.user;
}

export async function sendPhoneOtpCode(
  phoneNumber: string,
  recaptchaContainer: HTMLElement
): Promise<{ confirmation: ConfirmationResult; verifier: RecaptchaVerifier }> {
  const verifier = new RecaptchaVerifier(auth, recaptchaContainer, {
    size: 'invisible',
  });
  try {
    const confirmation = await signInWithPhoneNumber(auth, phoneNumber, verifier);
    return { confirmation, verifier };
  } catch (err) {
    verifier.clear();
    throw err;
  }
}

export async function confirmPhoneOtpCode(
  confirmation: ConfirmationResult,
  code: string
): Promise<User> {
  const credential = await confirmation.confirm(code);
  return credential.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function syncUserProfile(
  user: User,
  customDisplayName?: string,
  customGender?: TwinGender
): Promise<UserProfileDoc> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const cleanName = (
    customDisplayName?.trim() ||
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    user.phoneNumber ||
    'Twins'
  ).slice(0, 60);
  const cleanEmail = (
    user.email ||
    user.phoneNumber ||
    user.displayName ||
    ''
  ).slice(0, 120);
  const resolvedGender: TwinGender =
    customGender || inferGenderFromProfile(cleanName, cleanEmail);
  const defaultCartoon =
    resolvedGender === 'boy'
      ? CHARACTER_ASSETS.boyAvatar
      : CHARACTER_ASSETS.girlAvatar;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: cleanName,
        email: cleanEmail,
        photoURL: defaultCartoon,
        gender: resolvedGender,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid: user.uid,
        displayName: cleanName,
        email: cleanEmail,
        photoURL: defaultCartoon,
        gender: resolvedGender,
      };
    }

    const existing = snap.data() as Partial<UserProfileDoc>;
    const finalName = customDisplayName?.trim()
      ? cleanName
      : (existing.displayName || cleanName).slice(0, 60);
    const hadExplicitGender =
      existing.gender === 'boy' || existing.gender === 'girl';
    const finalGender: TwinGender =
      customGender ||
      (hadExplicitGender
        ? existing.gender!
        : inferGenderFromProfile(finalName, existing.email || cleanEmail));

    const targetCartoon =
      finalGender === 'boy'
        ? CHARACTER_ASSETS.boyAvatar
        : CHARACTER_ASSETS.girlAvatar;

    const existingPhoto = existing.photoURL || '';
    const isCustomUpload = existingPhoto.startsWith('data:image/');
    const isCartoonAvatar =
      existingPhoto === CHARACTER_ASSETS.boyAvatar ||
      existingPhoto === CHARACTER_ASSETS.girlAvatar;

    const finalPhoto = (
      isCustomUpload
        ? existingPhoto
        : !hadExplicitGender || customGender || !isCartoonAvatar
          ? targetCartoon
          : existingPhoto
    ).slice(0, 40000);

    if (
      customDisplayName?.trim() ||
      customGender ||
      !existing.gender ||
      finalPhoto !== existingPhoto
    ) {
      await updateDoc(ref, {
        displayName: finalName,
        photoURL: finalPhoto,
        gender: finalGender,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      uid: user.uid,
      displayName: finalName,
      email: existing.email || cleanEmail,
      photoURL: finalPhoto,
      gender: finalGender,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDetails(
  uid: string,
  updates: { displayName?: string; photoURL?: string; gender?: TwinGender }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: {
    displayName?: string;
    photoURL?: string;
    gender?: TwinGender;
    updatedAt: ReturnType<typeof serverTimestamp>;
  } = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.displayName === 'string') {
    const trimmed = updates.displayName.trim().slice(0, 60);
    if (trimmed.length >= 1) {
      payload.displayName = trimmed;
    }
  }
  if (typeof updates.photoURL === 'string') {
    payload.photoURL = updates.photoURL.slice(0, 40000);
  }
  if (updates.gender === 'boy' || updates.gender === 'girl') {
    payload.gender = updates.gender;
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveQuizResult(
  uid: string,
  testId: string,
  outcome: QuizOutcome
): Promise<void> {
  const resultId = `res-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `quizResults/${resultId}`;
  try {
    await setDoc(doc(db, 'quizResults', resultId), {
      id: resultId,
      ownerId: uid,
      testId,
      testTitle: outcome.testTitle.slice(0, 60),
      winner: outcome.winner,
      scoreA: Math.max(0, Math.min(5, Math.round(outcome.scoreA))),
      scoreB: Math.max(0, Math.min(5, Math.round(outcome.scoreB))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserQuizResults(
  uid: string,
  onData: (items: SavedQuizResult[]) => void
): () => void {
  const path = 'quizResults';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            id: String(data.id || d.id),
            testId: String(data.testId || ''),
            testTitle: String(data.testTitle || 'Twin Quiz'),
            winner: (data.winner as 'A' | 'B' | 'tie') || 'tie',
            scoreA: Number(data.scoreA || 0),
            scoreB: Number(data.scoreB || 0),
            createdMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0,
          };
        })
        .sort((a, b) => b.createdMs - a.createdMs)
        .slice(0, 10)
        .map(({ createdMs: _ignored, ...rest }) => rest);
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function toggleFavoriteQuote(
  uid: string,
  quoteId: string,
  chapterId: BestieChapterId,
  shouldSave: boolean
): Promise<void> {
  const path = `users/${uid}/favoriteQuotes/${quoteId}`;
  const ref = doc(db, 'users', uid, 'favoriteQuotes', quoteId);
  try {
    if (shouldSave) {
      await setDoc(ref, {
        id: quoteId,
        chapterId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      shouldSave ? OperationType.CREATE : OperationType.DELETE,
      path
    );
  }
}

export function subscribeFavoriteQuotes(
  uid: string,
  onData: (quoteIds: string[]) => void
): () => void {
  const path = `users/${uid}/favoriteQuotes`;
  const q = query(collection(db, 'users', uid, 'favoriteQuotes'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.id));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveEditHistoryItem(
  uid: string,
  item: Omit<EditHistoryItem, 'updatedMs'>
): Promise<void> {
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `edit-${Date.now()}`;
  const path = `users/${uid}/editHistory/${safeId}`;
  const ref = doc(db, 'users', uid, 'editHistory', safeId);

  const safeFileName = (item.fileName.trim() || 'TwiTest Edit').slice(0, 120);
  const safeSummary = (item.summary.trim() || 'Studio Edit').slice(0, 120);
  const safeThumbnail = (item.thumbnailUrl || '').slice(0, 40000);
  const safeSource =
    item.sourceUrl &&
    !item.sourceUrl.startsWith('blob:') &&
    !item.sourceUrl.startsWith('data:') &&
    item.sourceUrl.length <= 2048
      ? item.sourceUrl
      : '';
  const safePreset = (item.presetId || 'natural').slice(0, 48);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        mediaType: item.mediaType,
        fileName: safeFileName,
        summary: safeSummary,
        thumbnailUrl: safeThumbnail,
        sourceUrl: safeSource,
        presetId: safePreset,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        summary: safeSummary,
        thumbnailUrl: safeThumbnail,
        presetId: safePreset,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeEditHistory(
  uid: string,
  onData: (items: EditHistoryItem[]) => void
): () => void {
  const path = `users/${uid}/editHistory`;
  const q = query(collection(db, 'users', uid, 'editHistory'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.updatedAt as { toMillis?: () => number } | undefined;
          return {
            id: String(data.id || d.id),
            mediaType: (data.mediaType === 'video' ? 'video' : 'image') as MediaType,
            fileName: String(data.fileName || 'TwiTest Edit'),
            summary: String(data.summary || 'Studio Edit'),
            thumbnailUrl: String(data.thumbnailUrl || ''),
            sourceUrl: String(data.sourceUrl || ''),
            presetId: String(data.presetId || 'natural'),
            updatedMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => b.updatedMs - a.updatedMs)
        .slice(0, 20);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function deleteEditHistoryItem(
  uid: string,
  historyId: string
): Promise<void> {
  const path = `users/${uid}/editHistory/${historyId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'editHistory', historyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const clampInt = (val: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(Number(val) || 0)));

export async function saveCustomPreset(
  uid: string,
  preset: Omit<CustomLookPreset, 'createdMs'>
): Promise<void> {
  const safeId =
    preset.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `look-${Date.now()}`;
  const path = `users/${uid}/customPresets/${safeId}`;
  const ref = doc(db, 'users', uid, 'customPresets', safeId);
  const safeName = (preset.name.trim() || 'My Look').slice(0, 40);
  const safePresetId = (preset.presetId || 'original').slice(0, 48);

  try {
    await setDoc(ref, {
      id: safeId,
      name: safeName,
      presetId: safePresetId,
      denoise: clampInt(preset.adjustments.denoise, 0, 100),
      skinGlow: clampInt(preset.adjustments.skinGlow, 0, 100),
      autoTouch: clampInt(preset.adjustments.autoTouch, 0, 100),
      sharpen: clampInt(preset.adjustments.sharpen, 0, 100),
      teethWhiten: clampInt(preset.adjustments.teethWhiten, 0, 100),
      lipGlow: clampInt(preset.adjustments.lipGlow, 0, 100),
      exposure: clampInt(preset.adjustments.exposure, -100, 100),
      contrast: clampInt(preset.adjustments.contrast, -100, 100),
      shadows: clampInt(preset.adjustments.shadows, -100, 100),
      temperature: clampInt(preset.adjustments.temperature, -100, 100),
      clarity: clampInt(preset.adjustments.clarity, 0, 100),
      vibrance: clampInt(preset.adjustments.vibrance, -100, 100),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeCustomPresets(
  uid: string,
  onData: (items: CustomLookPreset[]) => void
): () => void {
  const path = `users/${uid}/customPresets`;
  const q = query(collection(db, 'users', uid, 'customPresets'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: CustomLookPreset[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            id: String(data.id || d.id),
            name: String(data.name || 'My Look'),
            presetId: String(data.presetId || 'original'),
            adjustments: {
              denoise: Number(data.denoise || 0),
              skinGlow: Number(data.skinGlow || 0),
              autoTouch: Number(data.autoTouch || 0),
              sharpen: Number(data.sharpen || 0),
              teethWhiten: Number(data.teethWhiten || 0),
              lipGlow: Number(data.lipGlow || 0),
              exposure: Number(data.exposure || 0),
              contrast: Number(data.contrast || 0),
              shadows: Number(data.shadows || 0),
              temperature: Number(data.temperature || 0),
              clarity: Number(data.clarity || 0),
              vibrance: Number(data.vibrance || 0),
            },
            createdMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => b.createdMs - a.createdMs);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function deleteCustomPreset(
  uid: string,
  presetId: string
): Promise<void> {
  const path = `users/${uid}/customPresets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customPresets', presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
