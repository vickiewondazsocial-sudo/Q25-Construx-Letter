import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BLUEPRINT_LIMITS,
  type Letter,
  type LetterStatus,
  type TemplateItem,
  type UserProfile,
  type UserRole,
} from '../types/letter';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAP_ADMIN_EMAIL = 'vickiewondazsocial@gmail.com';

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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function clampString(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').slice(0, maxLen);
}

function sanitizeDateString(val: string | undefined | null): string {
  const trimmed = (val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return new Date().toISOString().slice(0, 10);
}

export function makeSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 120);
}

export async function syncUserProfile(firebaseUser: User): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').slice(0, 200);
  const displayName = clampString(
    firebaseUser.displayName || email.split('@')[0] || 'Q25 Member',
    BLUEPRINT_LIMITS.displayNameMax
  );
  const isBootstrapAdmin =
    firebaseUser.emailVerified && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

  let hasAdminGrant = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    hasAdminGrant = adminSnap.exists();
  } catch {
    hasAdminGrant = false;
  }

  const targetRole: UserRole = isBootstrapAdmin || hasAdminGrant ? 'admin' : 'staff';
  const userDocPath = `users/${uid}`;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        email,
        displayName,
        role: targetRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        email,
        displayName,
        role: targetRole,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const data = snap.data();
    const existingRole = (data.role as UserRole) || 'staff';
    const resolvedRole: UserRole =
      isBootstrapAdmin || hasAdminGrant ? 'admin' : existingRole;

    if (data.displayName !== displayName || (resolvedRole !== existingRole && targetRole === 'admin')) {
      const updates: Record<string, unknown> = {
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (targetRole === 'admin' && existingRole !== 'admin') {
        updates.role = 'admin';
      }
      await updateDoc(userRef, updates);
    }

    return {
      uid,
      email: (data.email as string) || email,
      displayName,
      role: resolvedRole,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }
}

export async function fetchLetters(uid: string, isAdmin: boolean): Promise<Letter[]> {
  const path = 'letters';
  try {
    const lettersRef = collection(db, path);
    const q = isAdmin
      ? query(lettersRef, orderBy('updatedAt', 'desc'), limit(200))
      : query(lettersRef, where('userId', '==', uid), orderBy('updatedAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || uid),
        referenceNo: String(data.referenceNo || 'Q25/2026/001'),
        status: (data.status as LetterStatus) || 'draft',
        recipientName: String(data.recipientName || ''),
        recipientTitle: String(data.recipientTitle || ''),
        recipientAddress: String(data.recipientAddress || ''),
        subject: String(data.subject || ''),
        salutation: String(data.salutation || 'Dear Sir/Madam,'),
        body: String(data.body || '<p></p>'),
        letterDate: String(data.letterDate || new Date().toISOString().slice(0, 10)),
        closingLine: String(data.closingLine || 'Yours sincerely,'),
        signatureApplied: Boolean(data.signatureApplied),
        isDeleted: Boolean(data.isDeleted),
        deletedAt: data.deletedAt ? toIsoString(data.deletedAt) : null,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveLetterToFirestore(
  letter: Letter,
  uid: string,
  isAdmin: boolean,
  isNew: boolean
): Promise<void> {
  const path = `letters/${letter.id}`;
  const sanitized = {
    referenceNo: clampString(letter.referenceNo || 'Q25/2026/001', BLUEPRINT_LIMITS.referenceNoMax) || 'Q25/2026/001',
    status: (isAdmin ? letter.status : 'draft') as LetterStatus,
    recipientName: clampString(letter.recipientName, BLUEPRINT_LIMITS.recipientNameMax),
    recipientTitle: clampString(letter.recipientTitle, BLUEPRINT_LIMITS.recipientTitleMax),
    recipientAddress: clampString(letter.recipientAddress, BLUEPRINT_LIMITS.recipientAddressMax),
    subject: clampString(letter.subject, BLUEPRINT_LIMITS.subjectMax),
    salutation: clampString(letter.salutation, BLUEPRINT_LIMITS.salutationMax),
    body: clampString(letter.body, BLUEPRINT_LIMITS.bodyMax),
    letterDate: sanitizeDateString(letter.letterDate),
    closingLine: clampString(letter.closingLine, BLUEPRINT_LIMITS.closingLineMax),
    signatureApplied: isAdmin ? Boolean(letter.signatureApplied) : false,
  };

  try {
    const ref = doc(db, 'letters', letter.id);
    if (isNew) {
      await setDoc(ref, {
        userId: uid,
        ...sanitized,
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        referenceNo: sanitized.referenceNo,
        recipientName: sanitized.recipientName,
        recipientTitle: sanitized.recipientTitle,
        recipientAddress: sanitized.recipientAddress,
        subject: sanitized.subject,
        salutation: sanitized.salutation,
        body: sanitized.body,
        letterDate: sanitized.letterDate,
        closingLine: sanitized.closingLine,
        updatedAt: serverTimestamp(),
      };
      if (isAdmin) {
        payload.status = sanitized.status;
        payload.signatureApplied = sanitized.signatureApplied;
      }
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function trashLetterInFirestore(letterId: string): Promise<void> {
  const path = `letters/${letterId}`;
  try {
    await updateDoc(doc(db, 'letters', letterId), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreLetterInFirestore(letterId: string): Promise<void> {
  const path = `letters/${letterId}`;
  try {
    await updateDoc(doc(db, 'letters', letterId), {
      isDeleted: false,
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function permanentlyDeleteLetterInFirestore(letterId: string): Promise<void> {
  const path = `letters/${letterId}`;
  try {
    await deleteDoc(doc(db, 'letters', letterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTemplates(uid: string, isAdmin: boolean): Promise<TemplateItem[]> {
  const path = 'templates';
  try {
    const ref = collection(db, path);
    const q = isAdmin
      ? query(ref, orderBy('createdAt', 'desc'), limit(100))
      : query(ref, where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || uid),
        title: String(data.title || 'Untitled Template'),
        category: String(data.category || 'General'),
        subject: String(data.subject || ''),
        salutation: String(data.salutation || 'Dear Sir/Madam,'),
        body: String(data.body || '<p></p>'),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTemplateInFirestore(
  tpl: Omit<TemplateItem, 'createdAt' | 'updatedAt'>,
  uid: string
): Promise<void> {
  const path = `templates/${tpl.id}`;
  try {
    await setDoc(doc(db, 'templates', tpl.id), {
      userId: uid,
      title: clampString(tpl.title || 'Untitled Template', BLUEPRINT_LIMITS.templateTitleMax) || 'Untitled Template',
      category: clampString(tpl.category || 'Correspondence', BLUEPRINT_LIMITS.templateCategoryMax),
      subject: clampString(tpl.subject, BLUEPRINT_LIMITS.subjectMax),
      salutation: clampString(tpl.salutation, BLUEPRINT_LIMITS.salutationMax),
      body: clampString(tpl.body, BLUEPRINT_LIMITS.bodyMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTemplateInFirestore(templateId: string): Promise<void> {
  const path = `templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function generateNextReferenceNo(existingLetters: Letter[]): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `Q25/${year}/`;
  const counterId = `year_${year}`;
  const counterRef = doc(db, 'counters', counterId);

  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, {
          year,
          lastSeq: 1,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const prev = Number(snap.data().lastSeq || 0);
      const next = prev + 1;
      tx.update(counterRef, {
        lastSeq: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
    return `${prefix}${String(nextSeq).padStart(3, '0')}`;
  } catch {
    const nums = existingLetters
      .filter((l) => l.referenceNo.startsWith(prefix))
      .map((l) => parseInt(l.referenceNo.split('/')[2] || '0', 10) || 0);
    const maxNum = nums.length > 0 ? Math.max(...nums) : 0;
    return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
  }
}
