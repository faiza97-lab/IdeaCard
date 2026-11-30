import {
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
  logFirestoreError,
  translateFirebaseError,
} from '../firebase';
import { User } from '../types/ideacard';

export { isFirebaseConfigured, translateFirebaseError };

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Terlalu Pendek' | 'Lemah' | 'Sedang' | 'Kuat' | 'Sangat Kuat';
  hint: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (password.length < 8) {
    return {
      score: 0,
      label: 'Terlalu Pendek',
      hint: 'Minimal 8 karakter agar akun tetap aman.',
    };
  }
  let score = 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Lemah', hint: 'Tambahkan huruf besar atau angka.' };
  }
  if (score === 2) {
    return { score: 2, label: 'Sedang', hint: 'Cukup baik, kombinasi angka & simbol membuatnya lebih kuat.' };
  }
  if (score === 3) {
    return { score: 3, label: 'Kuat', hint: 'Kata sandi sudah kuat.' };
  }
  return { score: 4, label: 'Sangat Kuat', hint: 'Kombinasi kata sandi sangat aman.' };
}

function mapFirebaseToAppUser(
  fbUser: FirebaseUser,
  profileData?: Record<string, unknown>
): User {
  const email = fbUser.email || String(profileData?.email || '');
  const fallbackName = email ? email.split('@')[0] : 'Pengguna IdeaCard';
  const displayName =
    String(profileData?.displayName || fbUser.displayName || fallbackName).trim() || fallbackName;
  const photoURL = String(profileData?.photoURL || fbUser.photoURL || '');
  const createdAt = String(profileData?.createdAt || new Date().toISOString());
  const username = email ? email.split('@')[0] : fbUser.uid.slice(0, 8);

  return {
    id: fbUser.uid,
    username,
    email,
    displayName,
    photoURL: photoURL || undefined,
    createdAt,
  };
}

export async function ensureUserProfile(
  fbUser: FirebaseUser,
  overrideDisplayName?: string
): Promise<User> {
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  const userRef = doc(db, 'users', fbUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const email = fbUser.email || '';
      const fallbackName = email ? email.split('@')[0] : 'Pengguna IdeaCard';
      const displayName =
        (overrideDisplayName || fbUser.displayName || fallbackName).trim() || fallbackName;
      const now = new Date().toISOString();
      const payload = {
        displayName,
        email,
        photoURL: fbUser.photoURL || '',
        createdAt: now,
      };
      await setDoc(userRef, payload);
      return mapFirebaseToAppUser(fbUser, payload);
    }
    return mapFirebaseToAppUser(fbUser, snap.data() as Record<string, unknown>);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
    throw err;
  }
}

export function subscribeToAuthState(
  onUserChange: (user: User | null) => void,
  onError?: (message: string) => void
): () => void {
  if (!isFirebaseConfigured || !auth || !db) {
    onUserChange(null);
    return () => {};
  }

  let unsubProfile: (() => void) | null = null;

  const unsubAuth = onAuthStateChanged(
    auth,
    async (fbUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        onUserChange(null);
        return;
      }

      try {
        const initialUser = await ensureUserProfile(fbUser);
        onUserChange(initialUser);

        if (db) {
          unsubProfile = onSnapshot(
            doc(db, 'users', fbUser.uid),
            (snap) => {
              if (snap.exists()) {
                onUserChange(mapFirebaseToAppUser(fbUser, snap.data() as Record<string, unknown>));
              }
            },
            (err) => {
              logFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
            }
          );
        }
      } catch (err) {
        onError?.(translateFirebaseError(err, 'Gagal memuat profil pengguna.'));
        onUserChange(null);
      }
    },
    (err) => {
      onError?.(translateFirebaseError(err, 'Sesi autentikasi terganggu.'));
      onUserChange(null);
    }
  );

  return () => {
    if (unsubProfile) unsubProfile();
    unsubAuth();
  };
}

export async function signInWithGoogle(): Promise<{ user: User } | { error: string }> {
  if (!isFirebaseConfigured || !auth || !googleProvider) {
    return {
      error: 'Konfigurasi Firebase belum lengkap. Tambahkan variabel VITE_FIREBASE_* terlebih dahulu.',
    };
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const user = await ensureUserProfile(cred.user);
    return { user };
  } catch (err) {
    return { error: translateFirebaseError(err, 'Gagal masuk dengan Google.') };
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<{ user: User } | { error: string }> {
  if (!isFirebaseConfigured || !auth) {
    return {
      error: 'Konfigurasi Firebase belum lengkap. Tambahkan variabel VITE_FIREBASE_* terlebih dahulu.',
    };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, params.email.trim(), params.password);
    const user = await ensureUserProfile(cred.user);
    return { user };
  } catch (err) {
    return { error: translateFirebaseError(err, 'Gagal masuk dengan email dan password.') };
  }
}

export async function registerWithEmail(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<{ user: User } | { error: string }> {
  if (!isFirebaseConfigured || !auth) {
    return {
      error: 'Konfigurasi Firebase belum lengkap. Tambahkan variabel VITE_FIREBASE_* terlebih dahulu.',
    };
  }
  if (params.password.length < 8) {
    return { error: 'Password minimal 8 karakter.' };
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    const cleanName = params.displayName?.trim();
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    const user = await ensureUserProfile(cred.user, cleanName);
    return { user };
  } catch (err) {
    return { error: translateFirebaseError(err, 'Gagal mendaftarkan akun baru.') };
  }
}

export async function sendPasswordReset(email: string): Promise<{ ok: true } | { error: string }> {
  if (!isFirebaseConfigured || !auth) {
    return {
      error: 'Konfigurasi Firebase belum lengkap. Tambahkan variabel VITE_FIREBASE_* terlebih dahulu.',
    };
  }
  if (!email.trim()) {
    return { error: 'Masukkan alamat email yang terdaftar terlebih dahulu.' };
  }
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { ok: true };
  } catch (err) {
    return { error: translateFirebaseError(err, 'Gagal mengirim tautan reset password.') };
  }
}

export async function updateUserDisplayName(
  uid: string,
  newDisplayName: string
): Promise<{ displayName: string } | { error: string }> {
  if (!db || !auth) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }
  const clean = newDisplayName.trim();
  if (clean.length < 2) {
    return { error: 'Nama tampilan minimal 2 karakter.' };
  }
  try {
    if (auth.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, { displayName: clean });
    }
    await updateDoc(doc(db, 'users', uid), { displayName: clean });

    // Sinkronkan nama tampilan di seluruh keanggotaan ruang pengguna
    const wsIndexSnap = await getDocs(collection(db, 'users', uid, 'workspaces'));
    await Promise.all(
      wsIndexSnap.docs.map(async (wsDoc) => {
        try {
          await updateDoc(doc(db!, 'workspaces', wsDoc.id, 'members', uid), {
            displayName: clean,
          });
        } catch {
          // Abaikan jika sudah keluar dari ruang
        }
      })
    );
    return { displayName: clean };
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return { error: translateFirebaseError(err, 'Gagal memperbarui nama tampilan.') };
  }
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Gagal keluar akun:', err);
  }
}
