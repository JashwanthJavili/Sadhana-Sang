import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, db } from '../services/firebase';
import { ref, update, get } from 'firebase/database';
import { setUserOnlineStatus } from '../services/chat';
import { setGuestMode } from '../services/guest';
import { isSharedTestEmail, isRegistrationDryRun, testAuthEmail, isTestingAccount } from '../services/testAccounts';
import { saveOnboardingProfile } from '../services/onboarding';
import type { OnboardingData } from '../components/OnboardingModal';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isNewUser: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string, profileName?: string) => Promise<void>;
  /** Resolves 'dry-run' for the registration test email: nothing is created or stored */
  signUpWithEmail: (name: string, email: string, password: string, profile?: OnboardingData) => Promise<'created' | 'dry-run'>;
  resetPassword: (email: string) => Promise<void>;
  loginAsGuest: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/** A local stand-in user for guest mode. It carries no Firebase credentials at all. */
const makeGuestUser = () =>
  ({
    uid: 'guest',
    displayName: 'Guest',
    email: null,
    photoURL: null,
    emailVerified: false,
    isAnonymous: true,
    metadata: {},
    providerData: [],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => '',
    getIdTokenResult: async () => ({} as any),
    reload: async () => {},
    toJSON: () => ({}),
    phoneNumber: null,
  } as unknown as User);

// One stable object, so setting it again never triggers a re-render loop
const GUEST_USER = makeGuestUser();

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isNewUser, setIsNewUser] = useState(false);
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  // While sign-up is saving the new profile, the auth listener must not start the app early
  const signingUp = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (signingUp.current) return;
      // Nobody signed in: open the app straight away as a guest (never signed in to Firebase,
      // so the database rules keep all user data out of reach)
      if (!currentUser) {
        setGuestMode(true);
        setUser(GUEST_USER);
        setLoading(false);
        return;
      }
      setGuestMode(false);

      // CRITICAL: Clear ALL localStorage data for authenticated users
      if (currentUser && currentUser.uid !== 'guest') {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('sl_')) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(key => localStorage.removeItem(key));
        console.log(`🧹 Cleared ${keysToRemove.length} localStorage items for authenticated user`);
      }

      setUser(currentUser);
      setLoading(false);

      // Set online status when user logs in
      if (currentUser && currentUser.uid !== 'guest') {
        try {
          await setUserOnlineStatus(currentUser.uid, true);
        } catch (error) {
          console.error('Error setting online status:', error);
        }
      }
    });

    // Set offline status when component unmounts or user changes
    return () => {
      const u = userRef.current;
      if (u && u.uid !== 'guest') {
        setUserOnlineStatus(u.uid, false).catch(console.error);
      }
      unsubscribe();
    };
    // Subscribe once: re-subscribing on every user change re-fired the callback forever for guests
  }, []);

  // CRITICAL SECURITY: Continuous monitoring to prevent ANY localStorage for authenticated users
  // This protects against browser extensions, third-party scripts, or any unauthorized access
  useEffect(() => {
    if (!user || user.uid === 'guest') return;

    // Aggressive cleanup every 3 seconds
    const monitoringInterval = setInterval(() => {
      const unauthorizedKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sl_')) {
          unauthorizedKeys.push(key);
        }
      }

      if (unauthorizedKeys.length > 0) {
        console.error(`🚨 SECURITY ALERT: Detected ${unauthorizedKeys.length} unauthorized localStorage items for authenticated user ${user.uid}:`, unauthorizedKeys);
        unauthorizedKeys.forEach(key => {
          console.error(`🗑️ Removing unauthorized key: ${key}`);
          localStorage.removeItem(key);
        });
        console.log('✅ Unauthorized localStorage cleaned');
      }
    }, 3000); // Check every 3 seconds

    return () => clearInterval(monitoringInterval);
  }, [user]);

  const signInWithGoogle = async () => {
    try {
      // CRITICAL: Clear ALL guest data from localStorage when a real user signs in
      // This prevents guest data from contaminating authenticated user data
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sl_guest_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));

      const result = await signInWithPopup(auth, googleProvider);

      // Save user email to database for admin access
      if (result.user.email) {
        const userRef = ref(db, `users/${result.user.uid}`);
        await update(userRef, {
          email: result.user.email,
          displayName: result.user.displayName || '',
          photoURL: result.user.photoURL || ''
        });
      }

      // Check if this is a new user
      const isNew = result.user.metadata.creationTime === result.user.metadata.lastSignInTime;
      setIsNewUser(isNew);
    } catch (error) {
      console.error("Error signing in:", error);
      throw error;
    }
  };

  const clearGuestData = () => {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sl_guest_')) keys.push(key);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  };

  /** Testing profiles share one email, so the profile name picks the real sign-in alias */
  const resolveEmail = (email: string, profileName?: string) => {
    if (!isSharedTestEmail(email)) return email.trim();
    const alias = testAuthEmail(profileName || '');
    if (!alias) throw { code: 'ss/test-name-needed', message: 'Use letters or numbers (a–z, 0–9) in the profile name for a testing account.' };
    return alias;
  };

  const signInWithEmail = async (email: string, password: string, profileName?: string) => {
    clearGuestData();
    const result = await signInWithEmailAndPassword(auth, resolveEmail(email, profileName), password);
    setIsNewUser(false);
    if (result.user.email) {
      await update(ref(db, `users/${result.user.uid}`), { email: result.user.email });
    }
  };

  const signUpWithEmail = async (name: string, email: string, password: string, profile?: OnboardingData) => {
    // Registration test: walk the whole flow, but create and store nothing
    if (isRegistrationDryRun(email)) return 'dry-run' as const;

    clearGuestData();
    const authEmail = resolveEmail(email, name);
    signingUp.current = true;
    try {
      let created;
      try {
        created = await createUserWithEmailAndPassword(auth, authEmail, password);
      } catch (err: any) {
        // A testing profile that an admin deleted still has its login: reuse it if it has no profile any more
        if (err?.code !== 'auth/email-already-in-use' || !isTestingAccount(authEmail)) throw err;
        created = await signInWithEmailAndPassword(auth, authEmail, password);
        const existing = await get(ref(db, `users/${created.user.uid}/settings`));
        if (existing.exists()) {
          await signOut(auth);
          throw { code: 'auth/email-already-in-use', message: 'A testing profile with this name already exists.' };
        }
      }
      const displayName = name.trim();
      if (displayName) await updateProfile(created.user, { displayName });
      await update(ref(db, `users/${created.user.uid}`), {
        email: created.user.email || authEmail,
        displayName,
        photoURL: '',
        ...(isTestingAccount(authEmail) ? { isTesting: true } : {}),
      });
      if (profile) await saveOnboardingProfile(created.user, { ...profile, userName: displayName || profile.userName }, { askTour: true });
      setGuestMode(false);
      setUser(created.user);
      setIsNewUser(false);
      setLoading(false);
      setUserOnlineStatus(created.user.uid, true).catch(() => undefined);
      return 'created' as const;
    } finally {
      signingUp.current = false;
      // If a later step failed after the account was made, still let the person in (onboarding will finish the profile)
      const cu = auth.currentUser;
      if (cu && userRef.current?.uid !== cu.uid) {
        setGuestMode(false);
        setUser(cu);
        setLoading(false);
      }
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const loginAsGuest = () => {
    setGuestMode(true);
    setUser(GUEST_USER);
    setIsNewUser(false);
    setLoading(false);
  };

  const logout = async () => {
    try {
      if (user?.uid === 'guest') return; // a guest simply stays a guest

      // For authenticated users: set offline, sign out and clear user state
      if (user) {
        try {
          await setUserOnlineStatus(user.uid, false);
        } catch (err) {
          console.warn('Failed to set offline status during logout:', err);
        }
      }

      await signOut(auth);
      setIsNewUser(false);
      // onAuthStateChanged now switches the app to guest mode
    } catch (error) {
      console.error("Error signing out:", error);
      setGuestMode(true);
      setUser(GUEST_USER);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, isNewUser, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, loginAsGuest, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};