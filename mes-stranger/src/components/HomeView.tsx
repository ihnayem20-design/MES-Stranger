import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  ChevronRight,
  Globe2,
  Lock,
  MessageSquare,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Sun,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ANNOUNCEMENTS,
  COMMUNITIES,
  INTEREST_OPTIONS,
  LANGUAGES,
  MAX_INTERESTS,
  type AccentTheme,
  type CommunityId,
  type MatchingPreferences,
} from '../types/veylora';
import type { LiveCounts } from '../context/AuthContext';
import { fetchRatingSummary, type RatingSummary } from '../services/feedbackService';
import {
  fetchQuestions,
  pickTopComment,
  subscribeToQuestionsStream,
} from '../services/questionsService';
import { loadSavedChats } from '../utils/savedChats';
import { BrandLogo } from './BrandLogo';
import { ColorThemePicker } from './ColorThemePicker';
import { FeedbackBox } from './FeedbackBox';
import { ParticleField } from './ParticleField';
import { SavedChatsDrawerModal } from './SavedChatsModal';
import { SponsoredBanner } from './SponsoredBanner';
import { SponsoredLeaderboard } from './SponsoredLeaderboard';

interface HomeViewProps {
  isDark: boolean;
  accent: AccentTheme;
  onSelectAccent: (next: AccentTheme, origin: { x: number; y: number }) => void;
  onToggleTheme: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isSignedIn: boolean;
  activeUid: string;
  alias: string;
  liveCounts: LiveCounts;
  prefs: MatchingPreferences;
  onChangePrefs: (next: MatchingPreferences) => void;
  onStartTalking: () => void;
  onOpenWhatsNew: () => void;
  onOpenSettings: (tab: 'sound' | 'notifications' | 'privacy') => void;
  onOpenAdmin: () => void;
  onOpenQuestions: () => void;
}

const HERO_WAVE_SRC = '/src/assets/images/hero_veylora_wave_1797706877452.jpg';
const GLOBE_SRC = '/src/assets/images/community_global_globe_1797706877985.jpg';
const SHIELD_SRC = '/src/assets/images/safety_shield_glass_1797706877970.jpg';

export function HomeView({
  isDark,
  accent,
  onSelectAccent,
  onToggleTheme,
  soundEnabled,
  onToggleSound,
  isSignedIn,
  activeUid,
  alias,
  liveCounts,
  prefs,
  onChangePrefs,
  onStartTalking,
  onOpenWhatsNew,
  onOpenSettings,
  onOpenAdmin,
  onOpenQuestions,
}: HomeViewProps) {
  const [savedCount, setSavedCount] = useState<number>(() => loadSavedChats().length);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [ratingSummary, setRatingSummary] = useState<RatingSummary>({
    totalRatings: 0,
    averageStars: null,
    ratingPercent: null,
  });
  const [topTicker, setTopTicker] = useState<{
    name: string;
    classYear: string;
    group: string;
    text: string;
    totalReactions: number;
  } | null>(null);

  const refreshRating = useCallback(async () => {
    try {
      const next = await fetchRatingSummary();
      setRatingSummary(next);
    } catch {
      // Keep previous rating state if temporarily unreachable.
    }
  }, []);

  const refreshTopTicker = useCallback(async () => {
    try {
      const questions = await fetchQuestions();
      const latest = questions[0];
      if (!latest) {
        setTopTicker(null);
        return;
      }
      const winner = pickTopComment(latest.comments);
      if (!winner) {
        setTopTicker(null);
        return;
      }
      setTopTicker({
        name: winner.name,
        classYear: winner.classYear,
        group: winner.group,
        text: winner.text,
        totalReactions: winner.totalReactions,
      });
    } catch {
      // Keep previous ticker state if temporarily unreachable.
    }
  }, []);

  useEffect(() => {
    void refreshRating();
  }, [refreshRating]);

  useEffect(() => {
    void refreshTopTicker();
    const unsubscribe = subscribeToQuestionsStream(() => {
      void refreshTopTicker();
    });
    return unsubscribe;
  }, [refreshTopTicker]);

  useEffect(() => {
    const syncSaved = () => setSavedCount(loadSavedChats().length);
    window.addEventListener('storage', syncSaved);
    window.addEventListener('focus', syncSaved);
    return () => {
      window.removeEventListener('storage', syncSaved);
      window.removeEventListener('focus', syncSaved);
    };
  }, []);

  const toggleInterest = (topic: string) => {
    const exists = prefs.interests.includes(topic);
    if (exists) {
      onChangePrefs({
        ...prefs,
        interests: prefs.interests.filter((item) => item !== topic),
      });
      return;
    }
    if (prefs.interests.length >= MAX_INTERESTS) return;
    onChangePrefs({
      ...prefs,
      interests: [...prefs.interests, topic],
    });
  };

  const setCommunity = (community: CommunityId) => {
    onChangePrefs({ ...prefs, community });
  };

  const latestAnnouncement = ANNOUNCEMENTS[0];

  const scrollToFeedback = () => {
    const el = document.getElementById('feedback');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-dvh bg-[var(--vk-bg)] text-[var(--vk-text)] flex flex-col">
      {/* Strict 3-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--vk-border)]/80 bg-[var(--vk-bg)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vk-primary)] rounded-lg"
            aria-label="MES Stranger Home"
          >
            <BrandLogo variant="lockup" size="sm" animated />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--vk-muted)]">
            <a
              href="#communities"
              className="hover:text-[var(--vk-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Communities
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[var(--vk-text)] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#safety"
              className="hover:text-[var(--vk-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Safety
            </a>
            <button
              type="button"
              data-nav-link="true"
              onClick={onOpenWhatsNew}
              className="hover:text-[var(--vk-text)] transition-colors whitespace-nowrap shrink-0"
            >
              What&apos;s New
            </button>
            <button
              type="button"
              data-nav-link="true"
              onClick={onOpenQuestions}
              className="inline-flex items-center gap-1.5 text-[var(--vk-primary)] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 font-semibold"
            >
              Aj er Proshno
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSavedCount(loadSavedChats().length);
                setSavedDrawerOpen(true);
              }}
              aria-label={`Saved chats${savedCount > 0 ? ` (${savedCount})` : ''}`}
              title="Saved chats"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)]/85 text-[var(--vk-text)] transition-colors hover:border-[var(--vk-primary)]/50 hover:text-[var(--vk-primary)]"
            >
              <Bookmark className="h-4 w-4" />
              {savedCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--vk-primary)] px-1 text-[10px] font-bold leading-none text-[var(--vk-on-primary)] ring-2 ring-[var(--vk-bg)] tabular-nums">
                  {savedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onStartTalking}
              className="rounded-xl bg-[var(--vk-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--vk-on-primary)] transition-all hover:bg-[var(--vk-primary-hover)] active:scale-[0.97] whitespace-nowrap shrink-0 vk-glow-button"
            >
              Start Talking
            </button>
          </div>
        </div>
        <div
          className={`border-t border-[var(--vk-border)]/50 ${
            topTicker ? 'block' : 'md:hidden'
          }`}
        >
          {topTicker ? (
            <button
              type="button"
              data-nav-link="true"
              onClick={onOpenQuestions}
              aria-label={`Top Answer by ${topTicker.name}: ${topTicker.text}. Click to open Aj er Proshno.`}
              className="vk-marquee-wrap flex w-full items-center gap-3 overflow-hidden px-3 sm:px-6 py-1.5 text-left hover:bg-[var(--vk-accent-soft)]/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vk-primary)]"
            >
              <span className="shrink-0 inline-flex items-center gap-1.5 border-r border-[var(--vk-border)]/80 pr-3 text-[11px] sm:text-xs font-semibold text-[var(--vk-primary)] whitespace-nowrap">
                <Award className="h-3.5 w-3.5" />
                Aj er Proshno
              </span>

              <span className="flex-1 min-w-0 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
                <span className="vk-marquee-track items-center text-xs text-[var(--vk-text)] whitespace-nowrap">
                  {[0, 1].map((copy) => (
                    <span
                      key={copy}
                      aria-hidden={copy === 1}
                      className="inline-flex shrink-0 items-center gap-2 pr-16"
                    >
                      <span className="font-semibold text-[var(--vk-primary)]">Top Answer</span>
                      <span className="font-semibold">{topTicker.name}</span>
                      <span className="text-[var(--vk-muted)]">
                        ({topTicker.classYear} · {topTicker.group})
                      </span>
                      <span className="text-[var(--vk-muted)]">—</span>
                      <span>{topTicker.text.replace(/\s+/g, ' ')}</span>
                      <span className="text-[11px] text-[var(--vk-primary)] font-medium tabular-nums">
                        · {topTicker.totalReactions}{' '}
                        {topTicker.totalReactions === 1 ? 'reaction' : 'reactions'}
                      </span>
                    </span>
                  ))}
                </span>
              </span>
            </button>
          ) : (
            <div className="px-4 py-1.5 flex justify-center">
              <button
                type="button"
                data-nav-link="true"
                onClick={onOpenQuestions}
                className="text-xs font-semibold text-[var(--vk-primary)] hover:opacity-85 transition-opacity whitespace-nowrap"
              >
                Aj er Proshno
              </button>
            </div>
          )}
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[var(--vk-border)]/70">
          {/* Ambient backdrop tinted softly with the active color theme */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <img
              src={HERO_WAVE_SRC}
              alt=""
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover object-right transition-all duration-700 ${
                isDark ? 'opacity-40' : 'opacity-12'
              }`}
              style={{
                filter:
                  accent === 'yellow'
                    ? 'hue-rotate(195deg) saturate(1.25)'
                    : accent === 'green'
                      ? 'hue-rotate(-55deg) saturate(1.15)'
                      : accent === 'red'
                        ? 'hue-rotate(155deg) saturate(1.2)'
                        : 'none',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background: isDark
                  ? 'linear-gradient(90deg, var(--vk-bg) 0%, color-mix(in srgb, var(--vk-bg) 86%, transparent) 58%, color-mix(in srgb, var(--vk-bg) 42%, transparent) 100%)'
                  : 'linear-gradient(90deg, var(--vk-bg) 0%, color-mix(in srgb, var(--vk-bg) 92%, transparent) 60%, color-mix(in srgb, var(--vk-bg) 68%, transparent) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(0deg, var(--vk-bg) 0%, transparent 45%, color-mix(in srgb, var(--vk-bg) 35%, transparent) 100%)',
              }}
            />
            {/* Calm ambient breathing glow orb */}
            <div
              className="vk-ambient-breathe absolute -top-24 right-[10%] h-[420px] w-[420px] rounded-full blur-3xl"
              style={{
                background: 'radial-gradient(circle, var(--vk-primary) 0%, transparent 70%)',
              }}
            />
            <ParticleField
              isDark={isDark}
              accent={accent}
              density={34}
              className="absolute inset-0 h-full w-full"
            />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 pb-12 sm:pt-8 sm:pb-16 lg:pt-8 lg:pb-20">
            {/* Medium-size Top Color Theme Switcher Box + Public Website Rating % */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="mb-8 sm:mb-10 flex flex-wrap items-center justify-center lg:justify-between gap-3"
            >
              <ColorThemePicker accent={accent} onSelectAccent={onSelectAccent} />

              <button
                type="button"
                onClick={scrollToFeedback}
                aria-label={
                  ratingSummary.ratingPercent !== null
                    ? `Website rating ${ratingSummary.ratingPercent}% from ${ratingSummary.totalRatings} reviews. Click to rate.`
                    : 'No website ratings yet. Click to submit the first rating.'
                }
                className="group inline-flex items-center gap-2.5 rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 px-3.5 py-2 backdrop-blur-md transition-all hover:border-[var(--vk-primary)]/60 hover:bg-[var(--vk-card)] vk-card-hover"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]">
                  <Star className="h-4 w-4 fill-current" />
                </span>
                <span className="flex flex-col items-start text-left leading-tight">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--vk-muted)]">
                    Site Rating
                  </span>
                  <span className="flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-sm sm:text-base font-bold text-[var(--vk-text)]">
                      {ratingSummary.ratingPercent !== null ? `${ratingSummary.ratingPercent}%` : '—%'}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--vk-muted)] group-hover:text-[var(--vk-primary)] transition-colors">
                      {ratingSummary.totalRatings > 0
                        ? `(${ratingSummary.totalRatings} ${ratingSummary.totalRatings === 1 ? 'vote' : 'votes'})`
                        : 'Rate us'}
                    </span>
                  </span>
                </span>
              </button>
            </motion.div>

            <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch lg:gap-12">
              {/* Left column: Headline & CTA with calm staggered entrance */}
              <div className="lg:col-span-7 flex flex-col justify-center">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.02, ease: [0.16, 1, 0.3, 1] }}
                  className="mb-4 flex justify-center sm:justify-start"
                >
                  <BrandLogo variant="stacked" size="md" animated />
                </motion.div>

                <motion.button
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
                  type="button"
                  data-nav-link="true"
                  onClick={onOpenWhatsNew}
                  className="group mb-6 inline-flex w-fit max-w-full items-center gap-2 text-left text-xs sm:text-sm text-[var(--vk-muted)] hover:text-[var(--vk-text)] transition-colors"
                >
                  <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--vk-primary)]" />
                  <span className="truncate">
                    <span className="font-semibold text-[var(--vk-primary)]">What&apos;s New</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{latestAnnouncement.title}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </motion.button>

                <motion.h1
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
                  className="font-display text-[clamp(2.35rem,5vw,4.15rem)] font-bold leading-[1.06] tracking-tight text-balance"
                >
                  Talk to Someone New.
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-4 font-display text-lg sm:text-xl font-medium text-[var(--vk-primary)]"
                >
                  Every Stranger Has a Story.
                </motion.p>

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-[var(--vk-muted)]"
                >
                  MES Stranger pairs you in real-time, moderated 1-on-1 conversations across
                  Worldwide and Bangladesh communities—matched by language and shared interests,
                  with your personal identity kept completely private.
                </motion.p>

                {/* Real live database presence status line (instant, zero login required) */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[var(--vk-muted)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      {liveCounts.onlineTotal !== null && (
                        <span className="vk-live-ring absolute inline-flex h-full w-full rounded-full bg-[var(--vk-primary)]" />
                      )}
                      <span
                        className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                          liveCounts.onlineTotal !== null
                            ? 'bg-[var(--vk-primary)]'
                            : 'bg-[var(--vk-border)]'
                        }`}
                      />
                    </span>
                    {liveCounts.onlineTotal !== null ? (
                      <span className="text-[var(--vk-text)] font-medium">
                        <span className="font-mono-num">{liveCounts.onlineTotal}</span>{' '}
                        {liveCounts.onlineTotal === 1 ? 'person online now' : 'people online now'}
                      </span>
                    ) : (
                      <span>Connecting to live network...</span>
                    )}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    {isSignedIn ? `Signed in as ${alias}` : `Instant guest alias: ${alias}`}
                  </span>
                </motion.div>

                {/* Primary Hero CTA */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={onStartTalking}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-[var(--vk-primary)] px-8 py-3.5 text-base font-semibold text-[var(--vk-on-primary)] transition-colors hover:bg-[var(--vk-primary-hover)] vk-glow-button"
                  >
                    <MessageSquare className="h-5 w-5" />
                    <span>Start Talking</span>
                    <ArrowRight className="h-4 w-4" />
                  </motion.button>

                  <a
                    href="#safety"
                    data-hover-lift="true"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 px-2 text-sm font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)] transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4 text-[var(--vk-primary)]" />
                    <span>Read privacy &amp; safety</span>
                  </a>
                </motion.div>
              </div>

              {/* Right column: Matching Setup Panel with smooth entrance */}
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-5 flex"
              >
                <div className="w-full rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 backdrop-blur-md p-6 sm:p-7 flex flex-col justify-between vk-card-hover">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-lg font-semibold tracking-tight">
                        Match Preferences
                      </h2>
                      <SlidersHorizontal className="h-4 w-4 text-[var(--vk-primary)]" />
                    </div>
                    <p className="mt-1 text-xs text-[var(--vk-muted)]">
                      Choose a space, language, and up to {MAX_INTERESTS} topics before entering.
                    </p>

                    {/* Community Segmented Selector with gliding pill indicator */}
                    <div className="mt-5">
                      <span className="block text-xs font-medium text-[var(--vk-muted)] mb-2">
                        Community
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--vk-bg-elevated)] p-1 border border-[var(--vk-border)]/70">
                        {COMMUNITIES.map((item) => {
                          const active = prefs.community === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setCommunity(item.id)}
                              className={`relative min-h-[40px] rounded-lg px-3 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                                active
                                  ? 'text-[var(--vk-on-primary)]'
                                  : 'text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="vk-community-segment"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  className="absolute inset-0 rounded-lg bg-[var(--vk-primary)] shadow-sm"
                                />
                              )}
                              <span className="relative z-10">{item.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Language Select */}
                    <div className="mt-5">
                      <label
                        htmlFor="vk-language-select"
                        className="block text-xs font-medium text-[var(--vk-muted)] mb-2"
                      >
                        Preferred Language
                      </label>
                      <select
                        id="vk-language-select"
                        value={prefs.language}
                        onChange={(e) => onChangePrefs({ ...prefs, language: e.target.value })}
                        className="w-full min-h-[44px] rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3.5 text-sm text-[var(--vk-text)] focus:outline-none focus:border-[var(--vk-primary)]"
                      >
                        {LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Interest Selector */}
                    <div className="mt-5">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-medium text-[var(--vk-muted)]">Interests</span>
                        <span className="font-mono-num text-[var(--vk-muted)]">
                          {prefs.interests.length}/{MAX_INTERESTS}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {INTEREST_OPTIONS.map((topic) => {
                          const selected = prefs.interests.includes(topic);
                          const disabled = !selected && prefs.interests.length >= MAX_INTERESTS;
                          return (
                            <button
                              key={topic}
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleInterest(topic)}
                              className={`min-h-[34px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                                selected
                                  ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]'
                                  : 'border-[var(--vk-border)] bg-transparent text-[var(--vk-muted)] hover:text-[var(--vk-text)] hover:border-[var(--vk-muted)]/60 disabled:opacity-40 disabled:cursor-not-allowed'
                              }`}
                            >
                              {topic}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Quick Audio & Theme Row */}
                  <div className="mt-6 pt-4 border-t border-[var(--vk-border)]/70 flex items-center justify-between gap-2 text-xs text-[var(--vk-muted)]">
                    <button
                      type="button"
                      onClick={onToggleSound}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-[var(--vk-accent-soft)] hover:text-[var(--vk-text)] transition-colors"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      <span>Sound {soundEnabled ? 'On' : 'Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleTheme}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-[var(--vk-accent-soft)] hover:text-[var(--vk-text)] transition-colors"
                    >
                      {isDark ? (
                        <Sun className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
                      )}
                      <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Real Database Live Counters Strip (calm scroll reveal) */}
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 pt-8 border-t border-[var(--vk-border)]/70">
              {[
                {
                  label: 'Worldwide Online',
                  value: liveCounts.worldwideOnline !== null ? String(liveCounts.worldwideOnline) : '—',
                  note: liveCounts.worldwideOnline !== null ? 'Active in Global space' : 'Connecting...',
                },
                {
                  label: 'Bangladesh Online',
                  value: liveCounts.bangladeshOnline !== null ? String(liveCounts.bangladeshOnline) : '—',
                  note: liveCounts.bangladeshOnline !== null ? 'Active in BD space' : 'Connecting...',
                },
                {
                  label: 'Waiting to Match',
                  value: liveCounts.waitingCount !== null ? String(liveCounts.waitingCount) : '—',
                  note: 'In live queue now',
                },
                {
                  label: 'Active Chats',
                  value: liveCounts.activeChatCount !== null ? String(liveCounts.activeChatCount) : '—',
                  note: 'Real 1-on-1 rooms',
                },
              ].map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.42, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[var(--vk-text)]">
                    {stat.value}
                  </div>
                  <div className="mt-1 text-xs sm:text-sm font-medium text-[var(--vk-text)]/90">
                    {stat.label}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--vk-muted)]">{stat.note}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Responsive 728x90 Sponsored Leaderboard */}
        <SponsoredLeaderboard />

        {/* Communities Section */}
        <section id="communities" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5"
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)] relative vk-card-hover">
                <img
                  src={GLOBE_SRC}
                  alt="Abstract dark glass globe representing worldwide conversations"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.52, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7"
            >
              <p className="text-xs font-medium text-[var(--vk-primary)]">Communities</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-balance">
                Two dedicated spaces built for calm conversation.
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--vk-muted)]">
                Switch effortlessly between international rooms and our dedicated Bangladesh
                community. Matching prioritizes exact language overlap and shared interests without
                ever exposing your personal profile.
              </p>

              <div className="mt-8 divide-y divide-[var(--vk-border)] border-t border-b border-[var(--vk-border)]">
                {COMMUNITIES.map((item) => (
                  <div
                    key={item.id}
                    className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]">
                        {item.id === 'worldwide' ? (
                          <Globe2 className="h-5 w-5" />
                        ) : (
                          <Users className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-display text-lg font-semibold">
                          {item.name} Community
                        </h3>
                        <p className="mt-1 text-sm text-[var(--vk-muted)] max-w-md">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCommunity(item.id);
                        onStartTalking();
                      }}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--vk-border)] px-4 py-2 text-xs sm:text-sm font-medium hover:border-[var(--vk-primary)] hover:text-[var(--vk-primary)] transition-colors whitespace-nowrap"
                    >
                      <span>Enter {item.shortLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="border-t border-b border-[var(--vk-border)]/70 bg-[var(--vk-bg-elevated)]/60"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl"
            >
              <p className="text-xs font-medium text-[var(--vk-primary)]">How It Works</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-balance">
                Straight from curiosity to a real conversation.
              </h2>
            </motion.div>

            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {[
                {
                  num: '01.',
                  title: 'Start instantly, no login needed',
                  body: 'Jump straight into a conversation with a private anonymous alias—no registration forms, no passwords, and no personal details shared.',
                },
                {
                  num: '02.',
                  title: 'Match on language & interests',
                  body: 'Enter the Worldwide or Bangladesh queue—or share a direct private invite link to start a live 1-on-1 room immediately.',
                },
                {
                  num: '03.',
                  title: 'Talk, leave, or start anew',
                  body: 'Enjoy live typing indicators, read receipts, and soft acoustic cues. Leave anytime, report issues, or block someone permanently.',
                },
              ].map((step, idx) => (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="border-t border-[var(--vk-border)] pt-6"
                >
                  <span className="font-mono-num text-sm font-medium text-[var(--vk-primary)]">
                    {step.num}
                  </span>
                  <h3 className="mt-3 font-display text-xl font-semibold tracking-tight">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--vk-muted)]">
                    {step.body}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Safety & Privacy Section */}
        <section id="safety" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 order-2 lg:order-1"
            >
              <p className="text-xs font-medium text-[var(--vk-primary)]">Privacy &amp; Safety</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-balance">
                Protected by design, honest about every connection.
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--vk-muted)]">
                We never populate rooms with fake profiles or bots pretending to be strangers.
                Every room runs under strict database access rules so only its two matched
                participants can read or send messages.
              </p>

              <div className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {[
                  {
                    icon: Lock,
                    title: 'Private Identity Isolation',
                    desc: 'Emails and account profiles are restricted strictly to your own account.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Contact-Info Guard',
                    desc: 'Warns before sending phone numbers, emails, links, or social handles.',
                  },
                  {
                    icon: Users,
                    title: '18+ Moderated Spaces',
                    desc: 'Age confirmation, spam rate-limiting, one-tap reporting, and permanent blocking.',
                  },
                  {
                    icon: MessageSquare,
                    title: 'Strict Room Access',
                    desc: 'Firestore rules lock ended conversations and isolate message history.',
                  },
                ].map((item, idx) => (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-start gap-3"
                  >
                    <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-primary)]" />
                    <div>
                      <h3 className="text-sm font-semibold">{item.title}</h3>
                      <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[var(--vk-muted)]">
                        {item.desc}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.52, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 order-1 lg:order-2"
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)] relative vk-card-hover">
                <img
                  src={SHIELD_SRC}
                  alt="Frosted obsidian glass geometric structure symbolizing privacy and safety"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Private Feedback Comment Box */}
        <FeedbackBox
          senderId={activeUid}
          defaultAlias={alias}
          community={prefs.community}
          onSubmitted={() => {
            void refreshRating();
          }}
        />

        {/* Sponsored Banner Slot */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          <SponsoredBanner variant="section" />
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--vk-border)] bg-[var(--vk-bg-elevated)]/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <BrandLogo variant="lockup" size="sm" />
              <p className="mt-2 text-xs text-[var(--vk-muted)]">
                Every Stranger Has a Story. Real-time conversations powered by Cloud Firestore.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[var(--vk-muted)]">
              <a href="#communities" className="hover:text-[var(--vk-text)] transition-colors">
                Communities
              </a>
              <a href="#safety" className="hover:text-[var(--vk-text)] transition-colors">
                Safety
              </a>
              <button
                type="button"
                data-nav-link="true"
                onClick={onOpenWhatsNew}
                className="hover:text-[var(--vk-text)] transition-colors"
              >
                What&apos;s New
              </button>
              <button
                type="button"
                data-nav-link="true"
                onClick={() => onOpenSettings('sound')}
                className="hover:text-[var(--vk-text)] transition-colors"
              >
                Sound &amp; Settings
              </button>
              <button
                type="button"
                data-nav-link="true"
                onClick={() => onOpenSettings('privacy')}
                className="hover:text-[var(--vk-text)] transition-colors"
              >
                Privacy
              </button>
              <button
                type="button"
                data-nav-link="true"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 hover:text-[var(--vk-primary)] transition-colors"
              >
                <Lock className="h-3 w-3" />
                Admin
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--vk-border)]/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--vk-muted)]">
            <span>&copy; 2026 MES Stranger. All rights reserved.</span>
            <span>Real-time moderated messaging · No fake profiles or bots</span>
          </div>
        </div>
      </footer>
      <SavedChatsDrawerModal
        open={savedDrawerOpen}
        onClose={() => setSavedDrawerOpen(false)}
        onChangeCount={setSavedCount}
      />
    </div>
  );
}
