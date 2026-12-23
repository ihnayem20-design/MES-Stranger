import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { BeforeYouStartView } from './components/BeforeYouStartView';
import { ChatView } from './components/ChatView';
import { AdminPanelView } from './components/AdminPanelView';
import { AjErProshnoView } from './components/AjErProshnoView';
import {
  AuthGateModal,
  SettingsModal,
  WhatsNewModal,
  type SettingsTab,
} from './components/Modals';
import { unblockUser } from './services/chatService';
import {
  ACCENT_THEMES,
  type AccentTheme,
  type AppView,
  type MatchingPreferences,
  type NotificationPreferences,
  type SoundPreferences,
} from './types/veylora';
import { DEFAULT_SOUND_PREFS, parseSoundPreferences, soundEngine } from './utils/sound';

const STORAGE_THEME = 'vk_theme';
const STORAGE_ACCENT = 'vk_accent';
const STORAGE_SOUND = 'vk_sound_prefs';
const STORAGE_NOTIF = 'vk_notif_prefs';
const STORAGE_MATCH = 'vk_match_prefs';

function loadInitialAccent(): AccentTheme {
  try {
    const saved = window.localStorage.getItem(STORAGE_ACCENT);
    if (saved === 'yellow' || saved === 'green' || saved === 'red' || saved === 'blue') {
      return saved;
    }
  } catch {
    // Ignore storage access errors.
  }
  return 'blue';
}

function loadInitialTheme(): boolean {
  try {
    const saved = window.localStorage.getItem(STORAGE_THEME);
    if (saved === 'light') return false;
  } catch {
    // Ignore storage access errors.
  }
  return true; // Default to Veylora Kotha dark midnight + light blue theme.
}

function loadInitialMatchPrefs(): MatchingPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_MATCH);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MatchingPreferences>;
      return {
        community: parsed.community === 'bangladesh' ? 'bangladesh' : 'worldwide',
        language: typeof parsed.language === 'string' && parsed.language ? parsed.language : 'Any Language',
        interests: Array.isArray(parsed.interests) ? parsed.interests.slice(0, 5) : [],
      };
    }
  } catch {
    // Ignore corrupt JSON.
  }
  return { community: 'worldwide', language: 'Any Language', interests: [] };
}

function loadInitialNotifPrefs(): NotificationPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_NOTIF);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
      return {
        browserNotifications: Boolean(parsed.browserNotifications),
        inAppAlerts: typeof parsed.inAppAlerts === 'boolean' ? parsed.inAppAlerts : true,
      };
    }
  } catch {
    // Ignore.
  }
  return { browserNotifications: false, inAppAlerts: true };
}

function VeyloraAppShell() {
  const {
    user,
    activeUid,
    profile,
    alias,
    signingIn,
    authError,
    blockedUsers,
    liveCounts,
    signInWithGoogle,
    signOutUser,
    removeLocalBlockedUser,
    updateProfilePreferences,
    clearAuthError,
  } = useAuth();

  const [isDark, setIsDark] = useState<boolean>(() => loadInitialTheme());
  const [accent, setAccent] = useState<AccentTheme>(() => loadInitialAccent());
  const [waveBurst, setWaveBurst] = useState<{
    id: number;
    x: number;
    y: number;
    color: string;
  } | null>(null);
  const themeAnimTimerRef = useRef<number | null>(null);

  const [soundPrefs, setSoundPrefs] = useState<SoundPreferences>(() => {
    try {
      return parseSoundPreferences(window.localStorage.getItem(STORAGE_SOUND));
    } catch {
      return DEFAULT_SOUND_PREFS;
    }
  });
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    loadInitialNotifPrefs(),
  );
  const [prefs, setPrefs] = useState<MatchingPreferences>(() => loadInitialMatchPrefs());

  const [localPiiGuard, setLocalPiiGuard] = useState(true);
  const [localShowTyping, setLocalShowTyping] = useState(true);
  const [localShareInterests, setLocalShareInterests] = useState(true);

  const [view, setView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') return 'admin';
    if (params.get('questions') === '1' || window.location.hash === '#questions') return 'questions';
    if (params.get('autostart') === '1' || params.get('room')) return 'chat';
    if (params.get('verify') === '1') return 'verify';
    return 'home';
  });
  const [inviteRoomId, setInviteRoomId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room');
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('sound');

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
    } catch {
      // Ignore.
    }
  }, [isDark]);

  // Sync active accent theme on <html data-accent="...">
  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accent);
    try {
      window.localStorage.setItem(STORAGE_ACCENT, accent);
    } catch {
      // Ignore.
    }
  }, [accent]);

  useEffect(() => {
    return () => {
      if (themeAnimTimerRef.current) window.clearTimeout(themeAnimTimerRef.current);
    };
  }, []);

  const handleSelectAccent = (next: AccentTheme, origin: { x: number; y: number }) => {
    if (next === accent) return;
    const root = document.documentElement;
    root.classList.add('vk-theme-animating');
    if (themeAnimTimerRef.current) window.clearTimeout(themeAnimTimerRef.current);
    themeAnimTimerRef.current = window.setTimeout(() => {
      root.classList.remove('vk-theme-animating');
    }, 680);

    const swatchColor = ACCENT_THEMES.find((t) => t.id === next)?.swatch || '#83D8FF';
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      const id = Date.now();
      setWaveBurst({ id, x: origin.x, y: origin.y, color: swatchColor });
      window.setTimeout(() => {
        setWaveBurst((prev) => (prev && prev.id === id ? null : prev));
      }, 650);
    }

    setAccent(next);
  };

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      soundEngine.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  const handleChangeSound = (next: SoundPreferences) => {
    setSoundPrefs(next);
    try {
      window.localStorage.setItem(STORAGE_SOUND, JSON.stringify(next));
    } catch {
      // Ignore.
    }
  };

  const handleToggleSound = () => {
    soundEngine.unlock();
    const next = { ...soundPrefs, enabled: !soundPrefs.enabled };
    handleChangeSound(next);
    if (next.enabled) soundEngine.play('notification', next);
  };

  const handleChangeNotifications = (next: NotificationPreferences) => {
    setNotificationPrefs(next);
    try {
      window.localStorage.setItem(STORAGE_NOTIF, JSON.stringify(next));
    } catch {
      // Ignore.
    }
  };

  const handleChangePrefs = (next: MatchingPreferences) => {
    setPrefs(next);
    try {
      window.localStorage.setItem(STORAGE_MATCH, JSON.stringify(next));
    } catch {
      // Ignore.
    }
    if (user) {
      void updateProfilePreferences({
        preferredCommunity: next.community,
        preferredLanguage: next.language,
        interests: next.interests,
      });
    }
  };

  const handleStartTalking = () => {
    soundEngine.unlock();
    soundEngine.play('notification', soundPrefs);
    setView('verify');
  };

  const handleProceedFromVerify = () => {
    soundEngine.unlock();
    soundEngine.play('matched', soundPrefs);
    setView('chat');
  };

  const handleSignIn = async (ageConfirmed: boolean) => {
    const ok = await signInWithGoogle(prefs, ageConfirmed);
    if (ok) {
      setAuthModalOpen(false);
      soundEngine.play('matched', soundPrefs);
      setView('chat');
    }
  };

  const handleTogglePrivacyField = (
    field: 'piiGuard' | 'showTyping' | 'shareInterests',
    value: boolean,
  ) => {
    if (field === 'piiGuard') setLocalPiiGuard(value);
    if (field === 'showTyping') setLocalShowTyping(value);
    if (field === 'shareInterests') setLocalShareInterests(value);
    if (user) {
      void updateProfilePreferences({ [field]: value });
    }
  };

  const handleOpenSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const handleUnblock = async (blockedUid: string) => {
    removeLocalBlockedUser(blockedUid);
    if (user) {
      await unblockUser(user.uid, blockedUid);
    }
  };

  const effectivePiiGuard = profile ? profile.piiGuard : localPiiGuard;
  const effectiveShowTyping = profile ? profile.showTyping : localShowTyping;
  const effectiveShareInterests = profile ? profile.shareInterests : localShareInterests;

  return (
    <>
      <AnimatePresence mode="wait">
        {view === 'home' ? (
          <motion.div
            key="home-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            <HomeView
              isDark={isDark}
              accent={accent}
              onSelectAccent={handleSelectAccent}
              onToggleTheme={() => setIsDark((prev) => !prev)}
              soundEnabled={soundPrefs.enabled}
              onToggleSound={handleToggleSound}
              isSignedIn={Boolean(user)}
              activeUid={activeUid}
              alias={alias}
              liveCounts={liveCounts}
              prefs={prefs}
              onChangePrefs={handleChangePrefs}
              onStartTalking={handleStartTalking}
              onOpenWhatsNew={() => setWhatsNewOpen(true)}
              onOpenSettings={handleOpenSettings}
              onOpenAdmin={() => setView('admin')}
              onOpenQuestions={() => setView('questions')}
            />
          </motion.div>
        ) : view === 'questions' ? (
          <motion.div
            key="questions-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <AjErProshnoView onBackHome={() => setView('home')} />
          </motion.div>
        ) : view === 'admin' ? (
          <motion.div
            key="admin-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <AdminPanelView onBackHome={() => setView('home')} />
          </motion.div>
        ) : view === 'verify' ? (
          <motion.div
            key="verify-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <BeforeYouStartView
              prefs={prefs}
              onChangePrefs={handleChangePrefs}
              onBack={() => setView('home')}
              onProceedToChat={handleProceedFromVerify}
              onOpenPrivacy={() => handleOpenSettings('privacy')}
            />
          </motion.div>
        ) : (
          <motion.div
            key="chat-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            <ChatView
              isDark={isDark}
              onToggleTheme={() => setIsDark((prev) => !prev)}
              soundPrefs={soundPrefs}
              onToggleSound={handleToggleSound}
              notificationPrefs={notificationPrefs}
              prefs={prefs}
              initialInviteRoomId={inviteRoomId}
              onConsumeInviteRoomId={() => {
                setInviteRoomId(null);
                window.history.replaceState({}, '', window.location.pathname);
              }}
              onBackHome={() => setView('home')}
              onOpenSettings={handleOpenSettings}
              piiGuard={effectivePiiGuard}
              showTypingSetting={effectiveShowTyping}
              shareInterestsSetting={effectiveShareInterests}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Expanding Radial Wave Overlay on Color Theme Change */}
      <AnimatePresence>
        {waveBurst && (
          <motion.div
            key={waveBurst.id}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
          >
            <motion.span
              initial={{ scale: 0, opacity: 0.34 }}
              animate={{ scale: 18, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
              className="absolute block h-40 w-40 rounded-full"
              style={{
                left: waveBurst.x - 80,
                top: waveBurst.y - 80,
                background: `radial-gradient(circle, ${waveBurst.color} 0%, transparent 72%)`,
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AuthGateModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        signingIn={signingIn}
        authError={authError}
        onSignIn={handleSignIn}
      />

      <WhatsNewModal open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => setSettingsOpen(false)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        soundPrefs={soundPrefs}
        onChangeSound={handleChangeSound}
        notificationPrefs={notificationPrefs}
        onChangeNotifications={handleChangeNotifications}
        piiGuard={effectivePiiGuard}
        showTyping={effectiveShowTyping}
        shareInterests={effectiveShareInterests}
        onTogglePrivacyField={handleTogglePrivacyField}
        blockedUsers={blockedUsers}
        onUnblock={handleUnblock}
        isSignedIn={Boolean(user)}
        userEmail={user?.email}
        onSignOut={signOutUser}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <VeyloraAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
