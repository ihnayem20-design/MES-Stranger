import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Heart,
  Lightbulb,
  Lock,
  MessageCircleHeart,
  Send,
  Star,
  Wrench,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  type CommunityId,
  type FeedbackCategory,
} from '../types/veylora';
import { submitFeedback } from '../services/feedbackService';
import {
  FEEDBACK_ALIAS_MAX_LENGTH,
  FEEDBACK_COOLDOWN_MS,
  FEEDBACK_MAX_LENGTH,
  validateFeedbackInput,
} from '../utils/feedback';

interface FeedbackBoxProps {
  senderId: string;
  defaultAlias: string;
  community: CommunityId;
  onSubmitted?: () => void;
}

const CATEGORY_ICONS: Record<FeedbackCategory, typeof Heart> = {
  liked: Heart,
  bug: Wrench,
  suggestion: Lightbulb,
  thoughts: MessageCircleHeart,
};

export function FeedbackBox({
  senderId,
  defaultAlias,
  community,
  onSubmitted,
}: FeedbackBoxProps) {
  const [category, setCategory] = useState<FeedbackCategory>('liked');
  const [rating, setRating] = useState<number | null>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [authorAlias, setAuthorAlias] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSentAt, setLastSentAt] = useState<number>(0);

  const activeCategory =
    FEEDBACK_CATEGORIES.find((c) => c.id === category) ?? FEEDBACK_CATEGORIES[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const now = Date.now();
    if (now - lastSentAt < FEEDBACK_COOLDOWN_MS) {
      const waitSec = Math.ceil((FEEDBACK_COOLDOWN_MS - (now - lastSentAt)) / 1000);
      setError(`Please wait ${waitSec}s before sending another comment.`);
      return;
    }

    const check = validateFeedbackInput({
      authorAlias,
      fallbackAlias: defaultAlias,
      category,
      message,
      rating,
    });

    if (!check.valid) {
      setError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      await submitFeedback({
        senderId,
        authorAlias: check.authorAlias,
        community,
        category,
        rating: check.rating,
        message: check.message,
      });
      setLastSentAt(Date.now());
      setMessage('');
      setSubmitted(true);
      onSubmitted?.();
    } catch {
      setError('Could not send your feedback right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="feedback"
      className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-[var(--vk-border)]/70"
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
        className="grid gap-8 lg:grid-cols-12 lg:items-start"
      >
        {/* Left copy */}
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--vk-primary)]">
            Private Feedback
          </p>
          <h2 className="mt-3 font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
            Share what you loved, what to fix, or what&apos;s on your mind.
          </h2>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--vk-muted)]">
            Write in Bangla, Banglish, or English—no login needed. Your message goes directly to the
            site owner and is never shown publicly to anyone else.
          </p>

          <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-card)]/80 px-3.5 py-2 text-xs text-[var(--vk-muted)]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--vk-primary)]" />
            <span>100% private · Only the owner can read feedback</span>
          </div>
        </div>

        {/* Right card */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-[var(--vk-border)] bg-[var(--vk-card)]/90 p-5 sm:p-7 shadow-xl backdrop-blur-md vk-card-hover">
            <AnimatePresence mode="wait">
              {submitted ? (
                <motion.div
                  key="fb-done"
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.25 }}
                  className="py-8 text-center"
                >
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[var(--vk-text)]">
                    Thank you for sharing!
                  </h3>
                  <p className="mt-2 max-w-sm mx-auto text-sm leading-relaxed text-[var(--vk-muted)]">
                    Your comment was delivered privately to the MES Stranger owner. Nobody else can
                    view it.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="mt-6 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-5 py-2.5 text-sm font-medium text-[var(--vk-text)] hover:border-[var(--vk-primary)]/60 transition-colors"
                  >
                    Write another comment
                  </button>
                </motion.div>
              ) : (
                <motion.form
                  key="fb-form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onSubmit={(e) => void handleSubmit(e)}
                  className="space-y-4"
                >
                  {/* Category selector */}
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-muted)] mb-2">
                      Topic
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {FEEDBACK_CATEGORIES.map((item) => {
                        const Icon = CATEGORY_ICONS[item.id];
                        const active = category === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setCategory(item.id)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap ${
                              active
                                ? 'border-[var(--vk-primary)] bg-[var(--vk-primary)] text-[var(--vk-on-primary)]'
                                : 'border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] text-[var(--vk-muted)] hover:text-[var(--vk-text)] hover:border-[var(--vk-primary)]/45'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Name & Rating row */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="vk-feedback-alias"
                        className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5"
                      >
                        Name or Alias (optional)
                      </label>
                      <input
                        id="vk-feedback-alias"
                        type="text"
                        maxLength={FEEDBACK_ALIAS_MAX_LENGTH}
                        value={authorAlias}
                        onChange={(e) => setAuthorAlias(e.target.value)}
                        placeholder={defaultAlias || 'Anonymous'}
                        className="w-full rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5">
                        Experience Rating (optional)
                      </span>
                      <div className="flex h-[42px] items-center gap-1 rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const filled = (hoverRating ?? rating ?? 0) >= star;
                          return (
                            <button
                              key={star}
                              type="button"
                              aria-label={`Rate ${star} out of 5`}
                              onMouseEnter={() => setHoverRating(star)}
                              onMouseLeave={() => setHoverRating(null)}
                              onClick={() => setRating((prev) => (prev === star ? null : star))}
                              className="p-1 rounded-md transition-transform hover:scale-110 active:scale-95"
                            >
                              <Star
                                className={`h-4 w-4 transition-colors ${
                                  filled
                                    ? 'fill-[var(--vk-primary)] text-[var(--vk-primary)]'
                                    : 'text-[var(--vk-muted)]/50'
                                }`}
                              />
                            </button>
                          );
                        })}
                        <span className="ml-auto text-xs font-mono-num text-[var(--vk-muted)]">
                          {rating ? `${rating}/5` : 'Skip'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Message */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="vk-feedback-message"
                        className="text-xs font-medium text-[var(--vk-muted)]"
                      >
                        Your Message
                      </label>
                      <span className="text-[11px] font-mono-num text-[var(--vk-muted)]">
                        {message.length}/{FEEDBACK_MAX_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="vk-feedback-message"
                      rows={4}
                      maxLength={FEEDBACK_MAX_LENGTH}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={activeCategory.placeholder}
                      className="w-full resize-none rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg-elevated)] px-3.5 py-3 text-sm leading-relaxed text-[var(--vk-text)] placeholder:text-[var(--vk-muted)]/60 focus:border-[var(--vk-primary)] focus:outline-none transition-colors"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300"
                    >
                      {error}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[var(--vk-muted)]">
                      Only visible inside the owner&apos;s private Admin Panel.
                    </span>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--vk-primary)] px-6 py-2.5 text-sm font-semibold text-[var(--vk-on-primary)] transition-all hover:bg-[var(--vk-primary-hover)] active:scale-[0.98] disabled:opacity-60 vk-glow-button whitespace-nowrap shrink-0"
                    >
                      <Send className="h-4 w-4" />
                      {submitting ? 'Sending...' : 'Send Privately'}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
