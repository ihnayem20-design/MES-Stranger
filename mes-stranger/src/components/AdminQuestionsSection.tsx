import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  MAX_QUESTION_TEXT_LENGTH,
  type DailyQuestionItem,
} from '../types/veylora';
import {
  adminCreateQuestion,
  adminDeleteComment,
  adminDeleteQuestion,
  adminUpdateQuestion,
  fetchQuestions,
  subscribeToQuestionsStream,
} from '../services/questionsService';

interface AdminQuestionsSectionProps {
  token: string;
  onUnauthorized: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminQuestionsSection({ token, onUnauthorized }: AdminQuestionsSectionProps) {
  const [questions, setQuestions] = useState<DailyQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newText, setNewText] = useState('');
  const [posting, setPosting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const [confirmDeleteQId, setConfirmDeleteQId] = useState<string | null>(null);
  const [expandedQId, setExpandedQId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQuestions = useCallback(async () => {
    try {
      const items = await fetchQuestions();
      setQuestions(items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load questions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuestions();
    const unsubscribe = subscribeToQuestionsStream(() => {
      void loadQuestions();
    });
    return unsubscribe;
  }, [loadQuestions]);

  const handleAuthError = (err: unknown, fallback: string) => {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      onUnauthorized();
      return;
    }
    setError(err instanceof Error ? err.message : fallback);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newText.trim();
    if (trimmed.length < 3) {
      setError('Question must be at least 3 characters.');
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const created = await adminCreateQuestion(token, trimmed);
      setQuestions((prev) => [created, ...prev.filter((q) => q.id !== created.id)]);
      setNewText('');
    } catch (err) {
      handleAuthError(err, 'Could not post question.');
    } finally {
      setPosting(false);
    }
  };

  const handleSaveEdit = async (questionId: string) => {
    const trimmed = editText.trim();
    if (trimmed.length < 3) {
      setError('Question must be at least 3 characters.');
      return;
    }
    setSavingId(questionId);
    setError(null);
    try {
      const updated = await adminUpdateQuestion(token, questionId, trimmed);
      setQuestions((prev) => prev.map((q) => (q.id === questionId ? updated : q)));
      setEditingId(null);
      setEditText('');
    } catch (err) {
      handleAuthError(err, 'Could not update question.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    setBusyId(questionId);
    setError(null);
    try {
      await adminDeleteQuestion(token, questionId);
      setQuestions((prev) => prev.filter((q) => q.id !== questionId));
      setConfirmDeleteQId(null);
    } catch (err) {
      handleAuthError(err, 'Could not delete question.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteComment = async (questionId: string, commentId: string) => {
    setBusyId(commentId);
    setError(null);
    try {
      const updated = await adminDeleteComment(token, questionId, commentId);
      setQuestions((prev) => prev.map((q) => (q.id === questionId ? updated : q)));
    } catch (err) {
      handleAuthError(err, 'Could not delete comment.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
          Aj er Proshno
        </h2>
        <p className="mt-1 text-sm text-[var(--vk-muted)]">
          Post a new question, edit or delete existing ones, and moderate comments.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Create Question Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 p-4 sm:p-5 space-y-3"
      >
        <label
          htmlFor="vk-admin-new-question"
          className="block text-xs font-semibold uppercase tracking-wider text-[var(--vk-muted)]"
        >
          New Question
        </label>
        <textarea
          id="vk-admin-new-question"
          rows={3}
          required
          maxLength={MAX_QUESTION_TEXT_LENGTH}
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Ajke ki proshno korte chan?"
          className="w-full resize-none rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--vk-muted)] tabular-nums">
            {newText.length}/{MAX_QUESTION_TEXT_LENGTH}
          </span>
          <button
            type="submit"
            disabled={posting || newText.trim().length < 3}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--vk-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--vk-on-primary)] hover:bg-[var(--vk-primary-hover)] transition-all disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {posting ? 'Posting...' : 'Post Question'}
          </button>
        </div>
      </form>

      {/* Questions List */}
      {loading ? (
        <div className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/80 p-8 text-center text-sm text-[var(--vk-muted)]">
          Loading questions...
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/80 p-8 text-center">
          <p className="font-display text-base font-semibold text-[var(--vk-text)]">
            No questions posted yet
          </p>
          <p className="mt-1 text-xs text-[var(--vk-muted)]">
            Write a question above and it will appear instantly to all visitors.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => {
            const isEditing = editingId === q.id;
            const isExpanded = expandedQId === q.id;
            return (
              <motion.article
                key={q.id}
                layout
                className="rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--vk-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDate(q.createdAt)}
                  </span>
                  <span className="tabular-nums">
                    {q.totalReactions} reactions · {q.commentCount} comments
                  </span>
                </div>

                {isEditing ? (
                  <div className="space-y-2.5">
                    <textarea
                      rows={3}
                      maxLength={MAX_QUESTION_TEXT_LENGTH}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      aria-label="Edit question text"
                      className="w-full resize-none rounded-xl border border-[var(--vk-primary)]/50 bg-[var(--vk-bg-elevated)] px-3 py-2 text-sm text-[var(--vk-text)] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditText('');
                        }}
                        className="rounded-xl border border-[var(--vk-border)] px-3 py-1.5 text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-text)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingId === q.id || editText.trim().length < 3}
                        onClick={() => void handleSaveEdit(q.id)}
                        className="rounded-xl bg-[var(--vk-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--vk-on-primary)] disabled:opacity-50"
                      >
                        {savingId === q.id ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm sm:text-base font-semibold leading-relaxed text-[var(--vk-text)] whitespace-pre-wrap break-words">
                    {q.text}
                  </p>
                )}

                <div className="pt-2 border-t border-[var(--vk-border)]/70 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedQId(isExpanded ? null : q.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[var(--vk-primary)]" />
                    <span>Comments ({q.commentCount})</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isEditing}
                      onClick={() => {
                        setEditingId(q.id);
                        setEditText(q.text);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--vk-text)] hover:border-[var(--vk-primary)]/50 disabled:opacity-45"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>

                    {confirmDeleteQId === q.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === q.id}
                          onClick={() => void handleDeleteQuestion(q.id)}
                          className="rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQId(null)}
                          className="rounded-xl border border-[var(--vk-border)] px-2.5 py-1.5 text-xs text-[var(--vk-muted)] hover:text-[var(--vk-text)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === q.id}
                        onClick={() => setConfirmDeleteQId(q.id)}
                        aria-label="Delete question"
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--vk-muted)] hover:text-rose-300 hover:border-rose-500/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-2 space-y-2">
                    {q.comments.length === 0 ? (
                      <p className="text-xs text-[var(--vk-muted)] py-2">No comments yet.</p>
                    ) : (
                      q.comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-[var(--vk-border)]/70 bg-[var(--vk-bg-elevated)]/65 p-3 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[var(--vk-text)]">
                              {c.name}{' '}
                              <span className="font-normal text-[var(--vk-muted)]">
                                · {c.classYear} · {c.group}
                              </span>
                            </p>
                            <p className="mt-1 text-xs sm:text-sm text-[var(--vk-text)] whitespace-pre-wrap break-words">
                              {c.text}
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--vk-muted)] tabular-nums">
                              {c.totalReactions} reactions · {formatDate(c.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => void handleDeleteComment(q.id, c.id)}
                            aria-label="Delete comment"
                            className="shrink-0 inline-flex items-center justify-center rounded-lg border border-[var(--vk-border)] p-1.5 text-[var(--vk-muted)] hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
