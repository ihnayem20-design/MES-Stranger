import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const FEEDBACK_FILE = path.resolve(DATA_DIR, 'feedback.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const QUESTIONS_FILE = path.resolve(DATA_DIR, 'questions.json');

const KV_FEEDBACK_KEY = 'mes_stranger:feedback:v1';
const KV_QUESTIONS_KEY = 'mes_stranger:questions:v1';
const KV_ADMIN_AUTH_KEY = 'mes_stranger:admin_auth:v1';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const FEEDBACK_WINDOW_MS = 60 * 1000;
const FEEDBACK_MAX_PER_WINDOW = 6;
const QUESTION_COMMENT_WINDOW_MS = 60 * 1000;
const QUESTION_COMMENT_MAX_PER_WINDOW = 12;
const QUESTION_REACT_WINDOW_MS = 60 * 1000;
const QUESTION_REACT_MAX_PER_WINDOW = 60;
const MAX_SSE_CLIENTS = 200;

const ALLOWED_CATEGORIES = new Set(['liked', 'bug', 'suggestion', 'thoughts']);
const ALLOWED_COMMUNITIES = new Set(['worldwide', 'bangladesh']);
const ALLOWED_STATUSES = new Set(['new', 'reviewed']);
const QUESTION_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢'] as const;
const ALLOWED_QUESTION_REACTIONS = new Set<string>(QUESTION_REACTION_EMOJIS);
const SAFE_VOTER_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;

const IS_VERCEL = Boolean(process.env.VERCEL);

interface StoredAdminCredential {
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface StoredFeedbackEntry {
  id: string;
  senderId: string;
  authorAlias: string;
  community: 'worldwide' | 'bangladesh';
  category: 'liked' | 'bug' | 'suggestion' | 'thoughts';
  rating?: number;
  message: string;
  status: 'new' | 'reviewed';
  createdAt: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

interface StoredQuestionComment {
  id: string;
  name: string;
  classYear: string;
  group: string;
  text: string;
  reactions: Record<string, string>;
  createdAt: string;
}

interface StoredQuestion {
  id: string;
  text: string;
  reactions: Record<string, string>;
  comments: StoredQuestionComment[];
  createdAt: string;
  updatedAt: string;
}

interface TokenPayload {
  u: string;
  exp: number;
  n: string;
}

const revokedTokens = new Set<string>();
const loginAttempts = new Map<string, RateBucket>();
const feedbackRates = new Map<string, RateBucket>();
const questionCommentRates = new Map<string, RateBucket>();
const questionReactRates = new Map<string, RateBucket>();
const questionSseClients = new Set<Response>();

function normalizeEnvSecret(raw: string | undefined): string {
  let val = (raw ?? '').trim();
  if (
    val.length >= 2 &&
    ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

function getRedisConfig(): { url: string; token: string } | null {
  const url = normalizeEnvSecret(
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
  ).replace(/\/+$/, '');
  const token = normalizeEnvSecret(
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
  );
  if (url.startsWith('https://') && token.length > 0) {
    return { url, token };
  }
  return null;
}

function getStorageMode(): 'redis' | 'file' | 'unconfigured' {
  if (getRedisConfig()) return 'redis';
  if (!IS_VERCEL) return 'file';
  return 'unconfigured';
}

async function redisGetJson<T>(key: string): Promise<T | null> {
  const cfg = getRedisConfig();
  if (!cfg) return null;
  const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${cfg.token}` },
  });
  if (!res.ok) {
    throw new Error(`Storage read failed (${res.status}).`);
  }
  const body = (await res.json()) as { result?: string | null };
  if (typeof body.result !== 'string' || !body.result) return null;
  return JSON.parse(body.result) as T;
}

async function redisSetJson(key: string, value: unknown): Promise<void> {
  const cfg = getRedisConfig();
  if (!cfg) {
    throw new Error('Persistent storage is not configured.');
  }
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', key, JSON.stringify(value)]),
  });
  if (!res.ok) {
    throw new Error(`Storage write failed (${res.status}).`);
  }
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDataDir();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  const tmpPath = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, resolved);
}

function readLocalJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function readFeedbackStore(): Promise<StoredFeedbackEntry[]> {
  const mode = getStorageMode();
  if (mode === 'redis') {
    const parsed = await redisGetJson<unknown>(KV_FEEDBACK_KEY);
    return Array.isArray(parsed) ? (parsed as StoredFeedbackEntry[]) : [];
  }
  if (mode === 'file') {
    const parsed = readLocalJson<unknown>(FEEDBACK_FILE);
    return Array.isArray(parsed) ? (parsed as StoredFeedbackEntry[]) : [];
  }
  return [];
}

async function writeFeedbackStore(items: StoredFeedbackEntry[]): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'redis') {
    await redisSetJson(KV_FEEDBACK_KEY, items);
    return;
  }
  if (mode === 'file') {
    writeJsonAtomic(FEEDBACK_FILE, items);
    return;
  }
  throw new StorageNotConfiguredError();
}

function normalizeQuestions(parsed: unknown): StoredQuestion[] {
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (q): q is StoredQuestion =>
        Boolean(q) &&
        typeof q === 'object' &&
        typeof (q as StoredQuestion).id === 'string' &&
        typeof (q as StoredQuestion).text === 'string' &&
        Array.isArray((q as StoredQuestion).comments),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

async function readQuestionsStore(): Promise<StoredQuestion[]> {
  const mode = getStorageMode();
  if (mode === 'redis') {
    return normalizeQuestions(await redisGetJson<unknown>(KV_QUESTIONS_KEY));
  }
  if (mode === 'file') {
    return normalizeQuestions(readLocalJson<unknown>(QUESTIONS_FILE));
  }
  return [];
}

async function writeQuestionsStore(items: StoredQuestion[]): Promise<void> {
  const mode = getStorageMode();
  if (mode === 'redis') {
    await redisSetJson(KV_QUESTIONS_KEY, items);
    return;
  }
  if (mode === 'file') {
    writeJsonAtomic(QUESTIONS_FILE, items);
    return;
  }
  throw new StorageNotConfiguredError();
}

async function readSavedAdminCred(): Promise<StoredAdminCredential | null> {
  const mode = getStorageMode();
  const parsed =
    mode === 'redis'
      ? await redisGetJson<Partial<StoredAdminCredential>>(KV_ADMIN_AUTH_KEY)
      : mode === 'file'
        ? readLocalJson<Partial<StoredAdminCredential>>(ADMIN_AUTH_FILE)
        : null;

  if (
    parsed &&
    typeof parsed.username === 'string' &&
    parsed.username.trim().length > 0 &&
    typeof parsed.salt === 'string' &&
    typeof parsed.passwordHash === 'string'
  ) {
    return {
      username: parsed.username,
      salt: parsed.salt,
      passwordHash: parsed.passwordHash,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
    };
  }
  return null;
}

class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      'Persistent storage is not connected on Vercel yet. Please add free Upstash Redis in Vercel Storage (UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN) and redeploy.',
    );
    this.name = 'StorageNotConfiguredError';
  }
}

function getEnvAdminCred(): { username: string; password: string } | null {
  const username = normalizeEnvSecret(process.env.ADMIN_USERNAME);
  const password = normalizeEnvSecret(process.env.ADMIN_PASSWORD);
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function hashPassword(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
}

function safeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyPasswordHash(password: string, saltHex: string, expectedHex: string): boolean {
  const derived = hashPassword(password, saltHex);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function getSigningSecret(): Promise<Buffer | null> {
  const explicit = normalizeEnvSecret(process.env.ADMIN_SESSION_SECRET);
  if (explicit.length >= 16) {
    return crypto.createHash('sha256').update(explicit, 'utf8').digest();
  }
  const envCred = getEnvAdminCred();
  if (envCred) {
    return crypto
      .createHash('sha256')
      .update(`mes-stranger-hmac-v1\0${envCred.username}\0${envCred.password}`, 'utf8')
      .digest();
  }
  const savedCred = await readSavedAdminCred();
  if (savedCred) {
    return crypto
      .createHash('sha256')
      .update(`mes-stranger-hmac-v1\0${savedCred.salt}\0${savedCred.passwordHash}`, 'utf8')
      .digest();
  }
  return null;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function signTokenPayload(payload: TokenPayload, secret: Buffer): string {
  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

async function createAdminSession(username: string): Promise<{ token: string; expiresAt: number }> {
  const secret = await getSigningSecret();
  if (!secret) {
    throw new Error('Admin signing secret is unavailable.');
  }
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload: TokenPayload = {
    u: username,
    exp: expiresAt,
    n: crypto.randomBytes(12).toString('base64url'),
  };
  return { token: signTokenPayload(payload, secret), expiresAt };
}

async function verifyAdminToken(token: string | null): Promise<TokenPayload | null> {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const secret = await getSigningSecret();
  if (!secret) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (
      typeof parsed.u !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function summarizeReactions(
  reactions: Record<string, string> | undefined,
  voterId: string | null,
): {
  reactionCounts: Record<string, number>;
  totalReactions: number;
  myReaction: string | null;
} {
  const counts: Record<string, number> = {};
  for (const emoji of QUESTION_REACTION_EMOJIS) {
    counts[emoji] = 0;
  }
  let total = 0;
  let myReaction: string | null = null;

  if (reactions && typeof reactions === 'object') {
    for (const [key, emoji] of Object.entries(reactions)) {
      if (typeof emoji === 'string' && ALLOWED_QUESTION_REACTIONS.has(emoji)) {
        counts[emoji] = (counts[emoji] ?? 0) + 1;
        total += 1;
        if (voterId && key === voterId) {
          myReaction = emoji;
        }
      }
    }
  }

  return { reactionCounts: counts, totalReactions: total, myReaction };
}

function toPublicQuestion(q: StoredQuestion, voterId: string | null) {
  const qStats = summarizeReactions(q.reactions, voterId);
  const comments = q.comments
    .map((c) => {
      const cStats = summarizeReactions(c.reactions, voterId);
      return {
        id: c.id,
        name: c.name,
        classYear: c.classYear,
        group: c.group,
        text: c.text,
        createdAt: c.createdAt,
        ...cStats,
      };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return {
    id: q.id,
    text: q.text,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    commentCount: comments.length,
    ...qStats,
    comments,
  };
}

function broadcastQuestionsUpdated(): void {
  const payload = `data: ${JSON.stringify({ type: 'questions_updated', at: Date.now() })}\n\n`;
  for (const client of questionSseClients) {
    try {
      client.write(payload);
    } catch {
      questionSseClients.delete(client);
    }
  }
}

function toggleReactionOnMap(
  reactions: Record<string, string> | undefined,
  voterId: string,
  emoji: string,
): Record<string, string> {
  const next: Record<string, string> =
    reactions && typeof reactions === 'object' ? { ...reactions } : {};
  if (next[voterId] === emoji) {
    delete next[voterId];
  } else {
    next[voterId] = emoji;
  }
  return next;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function checkRateLimit(
  buckets: Map<string, RateBucket>,
  key: string,
  max: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= max) {
    return false;
  }
  current.count += 1;
  return true;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length >= 20 ? token : null;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

function wrapAsync(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  void verifyAdminToken(token)
    .then((session) => {
      if (!session || !token) {
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return;
      }
      (req as Request & { adminUsername?: string; adminToken?: string }).adminUsername = session.u;
      (req as Request & { adminUsername?: string; adminToken?: string }).adminToken = token;
      next();
    })
    .catch(next);
}

export function attachApiRoutes(app: express.Express): void {
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      storage: getStorageMode(),
      adminConfigured: Boolean(getEnvAdminCred()),
    });
  });

  app.get(
    '/api/admin/status',
    wrapAsync(async (req: Request, res: Response) => {
      const envCred = getEnvAdminCred();
      const savedCred = envCred ? null : await readSavedAdminCred();
      const configured = Boolean(envCred || savedCred);
      const storageMode = getStorageMode();
      const token = extractBearerToken(req);
      const activeSession = await verifyAdminToken(token);
      const authenticated = Boolean(activeSession);

      // On Vercel without env vars or Redis, do NOT show a broken one-time setup form.
      const setupRequired = !configured && storageMode !== 'unconfigured';

      res.json({
        configured,
        setupRequired,
        source: envCred ? 'env' : savedCred ? 'claimed' : 'none',
        storageMode,
        authenticated,
        username: authenticated ? activeSession?.u ?? null : null,
      });
    }),
  );

  app.post(
    '/api/admin/setup',
    wrapAsync(async (req: Request, res: Response) => {
      if (getEnvAdminCred() || (await readSavedAdminCred())) {
        res.status(409).json({ error: 'Admin account is already configured.' });
        return;
      }

      const mode = getStorageMode();
      if (mode === 'unconfigured') {
        res.status(503).json({
          error:
            'Please set ADMIN_USERNAME and ADMIN_PASSWORD in Vercel Environment Variables and redeploy.',
        });
        return;
      }

      const username = sanitizeText(req.body?.username, 64);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (username.length < 3) {
        res.status(400).json({ error: 'Username must be at least 3 characters.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPassword(password, salt).toString('hex');
      const record: StoredAdminCredential = {
        username,
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      };

      if (mode === 'redis') {
        await redisSetJson(KV_ADMIN_AUTH_KEY, record);
      } else {
        try {
          ensureDataDir();
          fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), {
            encoding: 'utf8',
            mode: 0o600,
            flag: 'wx',
          });
        } catch {
          res.status(409).json({ error: 'Admin account is already configured.' });
          return;
        }
      }

      const session = await createAdminSession(username);
      res.status(201).json({
        token: session.token,
        username,
        expiresAt: session.expiresAt,
      });
    }),
  );

  app.post(
    '/api/admin/login',
    wrapAsync(async (req: Request, res: Response) => {
      const clientKey = getClientKey(req);
      if (!checkRateLimit(loginAttempts, clientKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS)) {
        res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
        return;
      }

      const username = sanitizeText(req.body?.username, 64);
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const trimmedPassword = rawPassword.trim();

      if (!username || !trimmedPassword) {
        res.status(400).json({ error: 'Please enter both username and password.' });
        return;
      }

      const envCred = getEnvAdminCred();
      if (envCred) {
        const userMatch = safeEqualText(username, envCred.username);
        const passMatch =
          safeEqualText(rawPassword, envCred.password) ||
          safeEqualText(trimmedPassword, envCred.password);
        if (!userMatch || !passMatch) {
          res.status(401).json({ error: 'Invalid username or password.' });
          return;
        }
        loginAttempts.delete(clientKey);
        const session = await createAdminSession(envCred.username);
        res.json({
          token: session.token,
          username: envCred.username,
          expiresAt: session.expiresAt,
        });
        return;
      }

      const savedCred = await readSavedAdminCred();
      if (!savedCred) {
        if (getStorageMode() === 'unconfigured') {
          res.status(503).json({
            error:
              'ADMIN_USERNAME and ADMIN_PASSWORD are not set in Vercel Environment Variables yet.',
          });
          return;
        }
        res.status(409).json({ error: 'Admin account has not been set up yet.' });
        return;
      }

      const userMatch = safeEqualText(username, savedCred.username);
      const passMatch =
        verifyPasswordHash(rawPassword, savedCred.salt, savedCred.passwordHash) ||
        (trimmedPassword !== rawPassword &&
          verifyPasswordHash(trimmedPassword, savedCred.salt, savedCred.passwordHash));
      if (!userMatch || !passMatch) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      loginAttempts.delete(clientKey);
      const session = await createAdminSession(savedCred.username);
      res.json({
        token: session.token,
        username: savedCred.username,
        expiresAt: session.expiresAt,
      });
    }),
  );

  app.post('/api/admin/logout', requireAdmin, (req: Request, res: Response) => {
    const token = (req as Request & { adminToken?: string }).adminToken;
    if (token) {
      revokedTokens.add(token);
      if (revokedTokens.size > 500) {
        const first = revokedTokens.values().next().value;
        if (first) revokedTokens.delete(first);
      }
    }
    res.json({ ok: true });
  });

  app.get(
    '/api/rating-summary',
    wrapAsync(async (_req: Request, res: Response) => {
      const items = await readFeedbackStore();
      let totalRatings = 0;
      let sum = 0;
      for (const item of items) {
        if (typeof item.rating === 'number' && Number.isFinite(item.rating)) {
          const r = Math.round(item.rating);
          if (r >= 1 && r <= 5) {
            totalRatings += 1;
            sum += r;
          }
        }
      }
      const averageStars = totalRatings > 0 ? Number((sum / totalRatings).toFixed(1)) : null;
      const ratingPercent =
        totalRatings > 0 ? Math.round((sum / (totalRatings * 5)) * 100) : null;
      res.json({ totalRatings, averageStars, ratingPercent });
    }),
  );

  app.post(
    '/api/feedback',
    wrapAsync(async (req: Request, res: Response) => {
      const clientKey = getClientKey(req);
      if (
        !checkRateLimit(feedbackRates, clientKey, FEEDBACK_MAX_PER_WINDOW, FEEDBACK_WINDOW_MS)
      ) {
        res.status(429).json({
          error: 'Too many submissions. Please wait a minute and try again.',
        });
        return;
      }

      const senderId = sanitizeText(req.body?.senderId, 128) || 'anonymous';
      const authorAlias = sanitizeText(req.body?.authorAlias, 40) || 'Anonymous';
      const communityRaw = sanitizeText(req.body?.community, 20);
      const categoryRaw = sanitizeText(req.body?.category, 20);
      const message = sanitizeText(req.body?.message, 1000);
      const ratingRaw = req.body?.rating;

      if (message.length < 3) {
        res.status(400).json({ error: 'Please write at least 3 characters before sending.' });
        return;
      }
      if (!ALLOWED_CATEGORIES.has(categoryRaw)) {
        res.status(400).json({ error: 'Please choose a valid feedback topic.' });
        return;
      }
      const community = ALLOWED_COMMUNITIES.has(communityRaw)
        ? (communityRaw as 'worldwide' | 'bangladesh')
        : 'worldwide';

      let rating: number | undefined;
      if (typeof ratingRaw === 'number' && Number.isFinite(ratingRaw)) {
        const rounded = Math.round(ratingRaw);
        if (rounded >= 1 && rounded <= 5) rating = rounded;
      }

      const entry: StoredFeedbackEntry = {
        id: generateId('fb'),
        senderId,
        authorAlias,
        community,
        category: categoryRaw as StoredFeedbackEntry['category'],
        ...(rating !== undefined ? { rating } : {}),
        message,
        status: 'new',
        createdAt: new Date().toISOString(),
      };

      const current = await readFeedbackStore();
      const updated = [entry, ...current].slice(0, 500);
      await writeFeedbackStore(updated);

      res.status(201).json({ id: entry.id });
    }),
  );

  app.get(
    '/api/admin/feedback',
    requireAdmin,
    wrapAsync(async (_req: Request, res: Response) => {
      const items = await readFeedbackStore();
      res.json({ items, storageMode: getStorageMode() });
    }),
  );

  app.patch(
    '/api/admin/feedback/:id',
    requireAdmin,
    wrapAsync(async (req: Request, res: Response) => {
      const id = sanitizeText(req.params.id, 128);
      const statusRaw = sanitizeText(req.body?.status, 20);
      if (!id || !ALLOWED_STATUSES.has(statusRaw)) {
        res.status(400).json({ error: 'Invalid feedback update request.' });
        return;
      }

      const items = await readFeedbackStore();
      const idx = items.findIndex((row) => row.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Comment not found.' });
        return;
      }

      items[idx] = {
        ...items[idx],
        status: statusRaw as 'new' | 'reviewed',
      };
      await writeFeedbackStore(items);
      res.json({ item: items[idx] });
    }),
  );

  app.delete(
    '/api/admin/feedback/:id',
    requireAdmin,
    wrapAsync(async (req: Request, res: Response) => {
      const id = sanitizeText(req.params.id, 128);
      if (!id) {
        res.status(400).json({ error: 'Invalid comment ID.' });
        return;
      }

      const items = await readFeedbackStore();
      const filtered = items.filter((row) => row.id !== id);
      if (filtered.length === items.length) {
        res.status(404).json({ error: 'Comment not found.' });
        return;
      }

      await writeFeedbackStore(filtered);
      res.json({ ok: true });
    }),
  );

  // --- Aj er Proshno (Question of the Day) ---
  app.get('/api/questions/stream', (req: Request, res: Response) => {
    // Vercel serverless functions cannot hold long-lived SSE sockets; let client fall back to polling cleanly.
    if (IS_VERCEL) {
      res.status(204).end();
      return;
    }

    if (questionSseClients.size >= MAX_SSE_CLIENTS) {
      res.status(503).json({ error: 'Live stream busy. Please retry shortly.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected', at: Date.now() })}\n\n`);

    questionSseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        questionSseClients.delete(res);
      }
    }, 25000);

    const cleanup = () => {
      clearInterval(heartbeat);
      questionSseClients.delete(res);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  app.get(
    '/api/questions',
    wrapAsync(async (req: Request, res: Response) => {
      const rawVoter = typeof req.query.voterId === 'string' ? req.query.voterId.trim() : '';
      const voterId = SAFE_VOTER_ID_RE.test(rawVoter) ? rawVoter : null;
      const items = (await readQuestionsStore()).map((q) => toPublicQuestion(q, voterId));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ items, storageMode: getStorageMode() });
    }),
  );

  app.post(
    '/api/questions/:id/comments',
    wrapAsync(async (req: Request, res: Response) => {
      const clientKey = getClientKey(req);
      if (
        !checkRateLimit(
          questionCommentRates,
          clientKey,
          QUESTION_COMMENT_MAX_PER_WINDOW,
          QUESTION_COMMENT_WINDOW_MS,
        )
      ) {
        res.status(429).json({
          error: 'Too many comments. Please wait a moment and try again.',
        });
        return;
      }

      const questionId = sanitizeText(req.params.id, 128);
      const name = sanitizeText(req.body?.name, 50);
      const classYear = sanitizeText(req.body?.classYear, 40);
      const group = sanitizeText(req.body?.group, 40);
      const text = sanitizeText(req.body?.text, 300);
      const rawVoter = typeof req.body?.voterId === 'string' ? req.body.voterId.trim() : '';
      const voterId = SAFE_VOTER_ID_RE.test(rawVoter) ? rawVoter : null;

      if (!name) {
        res.status(400).json({ error: 'Please enter your name.' });
        return;
      }
      if (!classYear) {
        res.status(400).json({ error: 'Please enter your class or year.' });
        return;
      }
      if (!group) {
        res.status(400).json({ error: 'Please enter your group.' });
        return;
      }
      if (text.length < 1) {
        res.status(400).json({ error: 'Please write your answer before posting.' });
        return;
      }

      const questions = await readQuestionsStore();
      const idx = questions.findIndex((q) => q.id === questionId);
      if (idx === -1) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      const comment: StoredQuestionComment = {
        id: generateId('qc'),
        name,
        classYear,
        group,
        text,
        reactions: {},
        createdAt: new Date().toISOString(),
      };

      const existingComments = Array.isArray(questions[idx].comments)
        ? questions[idx].comments
        : [];
      questions[idx] = {
        ...questions[idx],
        comments: [comment, ...existingComments].slice(0, 500),
      };

      await writeQuestionsStore(questions);
      broadcastQuestionsUpdated();

      res.status(201).json({ item: toPublicQuestion(questions[idx], voterId) });
    }),
  );

  app.post(
    '/api/questions/:id/react',
    wrapAsync(async (req: Request, res: Response) => {
      const clientKey = getClientKey(req);
      if (
        !checkRateLimit(
          questionReactRates,
          clientKey,
          QUESTION_REACT_MAX_PER_WINDOW,
          QUESTION_REACT_WINDOW_MS,
        )
      ) {
        res.status(429).json({ error: 'Slow down a bit before reacting again.' });
        return;
      }

      const questionId = sanitizeText(req.params.id, 128);
      const voterId = typeof req.body?.voterId === 'string' ? req.body.voterId.trim() : '';
      const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : '';

      if (!SAFE_VOTER_ID_RE.test(voterId) || !ALLOWED_QUESTION_REACTIONS.has(emoji)) {
        res.status(400).json({ error: 'Invalid reaction request.' });
        return;
      }

      const questions = await readQuestionsStore();
      const idx = questions.findIndex((q) => q.id === questionId);
      if (idx === -1) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      questions[idx] = {
        ...questions[idx],
        reactions: toggleReactionOnMap(questions[idx].reactions, voterId, emoji),
      };

      await writeQuestionsStore(questions);
      broadcastQuestionsUpdated();

      res.json({ item: toPublicQuestion(questions[idx], voterId) });
    }),
  );

  app.post(
    '/api/questions/:id/comments/:commentId/react',
    wrapAsync(async (req: Request, res: Response) => {
      const clientKey = getClientKey(req);
      if (
        !checkRateLimit(
          questionReactRates,
          clientKey,
          QUESTION_REACT_MAX_PER_WINDOW,
          QUESTION_REACT_WINDOW_MS,
        )
      ) {
        res.status(429).json({ error: 'Slow down a bit before reacting again.' });
        return;
      }

      const questionId = sanitizeText(req.params.id, 128);
      const commentId = sanitizeText(req.params.commentId, 128);
      const voterId = typeof req.body?.voterId === 'string' ? req.body.voterId.trim() : '';
      const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : '';

      if (!SAFE_VOTER_ID_RE.test(voterId) || !ALLOWED_QUESTION_REACTIONS.has(emoji)) {
        res.status(400).json({ error: 'Invalid reaction request.' });
        return;
      }

      const questions = await readQuestionsStore();
      const qIdx = questions.findIndex((q) => q.id === questionId);
      if (qIdx === -1) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      const cIdx = questions[qIdx].comments.findIndex((c) => c.id === commentId);
      if (cIdx === -1) {
        res.status(404).json({ error: 'Comment not found.' });
        return;
      }

      const nextComments = [...questions[qIdx].comments];
      nextComments[cIdx] = {
        ...nextComments[cIdx],
        reactions: toggleReactionOnMap(nextComments[cIdx].reactions, voterId, emoji),
      };
      questions[qIdx] = {
        ...questions[qIdx],
        comments: nextComments,
      };

      await writeQuestionsStore(questions);
      broadcastQuestionsUpdated();

      res.json({ item: toPublicQuestion(questions[qIdx], voterId) });
    }),
  );

  // --- Admin-only Aj er Proshno routes ---
  app.post(
    '/api/admin/questions',
    requireAdmin,
    wrapAsync(async (req: Request, res: Response) => {
      const text = sanitizeText(req.body?.text, 400);
      if (text.length < 3) {
        res.status(400).json({ error: 'Question must be at least 3 characters long.' });
        return;
      }

      const now = new Date().toISOString();
      const record: StoredQuestion = {
        id: generateId('qn'),
        text,
        reactions: {},
        comments: [],
        createdAt: now,
        updatedAt: now,
      };

      const questions = await readQuestionsStore();
      const updated = [record, ...questions].slice(0, 200);
      await writeQuestionsStore(updated);
      broadcastQuestionsUpdated();

      res.status(201).json({ item: toPublicQuestion(record, null) });
    }),
  );

  app.patch(
    '/api/admin/questions/:id',
    requireAdmin,
    wrapAsync(async (req: Request, res: Response) => {
      const id = sanitizeText(req.params.id, 128);
      const text = sanitizeText(req.body?.text, 400);
      if (!id || text.length < 3) {
        res.status(400).json({ error: 'Question must be at least 3 characters long.' });
        return;
      }

      const questions = await readQuestionsStore();
      const idx = questions.findIndex((q) => q.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      questions[idx] = {
        ...questions[idx],
        text,
        updatedAt: new Date().toISOString(),
      };

      await writeQuestionsStore(questions);
      broadcastQuestionsUpdated();

      res.json({ item: toPublicQuestion(questions[idx], null) });
    }),
  );

  app.delete(
    '/api/admin/questions/:id',
    requireAdmin,
    wrapAsync(async (req: Request, res: Response) => {
      const id = sanitizeText(req.params.id, 128);
      if (!id) {
        res.status(400).json({ error: 'Invalid question ID.' });
        return;
      }

      const questions = await readQuestionsStore();
      const filtered = questions.filter((q) => q.id !== id);
      if (filtered.length === questions.length) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      await writeQuestionsStore(filtered);
      broadcastQuestionsUpdated();

      res.json({ ok: true });
    }),
  );

  app.delete(
    '/api/admin/questions/:id/comments/:commentId',
    requireAdmin,
    wrapAsync(async (req: Request, res: Response) => {
      const questionId = sanitizeText(req.params.id, 128);
      const commentId = sanitizeText(req.params.commentId, 128);
      if (!questionId || !commentId) {
        res.status(400).json({ error: 'Invalid ID.' });
        return;
      }

      const questions = await readQuestionsStore();
      const idx = questions.findIndex((q) => q.id === questionId);
      if (idx === -1) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      const nextComments = questions[idx].comments.filter((c) => c.id !== commentId);
      if (nextComments.length === questions[idx].comments.length) {
        res.status(404).json({ error: 'Comment not found.' });
        return;
      }

      questions[idx] = {
        ...questions[idx],
        comments: nextComments,
      };

      await writeQuestionsStore(questions);
      broadcastQuestionsUpdated();

      res.json({ item: toPublicQuestion(questions[idx], null) });
    }),
  );

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });
}

export function attachJsonErrorHandler(app: express.Express): void {
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof StorageNotConfiguredError) {
      res.status(503).json({ error: err.message });
      return;
    }
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (err instanceof SyntaxError && status === 400) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error:
          err instanceof Error && status >= 500
            ? 'Something went wrong on the server. Please try again.'
            : 'Invalid request.',
      });
      return;
    }
    res
      .status(status >= 400 && status < 600 ? status : 500)
      .type('text/plain')
      .send('Server error');
  });
}

export function createVercelApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  attachApiRoutes(app);
  attachJsonErrorHandler(app);
  return app;
}
