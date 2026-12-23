export const SAVED_CHATS_STORAGE_KEY = 'vk_saved_chats_v1';
export const SAVED_CHATS_DAILY_KEY = 'vk_saved_chats_daily_v1';
export const SAVED_CHAT_TTL_MS = 72 * 60 * 60 * 1000;
export const MAX_SAVES_PER_DAY = 5;

export interface SavedChatMessage {
  id: string;
  sender: 'me' | 'stranger';
  text: string;
  timeLabel?: string;
}

export interface SavedChatRecord {
  id: string;
  roomId: string;
  title: string;
  partnerAlias: string;
  communityLabel: string;
  savedAt: number;
  expiresAt: number;
  messages: SavedChatMessage[];
}

interface DailySaveCounter {
  dateKey: string;
  count: number;
}

export function getLocalDateKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatSavedChatTitle(savedAt: number): string {
  try {
    const time = new Date(savedAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `Chat at ${time}`;
  } catch {
    return 'Saved chat';
  }
}

export function formatDeletesIn(expiresAt: number, now = Date.now()): string {
  const remainingMs = Math.max(0, expiresAt - now);
  const hours = Math.floor(remainingMs / (60 * 60 * 1000));
  if (hours >= 1) return `deletes in ${hours} h`;
  const mins = Math.max(1, Math.ceil(remainingMs / (60 * 1000)));
  return `deletes in ${mins} m`;
}

export function pruneExpiredChats(
  chats: SavedChatRecord[],
  now = Date.now(),
): SavedChatRecord[] {
  return chats
    .filter(
      (c) =>
        c &&
        typeof c.id === 'string' &&
        typeof c.expiresAt === 'number' &&
        c.expiresAt > now &&
        Array.isArray(c.messages),
    )
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function loadSavedChats(now = Date.now()): SavedChatRecord[] {
  try {
    const raw = window.localStorage.getItem(SAVED_CHATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedChatRecord[];
    if (!Array.isArray(parsed)) return [];
    const active = pruneExpiredChats(parsed, now);
    if (active.length !== parsed.length) {
      window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(active));
    }
    return active;
  } catch {
    return [];
  }
}

export function getSavesUsedToday(now = Date.now()): number {
  const today = getLocalDateKey(now);
  try {
    const raw = window.localStorage.getItem(SAVED_CHATS_DAILY_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Partial<DailySaveCounter>;
    if (parsed.dateKey === today && typeof parsed.count === 'number' && parsed.count >= 0) {
      return Math.min(MAX_SAVES_PER_DAY, Math.floor(parsed.count));
    }
    return 0;
  } catch {
    return 0;
  }
}

export function getSavesLeftToday(now = Date.now()): number {
  return Math.max(0, MAX_SAVES_PER_DAY - getSavesUsedToday(now));
}

export function saveChatLocally(
  params: {
    roomId: string;
    partnerAlias: string;
    communityLabel: string;
    messages: SavedChatMessage[];
  },
  now = Date.now(),
): { ok: true; record: SavedChatRecord; remainingToday: number } | { ok: false; reason: 'limit' | 'storage' } {
  const existing = loadSavedChats(now);
  const alreadySaved = existing.find((c) => c.roomId === params.roomId);
  if (alreadySaved) {
    return { ok: true, record: alreadySaved, remainingToday: getSavesLeftToday(now) };
  }

  const used = getSavesUsedToday(now);
  if (used >= MAX_SAVES_PER_DAY) {
    return { ok: false, reason: 'limit' };
  }

  const record: SavedChatRecord = {
    id: `sc_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    roomId: params.roomId,
    title: formatSavedChatTitle(now),
    partnerAlias: params.partnerAlias || 'Stranger',
    communityLabel: params.communityLabel || 'Worldwide',
    savedAt: now,
    expiresAt: now + SAVED_CHAT_TTL_MS,
    messages: params.messages.slice(-500),
  };

  try {
    const nextList = [record, ...existing].slice(0, 20);
    window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(nextList));
    const counter: DailySaveCounter = {
      dateKey: getLocalDateKey(now),
      count: used + 1,
    };
    window.localStorage.setItem(SAVED_CHATS_DAILY_KEY, JSON.stringify(counter));
    return { ok: true, record, remainingToday: Math.max(0, MAX_SAVES_PER_DAY - (used + 1)) };
  } catch {
    return { ok: false, reason: 'storage' };
  }
}

export function deleteSavedChat(id: string, now = Date.now()): SavedChatRecord[] {
  const next = loadSavedChats(now).filter((c) => c.id !== id);
  try {
    window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors.
  }
  return next;
}

export function deleteAllSavedChats(): void {
  try {
    window.localStorage.removeItem(SAVED_CHATS_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
