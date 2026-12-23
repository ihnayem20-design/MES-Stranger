import type {
  DailyQuestionItem,
  QuestionCommentItem,
  QuestionReactionEmoji,
} from '../types/veylora';

const VOTER_STORAGE_KEY = 'vk_question_voter_id_v1';
const PROFILE_STORAGE_KEY = 'vk_question_comment_profile_v1';

export interface SavedCommenterProfile {
  name: string;
  classYear: string;
  group: string;
}

export function getOrCreateVoterId(): string {
  try {
    const existing = window.localStorage.getItem(VOTER_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const next = `qv_${rand.slice(0, 32)}`;
    window.localStorage.setItem(VOTER_STORAGE_KEY, next);
    return next;
  } catch {
    return `qv_mem_${Math.random().toString(36).slice(2, 14)}`;
  }
}

export function loadSavedCommenterProfile(): SavedCommenterProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { name: '', classYear: '', group: '' };
    const parsed = JSON.parse(raw) as Partial<SavedCommenterProfile>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name.slice(0, 50) : '',
      classYear: typeof parsed.classYear === 'string' ? parsed.classYear.slice(0, 40) : '',
      group: typeof parsed.group === 'string' ? parsed.group.slice(0, 40) : '',
    };
  } catch {
    return { name: '', classYear: '', group: '' };
  }
}

export function saveCommenterProfile(profile: SavedCommenterProfile): void {
  try {
    window.localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        name: profile.name.trim().slice(0, 50),
        classYear: profile.classYear.trim().slice(0, 40),
        group: profile.group.trim().slice(0, 40),
      }),
    );
  } catch {
    // Ignore storage write errors.
  }
}

/**
 * Selects the comment with the highest reaction count (must have at least 1 reaction).
 * Ties are broken by earliest creation time so the first popular answer stays on top.
 */
export function pickTopComment(
  comments: QuestionCommentItem[],
): QuestionCommentItem | null {
  let best: QuestionCommentItem | null = null;
  for (const comment of comments) {
    if (comment.totalReactions <= 0) continue;
    if (!best) {
      best = comment;
      continue;
    }
    if (comment.totalReactions > best.totalReactions) {
      best = comment;
    } else if (
      comment.totalReactions === best.totalReactions &&
      Date.parse(comment.createdAt) < Date.parse(best.createdAt)
    ) {
      best = comment;
    }
  }
  return best;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Ignore JSON parse failures.
  }
  return fallback;
}

export async function fetchQuestions(voterId?: string): Promise<DailyQuestionItem[]> {
  const qs = voterId ? `?voterId=${encodeURIComponent(voterId)}` : '';
  const res = await fetch(`/api/questions${qs}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not load questions right now.'));
  }
  try {
    const data = (await res.json()) as { items?: DailyQuestionItem[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    throw new Error('Questions server returned an invalid response. Please refresh.');
  }
}

export async function submitQuestionComment(
  questionId: string,
  payload: { name: string; classYear: string; group: string; text: string; voterId?: string },
): Promise<DailyQuestionItem> {
  const res = await fetch(`/api/questions/${encodeURIComponent(questionId)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not post your answer right now.'));
  }
  const data = (await res.json()) as { item: DailyQuestionItem };
  return data.item;
}

export async function reactToQuestion(
  questionId: string,
  voterId: string,
  emoji: QuestionReactionEmoji,
): Promise<DailyQuestionItem> {
  const res = await fetch(`/api/questions/${encodeURIComponent(questionId)}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voterId, emoji }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not update reaction.'));
  }
  const data = (await res.json()) as { item: DailyQuestionItem };
  return data.item;
}

export async function reactToComment(
  questionId: string,
  commentId: string,
  voterId: string,
  emoji: QuestionReactionEmoji,
): Promise<DailyQuestionItem> {
  const res = await fetch(
    `/api/questions/${encodeURIComponent(questionId)}/comments/${encodeURIComponent(commentId)}/react`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voterId, emoji }),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not update reaction.'));
  }
  const data = (await res.json()) as { item: DailyQuestionItem };
  return data.item;
}

export function subscribeToQuestionsStream(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let closed = false;
  let source: EventSource | null = null;
  let pollTimer: number | null = null;
  let sseFailures = 0;

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPolling = () => {
    if (closed || pollTimer !== null) return;
    pollTimer = window.setInterval(() => {
      if (closed || document.visibilityState !== 'visible') return;
      onUpdate();
    }, 8000);
  };

  const handleVisibility = () => {
    if (!closed && document.visibilityState === 'visible') {
      onUpdate();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  // On serverless hosts (e.g. Vercel), /api/questions/stream returns 204 so EventSource closes;
  // automatically switch to lightweight visibility-aware polling so live updates always work.
  if (typeof EventSource !== 'undefined') {
    source = new EventSource('/api/questions/stream');
    const handler = (event: MessageEvent) => {
      sseFailures = 0;
      stopPolling();
      try {
        const parsed = JSON.parse(event.data) as { type?: string };
        if (parsed.type === 'questions_updated') {
          onUpdate();
        }
      } catch {
        // Ignore malformed events.
      }
    };
    const onError = () => {
      sseFailures += 1;
      startPolling();
      if (sseFailures >= 2 && source) {
        source.removeEventListener('message', handler);
        source.removeEventListener('error', onError);
        source.close();
        source = null;
      }
    };
    source.addEventListener('message', handler);
    source.addEventListener('error', onError);
  } else {
    startPolling();
  }

  return () => {
    closed = true;
    stopPolling();
    document.removeEventListener('visibilitychange', handleVisibility);
    if (source) {
      source.close();
      source = null;
    }
  };
}

// --- Admin-only API helpers (enforced server-side via requireAdmin) ---
export async function adminCreateQuestion(
  token: string,
  text: string,
): Promise<DailyQuestionItem> {
  const res = await fetch('/api/admin/questions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text }),
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not post question.'));
  }
  const data = (await res.json()) as { item: DailyQuestionItem };
  return data.item;
}

export async function adminUpdateQuestion(
  token: string,
  questionId: string,
  text: string,
): Promise<DailyQuestionItem> {
  const res = await fetch(`/api/admin/questions/${encodeURIComponent(questionId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text }),
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not update question.'));
  }
  const data = (await res.json()) as { item: DailyQuestionItem };
  return data.item;
}

export async function adminDeleteQuestion(token: string, questionId: string): Promise<void> {
  const res = await fetch(`/api/admin/questions/${encodeURIComponent(questionId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not delete question.'));
  }
}

export async function adminDeleteComment(
  token: string,
  questionId: string,
  commentId: string,
): Promise<DailyQuestionItem> {
  const res = await fetch(
    `/api/admin/questions/${encodeURIComponent(questionId)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not delete comment.'));
  }
  const data = (await res.json()) as { item: DailyQuestionItem };
  return data.item;
}
