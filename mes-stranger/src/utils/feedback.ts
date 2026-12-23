import type { FeedbackCategory } from '../types/veylora';

export const FEEDBACK_MAX_LENGTH = 1000;
export const FEEDBACK_ALIAS_MAX_LENGTH = 40;
export const FEEDBACK_COOLDOWN_MS = 15_000;

export const ALLOWED_FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'liked',
  'bug',
  'suggestion',
  'thoughts',
];

export function sanitizeFeedbackText(input: string, maxLen = FEEDBACK_MAX_LENGTH): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function generateFeedbackId(): string {
  const ts = Date.now().toString(36);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 16);
  return `fb_${ts}_${rand}`;
}

export interface FeedbackValidationResult {
  valid: boolean;
  error: string | null;
  authorAlias: string;
  message: string;
  rating: number | null;
}

export function validateFeedbackInput(params: {
  authorAlias: string;
  fallbackAlias: string;
  category: string;
  message: string;
  rating: number | null;
}): FeedbackValidationResult {
  const cleanMsg = sanitizeFeedbackText(params.message, FEEDBACK_MAX_LENGTH);
  if (cleanMsg.length < 3) {
    return {
      valid: false,
      error: 'Please write at least 3 characters before sending.',
      authorAlias: '',
      message: cleanMsg,
      rating: null,
    };
  }

  if (!ALLOWED_FEEDBACK_CATEGORIES.includes(params.category as FeedbackCategory)) {
    return {
      valid: false,
      error: 'Please choose a valid feedback topic.',
      authorAlias: '',
      message: cleanMsg,
      rating: null,
    };
  }

  const rawAlias = sanitizeFeedbackText(params.authorAlias, FEEDBACK_ALIAS_MAX_LENGTH);
  const fallback = sanitizeFeedbackText(params.fallbackAlias, FEEDBACK_ALIAS_MAX_LENGTH);
  const finalAlias = rawAlias || fallback || 'Anonymous';

  let cleanRating: number | null = null;
  if (typeof params.rating === 'number' && Number.isFinite(params.rating)) {
    const rounded = Math.round(params.rating);
    if (rounded >= 1 && rounded <= 5) cleanRating = rounded;
  }

  return {
    valid: true,
    error: null,
    authorAlias: finalAlias,
    message: cleanMsg,
    rating: cleanRating,
  };
}
