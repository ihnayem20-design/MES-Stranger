import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Check,
  Flag,
  Lock,
  LogOut,
  Moon,
  Shield,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ANNOUNCEMENTS,
  MAX_REPORT_DETAILS,
  type BlockedUser,
  type NotificationPreferences,
  type ReportCategory,
  type SoundPreferences,
} from '../types/veylora';
import { BrandLogo } from './BrandLogo';
import { soundEngine } from '../utils/sound';

function ModalBackdrop({
  open,
  onClose,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  labelledBy: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-text)] shadow-2xl"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AuthGateModal({
  open,
  onClose,
  signingIn,
  authError,
  onSignIn,
}: {
  open: boolean;
  onClose: () => void;
  signingIn: boolean;
  authError: string | null;
  onSignIn: (ageConfirmed: boolean) => Promise<void>;
}) {
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  return (
    <ModalBackdrop open={open} onClose={onClose} labelledBy="vk-auth-title">
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <BrandLogo variant="lockup" size="sm" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--vk-muted)] hover:bg-[var(--vk-accent-soft)] hover:text-[var(--vk-text)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="vk-auth-title" className="mt-5 font-display text-2xl font-semibold tracking-tight">
          Join safely before chatting
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--vk-muted)]">
          Sign in with Google to protect conversations from spam. Your email and real name stay
          private and are never shown to strangers—only an anonymous alias appears in chat.
        </p>

        <label className="mt-5 flex items-start gap-3 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-3.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={ageConfirmed}
            onChange={(e) => setAgeConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[var(--vk-border)] accent-[var(--vk-primary)]"
          />
          <span className="text-xs leading-relaxed text-[var(--vk-text)]">
            I confirm I am at least <strong>18 years old</strong> and agree to keep conversations
            respectful, free of harassment, and free of personal contact details.
          </span>
        </label>

        {authError && (
          <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            {authError}
          </p>
        )}

        <button
          type="button"
          disabled={!ageConfirmed || signingIn}
          onClick={() => void onSignIn(ageConfirmed)}
          className="mt-5 w-full flex items-center justify-center gap-2.5 rounded-xl bg-[var(--vk-primary)] px-5 py-3 text-sm font-semibold text-[var(--vk-on-primary)] transition-all hover:bg-[var(--vk-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99] vk-glow-button"
        >
          <Lock className="h-4 w-4" />
          {signingIn ? 'Connecting with Google...' : 'Continue with Google'}
        </button>

        <p className="mt-4 text-center text-xs text-[var(--vk-muted)]">
          No bots pretending to be people. Every match uses Cloud Firestore in real time.
        </p>
      </div>
    </ModalBackdrop>
  );
}

export function WhatsNewModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ModalBackdrop open={open} onClose={onClose} labelledBy="vk-whatsnew-title">
      <div className="p-6 sm:p-7">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--vk-border)]">
          <h2 id="vk-whatsnew-title" className="font-display text-xl font-semibold tracking-tight">
            What&apos;s New
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close announcements"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--vk-muted)] hover:bg-[var(--vk-accent-soft)] hover:text-[var(--vk-text)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-[var(--vk-border)]">
          {ANNOUNCEMENTS.map((item) => (
            <article key={item.id} className="py-4 first:pt-1 last:pb-1">
              <div className="flex items-center gap-2 text-xs text-[var(--vk-muted)]">
                <span className="font-medium text-[var(--vk-primary)]">{item.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{item.date}</span>
              </div>
              <h3 className="mt-1.5 font-display text-base font-semibold">{item.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--vk-muted)]">{item.summary}</p>
            </article>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] py-2.5 text-sm font-medium hover:bg-[var(--vk-card-hover)] transition-colors"
        >
          Got it
        </button>
      </div>
    </ModalBackdrop>
  );
}

const REPORT_CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'harassment', label: 'Harassment or disrespect' },
  { id: 'spam', label: 'Spam or advertising' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'personal_info', label: 'Sharing personal contact info' },
  { id: 'other', label: 'Other safety concern' },
];

export function ReportModal({
  open,
  onClose,
  partnerAlias,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  partnerAlias: string;
  onSubmit: (category: ReportCategory, details: string, endConversation: boolean) => Promise<void>;
}) {
  const [category, setCategory] = useState<ReportCategory>('harassment');
  const [details, setDetails] = useState('');
  const [endConversation, setEndConversation] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onSubmit(category, details, endConversation);
      setDetails('');
      setCategory('harassment');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalBackdrop open={open} onClose={onClose} labelledBy="vk-report-title">
      <div className="p-6 sm:p-7">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--vk-border)]">
          <div className="flex items-center gap-2.5">
            <Flag className="h-4 w-4 text-red-400" />
            <h2 id="vk-report-title" className="font-display text-lg font-semibold">
              Report {partnerAlias}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--vk-muted)] hover:bg-[var(--vk-accent-soft)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <fieldset className="mt-4 space-y-2">
          <legend className="text-xs font-medium text-[var(--vk-muted)] mb-2">
            Reason for report
          </legend>
          {REPORT_CATEGORIES.map((opt) => (
            <label
              key={opt.id}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                category === opt.id
                  ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-text)]'
                  : 'border-[var(--vk-border)] hover:bg-[var(--vk-card-hover)] text-[var(--vk-muted)]'
              }`}
            >
              <input
                type="radio"
                name="reportCategory"
                value={opt.id}
                checked={category === opt.id}
                onChange={() => setCategory(opt.id)}
                className="accent-[var(--vk-primary)]"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </fieldset>

        <div className="mt-4">
          <label htmlFor="report-details" className="block text-xs font-medium text-[var(--vk-muted)]">
            Optional context ({details.length}/{MAX_REPORT_DETAILS})
          </label>
          <textarea
            id="report-details"
            rows={3}
            maxLength={MAX_REPORT_DETAILS}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Describe briefly what happened without sharing personal details."
            className="mt-1.5 w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)] focus:outline-none focus:border-[var(--vk-primary)]"
          />
        </div>

        <label className="mt-4 flex items-center gap-2.5 text-xs text-[var(--vk-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={endConversation}
            onChange={(e) => setEndConversation(e.target.checked)}
            className="h-4 w-4 accent-[var(--vk-primary)]"
          />
          <span>End this conversation right after submitting the report</span>
        </label>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--vk-border)] px-4 py-2 text-sm font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="rounded-xl bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-400 disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}

export type SettingsTab = 'sound' | 'notifications' | 'privacy';

export function SettingsModal({
  open,
  initialTab,
  onClose,
  isDark,
  onToggleTheme,
  soundPrefs,
  onChangeSound,
  notificationPrefs,
  onChangeNotifications,
  piiGuard,
  showTyping,
  shareInterests,
  onTogglePrivacyField,
  blockedUsers,
  onUnblock,
  isSignedIn,
  userEmail,
  onSignOut,
}: {
  open: boolean;
  initialTab: SettingsTab;
  onClose: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  soundPrefs: SoundPreferences;
  onChangeSound: (next: SoundPreferences) => void;
  notificationPrefs: NotificationPreferences;
  onChangeNotifications: (next: NotificationPreferences) => void;
  piiGuard: boolean;
  showTyping: boolean;
  shareInterests: boolean;
  onTogglePrivacyField: (field: 'piiGuard' | 'showTyping' | 'shareInterests', value: boolean) => void;
  blockedUsers: BlockedUser[];
  onUnblock: (blockedUid: string) => Promise<void>;
  isSignedIn: boolean;
  userEmail?: string | null;
  onSignOut: () => Promise<void>;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const activeTab = tab;

  const handleBrowserNotifToggle = async () => {
    const nextEnabled = !notificationPrefs.browserNotifications;
    if (nextEnabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          setNotifFeedback('Browser notifications were declined. In-app alerts remain active.');
          return;
        }
      } catch {
        setNotifFeedback('Browser notifications are unavailable in this context.');
        return;
      }
    }
    setNotifFeedback(null);
    onChangeNotifications({ ...notificationPrefs, browserNotifications: nextEnabled });
  };

  return (
    <ModalBackdrop open={open} onClose={onClose} labelledBy="vk-settings-title">
      <div className="p-6 sm:p-7">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--vk-border)]">
          <h2 id="vk-settings-title" className="font-display text-lg font-semibold">
            Preferences &amp; Safety
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--vk-muted)] hover:bg-[var(--vk-accent-soft)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[var(--vk-bg-elevated)] p-1">
          {(
            [
              { id: 'sound', label: 'Sound' },
              { id: 'notifications', label: 'Alerts' },
              { id: 'privacy', label: 'Privacy' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-[var(--vk-card)] text-[var(--vk-text)] shadow-sm'
                  : 'text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-4">
          {activeTab === 'sound' && (
            <>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-4">
                <div className="flex items-center gap-3">
                  {soundPrefs.enabled ? (
                    <Volume2 className="h-5 w-5 text-[var(--vk-primary)]" />
                  ) : (
                    <VolumeX className="h-5 w-5 text-[var(--vk-muted)]" />
                  )}
                  <div>
                    <div className="text-sm font-medium">Conversation Sounds</div>
                    <div className="text-xs text-[var(--vk-muted)]">
                      Soft acoustic cues for messages and matches
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundPrefs.enabled}
                  onClick={() =>
                    onChangeSound({ ...soundPrefs, enabled: !soundPrefs.enabled })
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    soundPrefs.enabled ? 'bg-[var(--vk-primary)]' : 'bg-[var(--vk-border)]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#06101C] transition-transform ${
                      soundPrefs.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-4">
                <div className="flex items-center justify-between text-xs mb-2.5">
                  <label htmlFor="vk-volume-slider" className="font-medium text-[var(--vk-text)]">
                    Volume Level
                  </label>
                  <span className="font-mono-num text-[var(--vk-muted)]">
                    {Math.round(soundPrefs.volume * 100)}%
                  </span>
                </div>
                <input
                  id="vk-volume-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(soundPrefs.volume * 100)}
                  onChange={(e) =>
                    onChangeSound({
                      ...soundPrefs,
                      volume: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full accent-[var(--vk-primary)]"
                />
                <button
                  type="button"
                  disabled={!soundPrefs.enabled}
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.play('matched', soundPrefs);
                  }}
                  className="mt-3 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-card)] px-3 py-1.5 text-xs font-medium text-[var(--vk-primary)] hover:bg-[var(--vk-card-hover)] disabled:opacity-40 transition-colors"
                >
                  Preview Sound
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full flex items-center justify-between rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-4 text-left hover:bg-[var(--vk-card-hover)] transition-colors"
              >
                <div className="flex items-center gap-3">
                  {isDark ? (
                    <Moon className="h-4 w-4 text-[var(--vk-primary)]" />
                  ) : (
                    <Sun className="h-4 w-4 text-[var(--vk-primary)]" />
                  )}
                  <div>
                    <div className="text-sm font-medium">Appearance</div>
                    <div className="text-xs text-[var(--vk-muted)]">
                      Currently {isDark ? 'Dark midnight theme' : 'Light sky theme'}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-medium text-[var(--vk-primary)]">Switch</span>
              </button>
            </>
          )}

          {activeTab === 'notifications' && (
            <>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-4">
                <div className="flex items-center gap-3">
                  <Bell className="h-4 w-4 text-[var(--vk-primary)]" />
                  <div>
                    <div className="text-sm font-medium">In-App Status Alerts</div>
                    <div className="text-xs text-[var(--vk-muted)]">
                      Show animated notices when matched or when a partner leaves
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationPrefs.inAppAlerts}
                  onClick={() =>
                    onChangeNotifications({
                      ...notificationPrefs,
                      inAppAlerts: !notificationPrefs.inAppAlerts,
                    })
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    notificationPrefs.inAppAlerts ? 'bg-[var(--vk-primary)]' : 'bg-[var(--vk-border)]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#06101C] transition-transform ${
                      notificationPrefs.inAppAlerts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-4">
                <div>
                  <div className="text-sm font-medium">Browser Notifications</div>
                  <div className="text-xs text-[var(--vk-muted)]">
                    Alert when a new message arrives while this tab is hidden
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationPrefs.browserNotifications}
                  onClick={() => void handleBrowserNotifToggle()}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    notificationPrefs.browserNotifications
                      ? 'bg-[var(--vk-primary)]'
                      : 'bg-[var(--vk-border)]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#06101C] transition-transform ${
                      notificationPrefs.browserNotifications ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              {notifFeedback && (
                <p className="text-xs text-[var(--vk-muted)] px-1">{notifFeedback}</p>
              )}
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <div className="space-y-2.5">
                {[
                  {
                    key: 'piiGuard' as const,
                    title: 'Personal Contact-Info Guard',
                    desc: 'Warn before sending emails, phone numbers, links, or handles',
                    val: piiGuard,
                  },
                  {
                    key: 'showTyping' as const,
                    title: 'Typing Indicator',
                    desc: 'Let your conversation partner see when you are typing',
                    val: showTyping,
                  },
                  {
                    key: 'shareInterests' as const,
                    title: 'Share Selected Interests',
                    desc: 'Display overlapping topics when matched with someone new',
                    val: shareInterests,
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-4 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-3.5"
                  >
                    <div>
                      <div className="text-sm font-medium">{row.title}</div>
                      <div className="text-xs text-[var(--vk-muted)]">{row.desc}</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={row.val}
                      onClick={() => onTogglePrivacyField(row.key, !row.val)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                        row.val ? 'bg-[var(--vk-primary)]' : 'bg-[var(--vk-border)]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#06101C] transition-transform ${
                          row.val ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--vk-muted)]">
                  <Shield className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
                  <span>Blocked Participants ({blockedUsers.length})</span>
                </div>
                {blockedUsers.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--vk-muted)]">
                    No blocked participants. Anyone you block will never be matched with you again.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {blockedUsers.map((entry) => (
                      <li
                        key={entry.blockedUserId}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="truncate text-[var(--vk-text)]">{entry.alias}</span>
                        <button
                          type="button"
                          onClick={() => void onUnblock(entry.blockedUserId)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--vk-muted)] hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                          Unblock
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {isSignedIn && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--vk-border)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--vk-success)]">
                      <Check className="h-3.5 w-3.5" />
                      <span>Verified account (private)</span>
                    </div>
                    {userEmail && (
                      <p className="truncate text-xs text-[var(--vk-muted)]">{userEmail}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void onSignOut();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vk-border)] px-3 py-1.5 text-xs font-medium text-[var(--vk-muted)] hover:text-red-400 transition-colors whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </ModalBackdrop>
  );
}
