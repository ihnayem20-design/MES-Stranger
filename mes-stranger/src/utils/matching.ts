import type { CommunityId } from '../types/veylora';

export interface QueueCandidate {
  uid: string;
  alias: string;
  community: CommunityId;
  language: string;
  interests: string[];
  status: 'waiting' | 'matched';
}

export interface MatchSelection {
  candidate: QueueCandidate;
  sharedInterests: string[];
  score: number;
}

const ADJECTIVES = [
  'Calm', 'Quiet', 'Nova', 'Azure', 'Echo', 'Lumen', 'Mist',
  'Drift', 'Sky', 'Solis', 'Prism', 'North', 'Still', 'Breeze',
];

const NOUNS = [
  'Traveler', 'Listener', 'Voyager', 'Dreamer', 'Writer', 'Thinker',
  'Spark', 'Cloud', 'Harbor', 'Lantern', 'Pulse', 'Horizon',
];

/**
 * Generates a deterministic anonymous alias from a UID (no PII exposed).
 */
export function generateAnonymousAlias(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const adj = ADJECTIVES[hash % ADJECTIVES.length];
  const noun = NOUNS[(hash >>> 4) % NOUNS.length];
  const num = (hash % 899) + 100;
  return `${adj} ${noun} ${num}`.slice(0, 40);
}

/**
 * Generates a Firestore-safe room ID matching ^[a-zA-Z0-9_\-]+$.
 */
export function generateSafeRoomId(prefix: string = 'vk'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'vk';
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${timePart}_${randPart}`.slice(0, 64);
}

/**
 * Generates a Firestore-safe anonymous guest ID matching ^g_[a-zA-Z0-9_\-]{8,64}$.
 */
export function generateGuestUid(): string {
  const t = Date.now().toString(36);
  const r1 = Math.random().toString(36).slice(2, 10);
  const r2 = Math.random().toString(36).slice(2, 8);
  return `g_${t}_${r1}${r2}`.slice(0, 48);
}

/**
 * Returns normalized shared interests capped at 5 items.
 */
export function computeSharedInterests(a: string[], b: string[]): string[] {
  const setB = new Set(b.map((item) => item.trim().toLowerCase()));
  const shared: string[] = [];
  for (const item of a) {
    const clean = item.trim();
    if (clean && setB.has(clean.toLowerCase()) && !shared.includes(clean)) {
      shared.push(clean);
      if (shared.length >= 5) break;
    }
  }
  return shared;
}

/**
 * Selects the best compatible peer from the waiting queue while excluding
 * self, already-matched entries, and blocked user IDs.
 */
export function pickBestMatch(
  selfUid: string,
  selfCommunity: CommunityId,
  selfLanguage: string,
  selfInterests: string[],
  candidates: QueueCandidate[],
  blockedIds: Set<string>,
): MatchSelection | null {
  let best: MatchSelection | null = null;

  for (const candidate of candidates) {
    if (candidate.status !== 'waiting') continue;
    if (candidate.uid === selfUid) continue;
    if (blockedIds.has(candidate.uid)) continue;
    if (candidate.community !== selfCommunity) continue;

    const languageMatch =
      selfLanguage === 'Any Language' ||
      candidate.language === 'Any Language' ||
      candidate.language.toLowerCase() === selfLanguage.toLowerCase();

    if (!languageMatch) continue;

    const sharedInterests = computeSharedInterests(selfInterests, candidate.interests);
    const exactLangBonus =
      selfLanguage !== 'Any Language' &&
      candidate.language.toLowerCase() === selfLanguage.toLowerCase()
        ? 3
        : 1;
    const score = exactLangBonus + sharedInterests.length * 4;

    if (!best || score > best.score) {
      best = { candidate, sharedInterests, score };
    }
  }

  return best;
}
