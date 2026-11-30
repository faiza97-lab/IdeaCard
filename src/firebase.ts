import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

function isValidEnvValue(val: string): boolean {
  const trimmed = val.trim();
  return Boolean(trimmed) && !trimmed.startsWith('MY_');
}

export const isFirebaseConfigured: boolean =
  isValidEnvValue(firebaseConfig.apiKey) &&
  isValidEnvValue(firebaseConfig.authDomain) &&
  isValidEnvValue(firebaseConfig.projectId) &&
  isValidEnvValue(firebaseConfig.appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
}

export { app, auth, db, googleProvider };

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  step?: string
): FirestoreErrorInfo {
  const code = (error as { code?: string })?.code || 'unknown';
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
    },
  };
  console.error(
    `[IdeaCard Firestore Error]${step ? ` langkah="${step}"` : ''} path="${path}" code="${code}"`,
    errInfo,
    error
  );
  return errInfo;
}

export function formatFirestoreStepError(
  step: string,
  path: string,
  err: unknown,
  fallback = 'Terjadi kesalahan pada operasi Firestore.'
): string {
  const code = (err as { code?: string })?.code || 'unknown';
  const op =
    step.startsWith('tulis') || step.startsWith('hapus')
      ? OperationType.WRITE
      : OperationType.GET;
  logFirestoreError(err, op, path, step);
  const friendly = translateFirebaseError(err, fallback);
  return `${friendly} [Langkah: ${step} | Path: ${path} | error.code: ${code}]`;
}

export function translateFirebaseError(err: unknown, fallback = 'Terjadi kesalahan. Silakan coba lagi.'): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau password tidak sesuai. Periksa kembali atau gunakan Lupa Password.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.';
    case 'auth/weak-password':
      return 'Password terlalu lemah. Gunakan minimal 6–8 karakter kombinasi huruf dan angka.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum proses selesai.';
    case 'auth/popup-blocked':
      return 'Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi ini belum ditambahkan di Firebase Authentication -> Authorized domains.';
    case 'auth/network-request-failed':
      return 'Koneksi internet terganggu. Periksa jaringanmu dan coba lagi.';
    case 'permission-denied':
      return 'Akses ditolak oleh aturan keamanan Firestore.';
    case 'unavailable':
      return 'Layanan Firestore sedang tidak terjangkau. Periksa koneksi internetmu.';
    case 'not-found':
      return 'Data yang diminta tidak ditemukan di server.';
    default:
      if (message.includes('Kode tidak ditemukan')) return 'Kode tidak ditemukan.';
      if (message.includes('Firebase belum dikonfigurasi')) return message;
      return fallback;
  }
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
