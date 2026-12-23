import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Award,
  Clock,
  MessageCircle,
  Send,
} from 'lucide-react';
import {
  MAX_QUESTION_COMMENT_LENGTH,
  QUESTION_REACTION_EMOJIS,
  type DailyQuestionItem,
  type QuestionCommentItem,
  type QuestionReactionEmoji,
} from '../types/veylora';
import {
  fetchQuestions,
  getOrCreateVoterId,
  loadSavedCommenterProfile,
  pickTopComment,
  reactToComment,
  reactToQuestion,
  saveCommenterProfile,
  submitQuestionComment,
  subscribeToQuestionsStream,
} from '../services/questionsService';
import { BrandLogo } from './BrandLogo';

interface AjErProshnoViewProps {
  onBackHome: () => void;
}

function formatTimeAgo(iso: string): string {
  try {
    const ms = Date.now() - Date.parse(iso);
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return new Date(iso).toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function ReactionRow({
  reactionCounts,
  myReaction,
  disabled,
  onReact,
  compact = false,
}: {
  reactionCounts: Record<string, number>;
  myReaction: QuestionReactionEmoji | null;
  disabled: boolean;
  onReact: (emoji: QuestionReactionEmoji) => void;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {QUESTION_REACTION_EMOJIS.map((emoji) => {
        const count = reactionCounts[emoji] ?? 0;
        const active = myReaction === emoji;
        return (
          <button
            key={emoji}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            aria-label={`React ${emoji} (${count})`}
            onClick={() => onReact(emoji)}
            className={`inline-flex items-center gap-1 rounded-xl border transition-all active:scale-95 disabled:opacity-55 ${
              compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs sm:text-[13px]'
            } ${
              active
                ? 'border-[var(--vk-primary)] bg-[var(--vk-accent-soft)] text-[var(--vk-primary)] font-semibold'
                : 'border-[var(--vk-border)]/80 bg-[var(--vk-bg-elevated)]/70 text-[var(--vk-muted)] hover:border-[var(--vk-primary)]/45 hover:text-[var(--vk-text)]'
            }`}
          >
            <span className="leading-none">{emoji}</span>
            {count > 0 && <span className="tabular-nums font-medium">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

function CommentCard({
  comment,
  highlighted = false,
  reactBusy,
  onReact,
}: {
  comment: QuestionCommentItem;
  highlighted?: boolean;
  reactBusy: boolean;
  onReact: (emoji: QuestionReactionEmoji) => void;
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className={`rounded-2xl border p-4 transition-colors ${
        highlighted
          ? 'border-[var(--vk-primary)]/45 bg-[var(--vk-accent-soft)]/55'
          : 'border-[var(--vk-border)]/75 bg-[var(--vk-bg-elevated)]/55'
      }`}
    >
      {highlighted && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-primary)]">
            <Award className="h-3.5 w-3.5" />
            Top Answer
          </span>
          <span className="text-[11px] font-medium text-[var(--vk-primary)] tabular-nums">
            {comment.totalReactions} {comment.totalReactions === 1 ? 'reaction' : 'reactions'}
          </span>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--vk-text)] truncate">{comment.name}</p>
          <p className="text-[11px] sm:text-xs text-[var(--vk-muted)] mt-0.5 break-words">
            {comment.classYear} · {comment.group}
          </p>
        </div>
        <span className="shrink-0 text-[11px] text-[var(--vk-muted)] whitespace-nowrap">
          {formatTimeAgo(comment.createdAt)}
        </span>
      </div>

      <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--vk-text)]">
        {comment.text}
      </p>

      <div className="mt-3">
        <ReactionRow
          compact
          reactionCounts={comment.reactionCounts}
          myReaction={comment.myReaction}
          disabled={reactBusy}
          onReact={onReact}
        />
      </div>
    </motion.div>
  );
}

function QuestionCard({
  question,
  isLatest,
  voterId,
  defaultProfile,
  onSaveProfile,
  onReplaceQuestion,
}: {
  question: DailyQuestionItem;
  isLatest: boolean;
  voterId: string;
  defaultProfile: { name: string; classYear: string; group: string };
  onSaveProfile: (profile: { name: string; classYear: string; group: string }) => void;
  onReplaceQuestion: (next: DailyQuestionItem) => void;
}) {
  const [formOpen, setFormOpen] = useState(isLatest);
  const [name, setName] = useState(defaultProfile.name);
  const [classYear, setClassYear] = useState(defaultProfile.classYear);
  const [group, setGroup] = useState(defaultProfile.group);
  const [answerText, setAnswerText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reactBusyKey, setReactBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName((prev) => prev || defaultProfile.name);
    setClassYear((prev) => prev || defaultProfile.classYear);
    setGroup((prev) => prev || defaultProfile.group);
  }, [defaultProfile.name, defaultProfile.classYear, defaultProfile.group]);

  const topComment = useMemo(() => pickTopComment(question.comments), [question.comments]);
  const otherComments = useMemo(
    () =>
      topComment
        ? question.comments.filter((c) => c.id !== topComment.id)
        : question.comments,
    [question.comments, topComment],
  );

  const handleReactQuestion = async (emoji: QuestionReactionEmoji) => {
    setReactBusyKey('q');
    setError(null);
    try {
      const updated = await reactToQuestion(question.id, voterId, emoji);
      onReplaceQuestion(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update reaction.');
    } finally {
      setReactBusyKey(null);
    }
  };

  const handleReactComment = async (commentId: string, emoji: QuestionReactionEmoji) => {
    setReactBusyKey(commentId);
    setError(null);
    try {
      const updated = await reactToComment(question.id, commentId, voterId, emoji);
      onReplaceQuestion(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update reaction.');
    } finally {
      setReactBusyKey(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const trimmedClass = classYear.trim();
    const trimmedGroup = group.trim();
    const trimmedText = answerText.trim();

    if (!trimmedName || !trimmedClass || !trimmedGroup) {
      setError('Please fill in your name, class/year, and group.');
      return;
    }
    if (!trimmedText) {
      setError('Please write your answer before posting.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await submitQuestionComment(question.id, {
        name: trimmedName,
        classYear: trimmedClass,
        group: trimmedGroup,
        text: trimmedText.slice(0, MAX_QUESTION_COMMENT_LENGTH),
        voterId,
      });
      saveCommenterProfile({ name: trimmedName, classYear: trimmedClass, group: trimmedGroup });
      onSaveProfile({ name: trimmedName, classYear: trimmedClass, group: trimmedGroup });
      setAnswerText('');
      onReplaceQuestion(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post your answer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={`rounded-3xl border p-5 sm:p-6 transition-colors ${
        isLatest
          ? 'border-[var(--vk-primary)]/45 bg-[var(--vk-card)]'
          : 'border-[var(--vk-border)] bg-[var(--vk-card)]/85'
      }`}
    >
      {/* Question Meta */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--vk-muted)]">
        <div className="flex items-center gap-2">
          {isLatest && (
            <span className="rounded-lg bg-[var(--vk-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--vk-primary)]">
              Today&apos;s Question
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatTimeAgo(question.createdAt)}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 tabular-nums">
          <MessageCircle className="h-3.5 w-3.5" />
          {question.commentCount} {question.commentCount === 1 ? 'answer' : 'answers'}
        </span>
      </div>

      {/* Question Text */}
      <h2 className="mt-3 font-display text-lg sm:text-xl font-bold leading-snug tracking-tight text-[var(--vk-text)] whitespace-pre-wrap break-words">
        {question.text}
      </h2>

      {/* Question Reactions + Toggle Answer Form for older questions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <ReactionRow
          reactionCounts={question.reactionCounts}
          myReaction={question.myReaction}
          disabled={reactBusyKey === 'q'}
          onReact={(emoji) => void handleReactQuestion(emoji)}
        />

        {!isLatest && (
          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="text-xs font-semibold text-[var(--vk-primary)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            {formOpen ? 'Hide form' : 'Write answer'}
          </button>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          {error}
        </p>
      )}

      {/* Clean Inline Answer Form */}
      <AnimatePresence initial={false}>
        {formOpen && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            onSubmit={(e) => void handleSubmit(e)}
            className="overflow-hidden"
          >
            <div className="mt-5 pt-4 border-t border-[var(--vk-border)]/70 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  aria-label="Your Name"
                  className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-2 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/65 focus:border-[var(--vk-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={classYear}
                  onChange={(e) => setClassYear(e.target.value)}
                  placeholder="Class / Year"
                  aria-label="Class or Year"
                  className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-2 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/65 focus:border-[var(--vk-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder="Group (e.g. Science)"
                  aria-label="Group"
                  className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-2 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/65 focus:border-[var(--vk-primary)] focus:outline-none"
                />
              </div>

              <div>
                <textarea
                  required
                  rows={2}
                  maxLength={MAX_QUESTION_COMMENT_LENGTH}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Write your answer..."
                  aria-label="Your answer"
                  className="w-full resize-none rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-2.5 text-sm leading-relaxed text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/65 focus:border-[var(--vk-primary)] focus:outline-none"
                />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-[var(--vk-muted)] tabular-nums">
                    {answerText.length}/{MAX_QUESTION_COMMENT_LENGTH}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting || !answerText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--vk-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--vk-on-primary)] transition-all hover:bg-[var(--vk-primary-hover)] active:scale-[0.97] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{submitting ? 'Posting...' : 'Post Answer'}</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Top Answer + Remaining Answers */}
      {question.comments.length > 0 && (
        <div className="mt-5 pt-4 border-t border-[var(--vk-border)]/70 space-y-3">
          {topComment && (
            <CommentCard
              comment={topComment}
              highlighted
              reactBusy={reactBusyKey === topComment.id}
              onReact={(emoji) => void handleReactComment(topComment.id, emoji)}
            />
          )}

          {otherComments.map((comment) => (
            <CommentCard
              key={comment.id}
              comment={comment}
              reactBusy={reactBusyKey === comment.id}
              onReact={(emoji) => void handleReactComment(comment.id, emoji)}
            />
          ))}
        </div>
      )}
    </motion.article>
  );
}

export function AjErProshnoView({ onBackHome }: AjErProshnoViewProps) {
  const voterId = useMemo(() => getOrCreateVoterId(), []);
  const [defaultProfile, setDefaultProfile] = useState(() => loadSavedCommenterProfile());
  const [questions, setQuestions] = useState<DailyQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const items = await fetchQuestions(voterId);
      setQuestions(items);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load questions right now.');
    } finally {
      setLoading(false);
    }
  }, [voterId]);

  useEffect(() => {
    void loadAll();
    const unsubscribe = subscribeToQuestionsStream(() => {
      void loadAll();
    });
    return unsubscribe;
  }, [loadAll]);

  const handleReplaceQuestion = useCallback((updated: DailyQuestionItem) => {
    setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
  }, []);

  return (
    <div className="min-h-dvh bg-[var(--vk-bg)] text-[var(--vk-text)] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--vk-border)]/80 bg-[var(--vk-bg)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to home"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)] text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <BrandLogo variant="lockup" size="sm" />
            </div>
          </div>

          <span className="shrink-0 text-xs font-semibold text-[var(--vk-primary)] whitespace-nowrap">
            Aj er Proshno
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="text-center sm:text-left">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vk-text)]">
            Aj er Proshno
          </h1>
          <p className="mt-1.5 text-sm text-[var(--vk-muted)]">
            Share your answer below. The most-reacted answer rises cleanly to the top.
          </p>
        </div>

        {loadError && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="shrink-0 rounded-lg border border-rose-400/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/70 p-10 text-center text-sm text-[var(--vk-muted)]">
            Loading questions...
          </div>
        ) : questions.length === 0 ? (
          <div className="rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/75 p-10 text-center">
            <MessageCircle className="mx-auto h-7 w-7 text-[var(--vk-muted)] mb-2.5" />
            <p className="font-display text-base font-semibold text-[var(--vk-text)]">
              No question posted yet
            </p>
            <p className="mt-1 text-xs text-[var(--vk-muted)]">
              Check back soon—new questions appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {questions.map((question, index) => (
              <QuestionCard
                key={question.id}
                question={question}
                isLatest={index === 0}
                voterId={voterId}
                defaultProfile={defaultProfile}
                onSaveProfile={setDefaultProfile}
                onReplaceQuestion={handleReplaceQuestion}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
