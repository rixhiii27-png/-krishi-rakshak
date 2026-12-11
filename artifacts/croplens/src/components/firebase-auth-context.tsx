import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  handleFirestoreError,
  OperationType,
  type FirebaseUser,
} from '@/lib/firebase';

export type MarketplaceRole = 'farmer' | 'buyer' | 'wholesaler';

export interface SellerProfileDoc {
  userId: string;
  displayName: string;
  businessName?: string;
  role: MarketplaceRole;
  district: string;
  state: string;
  verificationStatus: 'unverified' | 'pending_review' | 'verified';
  verificationDocType?: string;
  contactPhoneVerified?: boolean;
  publicContactChannel?: 'in_app' | 'phone_on_order';
  bio?: string;
  ratingAvg?: number;
  reviewCount?: number;
  completedOrders?: number;
  createdAt: string;
  updatedAt?: string;
}

interface FirebaseAuthContextValue {
  user: FirebaseUser | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  activeRole: MarketplaceRole;
  setActiveRole: (role: MarketplaceRole) => void;
  sellerProfile: SellerProfileDoc | null;
  refreshSellerProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<FirebaseUser | null>;
  signOutFirebase: () => Promise<void>;
}

const ROLE_STORAGE_KEY = 'krishi_marketplace_role_v2';

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sellerProfile, setSellerProfile] = useState<SellerProfileDoc | null>(null);
  const [activeRole, setActiveRoleState] = useState<MarketplaceRole>(() => {
    try {
      const saved = localStorage.getItem(ROLE_STORAGE_KEY);
      if (saved === 'farmer' || saved === 'buyer' || saved === 'wholesaler') return saved;
    } catch {
      // ignore
    }
    return 'farmer';
  });

  const setActiveRole = useCallback((role: MarketplaceRole) => {
    setActiveRoleState(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // ignore
    }
  }, []);

  const loadSellerProfile = useCallback(async (uid: string) => {
    const profilePath = `seller_profiles/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'seller_profiles', uid));
      if (snap.exists()) {
        const data = snap.data() as SellerProfileDoc;
        setSellerProfile(data);
        if (data.role === 'farmer' || data.role === 'buyer' || data.role === 'wholesaler') {
          setActiveRoleState(data.role);
        }
      } else {
        setSellerProfile(null);
      }
    } catch (err) {
      console.warn('[FirebaseAuth] Could not load seller profile:', profilePath, err);
    }
  }, []);

  const refreshSellerProfile = useCallback(async () => {
    if (user?.uid) {
      await loadSellerProfile(user.uid);
    }
  }, [user?.uid, loadSellerProfile]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        // Ensure private user doc exists in /users/{uid} and sync language preference
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const existing = await getDoc(userRef);
          const localLangRaw = localStorage.getItem('croplens-language')?.replace(/^"|"$/g, '') || '';
          if (!existing.exists()) {
            const now = new Date().toISOString();
            await setDoc(userRef, {
              uid: firebaseUser.uid,
              displayName: (firebaseUser.displayName || 'Kisan').slice(0, 100),
              email: (firebaseUser.email || '').slice(0, 200),
              language: localLangRaw || 'en',
              createdAt: now,
              updatedAt: now,
            });
          } else {
            const savedCloudLang = existing.data()?.language;
            // If local storage was default 'en' or unset and user had a preferred language in Firestore, restore it
            if (typeof savedCloudLang === 'string' && savedCloudLang && (!localLangRaw || localLangRaw === 'en') && savedCloudLang !== 'en') {
              window.dispatchEvent(
                new CustomEvent('krishi:restore-language', { detail: { language: savedCloudLang } }),
              );
            }
          }
        } catch (err) {
          console.warn('[FirebaseAuth] User profile sync notice:', err);
        }

        await loadSellerProfile(firebaseUser.uid);
      } else {
        setSellerProfile(null);
      }
    });

    return () => unsub();
  }, [loadSellerProfile]);

  // Persist user language choice to Firestore /users/{uid} whenever changed while signed in
  useEffect(() => {
    if (!user?.uid) return;
    const handleLangChanged = async (ev: Event) => {
      const customEv = ev as CustomEvent<{ language?: string }>;
      const nextLang = customEv?.detail?.language;
      if (!nextLang || typeof nextLang !== 'string') return;
      try {
        const userRef = doc(db, 'users', user.uid);
        await setDoc(
          userRef,
          {
            uid: user.uid,
            displayName: (user.displayName || 'Kisan').slice(0, 100),
            email: (user.email || '').slice(0, 200),
            language: nextLang.slice(0, 10),
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
      } catch (err) {
        console.warn('[FirebaseAuth] Could not persist language to user profile:', err);
      }
    };
    window.addEventListener('krishi:language-changed', handleLangChanged);
    return () => window.removeEventListener('krishi:language-changed', handleLangChanged);
  }, [user]);

  const signInWithGoogle = useCallback(async (): Promise<FirebaseUser | null> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      return res.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain needs to be added to Firebase Auth Authorized Domains.');
      } else {
        setAuthError(err?.message || 'Unable to sign in with Google right now.');
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutFirebase = useCallback(async () => {
    try {
      await signOut(auth);
      setSellerProfile(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'auth/signOut');
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      authReady,
      signingIn,
      authError,
      activeRole,
      setActiveRole,
      sellerProfile,
      refreshSellerProfile,
      signInWithGoogle,
      signOutFirebase,
    }),
    [
      user,
      authReady,
      signingIn,
      authError,
      activeRole,
      setActiveRole,
      sellerProfile,
      refreshSellerProfile,
      signInWithGoogle,
      signOutFirebase,
    ],
  );

  return <FirebaseAuthContext.Provider value={value}>{children}</FirebaseAuthContext.Provider>;
}

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  }
  return ctx;
}
