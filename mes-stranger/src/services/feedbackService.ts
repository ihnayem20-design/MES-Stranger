import type {
  CommunityId,
  FeedbackCategory,
  FeedbackStatus,
} from '../types/veylora';

export interface ServerFeedbackItem {
  id: string;
  senderId: string;
  authorAlias: string;
  community: CommunityId;
  category: FeedbackCategory;
  rating?: number;
  message: string;
  status: FeedbackStatus;
  createdAt: string;
}

export interface AdminStatusResponse {
  configured: boolean;
  setupRequired: boolean;
  source: 'env' | 'claimed' | 'none';
  storageMode?: 'redis' | 'file' | 'unconfigured';
  authenticated: boolean;
  username: string | null;
}

export interface AdminAuthResponse {
  token: string;
  username: string;
  expiresAt: number;
}

export interface RatingSummary {
  totalRatings: number;
  averageStars: number | null;
  ratingPercent: number | null;
}

export async function fetchRatingSummary(): Promise<RatingSummary> {
  const res = await fetch('/api/rating-summary', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Could not load rating summary.');
  }
  try {
    return (await res.json()) as RatingSummary;
  } catch {
    throw new Error('Rating summary returned an invalid response.');
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === 'string' && body.error.trim().length > 0) {
      return body.error;
    }
  } catch {
    // Ignore non-JSON error responses.
  }
  return fallback;
}

export async function submitFeedback(params: {
  senderId: string;
  authorAlias: string;
  community: CommunityId;
  category: FeedbackCategory;
  rating: number | null;
  message: string;
}): Promise<string> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not send feedback right now.'));
  }

  const data = (await res.json()) as { id: string };
  return data.id;
}

export async function fetchAdminStatus(token: string | null): Promise<AdminStatusResponse> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch('/api/admin/status', { headers, cache: 'no-store' });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `Could not check admin status (HTTP ${res.status}).`));
  }
  try {
    return (await res.json()) as AdminStatusResponse;
  } catch {
    throw new Error('Admin server returned an invalid response. Please redeploy.');
  }
}

export async function setupAdminAccount(
  username: string,
  password: string,
): Promise<AdminAuthResponse> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not set up admin account.'));
  }
  return (await res.json()) as AdminAuthResponse;
}

export async function loginAdmin(
  username: string,
  password: string,
): Promise<AdminAuthResponse> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    const fallback =
      res.status === 401
        ? 'Invalid username or password.'
        : res.status === 404 || res.status === 405
          ? `Login server unavailable (HTTP ${res.status}). Please redeploy the site.`
          : `Could not reach login server (HTTP ${res.status}). Please try again.`;
    throw new Error(await parseErrorMessage(res, fallback));
  }
  try {
    return (await res.json()) as AdminAuthResponse;
  } catch {
    throw new Error('Login server returned an invalid response. Please redeploy.');
  }
}

export async function logoutAdmin(token: string): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function fetchFeedbackList(token: string): Promise<ServerFeedbackItem[]> {
  const res = await fetch('/api/admin/feedback', {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not load feedback comments.'));
  }

  const data = (await res.json()) as { items: ServerFeedbackItem[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function updateFeedbackStatus(
  token: string,
  feedbackId: string,
  status: FeedbackStatus,
): Promise<ServerFeedbackItem> {
  const res = await fetch(`/api/admin/feedback/${encodeURIComponent(feedbackId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });

  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not update comment status.'));
  }

  const data = (await res.json()) as { item: ServerFeedbackItem };
  return data.item;
}

export async function deleteFeedbackEntry(token: string, feedbackId: string): Promise<void> {
  const res = await fetch(`/api/admin/feedback/${encodeURIComponent(feedbackId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Could not delete comment.'));
  }
}
