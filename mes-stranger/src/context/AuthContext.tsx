import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  BlockedUser,
  CommunityId,
  MatchingPreferences,
  UserProfile,
} from '../types/veylora';
import { generateAnonymousAlias, generateGuestUid } from '../utils/matching';

export interface LiveCounts {
  onlineTotal: number | null;
  worldwideOnline: number | null;
  bangladeshOnline: number | null;
  waitingCount: number | null;
  activeChatCount: number | null;
}

interface AuthContextValue {
  user: User | null;
  activeUid: string;
  profile: UserProfile | null;
  alias: string;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  blockedUsers: BlockedUser[];
  blockedIds: Set<string>;
  liveCounts: LiveCounts;
  signInWithGoogle: (prefs: MatchingPreferences, ageVerified: boolean) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  addLocalBlockedUser: (blockedUserId: string, blockedAlias: string, reason?: string) => void;
  removeLocalBlockedUser: (blockedUserId: string) => void;
  updateProfilePreferences: (updates: Partial<{
    preferredCommunity: CommunityId;
    preferredLanguage: string;
    interests: string[];
    shareInterests: boolean;
    showTyping: boolean;
    piiGuard: boolean;
    ageVerified: boolean;
  }>) => Promise<void>;
  updatePresenceStatus: (status: 'online' | 'waiting' | 'in_chat', community: CommunityId) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PRESENCE_STALE_MS = 120_000;
const HEARTBEAT_INTERVAL_MS = 45_000;
const STORAGE_GUEST_UID = 'vk_guest_uid';
const STORAGE_GUEST_BLOCKED = 'vk_guest_blocked';

function loadOrCreateGuestUid(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_GUEST_UID);
    if (existing && /^g_[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const fresh = generateGuestUid();
    window.localStorage.setItem(STORAGE_GUEST_UID, fresh);
    return fresh;
  } catch {
    return generateGuestUid();
  }
}

function loadGuestBlocked(): BlockedUser[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_GUEST_BLOCKED);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{
      blockedUserId: string;
      alias: string;
      reason?: string;
      createdAtMs?: number;
    }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.blockedUserId === 'string')
      .map((item) => ({
        blockedUserId: item.blockedUserId,
        alias: typeof item.alias === 'string' ? item.alias : 'Participant',
        reason: item.reason,
        createdAt: Timestamp.fromMillis(item.createdAtMs || Date.now()),
      }));
  } catch {
    return [];
  }
}

function saveGuestBlocked(list: BlockedUser[]): void {
  try {
    const serializable = list.map((item) => ({
      blockedUserId: item.blockedUserId,
      alias: item.alias,
      reason: item.reason,
      createdAtMs: item.createdAt ? item.createdAt.toMillis() : Date.now(),
    }));
    window.localStorage.setItem(STORAGE_GUEST_BLOCKED, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [guestUid] = useState<string>(() => loadOrCreateGuestUid());
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>(() => loadGuestBlocked());
  const [liveCounts, setLiveCounts] = useState<LiveCounts>({
    onlineTotal: null,
    worldwideOnline: null,
    bangladeshOnline: null,
    waitingCount: null,
    activeChatCount: null,
  });

  const presenceStateRef = useRef<{ status: 'online' | 'waiting' | 'in_chat'; community: CommunityId }>({
    status: 'online',
    community: 'worldwide',
  });

  // Always active: signed-in Google UID if present, otherwise instant persistent guest UID.
  const activeUid = user?.uid ?? guestUid;
  const alias = generateAnonymousAlias(activeUid);
  const blockedIds = new Set(blockedUsers.map((item) => item.blockedUserId));

  const ensureUserProfile = useCallback(
    async (
      firebaseUser: User,
      prefs?: MatchingPreferences,
      ageVerifiedFlag?: boolean,
    ): Promise<UserProfile> => {
      const userRef = doc(db, 'users', firebaseUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const existing = snap.data() as UserProfile;
          if (ageVerifiedFlag && !existing.ageVerified) {
            await updateDoc(userRef, {
              ageVerified: true,
              updatedAt: serverTimestamp(),
            });
            return { ...existing, ageVerified: true };
          }
          return existing;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
      }

      const initialCommunity: CommunityId = prefs?.community ?? 'worldwide';
      const initialLanguage = prefs?.language ?? 'Any Language';
      const initialInterests = (prefs?.interests ?? []).slice(0, 5);
      const displayName = (firebaseUser.displayName || 'MES Member').trim().slice(0, 80);

      const newDoc: Record<string, unknown> = {
        uid: firebaseUser.uid,
        displayName,
        ageVerified: Boolean(ageVerifiedFlag),
        preferredCommunity: initialCommunity,
        preferredLanguage: initialLanguage,
        interests: initialInterests,
        shareInterests: true,
        showTyping: true,
        piiGuard: true,
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (firebaseUser.email) {
        newDoc.email = firebaseUser.email.slice(0, 120);
      }
      if (firebaseUser.photoURL) {
        newDoc.photoURL = firebaseUser.photoURL.slice(0, 500);
      }

      try {
        await setDoc(userRef, newDoc);
        const created = await getDoc(userRef);
        return created.data() as UserProfile;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${firebaseUser.uid}`);
      }
    },
    [],
  );

  const updatePresenceStatus = useCallback(
    async (status: 'online' | 'waiting' | 'in_chat', community: CommunityId): Promise<void> => {
      const uid = auth.currentUser?.uid ?? guestUid;
      if (!uid) return;
      presenceStateRef.current = { status, community };
      const presenceRef = doc(db, 'presence', uid);
      try {
        await setDoc(presenceRef, {
          uid,
          community,
          status,
          lastSeen: serverTimestamp(),
        });
      } catch (error) {
        console.warn('Presence update skipped:', error);
      }
    },
    [guestUid],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setBlockedUsers(loadGuestBlocked());
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const loaded = snap.data() as UserProfile;
          setProfile(loaded);
          presenceStateRef.current = {
            status: 'online',
            community: loaded.preferredCommunity || 'worldwide',
          };
        }
      } catch (error) {
        console.warn('Profile read deferred:', error);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Immediate live presence heartbeat & counter for BOTH guests and signed-in users.
  useEffect(() => {
    if (!authReady || !activeUid) return;

    void updatePresenceStatus(
      presenceStateRef.current.status,
      presenceStateRef.current.community,
    );

    const intervalId = window.setInterval(() => {
      void updatePresenceStatus(
        presenceStateRef.current.status,
        presenceStateRef.current.community,
      );
    }, HEARTBEAT_INTERVAL_MS);

    const handleBeforeUnload = () => {
      void deleteDoc(doc(db, 'presence', activeUid)).catch(() => {});
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    const presenceQuery = query(
      collection(db, 'presence'),
      where('status', 'in', ['online', 'waiting', 'in_chat']),
      limit(200),
    );

    const unsubscribePresence = onSnapshot(
      presenceQuery,
      (snapshot) => {
        const nowMs = Date.now();
        let total = 0;
        let worldwide = 0;
        let bangladesh = 0;
        let waiting = 0;
        let inChat = 0;

        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as {
            community?: CommunityId;
            status?: 'online' | 'waiting' | 'in_chat';
            lastSeen?: Timestamp | null;
          };
          const lastSeenMs = data.lastSeen ? data.lastSeen.toMillis() : nowMs;
          if (docSnap.id !== activeUid && nowMs - lastSeenMs > PRESENCE_STALE_MS) return;

          total += 1;
          if (data.community === 'bangladesh') bangladesh += 1;
          else worldwide += 1;

          if (data.status === 'waiting') waiting += 1;
          if (data.status === 'in_chat') inChat += 1;
        });

        setLiveCounts({
          onlineTotal: total,
          worldwideOnline: worldwide,
          bangladeshOnline: bangladesh,
          waitingCount: waiting,
          activeChatCount: Math.floor(inChat / 2),
        });
      },
      (error) => {
        console.warn('Presence listener error:', error);
      },
    );

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      unsubscribePresence();
    };
  }, [authReady, activeUid, updatePresenceStatus]);

  // Sync Firestore blocked list only when signed in with Google; guests use localStorage.
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) return;

    const blockedQuery = query(
      collection(db, 'users', uid, 'blocked'),
      limit(100),
    );

    const unsubscribeBlocked = onSnapshot(
      blockedQuery,
      (snapshot) => {
        const list: BlockedUser[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as BlockedUser);
        });
        setBlockedUsers(list);
      },
      (error) => {
        console.warn('Blocked list listener error:', error);
      },
    );

    return unsubscribeBlocked;
  }, [authReady, user?.uid]);

  const addLocalBlockedUser = useCallback(
    (blockedUserId: string, blockedAlias: string, reason: string = 'Blocked during conversation') => {
      setBlockedUsers((prev) => {
        if (prev.some((b) => b.blockedUserId === blockedUserId)) return prev;
        const next: BlockedUser[] = [
          ...prev,
          {
            blockedUserId,
            alias: blockedAlias.slice(0, 40),
            reason: reason.slice(0, 200),
            createdAt: Timestamp.now(),
          },
        ];
        if (!auth.currentUser) saveGuestBlocked(next);
        return next;
      });
    },
    [],
  );

  const removeLocalBlockedUser = useCallback((blockedUserId: string) => {
    setBlockedUsers((prev) => {
      const next = prev.filter((b) => b.blockedUserId !== blockedUserId);
      if (!auth.currentUser) saveGuestBlocked(next);
      return next;
    });
  }, []);

  const signInWithGoogle = useCallback(
    async (prefs: MatchingPreferences, ageVerified: boolean): Promise<boolean> => {
      setAuthError(null);
      setSigningIn(true);
      try {
        await deleteDoc(doc(db, 'matchQueue', guestUid)).catch(() => {});
        await deleteDoc(doc(db, 'presence', guestUid)).catch(() => {});
        const result = await signInWithPopup(auth, googleProvider);
        const createdProfile = await ensureUserProfile(result.user, prefs, ageVerified);
        setProfile(createdProfile);
        await updatePresenceStatus('online', prefs.community);
        return true;
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('popup-closed-by-user')) {
          setAuthError('Sign-in was canceled before finishing.');
        } else if (msg.includes('popup-blocked')) {
          setAuthError('Your browser blocked the sign-in popup. Please allow popups and try again.');
        } else {
          setAuthError('Could not complete Google sign-in. Please try again.');
        }
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [ensureUserProfile, guestUid, updatePresenceStatus],
  );

  const signOutUser = useCallback(async (): Promise<void> => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      await deleteDoc(doc(db, 'matchQueue', uid)).catch(() => {});
      await deleteDoc(doc(db, 'presence', uid)).catch(() => {});
    }
    await firebaseSignOut(auth);
    setProfile(null);
    setBlockedUsers(loadGuestBlocked());
  }, []);

  const updateProfilePreferences = useCallback(
    async (
      updates: Partial<{
        preferredCommunity: CommunityId;
        preferredLanguage: string;
        interests: string[];
        shareInterests: boolean;
        showTyping: boolean;
        piiGuard: boolean;
        ageVerified: boolean;
      }>,
    ): Promise<void> => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;

      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (updates.preferredCommunity !== undefined) {
        payload.preferredCommunity = updates.preferredCommunity;
      }
      if (updates.preferredLanguage !== undefined) {
        payload.preferredLanguage = updates.preferredLanguage.slice(0, 40);
      }
      if (updates.interests !== undefined) {
        payload.interests = updates.interests.slice(0, 5);
      }
      if (updates.shareInterests !== undefined) {
        payload.shareInterests = updates.shareInterests;
      }
      if (updates.showTyping !== undefined) {
        payload.showTyping = updates.showTyping;
      }
      if (updates.piiGuard !== undefined) {
        payload.piiGuard = updates.piiGuard;
      }
      if (updates.ageVerified !== undefined) {
        payload.ageVerified = updates.ageVerified;
      }

      try {
        await updateDoc(doc(db, 'users', uid), payload);
        setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        activeUid,
        profile,
        alias,
        authReady,
        signingIn,
        authError,
        blockedUsers,
        blockedIds,
        liveCounts,
        signInWithGoogle,
        signOutUser,
        addLocalBlockedUser,
        removeLocalBlockedUser,
        updateProfilePreferences,
        updatePresenceStatus,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
