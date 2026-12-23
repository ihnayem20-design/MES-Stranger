import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Heart,
  Lightbulb,
  Lock,
  LogOut,
  MessageCircleHeart,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import {
  deleteFeedbackEntry,
  fetchAdminStatus,
  fetchFeedbackList,
  loginAdmin,
  logoutAdmin,
  setupAdminAccount,
  updateFeedbackStatus,
  type AdminStatusResponse,
  type ServerFeedbackItem,
} from '../services/feedbackService';
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from '../types/veylora';
import { AdminQuestionsSection } from './AdminQuestionsSection';
import { BrandLogo } from './BrandLogo';

interface AdminPanelViewProps {
  onBackHome: () => void;
}

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  liked: 'What I Liked',
  bug: 'Needs Fixing',
  suggestion: 'Suggestion',
  thoughts: 'My Thoughts',
};

const CATEGORY_ICONS: Record<FeedbackCategory, typeof Heart> = {
  liked: Heart,
  bug: Wrench,
  suggestion: Lightbulb,
  thoughts: MessageCircleHeart,
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

export function AdminPanelView({ onBackHome }: AdminPanelViewProps) {
  // Keep admin Bearer token strictly in React memory (never localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [statusInfo, setStatusInfo] = useState<AdminStatusResponse | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);

  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<ServerFeedbackItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'new' | 'reviewed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FeedbackCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminSection, setAdminSection] = useState<'feedback' | 'questions'>('feedback');

  const refreshStatus = useCallback(async (activeToken: string | null) => {
    setCheckingStatus(true);
    try {
      const info = await fetchAdminStatus(activeToken);
      setStatusInfo(info);
      if (activeToken && !info.authenticated) {
        setToken(null);
        setAdminUsername(null);
      }
    } catch {
      setStatusInfo({
        configured: true,
        setupRequired: false,
        source: 'env',
        authenticated: false,
        username: null,
      });
      setAuthError('Could not connect to the admin server. Please refresh or republish the app.');
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus(null);
  }, [refreshStatus]);

  const loadFeedback = useCallback(async (activeToken: string) => {
    setLoadingList(true);
    setListError(null);
    try {
      const items = await fetchFeedbackList(activeToken);
      setFeedback(items);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setToken(null);
        setAdminUsername(null);
        setAuthError('Session expired. Please sign in again.');
      } else {
        setListError(
          err instanceof Error ? err.message : 'Could not load private feedback right now.',
        );
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void loadFeedback(token);
    }
  }, [token, loadFeedback]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const trimmedUser = usernameInput.trim();
    if (!trimmedUser || !passwordInput) {
      setAuthError('Please enter both username and password.');
      return;
    }

    const isSetup = Boolean(statusInfo?.setupRequired);
    if (isSetup) {
      if (passwordInput.length < 8) {
        setAuthError('Password must be at least 8 characters.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const res = isSetup
        ? await setupAdminAccount(trimmedUser, passwordInput)
        : await loginAdmin(trimmedUser, passwordInput);

      setToken(res.token);
      setAdminUsername(res.username);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setStatusInfo({
        configured: true,
        setupRequired: false,
        source: statusInfo?.source === 'env' ? 'env' : 'claimed',
        storageMode: statusInfo?.storageMode,
        authenticated: true,
        username: res.username,
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not sign in. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    const activeToken = token;
    setToken(null);
    setAdminUsername(null);
    setFeedback([]);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setAuthError(null);
    if (activeToken) {
      await logoutAdmin(activeToken);
    }
  };

  const handleToggleReviewed = async (item: ServerFeedbackItem) => {
    if (!token) return;
    const nextStatus = item.status === 'new' ? 'reviewed' : 'new';
    setBusyId(item.id);
    try {
      const updated = await updateFeedbackStatus(token, item.id, nextStatus);
      setFeedback((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setToken(null);
        setAdminUsername(null);
        setAuthError('Session expired. Please sign in again.');
      } else {
        setListError('Could not update comment status.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return;
    setBusyId(id);
    try {
      await deleteFeedbackEntry(token, id);
      setFeedback((prev) => prev.filter((row) => row.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setToken(null);
        setAdminUsername(null);
        setAuthError('Session expired. Please sign in again.');
      } else {
        setListError('Could not delete comment.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const stats = useMemo(() => {
    const total = feedback.length;
    const unread = feedback.filter((f) => f.status === 'new').length;
    const reviewed = total - unread;
    const rated = feedback.filter((f) => typeof f.rating === 'number' && f.rating > 0);
    const avgRating =
      rated.length > 0
        ? (rated.reduce((sum, f) => sum + (f.rating ?? 0), 0) / rated.length).toFixed(1)
        : '—';
    return { total, unread, reviewed, avgRating };
  }, [feedback]);

  const filteredFeedback = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return feedback.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.authorAlias} ${item.message} ${item.community}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [feedback, statusFilter, categoryFilter, searchQuery]);

  const isSetup = Boolean(statusInfo?.setupRequired);

  return (
    <div className="min-h-[100dvh] bg-[var(--vk-bg)] text-[var(--vk-text)] flex flex-col vk-dotted-canvas">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--vk-border)]/80 bg-[var(--vk-bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to home"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-muted)] hover:text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 transition-colors shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <BrandLogo variant="lockup" size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--vk-primary)]">
              <Lock className="h-3 w-3" />
              Owner Admin
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {token && (
              <>
                <button
                  type="button"
                  onClick={() => void loadFeedback(token)}
                  disabled={loadingList}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] px-3 py-2 text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] px-3 py-2 text-xs font-medium text-[var(--vk-muted)] hover:text-rose-300 hover:border-rose-500/40 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log Out</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col">
        {checkingStatus ? (
          <div className="m-auto w-full max-w-md rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)] p-8 text-center">
            <p className="text-sm text-[var(--vk-muted)]">Loading Admin Panel...</p>
          </div>
        ) : !token ? (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="m-auto w-full max-w-md rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/95 p-7 sm:p-9 shadow-2xl"
          >
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {isSetup ? 'Set Up Owner Login' : 'Admin Panel Login'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--vk-muted)]">
                {isSetup
                  ? 'First-time setup: choose your private admin username and password. Once saved, setup locks automatically.'
                  : 'Enter your admin username and password to read private feedback comments.'}
              </p>
            </div>

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="vk-admin-username"
                  className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5"
                >
                  User Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--vk-muted)]" />
                  <input
                    id="vk-admin-username"
                    type="text"
                    autoComplete="username"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Enter username"
                    className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="vk-admin-password"
                  className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--vk-muted)]" />
                  <input
                    id="vk-admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] pl-10 pr-10 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--vk-muted)] hover:text-[var(--vk-text)] transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <div>
                  <label
                    htmlFor="vk-admin-confirm"
                    className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--vk-muted)]" />
                    <input
                      id="vk-admin-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] pl-10 pr-3.5 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              )}

              {!isSetup && !statusInfo?.configured && statusInfo?.storageMode === 'unconfigured' && (
                <p
                  role="note"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200"
                >
                  Vercel setup: add <strong>ADMIN_USERNAME</strong> and{' '}
                  <strong>ADMIN_PASSWORD</strong> in Project Settings → Environment Variables, then
                  redeploy.
                </p>
              )}

              {authError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--vk-primary)] px-5 py-3 text-sm font-semibold text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] transition-all active:scale-[0.98] disabled:opacity-60 vk-glow-button"
              >
                <Lock className="h-4 w-4" />
                {authBusy
                  ? isSetup
                    ? 'Saving...'
                    : 'Signing in...'
                  : isSetup
                    ? 'Save & Open Admin Panel'
                    : 'Login to Admin Panel'}
              </button>
            </form>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={onBackHome}
                className="text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)] transition-colors"
              >
                Return to MES Stranger home
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="space-y-6">
            {/* Section Switcher */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--vk-border)]/70 pb-3">
              <button
                type="button"
                onClick={() => setAdminSection('feedback')}
                className={`rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                  adminSection === 'feedback'
                    ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]'
                    : 'border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
                }`}
              >
                Feedback Inbox
              </button>
              <button
                type="button"
                onClick={() => setAdminSection('questions')}
                className={`rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                  adminSection === 'questions'
                    ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]'
                    : 'border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
                }`}
              >
                Aj er Proshno
              </button>
            </div>

            {statusInfo?.storageMode === 'unconfigured' && (
              <div
                role="note"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
              >
                Permanent storage is not connected on Vercel yet. Add free{' '}
                <strong>Upstash Redis</strong> in Vercel → Storage (sets{' '}
                <code>UPSTASH_REDIS_REST_URL</code> &amp; <code>UPSTASH_REDIS_REST_TOKEN</code>)
                and redeploy so questions, answers, feedback, and ratings save across all devices.
              </div>
            )}

            {adminSection === 'questions' && token ? (
              <AdminQuestionsSection
                token={token}
                onUnauthorized={() => {
                  setToken(null);
                  setAdminUsername(null);
                  setAuthError('Session expired. Please sign in again.');
                }}
              />
            ) : (
              <>
            {/* Heading */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  Private Feedback Inbox
                </h1>
                <p className="mt-1 text-sm text-[var(--vk-muted)]">
                  Signed in as{' '}
                  <strong className="text-[var(--vk-text)]">{adminUsername ?? 'Owner'}</strong>.
                  Only you can read, review, or delete these comments.
                </p>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                { label: 'Total Comments', value: stats.total },
                { label: 'New / Unread', value: stats.unread },
                { label: 'Reviewed', value: stats.reviewed },
                { label: 'Avg Rating', value: stats.avgRating },
              ].map((tile) => (
                <div
                  key={tile.label}
                  className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 p-4 sm:p-5"
                >
                  <p className="text-xs font-medium text-[var(--vk-muted)]">{tile.label}</p>
                  <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold font-mono-num text-[var(--vk-primary)]">
                    {tile.value}
                  </p>
                </div>
              ))}
            </div>

            {listError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                {listError}
              </div>
            )}

            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--vk-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search comments or names..."
                  className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] pl-10 pr-4 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {(['all', 'new', 'reviewed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-semibold capitalize transition-colors ${
                      statusFilter === st
                        ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]'
                        : 'border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-muted)] hover:text-[var(--vk-text)]'
                    }`}
                  >
                    {st}
                  </button>
                ))}

                <select
                  aria-label="Filter by topic"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | FeedbackCategory)}
                  className="rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] px-3 py-2 text-xs font-semibold text-[var(--vk-text)] focus:border-[var(--vk-primary)] focus:outline-none"
                >
                  <option value="all">All Topics</option>
                  {FEEDBACK_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* List */}
            {loadingList && feedback.length === 0 ? (
              <div className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/80 p-10 text-center text-sm text-[var(--vk-muted)]">
                Loading private comments...
              </div>
            ) : filteredFeedback.length === 0 ? (
              <div className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/80 p-10 text-center">
                <p className="font-display text-base font-semibold text-[var(--vk-text)]">
                  No comments found
                </p>
                <p className="mt-1 text-xs text-[var(--vk-muted)]">
                  {feedback.length === 0
                    ? 'Feedback submitted from the homepage will appear here privately.'
                    : 'Try clearing your search or topic filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFeedback.map((item) => {
                  const CatIcon = CATEGORY_ICONS[item.category] ?? MessageCircleHeart;
                  const isNew = item.status === 'new';
                  const isBusy = busyId === item.id;
                  return (
                    <motion.article
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                        isNew
                          ? 'border-[var(--vk-primary)]/45 bg-[var(--vk-card)]'
                          : 'border-[var(--vk-border)] bg-[var(--vk-card)]/75'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--vk-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--vk-primary)]">
                            <CatIcon className="h-3.5 w-3.5" />
                            {CATEGORY_LABELS[item.category] ?? item.category}
                          </span>

                          <span
                            className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                              isNew
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {isNew ? 'New' : 'Reviewed'}
                          </span>

                          {typeof item.rating === 'number' && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-2 py-1 text-[11px] font-mono-num text-[var(--vk-text)]">
                              <Star className="h-3 w-3 fill-[var(--vk-primary)] text-[var(--vk-primary)]" />
                              {item.rating}/5
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--vk-muted)]">
                          <Clock className="h-3 w-3" />
                          <span>{formatDate(item.createdAt)}</span>
                        </div>
                      </div>

                      <p className="mt-3 whitespace-pre-wrap break-words text-sm sm:text-[15px] leading-relaxed text-[var(--vk-text)]">
                        {item.message}
                      </p>

                      <div className="mt-4 pt-3 border-t border-[var(--vk-border)]/70 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-[var(--vk-muted)]">
                          From{' '}
                          <strong className="text-[var(--vk-text)]">{item.authorAlias}</strong> ·{' '}
                          {item.community === 'bangladesh' ? 'Bangladesh' : 'Worldwide'}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleReviewed(item)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
                            {isNew ? 'Mark Reviewed' : 'Mark New'}
                          </button>

                          {confirmDeleteId === item.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(item.id)}
                                className="rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 transition-colors disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-xl border border-[var(--vk-border)] px-2.5 py-1.5 text-xs text-[var(--vk-muted)] hover:text-[var(--vk-text)]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label="Delete comment"
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--vk-muted)] hover:text-rose-300 hover:border-rose-500/40 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
