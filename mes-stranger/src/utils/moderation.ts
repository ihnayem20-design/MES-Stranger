export const MAX_MESSAGE_LENGTH = 1000;

export interface ModerationResult {
  allowed: boolean;
  sanitizedText: string;
  blockedReason?: string;
  piiWarnings: string[];
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_REGEX = /(?:\+?\d[\d\s\-().]{7,}\d)/;
const URL_REGEX = /(?:https?:\/\/|www\.)\S+/i;
const HANDLE_REGEX = /(?:^|\s)@[a-zA-Z0-9_]{3,}/;

const SEVERE_BLOCK_TERMS = [
  'kys',
  'kill yourself',
  'doxx',
  'send nudes',
];

/**
 * Strips invisible control characters and trims excessive whitespace
 * while preserving legitimate line breaks and Unicode scripts (e.g. Bengali).
 */
export function sanitizeMessageText(raw: string): string {
  const withoutControl = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return withoutControl.trim().slice(0, MAX_MESSAGE_LENGTH);
}

/**
 * Detects potential personal contact details inside outgoing text so
 * users can avoid accidentally exposing private contact information.
 */
export function detectPersonalInfo(text: string): string[] {
  const warnings: string[] = [];
  if (EMAIL_REGEX.test(text)) warnings.push('email address');
  if (PHONE_REGEX.test(text)) warnings.push('phone number');
  if (URL_REGEX.test(text)) warnings.push('external link');
  if (HANDLE_REGEX.test(text)) warnings.push('social handle');
  return warnings;
}

/**
 * Validates and moderates an outgoing message before sending to Firestore.
 */
export function moderateMessage(raw: string, checkPii: boolean = true): ModerationResult {
  const sanitizedText = sanitizeMessageText(raw);
  if (!sanitizedText) {
    return {
      allowed: false,
      sanitizedText: '',
      blockedReason: 'Message cannot be empty.',
      piiWarnings: [],
    };
  }

  if (raw.trim().length > MAX_MESSAGE_LENGTH) {
    return {
      allowed: false,
      sanitizedText,
      blockedReason: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
      piiWarnings: [],
    };
  }

  const lower = sanitizedText.toLowerCase();
  const matchedSevere = SEVERE_BLOCK_TERMS.find((term) => lower.includes(term));
  if (matchedSevere) {
    return {
      allowed: false,
      sanitizedText,
      blockedReason: 'Message blocked by community safety filter.',
      piiWarnings: [],
    };
  }

  const piiWarnings = checkPii ? detectPersonalInfo(sanitizedText) : [];
  return {
    allowed: true,
    sanitizedText,
    piiWarnings,
  };
}

/**
 * Enforces anti-spam rate limiting: max 5 messages per 4-second window,
 * plus a 350ms minimum spacing between consecutive sends.
 */
export function checkSpamRateLimit(
  recentTimestamps: number[],
  now: number,
  windowMs: number = 4000,
  maxInWindow: number = 5,
  minSpacingMs: number = 350,
): RateLimitResult {
  const active = recentTimestamps.filter((ts) => now - ts < windowMs);
  if (active.length > 0) {
    const latest = active[active.length - 1];
    const delta = now - latest;
    if (delta < minSpacingMs) {
      return { allowed: false, retryAfterMs: minSpacingMs - delta };
    }
  }

  if (active.length >= maxInWindow) {
    const oldest = active[0];
    return { allowed: false, retryAfterMs: Math.max(250, windowMs - (now - oldest)) };
  }

  return { allowed: true, retryAfterMs: 0 };
}

/**
 * Formats a clean short timestamp (e.g. "2:45 PM") for chat message bubbles.
 */
export function formatMessageTime(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const ALLOWED_REACTION_SET = new Set(['❤️', '😂', '😮', '😢', '👍', '🙏', '😊']);

/**
 * Validates that a reaction emoji belongs to the curated allowed set.
 */
export function isValidReactionEmoji(emoji: string): boolean {
  return ALLOWED_REACTION_SET.has(emoji);
}

export interface TranscriptMessage {
  senderId: string;
  senderAlias: string;
  text: string;
  timeLabel?: string;
}

/**
 * Formats a conversation into a clean plain-text transcript for local download.
 */
export function formatTranscriptForSave(
  messages: TranscriptMessage[],
  selfUid: string,
  partnerAlias: string,
  communityLabel: string,
): string {
  const header = [
    'MES Stranger — Saved Conversation',
    `Community: ${communityLabel}`,
    `Partner: ${partnerAlias}`,
    `Saved: ${new Date().toLocaleString()}`,
    '----------------------------------------',
  ];

  if (messages.length === 0) {
    return [...header, '(No messages in this conversation.)'].join('\n');
  }

  const lines = messages.map((m) => {
    const speaker = m.senderId === selfUid ? 'You' : m.senderAlias || partnerAlias;
    const prefix = m.timeLabel ? `[${m.timeLabel}] ` : '';
    return `${prefix}${speaker}: ${m.text}`;
  });

  return [...header, ...lines].join('\n');
}
