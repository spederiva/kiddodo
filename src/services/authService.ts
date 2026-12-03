import {
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { getDefaultAvatarId } from '../assets/avatars/avatars';
import { UserProfile } from '../types/models';

export async function signInWithGoogle(): Promise<void> {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function checkIsSystemAdmin(email: string | null): Promise<boolean> {
  if (!email) return false;
  try {
    const snap = await getDoc(doc(db, 'systemAdmins', email.toLowerCase()));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureSystemAdminProfile(authUser: User): Promise<void> {
  const ref = doc(db, 'users', authUser.uid);
  const existing = await getDoc(ref);
  if (existing.exists()) return;

  const now = Date.now();
  const profile: UserProfile = {
    uid: authUser.uid,
    email: (authUser.email ?? '').toLowerCase(),
    displayName: authUser.displayName || authUser.email?.split('@')[0] || 'Admin',
    avatarId: getDefaultAvatarId(authUser.uid),
    preferredLang: 'en',
    isSystemAdmin: true,
    householdId: null,
    role: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await setDoc(ref, profile);
}

export async function updateOwnPreferences(
  uid: string,
  patch: { preferredLang?: string; avatarId?: string }
): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    ...patch,
    updatedAt: Date.now(),
  });
}

export function subscribeToAuthSession(
  onUpdate: (state: {
    authUser: User | null;
    profile: UserProfile | null;
    isSystemAdmin: boolean;
    loading: boolean;
  }) => void
): () => void {
  let unsubProfile: (() => void) | null = null;

  const unsubAuth = onAuthStateChanged(auth, async (user) => {
    if (unsubProfile) {
      unsubProfile();
      unsubProfile = null;
    }

    if (!user) {
      onUpdate({ authUser: null, profile: null, isSystemAdmin: false, loading: false });
      return;
    }

    const isAdmin = await checkIsSystemAdmin(user.email);
    if (isAdmin) {
      try {
        await ensureSystemAdminProfile(user);
      } catch {
        // Ignored if profile already exists or offline
      }
    }

    unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as UserProfile) : null;
        onUpdate({
          authUser: user,
          profile: data,
          isSystemAdmin: isAdmin || Boolean(data?.isSystemAdmin),
          loading: false,
        });
      },
      () => {
        onUpdate({
          authUser: user,
          profile: null,
          isSystemAdmin: isAdmin,
          loading: false,
        });
      }
    );
  });

  return () => {
    unsubAuth();
    if (unsubProfile) unsubProfile();
  };
}
