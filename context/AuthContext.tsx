"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type { UserProfile, UserRole } from "@/types/transit";

const DEMO_ROLE_STORAGE_KEY = "codestorm_brt_demo_role";
const DEMO_ROLE_EVENT = "codestorm-demo-role-change";

const VALID_ROLES: readonly UserRole[] = [
  "commuter",
  "driver",
  "conductor",
  "depot_admin",
];

function isValidRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (VALID_ROLES as readonly string[]).includes(value)
  );
}

function subscribeDemoRole(onChange: () => void): () => void {
  window.addEventListener(DEMO_ROLE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(DEMO_ROLE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readDemoRole(): UserRole | null {
  try {
    const saved = window.localStorage.getItem(DEMO_ROLE_STORAGE_KEY);
    return isValidRole(saved) ? saved : null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  role: UserRole;
  effectiveRole: UserRole;
  demoRole: UserRole | null;
  loading: boolean;
  authError: string | null;
  setDemoRole: (role: UserRole | null) => void;
  signInAsGuestJudge: (initialRole?: UserRole) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
    role?: UserRole
  ) => Promise<void>;
  syncUserRole: (newRole: UserRole) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const demoRole = useSyncExternalStore(
    subscribeDemoRole,
    readDemoRole,
    () => null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const signedOutManually = useRef<boolean>(false);
  const autoAuthAttempted = useRef<boolean>(false);

  const setDemoRole = useCallback((nextRole: UserRole | null) => {
    try {
      if (nextRole) {
        window.localStorage.setItem(DEMO_ROLE_STORAGE_KEY, nextRole);
      } else {
        window.localStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
      }
      window.dispatchEvent(new Event(DEMO_ROLE_EVENT));
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = undefined;
      }

      if (!user) {
        setProfile(null);
        // Auto-connect Guest Judge once on initial session so direct deep links
        // (/app, /driver, /conductor, /depot) stream Firestore telemetry seamlessly.
        if (!signedOutManually.current && !autoAuthAttempted.current) {
          autoAuthAttempted.current = true;
          try {
            await signInAnonymously(auth);
            return;
          } catch (err) {
            setAuthError(
              err instanceof Error
                ? err.message
                : "Anonymous guest login unavailable"
            );
          }
        }
        setLoading(false);
        return;
      }

      const userRef = doc(db, "users", user.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const defaultProfile: UserProfile = {
            uid: user.uid,
            email: user.email,
            displayName: user.isAnonymous
              ? "Guest Judge"
              : user.displayName ||
                user.email?.split("@")[0] ||
                "Karachi Commuter",
            role: "commuter",
            isAnonymous: user.isAnonymous,
            breezeCardNumber: "BRZ-KHI-2026",
            breezeBalancePkr: 640,
            weeklyRideCount: 8,
            greenPoints: 145,
            co2SavedKg: 11.2,
            createdAt: new Date().toISOString(),
          };
          await setDoc(userRef, defaultProfile);
        }

        unsubscribeProfile = onSnapshot(
          userRef,
          (docSnap) => {
            if (docSnap.exists()) {
              setProfile(docSnap.data() as UserProfile);
            }
            setLoading(false);
          },
          (err) => {
            setAuthError(err.message);
            setLoading(false);
          }
        );
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : "Failed to sync user profile"
        );
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  const signInAsGuestJudge = useCallback(
    async (initialRole: UserRole = "commuter") => {
      setAuthError(null);
      setLoading(true);
      signedOutManually.current = false;
      try {
        const currentUser =
          auth.currentUser ?? (await signInAnonymously(auth)).user;
        const userRef = doc(db, "users", currentUser.uid);
        const existing = await getDoc(userRef);
        const now = new Date().toISOString();
        if (!existing.exists()) {
          const guestProfile: UserProfile = {
            uid: currentUser.uid,
            email: null,
            displayName: "Guest Judge",
            role: initialRole,
            isAnonymous: true,
            breezeCardNumber: "BRZ-KHI-2026",
            breezeBalancePkr: 640,
            weeklyRideCount: 8,
            greenPoints: 145,
            co2SavedKg: 11.2,
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(userRef, guestProfile);
        } else {
          await setDoc(
            userRef,
            { role: initialRole, updatedAt: now },
            { merge: true }
          );
        }
        setDemoRole(initialRole);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : "Guest Judge sign-in failed"
        );
      } finally {
        setLoading(false);
      }
    },
    [setDemoRole]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      setLoading(true);
      signedOutManually.current = false;
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : "Sign-in failed");
        throw err;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      role: UserRole = "commuter"
    ) => {
      setAuthError(null);
      setLoading(true);
      signedOutManually.current = false;
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );
        const newProfile: UserProfile = {
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: displayName || "Karachi Commuter",
          role,
          isAnonymous: false,
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, "users", cred.user.uid), newProfile);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : "Sign-up failed");
        throw err;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const syncUserRole = useCallback(
    async (newRole: UserRole) => {
      setDemoRole(newRole);
      if (!firebaseUser) return;
      try {
        await setDoc(
          doc(db, "users", firebaseUser.uid),
          { role: newRole, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : "Could not sync role to Firestore"
        );
      }
    },
    [firebaseUser, setDemoRole]
  );

  const signOut = useCallback(async () => {
    setAuthError(null);
    signedOutManually.current = true;
    await firebaseSignOut(auth);
    setDemoRole(null);
  }, [setDemoRole]);

  const role: UserRole = profile?.role ?? "commuter";
  const effectiveRole: UserRole = demoRole ?? role;

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      role,
      effectiveRole,
      demoRole,
      loading,
      authError,
      setDemoRole,
      signInAsGuestJudge,
      signInWithEmail,
      signUpWithEmail,
      syncUserRole,
      signOut,
    }),
    [
      firebaseUser,
      profile,
      role,
      effectiveRole,
      demoRole,
      loading,
      authError,
      setDemoRole,
      signInAsGuestJudge,
      signInWithEmail,
      signUpWithEmail,
      syncUserRole,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
