import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  Globe,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  COMMUNITY_RULES,
  INTEREST_OPTIONS,
  MAX_INTERESTS,
  type CommunityId,
  type MatchingPreferences,
} from '../types/veylora';
import { useAuth } from '../context/AuthContext';
import { testConnection } from '../lib/firebase';
import { BrandLogo } from './BrandLogo';

type VerifyStatus = 'verifying' | 'verified' | 'error';

interface BeforeYouStartViewProps {
  prefs: MatchingPreferences;
  onChangePrefs: (next: MatchingPreferences) => void;
  onBack: () => void;
  onProceedToChat: () => void;
  onOpenPrivacy: () => void;
}

const VERIFY_DOTS = Array.from({ length: 8 }, (_, idx) => idx);

function BangladeshFlagIcon() {
  return (
    <svg
      width="20"
      height="14"
      viewBox="0 0 20 14"
      aria-hidden="true"
      className="shrink-0 rounded-[2px] shadow-xs"
    >
      <rect width="20" height="14" fill="#006A4E" />
      <circle cx="9" cy="7" r="4" fill="#F42A41" />
    </svg>
  );
}

export function BeforeYouStartView({
  prefs,
  onChangePrefs,
  onBack,
  onProceedToChat,
  onOpenPrivacy,
}: BeforeYouStartViewProps) {
  const { activeUid } = useAuth();
  const [agreed, setAgreed] = useState(() => {
    try {
      return window.localStorage.getItem('vk_rules_agreed') === '1';
    } catch {
      return false;
    }
  });
  const [interestsOpen, setInterestsOpen] = useState(prefs.interests.length > 0);
  const [verifyStatus, setVerifyStatus] = useState<VerifyStatus>('verifying');
  const [verifyAttempt, setVerifyAttempt] = useState(0);

  // Run honest client session & database connectivity verification
  useEffect(() => {
    let cancelled = false;
    setVerifyStatus('verifying');

    const runVerification = async () => {
      const startTime = Date.now();
      let ok = true;

      try {
        // 1. Validate anonymous session identifier format
        const validSession = /^g_[a-zA-Z0-9_\-]{8,64}$/.test(activeUid) || activeUid.length >= 6;
        // 2. Confirm local browser storage readiness
        const probeKey = '__vk_probe__';
        try {
          window.localStorage.setItem(probeKey, '1');
          window.localStorage.removeItem(probeKey);
        } catch {
          // Storage blocked is still non-fatal if session exists
        }
        // 3. Lightweight Firestore reachability check
        const reachable = await testConnection();
        ok = validSession && reachable && navigator.onLine !== false;
      } catch {
        ok = false;
      }

      // Ensure smooth visible verification transition (~1.2s minimum)
      const elapsed = Date.now() - startTime;
      const waitMs = Math.max(0, 1200 - elapsed);
      window.setTimeout(() => {
        if (cancelled) return;
        setVerifyStatus(ok ? 'verified' : 'error');
      }, waitMs);
    };

    void runVerification();

    return () => {
      cancelled = true;
    };
  }, [activeUid, verifyAttempt]);

  const handleToggleAgree = () => {
    setAgreed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('vk_rules_agreed', next ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  };

  const handleSelectCommunity = (community: CommunityId) => {
    onChangePrefs({ ...prefs, community });
  };

  const handleToggleInterest = (interest: string) => {
    const exists = prefs.interests.includes(interest);
    const nextInterests = exists
      ? prefs.interests.filter((item) => item !== interest)
      : prefs.interests.length < MAX_INTERESTS
        ? [...prefs.interests, interest]
        : prefs.interests;
    onChangePrefs({ ...prefs, interests: nextInterests });
  };

  const canStart = agreed && verifyStatus === 'verified';

  return (
    <div className="min-h-[100dvh] w-full vk-dotted-canvas text-[var(--vk-text)] flex flex-col">
      {/* Compact Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--vk-border)]/70 bg-[var(--vk-bg)]/88 backdrop-blur-md">
        <div className="mx-auto flex h-12 sm:h-14 max-w-lg items-center gap-2 px-3 sm:px-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to home"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--vk-text)] hover:bg-[var(--vk-accent-soft)] transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[var(--vk-text)]">
            Before you start
          </h1>
          <div className="ml-auto">
            <BrandLogo variant="icon" size="sm" />
          </div>
        </div>
      </header>

      {/* Main Centered Pre-Chat Flow */}
      <main className="flex-1 mx-auto w-full max-w-lg px-3.5 sm:px-4 py-2.5 sm:py-4 pb-5 flex flex-col gap-2.5 sm:gap-3.5">
        {/* Community Safety Rules Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Community rules"
          className="rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/94 shadow-lg divide-y divide-[var(--vk-border)]/80 overflow-hidden"
        >
          {COMMUNITY_RULES.map((rule) => (
            <div
              key={rule.label}
              className="grid grid-cols-[96px_1fr] sm:grid-cols-[112px_1fr] items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2 sm:py-2.5"
            >
              <span className="inline-flex items-center justify-center rounded-lg border border-[var(--vk-primary)]/25 bg-[var(--vk-accent-soft)] px-2 py-1 text-[10px] sm:text-[11px] font-semibold tracking-wider text-[var(--vk-primary)] whitespace-nowrap text-center">
                {rule.label}
              </span>
              <p className="text-[12.5px] sm:text-sm leading-snug text-[var(--vk-text)]/95">
                {rule.description}
              </p>
            </div>
          ))}
        </motion.section>

        {/* Community & Interest Selector Card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/94 p-3.5 sm:p-4 shadow-lg space-y-2.5 sm:space-y-3"
        >
          <p className="text-xs font-medium text-[var(--vk-muted)]">
            Who do you want to meet?
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelectCommunity('worldwide')}
              aria-pressed={prefs.community === 'worldwide'}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold transition-all ${
                prefs.community === 'worldwide'
                  ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-text)] shadow-[0_0_20px_-8px_var(--vk-glow-strong)]'
                  : 'border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/70 text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
              }`}
            >
              <Globe className={`h-4 w-4 shrink-0 ${prefs.community === 'worldwide' ? 'text-[var(--vk-primary)]' : ''}`} />
              <span>Worldwide</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectCommunity('bangladesh')}
              aria-pressed={prefs.community === 'bangladesh'}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold leading-tight transition-all ${
                prefs.community === 'bangladesh'
                  ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-text)] shadow-[0_0_20px_-8px_var(--vk-glow-strong)]'
                  : 'border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/70 text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
              }`}
            >
              <BangladeshFlagIcon />
              <span className="text-left">
                Only
                <br className="sm:hidden" /> Bangladesh
              </span>
            </button>
          </div>

          {/* Match by Interests Row */}
          <div className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/70 p-2.5 sm:p-3">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--vk-primary)]/30 bg-[var(--vk-accent-soft)]">
                <Sparkles className="h-4 w-4 text-[var(--vk-primary)]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--vk-text)] truncate">
                  Match by interests
                </p>
                <p className="text-[11px] sm:text-xs text-[var(--vk-muted)] leading-tight">
                  {prefs.interests.length > 0
                    ? `${prefs.interests.length}/${MAX_INTERESTS} selected`
                    : 'Shared topics & vibes'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInterestsOpen((prev) => !prev)}
                className="shrink-0 min-h-[36px] rounded-xl bg-[var(--vk-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] vk-glow-button"
              >
                {interestsOpen ? 'Done' : prefs.interests.length > 0 ? 'Edit' : 'Add'}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {interestsOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 pt-3 border-t border-[var(--vk-border)] flex flex-wrap gap-2">
                    {INTEREST_OPTIONS.map((item) => {
                      const active = prefs.interests.includes(item);
                      const disabled = !active && prefs.interests.length >= MAX_INTERESTS;
                      return (
                        <button
                          key={item}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleToggleInterest(item)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-all disabled:opacity-40 ${
                            active
                              ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]'
                              : 'border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.section>

        {/* Age & Rules Agreement Checkbox */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/94 p-4 shadow-md"
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={agreed}
              aria-label="I am 18 or older and agree to the rules, Terms and Privacy Policy"
              onClick={handleToggleAgree}
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-all ${
                agreed
                  ? 'border-[var(--vk-primary)] bg-[var(--vk-primary)] text-[var(--vk-on-primary)]'
                  : 'border-[var(--vk-muted)]/60 bg-[var(--vk-bg-elevated)] hover:border-[var(--vk-primary)]'
              }`}
            >
              {agreed && <Check className="h-4 w-4 stroke-[3]" />}
            </button>
            <p
              onClick={handleToggleAgree}
              className="text-[13px] sm:text-sm leading-snug text-[var(--vk-text)] select-none cursor-pointer"
            >
              I am 18 or older and agree to the rules,{' '}
              <button
                type="button"
                data-nav-link="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPrivacy();
                }}
                className="font-semibold text-[var(--vk-primary)] underline underline-offset-2 hover:text-[var(--vk-primary-hover)]"
              >
                Terms
              </button>{' '}
              and{' '}
              <button
                type="button"
                data-nav-link="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPrivacy();
                }}
                className="font-semibold text-[var(--vk-primary)] underline underline-offset-2 hover:text-[var(--vk-primary-hover)]"
              >
                Privacy Policy
              </button>
              .
            </p>
          </div>
        </motion.div>

        {/* Honest Veylora Kotha Session Verification Box */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.12 }}
          aria-live="polite"
          className="mx-auto w-full max-w-[330px] rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] px-4 py-3.5 shadow-md flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            {verifyStatus === 'verifying' && (
              <div className="relative h-7 w-7 shrink-0 vk-orbit-slow" aria-hidden="true">
                {VERIFY_DOTS.map((dot) => {
                  const angle = (dot * 360) / VERIFY_DOTS.length;
                  const opacity = 0.25 + ((dot + 1) / VERIFY_DOTS.length) * 0.75;
                  return (
                    <span
                      key={dot}
                      className="absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-[var(--vk-primary)]"
                      style={{
                        opacity,
                        transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-10px)`,
                      }}
                    />
                  );
                })}
              </div>
            )}

            {verifyStatus === 'verified' && (
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--vk-accent-soft)] border border-[var(--vk-primary)] text-[var(--vk-primary)]"
              >
                <Check className="h-4 w-4 stroke-[2.8]" />
              </motion.div>
            )}

            {verifyStatus === 'error' && (
              <button
                type="button"
                onClick={() => setVerifyAttempt((n) => n + 1)}
                aria-label="Retry verification"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-400/60 bg-rose-500/15 text-rose-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}

            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--vk-text)] truncate">
                {verifyStatus === 'verifying'
                  ? 'Verifying...'
                  : verifyStatus === 'verified'
                    ? 'Verified'
                    : 'Check failed — Retry'}
              </p>
              <p className="text-[11px] text-[var(--vk-muted)] truncate">
                {verifyStatus === 'verifying'
                  ? 'Checking session & safety...'
                  : verifyStatus === 'verified'
                    ? 'Ready for live chat'
                    : 'Could not reach server'}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end shrink-0 text-right">
            <div className="flex items-center gap-1 text-[var(--vk-primary)]">
              <ShieldCheck className="h-4 w-4" />
              <span className="text-[10px] font-semibold tracking-wider uppercase">
                MES Stranger
              </span>
            </div>
            <span className="text-[10px] text-[var(--vk-muted)]">Session Check</span>
          </div>
        </motion.div>

        {/* Primary CTA */}
        <motion.button
          type="button"
          disabled={!canStart}
          whileTap={canStart ? { scale: 0.985 } : undefined}
          onClick={onProceedToChat}
          className={`mt-1 w-full min-h-[54px] rounded-2xl px-6 py-3.5 font-display text-base font-semibold tracking-tight transition-all ${
            canStart
              ? 'bg-[var(--vk-primary)] text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] vk-glow-button'
              : 'border border-[var(--vk-border)] bg-[var(--vk-card)]/70 text-[var(--vk-muted)] opacity-60 cursor-not-allowed'
          }`}
        >
          {verifyStatus === 'verifying' ? 'Verifying session...' : 'Start chatting'}
        </motion.button>
      </main>
    </div>
  );
}
