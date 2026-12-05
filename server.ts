import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { GLOBAL_COUNTRIES, findGlobalCountryByCode } from './src/data/globalCountries.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig: { projectId?: string; firestoreDatabaseId?: string } = (() => {
  const candidates = [
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const fp of candidates) {
    try {
      if (fs.existsSync(fp)) {
        const raw = fs.readFileSync(fp, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed as { projectId?: string; firestoreDatabaseId?: string };
        }
      }
    } catch {
      // try next path
    }
  }
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const envDbId = (process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || '').trim();
  return envProjectId ? { projectId: envProjectId, ...(envDbId ? { firestoreDatabaseId: envDbId } : {}) } : {};
})();

function resolveWritableDataDir(): string {
  const candidates = [__dirname, path.join(os.tmpdir(), 'iconpostbd-cms-data')];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, `.write-probe-${process.pid}`);
      fs.writeFileSync(probe, '1', 'utf8');
      fs.unlinkSync(probe);
      return dir;
    } catch {
      // Fallback if container root filesystem is read-only
    }
  }
  return __dirname;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = resolveWritableDataDir();
const app = express();
app.set('trust proxy', 1);
const ADMIN_SECRET_FILE = path.resolve(DATA_DIR, '.iconpostbd-admin-secret.json');
const CMS_STORE_FILE = path.resolve(DATA_DIR, '.iconpostbd-cms-store.json');
const API_VAULT_FILE = path.resolve(DATA_DIR, '.iconpostbd-api-keys.json');
const UPLOAD_DIR = path.resolve(DATA_DIR, '.iconpostbd-uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

interface ServerApiVault {
  geminiApiKey?: string;
  newsApiKey?: string;
  updatedAt?: string;
  updatedBy?: string;
}

// --- Optional Serverless Persistent KV & Blob Storage (Vercel KV / Upstash Redis / Vercel Blob) ---
const KV_REST_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const KV_REST_TOKEN = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const BLOB_TOKEN = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
const KV_KEY_PREFIX = `iconpostbd:${firebaseConfig.projectId || 'cms'}:`;
const KV_KEY_CMS = `${KV_KEY_PREFIX}cms_store`;
const KV_KEY_ADMIN_SECRET = `${KV_KEY_PREFIX}admin_secret`;
const KV_KEY_API_VAULT = `${KV_KEY_PREFIX}api_vault`;
const KV_KEY_SESSION_SECRET = `${KV_KEY_PREFIX}session_secret`;

function hasExternalKv(): boolean {
  return Boolean(KV_REST_URL && KV_REST_TOKEN);
}

async function kvGetText(key: string): Promise<string | null> {
  if (!hasExternalKv()) return null;
  try {
    const resp = await fetch(`${KV_REST_URL}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${KV_REST_TOKEN}` },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { result?: unknown };
    return typeof json.result === 'string' ? json.result : null;
  } catch {
    return null;
  }
}

async function kvSetText(key: string, value: string): Promise<boolean> {
  if (!hasExternalKv()) return false;
  try {
    const resp = await fetch(`${KV_REST_URL}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${KV_REST_TOKEN}`,
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: value,
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function kvDeleteKey(key: string): Promise<void> {
  if (!hasExternalKv()) return;
  try {
    await fetch(`${KV_REST_URL}/del/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KV_REST_TOKEN}` },
    });
  } catch {
    // ignore
  }
}

const pendingKvWrites = new Set<Promise<unknown>>();
function queueKvWrite(task: Promise<unknown>) {
  pendingKvWrites.add(task);
  task.finally(() => {
    pendingKvWrites.delete(task);
  });
}

async function flushPendingKvWrites(): Promise<void> {
  if (pendingKvWrites.size === 0) return;
  await Promise.allSettled(Array.from(pendingKvWrites));
}

let lastKvHydratedAt = 0;
let activeHydrationPromise: Promise<void> | null = null;
let kvCachedSessionSecret: string | null = null;

async function ensureServerlessStoreHydrated(force = false): Promise<void> {
  if (!hasExternalKv()) return;
  const now = Date.now();
  if (!force && now - lastKvHydratedAt < 2500) return;
  if (activeHydrationPromise) {
    await activeHydrationPromise;
    return;
  }
  activeHydrationPromise = (async () => {
    try {
      const [cmsRaw, secretRaw, vaultRaw, sessRaw] = await Promise.all([
        kvGetText(KV_KEY_CMS),
        kvGetText(KV_KEY_ADMIN_SECRET),
        kvGetText(KV_KEY_API_VAULT),
        kvGetText(KV_KEY_SESSION_SECRET),
      ]);
      if (cmsRaw && cmsRaw.startsWith('{')) {
        try {
          fs.writeFileSync(CMS_STORE_FILE, cmsRaw, 'utf8');
        } catch {
          // ignore
        }
      }
      if (secretRaw && secretRaw.startsWith('{')) {
        try {
          fs.writeFileSync(ADMIN_SECRET_FILE, secretRaw, { mode: 0o600, encoding: 'utf8' });
        } catch {
          // ignore
        }
      }
      if (vaultRaw && vaultRaw.startsWith('{')) {
        try {
          fs.writeFileSync(API_VAULT_FILE, vaultRaw, { mode: 0o600, encoding: 'utf8' });
        } catch {
          // ignore
        }
      }
      if (sessRaw && sessRaw.length >= 32) {
        kvCachedSessionSecret = sessRaw.trim();
        try {
          fs.writeFileSync(path.resolve(DATA_DIR, '.iconpostbd-session-secret'), kvCachedSessionSecret, { mode: 0o600 });
        } catch {
          // ignore
        }
      }
      lastKvHydratedAt = Date.now();
    } finally {
      activeHydrationPromise = null;
    }
  })();
  await activeHydrationPromise;
}

function readApiVault(): ServerApiVault {
  try {
    if (!fs.existsSync(API_VAULT_FILE)) return {};
    const raw = fs.readFileSync(API_VAULT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ServerApiVault) : {};
  } catch {
    return {};
  }
}

function writeApiVault(vault: ServerApiVault): void {
  const serialized = JSON.stringify(vault, null, 2);
  fs.writeFileSync(API_VAULT_FILE, serialized, { mode: 0o600 });
  if (hasExternalKv()) {
    queueKvWrite(kvSetText(KV_KEY_API_VAULT, serialized));
  }
}

function maskApiSecret(val: string): string {
  const clean = val.trim();
  if (!clean) return '';
  if (clean.length <= 8) return `${clean.slice(0, 2)}••••`;
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function getEffectiveGeminiKey(): string {
  const vaultKey = String(readApiVault().geminiApiKey || '').trim();
  if (vaultKey && vaultKey !== 'MY_GEMINI_API_KEY') return vaultKey;
  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY') return envKey;
  return '';
}

function getEffectiveNewsApiKey(): string {
  const vaultKey = String(readApiVault().newsApiKey || '').trim();
  if (vaultKey) return vaultKey;
  return String(process.env.NEWS_API_KEY || '').trim();
}

function normalizeDomainOrigin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const host = u.hostname.toLowerCase();
    if (!host || host.includes('..')) return '';
    return u.origin;
  } catch {
    return '';
  }
}

function sanitizeClientMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

function sanitizeCmsActionUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return '';
  if (/^(view|page|category|topic|tag|section|scroll):[a-zA-Z0-9_.\-\s]{1,120}$/.test(trimmed)) {
    return trimmed;
  }
  return sanitizeClientMediaUrl(trimmed);
}

function sanitizePlainText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

let fallbackInMemorySessionSecret: string | null = null;

function resolveSessionSigningSecret(): string {
  const explicit = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass) {
    return crypto
      .createHmac('sha256', envPass)
      .update(
        `session:${(process.env.ADMIN_USERNAME || '').trim().toLowerCase()}:${firebaseConfig.projectId || ''}`
      )
      .digest('hex');
  }
  if (kvCachedSessionSecret && kvCachedSessionSecret.length >= 32) {
    return kvCachedSessionSecret;
  }
  const secretFile = path.resolve(DATA_DIR, '.iconpostbd-session-secret');
  try {
    if (fs.existsSync(secretFile)) {
      const saved = fs.readFileSync(secretFile, 'utf8').trim();
      if (saved.length >= 32) {
        if (hasExternalKv() && !kvCachedSessionSecret) {
          kvCachedSessionSecret = saved;
          queueKvWrite(kvSetText(KV_KEY_SESSION_SECRET, saved));
        }
        return saved;
      }
    }
    const storedAdmin = readStoredAdminSecret();
    if (storedAdmin?.hash && storedAdmin?.salt) {
      const derived = crypto
        .createHmac('sha256', storedAdmin.hash)
        .update(`session:${storedAdmin.salt}:${firebaseConfig.projectId || 'iconpostbd'}`)
        .digest('hex');
      fallbackInMemorySessionSecret = derived;
      fs.writeFileSync(secretFile, derived, { mode: 0o600 });
      if (hasExternalKv()) {
        kvCachedSessionSecret = derived;
        queueKvWrite(kvSetText(KV_KEY_SESSION_SECRET, derived));
      }
      return derived;
    }
    const generated = fallbackInMemorySessionSecret || crypto.randomBytes(32).toString('hex');
    fallbackInMemorySessionSecret = generated;
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    if (hasExternalKv()) {
      kvCachedSessionSecret = generated;
      queueKvWrite(kvSetText(KV_KEY_SESSION_SECRET, generated));
    }
    return generated;
  } catch {
    if (!fallbackInMemorySessionSecret) {
      fallbackInMemorySessionSecret = crypto.randomBytes(32).toString('hex');
    }
    return fallbackInMemorySessionSecret;
  }
}

app.use(async (req: Request, _res: Response, next: NextFunction) => {
  if (
    hasExternalKv() &&
    (req.path.startsWith('/api') ||
      req.path.startsWith('/uploads/') ||
      req.path === '/manifest.webmanifest' ||
      req.path === '/manifest.json' ||
      req.path === '/sitemap.xml' ||
      req.path === '/news-sitemap.xml' ||
      req.path === '/rss.xml' ||
      req.path === '/llms.txt' ||
      req.path === '/llms-full.txt' ||
      req.path === '/ads.txt')
  ) {
    await ensureServerlessStoreHydrated();
  }
  next();
});

// Origin-validated CORS & OPTIONS preflight handling for API, upload, manifest, and feed routes
app.use((req: Request, res: Response, next: NextFunction) => {
  const isApiOrAssetRoute =
    req.path.startsWith('/api') ||
    req.path.startsWith('/uploads/') ||
    req.path === '/manifest.webmanifest' ||
    req.path === '/manifest.json';

  if (!isApiOrAssetRoute && req.method !== 'OPTIONS') {
    next();
    return;
  }

  const origin = String(req.headers.origin || '').trim();
  const trusted = origin ? isTrustedCmsOrigin(origin, req) : false;

  if (origin && trusted) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, Range, x-upload-mime, x-upload-filename, x-upload-title, x-upload-alt, x-upload-ratio'
    );
  }

  if (req.method === 'OPTIONS') {
    if (origin && !trusted && isApiOrAssetRoute) {
      res.status(403).end();
      return;
    }
    res.status(204).end();
    return;
  }

  next();
});

app.use(express.json({ limit: '6mb' }));

// Strict MIME allowlist for safe newsroom uploads (blocks SVG, HTML, JS, executables)
const UPLOAD_MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'image/vnd.microsoft.icon': 'image/x-icon',
  'image/ico': 'image/x-icon',
  'application/ico': 'image/x-icon',
  'audio/x-wav': 'audio/wav',
  'audio/mp3': 'audio/mpeg',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
};

const UPLOAD_MIME_ALLOWLIST: Record<
  string,
  { ext: string; mediaType: 'image' | 'video' | 'pdf' | 'audio' }
> = {
  'image/jpeg': { ext: 'jpg', mediaType: 'image' },
  'image/png': { ext: 'png', mediaType: 'image' },
  'image/webp': { ext: 'webp', mediaType: 'image' },
  'image/gif': { ext: 'gif', mediaType: 'image' },
  'image/x-icon': { ext: 'ico', mediaType: 'image' },
  'video/mp4': { ext: 'mp4', mediaType: 'video' },
  'video/webm': { ext: 'webm', mediaType: 'video' },
  'video/quicktime': { ext: 'mov', mediaType: 'video' },
  'audio/mpeg': { ext: 'mp3', mediaType: 'audio' },
  'audio/wav': { ext: 'wav', mediaType: 'audio' },
  'audio/ogg': { ext: 'ogg', mediaType: 'audio' },
  'audio/mp4': { ext: 'm4a', mediaType: 'audio' },
  'audio/aac': { ext: 'aac', mediaType: 'audio' },
  'application/pdf': { ext: 'pdf', mediaType: 'pdf' },
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  pdf: 'application/pdf',
};

function normalizeUploadMime(raw: string): string {
  const clean = raw.split(';')[0].trim().toLowerCase();
  return UPLOAD_MIME_ALIASES[clean] || clean;
}

function detectMimeFromBuffer(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  if (buf.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif';
  if (buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00) {
    return 'image/x-icon';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF') return 'audio/wav';
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg';
  if (buf.subarray(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    return 'audio/mpeg';
  }
  if (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4';
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'video/webm';
  }
  return null;
}

function isPotentiallyUnsafeScriptPayload(buf: Buffer): boolean {
  const head = buf.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  return (
    head.startsWith('<svg') ||
    head.startsWith('<!doctype html') ||
    head.startsWith('<html') ||
    head.startsWith('<script') ||
    (head.startsWith('<?xml') && head.includes('<svg'))
  );
}

function matchesUploadMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return false;
  if (isPotentiallyUnsafeScriptPayload(buf)) return false;
  if (mime === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    const hdr = buf.subarray(0, 4).toString('ascii');
    return hdr === 'GIF8';
  }
  if (mime === 'image/x-icon') {
    const isIco = buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00;
    const isPngInIco = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    return isIco || isPngInIco;
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'audio/wav') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF';
  }
  if (mime === 'audio/ogg') {
    return buf.subarray(0, 4).toString('ascii') === 'OggS';
  }
  return true;
}

// Serve uploaded newsroom media safely with HTTP Range support & serverless mediaBlob fallback
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const rawName = String(req.params.filename || '');
  const baseName = path.basename(rawName);
  if (!baseName || baseName !== rawName || !/^[a-zA-Z0-9._-]+$/.test(baseName)) {
    res.status(400).json({ error: 'Invalid upload filename.' });
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, baseName);
  const ext = path.extname(baseName).slice(1).toLowerCase();
  const fallbackMime = EXT_TO_MIME[ext] || 'application/octet-stream';

  const sendBuffer = (buf: Buffer, contentType: string) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${baseName}"`);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('Content-Type', contentType);
    const rangeHeader = req.headers.range;
    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      const start = startStr ? Math.min(buf.length - 1, Math.max(0, Number(startStr))) : 0;
      const end = endStr ? Math.min(buf.length - 1, Math.max(start, Number(endStr))) : buf.length - 1;
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
      res.setHeader('Content-Length', String(chunkSize));
      res.end(buf.subarray(start, end + 1));
      return;
    }
    res.setHeader('Content-Length', String(buf.length));
    res.end(buf);
  };

  if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
    const stat = fs.statSync(resolved);
    if (stat.isFile()) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `inline; filename="${baseName}"`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('Content-Type', fallbackMime);

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
        const start = startStr ? Math.min(stat.size - 1, Math.max(0, Number(startStr))) : 0;
        const end = endStr ? Math.min(stat.size - 1, Math.max(start, Number(endStr))) : stat.size - 1;
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(chunkSize));
        fs.createReadStream(resolved, { start, end }).pipe(res);
        return;
      }

      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(resolved).pipe(res);
      return;
    }
  }

  // Fallback for ephemeral serverless deployments (e.g., Vercel /tmp across lambdas)
  const store = readCmsStore();
  const blobEntry = store.mediaBlobs?.[baseName];
  if (blobEntry && typeof blobEntry.b64 === 'string' && blobEntry.b64.length > 0) {
    try {
      const buf = Buffer.from(blobEntry.b64, 'base64');
      try {
        if (resolved.startsWith(UPLOAD_DIR + path.sep)) {
          fs.writeFileSync(resolved, buf);
        }
      } catch {
        // ignore ephemeral write failure
      }
      sendBuffer(buf, blobEntry.mime || fallbackMime);
      return;
    } catch {
      // fall through to 404
    }
  }

  res.status(404).json({ error: 'Uploaded file not found.' });
});

// Security headers (iframe-compatible: omit X-Frame-Options)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  next();
});

// Prevent caching or search indexing on hidden admin, auth, and CMS admin routes
app.use(
  ['/deep/touch/mock', '/api/admin', '/api/auth', '/api/staff', '/api/cms/admin-state', '/api/cms/mutate', '/api/system'],
  (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  }
);

// Sliding-window rate limiter for /api/*
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 120;

function pruneExpiredBuckets(bucketMap: Map<string, number[]>, windowMs: number, now: number) {
  for (const [key, timestamps] of bucketMap.entries()) {
    const active = timestamps.filter((t) => now - t < windowMs);
    if (active.length === 0) bucketMap.delete(key);
    else if (active.length !== timestamps.length) bucketMap.set(key, active);
  }
}

function apiRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  if (rateBuckets.size > 500) {
    pruneExpiredBuckets(rateBuckets, RATE_WINDOW_MS, now);
  }
  const history = (rateBuckets.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (history.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
    return;
  }
  history.push(now);
  rateBuckets.set(ip, history);
  next();
}

app.use('/api', apiRateLimiter);

// --- Brute-Force Login Rate Limiter (Per-IP Sliding Window) ---
const loginFailureBuckets = new Map<string, number[]>();
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 10;

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkLoginLockout(req: Request, res: Response): boolean {
  const ip = getClientIp(req);
  const now = Date.now();
  if (loginFailureBuckets.size > 250) {
    pruneExpiredBuckets(loginFailureBuckets, LOGIN_WINDOW_MS, now);
  }
  const recent = (loginFailureBuckets.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (recent.length > 0) loginFailureBuckets.set(ip, recent);
  else loginFailureBuckets.delete(ip);
  if (recent.length >= LOGIN_MAX_FAILURES) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Too many failed sign-in attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
    });
    return true;
  }
  return false;
}

function recordLoginFailure(req: Request): void {
  const ip = getClientIp(req);
  const now = Date.now();
  const recent = (loginFailureBuckets.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  recent.push(now);
  loginFailureBuckets.set(ip, recent);
}

function clearLoginFailures(req: Request): void {
  loginFailureBuckets.delete(getClientIp(req));
}

// --- Server-Side Private Admin Credentials Auth (scrypt + HMAC Bearer) ---
interface StoredAdminSecret {
  username?: string;
  salt: string;
  hash: string;
  claimedAt: string;
  updatedAt?: string;
  rotatedFromProfile?: boolean;
}

function readStoredAdminSecret(): StoredAdminSecret | null {
  try {
    if (!fs.existsSync(ADMIN_SECRET_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_SECRET_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredAdminSecret;
    if (parsed.salt && parsed.hash) return parsed;
    return null;
  } catch {
    return null;
  }
}

function getEnvUsername(): string {
  return (process.env.ADMIN_USERNAME || '').trim();
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function getActiveAdminUsername(): string {
  const stored = readStoredAdminSecret();
  if (stored?.rotatedFromProfile) {
    return stored.username || getEnvUsername() || 'admin';
  }
  if (getEnvPasscode().length > 0) {
    return getEnvUsername() || 'admin';
  }
  return stored?.username || getEnvUsername() || 'admin';
}

function hashPasscode(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function timingSafeTextEqual(aStr: string, bStr: string): boolean {
  const a = crypto.createHash('sha256').update(aStr).digest();
  const b = crypto.createHash('sha256').update(bStr).digest();
  return crypto.timingSafeEqual(a, b);
}

function isValidAdminUsernameFormat(username: string): boolean {
  return /^[a-zA-Z0-9._@-]{2,64}$/.test(username);
}

function isStrongPasscode(passcode: string): boolean {
  if (passcode.length < 8 || passcode.length > 128) return false;
  const classes = [
    /[a-z]/.test(passcode),
    /[A-Z]/.test(passcode),
    /[0-9]/.test(passcode),
    /[^a-zA-Z0-9]/.test(passcode),
  ].filter(Boolean).length;
  return classes >= 2;
}

function verifyAdminCredentials(candidateUsername: string, candidatePasscode: string): boolean {
  const stored = readStoredAdminSecret();
  const normalizedInputUser = candidateUsername.trim().toLowerCase();

  if (stored?.rotatedFromProfile) {
    if (stored.username && !timingSafeTextEqual(normalizedInputUser, stored.username.toLowerCase())) {
      return false;
    }
    const candidateHash = hashPasscode(candidatePasscode, stored.salt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(stored.hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const envPass = getEnvPasscode();
  const envUser = getEnvUsername();
  if (envPass.length > 0) {
    if (envUser.length > 0 && !timingSafeTextEqual(normalizedInputUser, envUser.toLowerCase())) {
      return false;
    }
    return timingSafeTextEqual(candidatePasscode, envPass);
  }

  if (!stored) return false;
  if (stored.username && !timingSafeTextEqual(normalizedInputUser, stored.username.toLowerCase())) {
    return false;
  }

  const candidateHash = hashPasscode(candidatePasscode, stored.salt);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(stored.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const CMS_SESSION_COOKIE = 'iconpostbd_cms_session';

function parseCookieHeader(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function isRequestHttps(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || req.protocol || '').toLowerCase();
  const xfSsl = String(req.headers['x-forwarded-ssl'] || '').toLowerCase();
  const forwarded = String(req.headers.forwarded || '').toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  const referer = String(req.headers.referer || '').toLowerCase();
  return (
    req.secure ||
    xfProto.includes('https') ||
    xfSsl === 'on' ||
    forwarded.includes('proto=https') ||
    origin.startsWith('https://') ||
    referer.startsWith('https://')
  );
}

function isTrustedCmsOrigin(candidateOrigin: string, req: Request): boolean {
  if (!candidateOrigin) return false;
  let parsed: URL;
  try {
    parsed = new URL(candidateOrigin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;

  const candidateHost = parsed.host.toLowerCase();
  const candidateHostname = parsed.hostname.toLowerCase();
  const candidateOriginNorm = parsed.origin.toLowerCase();

  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedHost && candidateHost === forwardedHost) {
    return true;
  }

  if (
    process.env.NODE_ENV !== 'production' &&
    (candidateHostname === 'localhost' || candidateHostname === '127.0.0.1' || candidateHostname === '0.0.0.0')
  ) {
    return true;
  }

  const trustedOrigins = new Set<string>();
  const addTrusted = (raw?: string | null) => {
    const norm = normalizeDomainOrigin(raw || '');
    if (norm) trustedOrigins.add(norm.toLowerCase());
  };

  addTrusted(process.env.APP_URL);
  if (process.env.VERCEL_URL) addTrusted(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_BRANCH_URL) addTrusted(`https://${process.env.VERCEL_BRANCH_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    addTrusted(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }

  try {
    const store = readCmsStore();
    const ss = (store.siteSettings || {}) as {
      primaryDomain?: string;
      publicApiCorsOrigins?: string;
      seoSettings?: { canonicalBaseUrl?: string };
    };
    addTrusted(ss.primaryDomain);
    addTrusted(ss.seoSettings?.canonicalBaseUrl);
    if (typeof ss.publicApiCorsOrigins === 'string' && ss.publicApiCorsOrigins.trim()) {
      for (const entry of ss.publicApiCorsOrigins.split(',')) {
        addTrusted(entry);
      }
    }
  } catch {
    // ignore store read issues during origin check
  }

  return trustedOrigins.has(candidateOriginNorm);
}

function setCmsSessionCookie(res: Response, req: Request, token: string, ttlHours = 8): void {
  const safeHours = Math.min(72, Math.max(1, Math.round(Number(ttlHours) || 8)));
  const maxAgeMs = safeHours * 60 * 60 * 1000;
  const https = isRequestHttps(req);
  res.cookie(CMS_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    path: '/',
    maxAge: maxAgeMs,
  });
}

function clearCmsSessionCookie(res: Response, req: Request): void {
  const https = isRequestHttps(req);
  res.clearCookie(CMS_SESSION_COOKIE, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    path: '/',
  });
}

function passesCookieCsrfCheck(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (String(req.headers['x-requested-with'] || '').trim() === 'iconpostbd-cms') return true;
  const origin = String(req.headers.origin || '').trim();
  if (origin) {
    return isTrustedCmsOrigin(origin, req);
  }
  const referer = String(req.headers.referer || '').trim();
  if (referer) {
    try {
      return isTrustedCmsOrigin(new URL(referer).origin, req);
    } catch {
      return false;
    }
  }
  return false;
}

function extractRawSessionToken(req: Request, prefix: 'adm.' | 'stf.'): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith(`Bearer ${prefix}`)) {
    return header.slice(7).trim();
  }
  const cookies = parseCookieHeader(req);
  const cookieTok = cookies[CMS_SESSION_COOKIE];
  if (cookieTok && cookieTok.startsWith(prefix) && passesCookieCsrfCheck(req)) {
    return cookieTok.trim();
  }
  return null;
}

function getCandidateSessionTokens(req: Request, prefix: 'adm.' | 'stf.'): string[] {
  const candidates: string[] = [];
  const header = req.headers.authorization;
  if (header && header.startsWith(`Bearer ${prefix}`)) {
    const tok = header.slice(7).trim();
    if (tok) candidates.push(tok);
  }
  const cookies = parseCookieHeader(req);
  const cookieTok = cookies[CMS_SESSION_COOKIE];
  if (cookieTok && cookieTok.startsWith(prefix) && passesCookieCsrfCheck(req)) {
    const trimmed = cookieTok.trim();
    if (trimmed && !candidates.includes(trimmed)) candidates.push(trimmed);
  }
  return candidates;
}

function issueAdminBearerToken(
  subject: string,
  ttlHours = 8,
  credentialVersion = 1
): { token: string; expiresAt: number } {
  const safeHours = Math.min(72, Math.max(1, Math.round(Number(ttlHours) || 8)));
  const expiresAt = Date.now() + 1000 * 60 * 60 * safeHours;
  const payloadB64 = Buffer.from(
    JSON.stringify({ sub: subject, role: 'Super Admin', exp: expiresAt, ver: credentialVersion }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', resolveSessionSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return { token: `adm.${payloadB64}.${sig}`, expiresAt };
}

function issueStaffBearerToken(
  staff: {
    id: string;
    email: string;
    name: string;
    role: string;
    credentialVersion?: number;
  },
  ttlHours = 8
): { token: string; expiresAt: number } {
  const safeHours = Math.min(72, Math.max(1, Math.round(Number(ttlHours) || 8)));
  const expiresAt = Date.now() + 1000 * 60 * 60 * safeHours;
  const payloadB64 = Buffer.from(
    JSON.stringify({
      sub: staff.id,
      email: staff.email,
      name: staff.name,
      role: staff.role,
      exp: expiresAt,
      ver: staff.credentialVersion ?? 1,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', resolveSessionSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return { token: `stf.${payloadB64}.${sig}`, expiresAt };
}

function verifyAdminBearerToken(
  req: Request,
  minCredentialVersion = 1
): { sub: string; role: string; exp: number; ver: number } | null {
  const candidates = getCandidateSessionTokens(req, 'adm.');
  for (const rawToken of candidates) {
    const parts = rawToken.split('.');
    if (parts.length !== 3 || parts[0] !== 'adm') continue;
    const [, payloadB64, sigB64] = parts;
    try {
      const expectedSig = crypto
        .createHmac('sha256', resolveSessionSigningSecret())
        .update(payloadB64)
        .digest();
      const actualSig = Buffer.from(sigB64, 'base64url');
      if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
        continue;
      }
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!payload.exp || payload.exp <= Date.now()) continue;
      const ver = typeof payload.ver === 'number' ? payload.ver : 1;
      if (ver < minCredentialVersion) continue;
      return {
        sub: String(payload.sub || 'admin'),
        role: String(payload.role || 'Super Admin'),
        exp: Number(payload.exp),
        ver,
      };
    } catch {
      continue;
    }
  }
  return null;
}

function verifyStaffBearerToken(
  req: Request
): { sub: string; email: string; name: string; role: string; exp: number; ver: number } | null {
  const candidates = getCandidateSessionTokens(req, 'stf.');
  for (const rawToken of candidates) {
    const parts = rawToken.split('.');
    if (parts.length !== 3 || parts[0] !== 'stf') continue;
    const [, payloadB64, sigB64] = parts;
    try {
      const expectedSig = crypto
        .createHmac('sha256', resolveSessionSigningSecret())
        .update(payloadB64)
        .digest();
      const actualSig = Buffer.from(sigB64, 'base64url');
      if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
        continue;
      }
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!payload.exp || payload.exp <= Date.now()) continue;
      return {
        sub: String(payload.sub || ''),
        email: String(payload.email || ''),
        name: String(payload.name || 'Newsroom Staff'),
        role: String(payload.role || 'Registered User'),
        exp: Number(payload.exp),
        ver: typeof payload.ver === 'number' ? payload.ver : 1,
      };
    } catch {
      continue;
    }
  }
  return null;
}

// --- Cryptographic Firebase ID token verification via Google public x509 certs ---
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + maxAgeSec * 1000 };
  return certs;
}

interface VerifiedUserClaims {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedUserClaims | null> {
  const header = req.headers.authorization;
  if (
    !header ||
    !header.startsWith('Bearer ') ||
    header.startsWith('Bearer adm.') ||
    header.startsWith('Bearer stf.')
  ) {
    return null;
  }
  const token = header.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const decodedHeader = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    const decodedPayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const certs = await getFirebasePublicCerts();
    const cert = certs[decodedHeader.kid];
    if (!cert || decodedHeader.alg !== 'RS256') {
      return null;
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const sigValid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!sigValid) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${firebaseConfig.projectId}`;
    if (
      decodedPayload.aud !== firebaseConfig.projectId ||
      decodedPayload.iss !== expectedIss ||
      typeof decodedPayload.sub !== 'string' ||
      !decodedPayload.sub ||
      decodedPayload.exp <= nowSec
    ) {
      return null;
    }
    return {
      uid: decodedPayload.sub,
      email: decodedPayload.email,
      email_verified: Boolean(decodedPayload.email_verified),
    };
  } catch {
    return null;
  }
}

type ServerPermissionKey =
  | 'canPublish'
  | 'canEditAll'
  | 'canWriteDraft'
  | 'canProofread'
  | 'canManageSeo'
  | 'canManageMedia'
  | 'canManageAds'
  | 'canModerateComments'
  | 'canManagePages'
  | 'canCustomizeSite'
  | 'canManageRoles'
  | 'canViewAuditLogs'
  | 'canConfigureSettings'
  | 'canViewAnalytics'
  | 'canManageSubscribers'
  | 'canManageAutomation'
  | 'canManageSocial'
  | 'canComment'
  | 'canBookmark'
  | 'canAccessNewsroom';

type ServerPermissionSet = Record<ServerPermissionKey, boolean>;

const DEFAULT_SERVER_ROLE_PERMISSIONS: Record<string, ServerPermissionSet> = {
  'Super Admin': {
    canPublish: true, canEditAll: true, canWriteDraft: true, canProofread: true,
    canManageSeo: true, canManageMedia: true, canManageAds: true, canModerateComments: true,
    canManagePages: true, canCustomizeSite: true, canManageRoles: true, canViewAuditLogs: true,
    canConfigureSettings: true, canViewAnalytics: true, canManageSubscribers: true,
    canManageAutomation: true, canManageSocial: true, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Admin: {
    canPublish: true, canEditAll: true, canWriteDraft: true, canProofread: true,
    canManageSeo: true, canManageMedia: true, canManageAds: true, canModerateComments: true,
    canManagePages: true, canCustomizeSite: true, canManageRoles: true, canViewAuditLogs: true,
    canConfigureSettings: true, canViewAnalytics: true, canManageSubscribers: true,
    canManageAutomation: true, canManageSocial: true, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  'Editor-in-Chief': {
    canPublish: true, canEditAll: true, canWriteDraft: true, canProofread: true,
    canManageSeo: true, canManageMedia: true, canManageAds: false, canModerateComments: true,
    canManagePages: true, canCustomizeSite: true, canManageRoles: false, canViewAuditLogs: true,
    canConfigureSettings: false, canViewAnalytics: true, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: true, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Editor: {
    canPublish: true, canEditAll: true, canWriteDraft: true, canProofread: true,
    canManageSeo: false, canManageMedia: true, canManageAds: false, canModerateComments: true,
    canManagePages: true, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: true, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: true, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Journalist: {
    canPublish: false, canEditAll: false, canWriteDraft: true, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Reporter: {
    canPublish: false, canEditAll: false, canWriteDraft: true, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Writer: {
    canPublish: false, canEditAll: false, canWriteDraft: true, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Proofreader: {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: true,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  'SEO Manager': {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: false,
    canManageSeo: true, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: true, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  'Media Manager': {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: false,
    canManageSeo: false, canManageMedia: true, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  'Advertisement Manager': {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: true, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: true, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: true, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  Moderator: {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: true,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: true,
  },
  'Registered User': {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: true, canBookmark: true, canAccessNewsroom: false,
  },
  Guest: {
    canPublish: false, canEditAll: false, canWriteDraft: false, canProofread: false,
    canManageSeo: false, canManageMedia: false, canManageAds: false, canModerateComments: false,
    canManagePages: false, canCustomizeSite: false, canManageRoles: false, canViewAuditLogs: false,
    canConfigureSettings: false, canViewAnalytics: false, canManageSubscribers: false,
    canManageAutomation: false, canManageSocial: false, canComment: false, canBookmark: false, canAccessNewsroom: false,
  },
};

const VALID_SERVER_ROLES = new Set(Object.keys(DEFAULT_SERVER_ROLE_PERMISSIONS));

interface AdminProfileStore {
  displayName: string;
  username: string;
  email: string;
  title: string;
  department: string;
  bio: string;
  avatarUrl?: string;
  phone?: string;
  location?: string;
  timezone: string;
  preferredLanguage: string;
  socialLinks: {
    x?: string;
    linkedin?: string;
    website?: string;
  };
  notifications: {
    breakingAlerts: boolean;
    commentModeration: boolean;
    subscriberDigest: boolean;
    securityLogins: boolean;
  };
  sessionTtlHours: number;
  credentialVersion: number;
  updatedAt: string;
  updatedBy?: string;
}

interface StaffAccountRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  title?: string;
  department?: string;
  bio?: string;
  avatarUrl?: string;
  phone?: string;
  location?: string;
  timezone?: string;
  preferredLanguage?: string;
  socialLinks?: {
    x?: string;
    linkedin?: string;
    website?: string;
  };
  notifications?: {
    breakingAlerts?: boolean;
    commentModeration?: boolean;
    subscriberDigest?: boolean;
    securityLogins?: boolean;
  };
  credentialVersion?: number;
  status: 'active' | 'suspended';
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

interface DailyAnalyticsBucket {
  date: string;
  views: number;
  likes: number;
  adClicks: number;
  adImpressions: number;
  subscribers: number;
  comments: number;
  searches: number;
}

interface AnalyticsLiveEventRecord {
  id: string;
  type: string;
  label: string;
  device: 'desktop' | 'mobile' | 'tablet';
  channel: string;
  country?: string;
  countryCode?: string;
  region?: string;
  city?: string;
  language?: string;
  createdAt: string;
}

interface AnalyticsLocationsStore {
  countries: Record<string, { name: string; code: string; hits: number }>;
  regions: Record<string, number>;
  cities: Record<string, number>;
  languages: Record<string, number>;
  timezones: Record<string, number>;
}

interface AnalyticsStore {
  daily: Record<string, DailyAnalyticsBucket>;
  articleViews: Record<string, number>;
  categoryViews: Record<string, number>;
  searchTerms: Record<string, number>;
  devices: { desktop: number; mobile: number; tablet: number };
  channels: Record<string, number>;
  locations: AnalyticsLocationsStore;
  conversions: {
    bookmarks: number;
    subscribers: number;
    adClicks: number;
    shares: number;
    comments: number;
  };
  recentEvents: AnalyticsLiveEventRecord[];
  totalViews: number;
  totalLikes: number;
  totalAdClicks: number;
}

interface ServerCmsStore {
  articles: Array<Record<string, unknown>>;
  pages: Array<Record<string, unknown>>;
  homepageSections: Array<Record<string, unknown>>;
  navigationItems: Array<Record<string, unknown>>;
  mediaAssets: Array<Record<string, unknown>>;
  campaigns: Array<Record<string, unknown>>;
  rolePermissions: Array<Record<string, unknown>>;
  staffAccounts: StaffAccountRecord[];
  adminProfile: AdminProfileStore;
  comments: Array<Record<string, unknown>>;
  subscribers: Array<Record<string, unknown>>;
  subscriberDispatches: Array<Record<string, unknown>>;
  automationRules: Array<Record<string, unknown>>;
  automationLogs: Array<Record<string, unknown>>;
  socialAccounts: Array<Record<string, unknown>>;
  socialPosts: Array<Record<string, unknown>>;
  siteSettings: Record<string, unknown> | null;
  categories?: Array<Record<string, unknown>>;
  topics?: Array<Record<string, unknown>>;
  tags?: Array<Record<string, unknown>>;
  rssFeeds: Array<{ id: string; name: string; url: string; category: string; enabled: boolean }>;
  revisions: Record<string, Array<Record<string, unknown>>>;
  auditLogs: Array<Record<string, unknown>>;
  analytics: AnalyticsStore;
  mediaBlobs?: Record<string, { mime: string; b64: string; updatedAt: string }>;
}

function sanitizeStaffAccount(acc: StaffAccountRecord) {
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    role: acc.role,
    title: acc.title || '',
    department: acc.department || '',
    bio: acc.bio || '',
    avatarUrl: acc.avatarUrl || '',
    phone: acc.phone || '',
    location: acc.location || '',
    timezone: acc.timezone || 'Asia/Dhaka',
    preferredLanguage: acc.preferredLanguage || 'en',
    socialLinks: acc.socialLinks || {},
    notifications: {
      breakingAlerts: acc.notifications?.breakingAlerts ?? true,
      commentModeration: acc.notifications?.commentModeration ?? true,
      subscriberDigest: acc.notifications?.subscriberDigest ?? false,
      securityLogins: acc.notifications?.securityLogins ?? true,
    },
    status: acc.status,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt || acc.createdAt,
    lastLoginAt: acc.lastLoginAt || undefined,
  };
}

const READER_ONLY_ROLES = new Set(['Guest', 'Registered User']);
const PRIVILEGED_PERMISSION_KEYS: ServerPermissionKey[] = [
  'canPublish',
  'canEditAll',
  'canWriteDraft',
  'canProofread',
  'canManageSeo',
  'canManageMedia',
  'canManageAds',
  'canModerateComments',
  'canManagePages',
  'canCustomizeSite',
  'canManageRoles',
  'canViewAuditLogs',
  'canConfigureSettings',
  'canViewAnalytics',
  'canManageSubscribers',
  'canManageAutomation',
  'canManageSocial',
  'canAccessNewsroom',
];

function resolvePermissionsForRole(store: ServerCmsStore, roleName: string): ServerPermissionSet {
  const base = DEFAULT_SERVER_ROLE_PERMISSIONS[roleName] || DEFAULT_SERVER_ROLE_PERMISSIONS['Registered User'];
  const custom = store.rolePermissions.find((r) => r.roleName === roleName);
  const merged = { ...base };
  if (custom) {
    (Object.keys(base) as ServerPermissionKey[]).forEach((k) => {
      if (typeof custom[k] === 'boolean') {
        merged[k] = Boolean(custom[k]);
      }
    });
  }
  if (roleName === 'Super Admin') {
    (Object.keys(merged) as ServerPermissionKey[]).forEach((k) => {
      merged[k] = true;
    });
  } else if (READER_ONLY_ROLES.has(roleName)) {
    for (const privKey of PRIVILEGED_PERMISSION_KEYS) {
      merged[privKey] = false;
    }
    if (roleName === 'Guest') {
      merged.canComment = false;
    }
  }
  return merged;
}

function sanitizeRoleMatrixInput(
  rawRoles: unknown[],
  fallbackRoles: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  const byRole = new Map<string, Record<string, unknown>>();
  for (const item of rawRoles) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const roleName = String(rec.roleName || '').trim();
    if (!VALID_SERVER_ROLES.has(roleName)) continue;
    const base = DEFAULT_SERVER_ROLE_PERMISSIONS[roleName];
    const cleanRec: Record<string, unknown> = {
      id: sanitizePlainText(rec.id || `role-${roleName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, 64) || `role-${roleName.toLowerCase()}`,
      roleName,
      description: typeof rec.description === 'string' ? sanitizePlainText(rec.description, 240) : undefined,
    };
    (Object.keys(base) as ServerPermissionKey[]).forEach((k) => {
      cleanRec[k] = typeof rec[k] === 'boolean' ? Boolean(rec[k]) : base[k];
    });
    if (roleName === 'Super Admin') {
      (Object.keys(base) as ServerPermissionKey[]).forEach((k) => {
        cleanRec[k] = true;
      });
    } else if (READER_ONLY_ROLES.has(roleName)) {
      for (const privKey of PRIVILEGED_PERMISSION_KEYS) {
        cleanRec[privKey] = false;
      }
      if (roleName === 'Guest') {
        cleanRec.canComment = false;
      }
    }
    byRole.set(roleName, cleanRec);
  }
  // Ensure every built-in role remains defined in the matrix
  for (const roleName of VALID_SERVER_ROLES) {
    if (!byRole.has(roleName)) {
      const existing = fallbackRoles.find((r) => r.roleName === roleName);
      if (existing) byRole.set(roleName, existing);
      else byRole.set(roleName, { id: `role-${roleName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, roleName, ...DEFAULT_SERVER_ROLE_PERMISSIONS[roleName] });
    }
  }
  return Array.from(byRole.values());
}

function sanitizeArticleInput(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    ...raw,
    imageUrl: sanitizeClientMediaUrl(raw.imageUrl) || '/src/assets/images/news_dhaka_metro_1795430987612.jpg',
    ogImageUrl: raw.ogImageUrl ? sanitizeClientMediaUrl(raw.ogImageUrl) : undefined,
    videoUrl: raw.videoUrl ? sanitizeClientMediaUrl(raw.videoUrl) : undefined,
    audioUrl: raw.audioUrl ? sanitizeClientMediaUrl(raw.audioUrl) : undefined,
    pdfUrl: raw.pdfUrl ? sanitizeClientMediaUrl(raw.pdfUrl) : undefined,
    sourceUrl: raw.sourceUrl ? sanitizeClientMediaUrl(raw.sourceUrl) : undefined,
    canonicalUrl: raw.canonicalUrl ? sanitizeClientMediaUrl(raw.canonicalUrl) : undefined,
  };
}

function sanitizePageBlockInput(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const blk = raw as Record<string, unknown>;
  const items = Array.isArray(blk.items)
    ? blk.items
        .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .slice(0, 24)
        .map((it) => ({
          ...it,
          imageUrl: it.imageUrl ? sanitizeClientMediaUrl(it.imageUrl) : undefined,
          videoUrl: it.videoUrl ? sanitizeClientMediaUrl(it.videoUrl) : undefined,
        }))
    : undefined;
  let safeEmbedUrl: string | undefined;
  if (typeof blk.embedUrl === 'string' && blk.embedUrl.trim()) {
    const u = isSafeWebhookUrl(blk.embedUrl);
    if (u) safeEmbedUrl = u.toString();
  }
  return {
    ...blk,
    imageUrl: blk.imageUrl ? sanitizeClientMediaUrl(blk.imageUrl) : undefined,
    videoUrl: blk.videoUrl ? sanitizeClientMediaUrl(blk.videoUrl) : undefined,
    audioUrl: blk.audioUrl ? sanitizeClientMediaUrl(blk.audioUrl) : undefined,
    pdfUrl: blk.pdfUrl ? sanitizeClientMediaUrl(blk.pdfUrl) : undefined,
    embedUrl: safeEmbedUrl,
    buttonUrl: blk.buttonUrl ? sanitizeCmsActionUrl(blk.buttonUrl) : undefined,
    ...(items ? { items } : {}),
  };
}

function sanitizePageInput(raw: Record<string, unknown>): Record<string, unknown> {
  const blocks = Array.isArray(raw.blocks)
    ? raw.blocks.map(sanitizePageBlockInput).filter((b): b is Record<string, unknown> => b !== null).slice(0, 35)
    : [];
  return {
    ...raw,
    ogImageUrl: raw.ogImageUrl ? sanitizeClientMediaUrl(raw.ogImageUrl) : undefined,
    canonicalUrl: raw.canonicalUrl ? sanitizeClientMediaUrl(raw.canonicalUrl) : undefined,
    blocks,
  };
}

function sanitizeStrictHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function sanitizeAdsTxtLine(raw: unknown): string {
  const clean = sanitizePlainText(raw, 240);
  if (!clean || clean.startsWith('#')) return clean;
  // Standard IAB ads.txt line: domain, publisher_id, DIRECT|RESELLER[, cert_id]
  if (/^[a-zA-Z0-9.-]+\s*,\s*[a-zA-Z0-9_.-]+\s*,\s*(DIRECT|RESELLER)(\s*,\s*[a-zA-Z0-9_.-]+)?$/i.test(clean)) {
    return clean;
  }
  return '';
}

function sanitizeSeoSettingsInput(
  rawSeo: unknown,
  fallbackSeo: unknown,
  resolvedDomain: string
): Record<string, unknown> {
  const existing = (fallbackSeo && typeof fallbackSeo === 'object' ? fallbackSeo : {}) as Record<string, unknown>;
  const incoming = (rawSeo && typeof rawSeo === 'object' ? rawSeo : existing) as Record<string, unknown>;
  const defaultKeywords = sanitizePlainText(
    Array.isArray(incoming.defaultKeywords)
      ? incoming.defaultKeywords.join(', ')
      : incoming.defaultKeywords ?? existing.defaultKeywords ?? '',
    400
  );
  const organizationSameAs = Array.isArray(incoming.organizationSameAs)
    ? incoming.organizationSameAs.map((u) => sanitizeStrictHttpsUrl(u)).filter(Boolean).slice(0, 10)
    : Array.isArray(existing.organizationSameAs)
      ? existing.organizationSameAs
      : [];
  const googleSiteVerification = sanitizePlainText(
    incoming.googleSiteVerification ?? existing.googleSiteVerification ?? '',
    120
  ).replace(/[^a-zA-Z0-9._=-]/g, '');
  const bingSiteVerification = sanitizePlainText(
    incoming.bingSiteVerification ?? existing.bingSiteVerification ?? '',
    120
  ).replace(/[^a-zA-Z0-9._=-]/g, '');

  return {
    ...existing,
    ...incoming,
    canonicalBaseUrl: resolvedDomain,
    socialDefaultOgImage: incoming.socialDefaultOgImage
      ? sanitizeClientMediaUrl(incoming.socialDefaultOgImage)
      : '',
    llmsTxtCustomDirective: sanitizePlainText(
      incoming.llmsTxtCustomDirective ?? existing.llmsTxtCustomDirective ?? '',
      400
    ),
    defaultKeywords,
    organizationSameAs,
    googleSiteVerification,
    bingSiteVerification,
    enableGoogleDiscoverMeta:
      typeof incoming.enableGoogleDiscoverMeta === 'boolean'
        ? incoming.enableGoogleDiscoverMeta
        : existing.enableGoogleDiscoverMeta !== false,
    enableLlmsFullCorpus:
      typeof incoming.enableLlmsFullCorpus === 'boolean'
        ? incoming.enableLlmsFullCorpus
        : existing.enableLlmsFullCorpus !== false,
  };
}

function sanitizeMonetizationSettings(rawMon: unknown, fallbackMon: unknown): Record<string, unknown> {
  const existing = (fallbackMon && typeof fallbackMon === 'object' ? fallbackMon : {}) as Record<string, unknown>;
  const incoming = (rawMon && typeof rawMon === 'object' ? rawMon : existing) as Record<string, unknown>;
  const rawAdsense = (incoming.adsense && typeof incoming.adsense === 'object'
    ? incoming.adsense
    : (existing.adsense && typeof existing.adsense === 'object' ? existing.adsense : {})) as Record<string, unknown>;

  const rawPub = String(rawAdsense.publisherId ?? '').trim();
  const safePub = /^ca-pub-\d{10,20}$/.test(rawPub) ? rawPub : '';
  const cleanSlot = (val: unknown) => {
    const s = String(val ?? '').trim();
    return /^\d{6,20}$/.test(s) ? s : '';
  };

  const allowedPlatforms = new Set([
    'Amazon Associates',
    'Daraz Affiliate',
    'Impact',
    'PartnerStack',
    'Direct Partner',
    'Reader Support',
  ]);
  const rawOffers = Array.isArray(incoming.affiliateOffers)
    ? incoming.affiliateOffers
    : Array.isArray(existing.affiliateOffers)
      ? existing.affiliateOffers
      : [];

  const affiliateOffers = rawOffers
    .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
    .slice(0, 12)
    .map((o, idx) => {
      const safeUrl = sanitizeStrictHttpsUrl(o.targetUrl);
      return {
        id: sanitizePlainText(o.id || `aff-${idx + 1}`, 64) || `aff-${idx + 1}`,
        platform: allowedPlatforms.has(String(o.platform)) ? String(o.platform) : 'Direct Partner',
        badge: sanitizePlainText(o.badge, 40),
        title: sanitizePlainText(o.title, 120),
        description: sanitizePlainText(o.description, 260),
        ctaLabel: sanitizePlainText(o.ctaLabel || 'Explore Offer', 48) || 'Explore Offer',
        targetUrl: safeUrl,
        couponCode: sanitizePlainText(o.couponCode, 40),
        active: Boolean(o.active && safeUrl),
      };
    })
    .filter((o) => o.title.length > 0);

  const rawAdsTxt =
    typeof incoming.adsTxtLines === 'string'
      ? incoming.adsTxtLines.split('\n')
      : Array.isArray(incoming.adsTxtLines)
        ? incoming.adsTxtLines
        : typeof existing.adsTxtLines === 'string'
          ? existing.adsTxtLines.split('\n')
          : [];
  const adsTxtLines = rawAdsTxt.map(sanitizeAdsTxtLine).filter(Boolean).slice(0, 40).join('\n');

  return {
    enableMonetization:
      typeof incoming.enableMonetization === 'boolean'
        ? incoming.enableMonetization
        : existing.enableMonetization !== false,
    showSponsorLabels:
      typeof incoming.showSponsorLabels === 'boolean'
        ? incoming.showSponsorLabels
        : existing.showSponsorLabels !== false,
    adsense: {
      enabled: Boolean(rawAdsense.enabled && safePub),
      publisherId: safePub,
      autoAdsEnabled: Boolean(rawAdsense.autoAdsEnabled),
      leaderboardSlotId: cleanSlot(rawAdsense.leaderboardSlotId),
      inFeedSlotId: cleanSlot(rawAdsense.inFeedSlotId),
      inArticleSlotId: cleanSlot(rawAdsense.inArticleSlotId),
      sidebarSlotId: cleanSlot(rawAdsense.sidebarSlotId),
    },
    ezoicSiteId: sanitizePlainText(incoming.ezoicSiteId ?? existing.ezoicSiteId ?? '', 64),
    mgidSiteId: sanitizePlainText(incoming.mgidSiteId ?? existing.mgidSiteId ?? '', 64),
    taboolaPublisherId: sanitizePlainText(incoming.taboolaPublisherId ?? existing.taboolaPublisherId ?? '', 64),
    adsterraDirectLink: sanitizeStrictHttpsUrl(incoming.adsterraDirectLink ?? existing.adsterraDirectLink ?? ''),
    amazonAffiliateTag: sanitizePlainText(incoming.amazonAffiliateTag ?? existing.amazonAffiliateTag ?? '', 64),
    readerSupportEnabled:
      typeof incoming.readerSupportEnabled === 'boolean'
        ? incoming.readerSupportEnabled
        : existing.readerSupportEnabled !== false,
    readerSupportHeadline:
      sanitizePlainText(
        incoming.readerSupportHeadline ?? existing.readerSupportHeadline ?? 'Support Independent Journalism',
        120
      ) || 'Support Independent Journalism',
    readerSupportDescription: sanitizePlainText(
      incoming.readerSupportDescription ?? existing.readerSupportDescription ?? '',
      280
    ),
    readerSupportCtaLabel:
      sanitizePlainText(incoming.readerSupportCtaLabel ?? existing.readerSupportCtaLabel ?? 'Partner With Us', 48) ||
      'Partner With Us',
    readerSupportUrl: sanitizeCmsActionUrl(incoming.readerSupportUrl ?? existing.readerSupportUrl ?? '') || '',
    adsTxtLines,
    affiliateOffers,
  };
}

function sanitizeCssHexColor(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeSiteSettingsInput(
  raw: Record<string, unknown>,
  fallback: Record<string, unknown> | null
): Record<string, unknown> {
  const base = fallback && typeof fallback === 'object' ? fallback : {};
  const mergedInput: Record<string, unknown> = { ...base, ...raw };
  const existingSeo = (base.seoSettings as Record<string, unknown>) || {};
  const incomingSeo =
    mergedInput.seoSettings && typeof mergedInput.seoSettings === 'object'
      ? (mergedInput.seoSettings as Record<string, unknown>)
      : existingSeo;
  const resolvedDomain =
    typeof mergedInput.primaryDomain === 'string'
      ? normalizeDomainOrigin(mergedInput.primaryDomain)
      : normalizeDomainOrigin(incomingSeo.canonicalBaseUrl ?? base.primaryDomain ?? '');
  const rawHook = typeof mergedInput.webhookUrl === 'string' ? mergedInput.webhookUrl.trim() : '';
  const safeHook = rawHook && isSafeWebhookUrl(rawHook) ? rawHook : '';
  const safeCors =
    typeof mergedInput.publicApiCorsOrigins === 'string'
      ? mergedInput.publicApiCorsOrigins
          .split(',')
          .map((s) => normalizeDomainOrigin(s))
          .filter(Boolean)
          .join(', ')
      : String(base.publicApiCorsOrigins || '');
  return {
    ...mergedInput,
    siteName: sanitizePlainText(mergedInput.siteName || 'iconpostbd', 80) || 'iconpostbd',
    brandMarkText: sanitizePlainText(mergedInput.brandMarkText || 'i', 4) || 'i',
    tagline: sanitizePlainText(mergedInput.tagline ?? '', 180),
    footerBio: sanitizePlainText(mergedInput.footerBio ?? '', 400),
    footerCopyright: sanitizePlainText(mergedInput.footerCopyright ?? '', 180),
    headerCtaLabel: sanitizePlainText(mergedInput.headerCtaLabel ?? 'Listen Live', 48),
    primaryColor: sanitizeCssHexColor(mergedInput.primaryColor, String(base.primaryColor || '#E1262D')) || '#E1262D',
    secondaryColor: sanitizeCssHexColor(mergedInput.secondaryColor, String(base.secondaryColor || '#0D47FF')) || '#0D47FF',
    headerBgColor: sanitizeCssHexColor(mergedInput.headerBgColor, ''),
    footerBgColor: sanitizeCssHexColor(mergedInput.footerBgColor, String(base.footerBgColor || '#0B0F17')) || '#0B0F17',
    siteIconUrl: sanitizeClientMediaUrl(mergedInput.siteIconUrl ?? ''),
    faviconUrl: sanitizeClientMediaUrl(mergedInput.faviconUrl ?? ''),
    headerCtaUrl: sanitizeCmsActionUrl(mergedInput.headerCtaUrl ?? 'section:audio_news') || 'section:audio_news',
    primaryDomain: resolvedDomain,
    webhookUrl: safeHook,
    publicApiCorsOrigins: safeCors,
    seoSettings: sanitizeSeoSettingsInput(mergedInput.seoSettings, base.seoSettings, resolvedDomain),
    monetizationSettings: sanitizeMonetizationSettings(mergedInput.monetizationSettings, base.monetizationSettings),
  };
}

interface AuthorizedActor {
  id: string;
  email: string;
  displayName: string;
  role: string;
  permissions: ServerPermissionSet;
  isAdmin: boolean;
}

function resolveTokenAuthorizedActor(req: Request, store: ServerCmsStore): AuthorizedActor | null {
  const minAdminVer = store.adminProfile?.credentialVersion ?? 1;
  const adminSess = verifyAdminBearerToken(req, minAdminVer);
  if (adminSess) {
    const ap = store.adminProfile;
    return {
      id: adminSess.sub,
      email: ap?.email || 'admin@iconpostbd.news',
      displayName: ap?.displayName || 'Super Admin',
      role: 'Super Admin',
      permissions: resolvePermissionsForRole(store, 'Super Admin'),
      isAdmin: true,
    };
  }

  const staffSess = verifyStaffBearerToken(req);
  if (staffSess) {
    const activeAcc = store.staffAccounts.find(
      (a) => a.id === staffSess.sub && a.status === 'active'
    );
    if (!activeAcc) return null;
    if ((staffSess.ver ?? 1) < (activeAcc.credentialVersion ?? 1)) return null;
    const perms = resolvePermissionsForRole(store, activeAcc.role);
    if (!perms.canAccessNewsroom) return null;
    return {
      id: activeAcc.id,
      email: activeAcc.email,
      displayName: activeAcc.name,
      role: activeAcc.role,
      permissions: perms,
      isAdmin: activeAcc.role === 'Super Admin' || activeAcc.role === 'Admin',
    };
  }
  return null;
}

async function fetchFirestoreUserRole(uid: string, rawFirebaseToken: string): Promise<string | null> {
  if (!firebaseConfig.projectId || !uid || !rawFirebaseToken) return null;
  const dbId = (firebaseConfig.firestoreDatabaseId || '(default)').trim() || '(default)';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents/users_private/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${rawFirebaseToken}` },
    });
    if (!resp.ok) return null;
    const doc = (await resp.json()) as { fields?: { role?: { stringValue?: string } } };
    const roleVal = String(doc?.fields?.role?.stringValue || '').trim();
    return VALID_SERVER_ROLES.has(roleVal) ? roleVal : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function verifyAnyAuthorizedStaff(req: Request): Promise<AuthorizedActor | null> {
  let store = readCmsStore();
  let tokenActor = resolveTokenAuthorizedActor(req, store);
  if (tokenActor) return tokenActor;

  if (hasExternalKv()) {
    await ensureServerlessStoreHydrated(true);
    store = readCmsStore();
    tokenActor = resolveTokenAuthorizedActor(req, store);
    if (tokenActor) return tokenActor;
  }

  const fbUser = await verifyFirebaseBearerToken(req);
  if (fbUser && fbUser.email_verified) {
    const emailLower = (fbUser.email || '').toLowerCase();
    const matchedStaff = store.staffAccounts.find(
      (a) => a.email.toLowerCase() === emailLower && a.status === 'active'
    );
    let resolvedRole =
      emailLower === 'nioooleo@gmail.com'
        ? 'Super Admin'
        : matchedStaff?.role || '';
    if (!resolvedRole) {
      const authHdr = String(req.headers.authorization || '');
      const rawFbTok = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
      const firestoreRole = await fetchFirestoreUserRole(fbUser.uid, rawFbTok);
      resolvedRole = firestoreRole || 'Registered User';
    }
    const perms = resolvePermissionsForRole(store, resolvedRole);
    return {
      id: fbUser.uid,
      email: fbUser.email || '',
      displayName: matchedStaff?.name || fbUser.email?.split('@')[0] || 'Staff Member',
      role: resolvedRole,
      permissions: perms,
      isAdmin: resolvedRole === 'Super Admin' || resolvedRole === 'Admin',
    };
  }
  return null;
}

const DEFAULT_RSS_FEEDS = [
  // Bangladesh National Newspapers, TV Broadcasters & Verified Websites
  { id: 'dailystar-news', name: 'The Daily Star', url: 'https://www.thedailystar.net/news/rss.xml', category: 'Bangladesh National', enabled: true },
  { id: 'dailystar-biz', name: 'The Daily Star Business', url: 'https://www.thedailystar.net/business/rss.xml', category: 'Business', enabled: true },
  { id: 'dailystar-sports', name: 'The Daily Star Sports', url: 'https://www.thedailystar.net/sports/rss.xml', category: 'Sports', enabled: true },
  { id: 'prothomalo-en', name: 'Prothom Alo English', url: 'https://en.prothomalo.com/feed', category: 'Bangladesh National', enabled: true },
  { id: 'dhakatribune-bd', name: 'Dhaka Tribune', url: 'https://www.dhakatribune.com/feed/', category: 'Bangladesh National', enabled: true },
  { id: 'tbs-bd', name: 'The Business Standard BD', url: 'https://news.google.com/rss/search?q=site:tbsnews.net&hl=en&gl=BD&ceid=BD:en', category: 'Economy', enabled: true },
  { id: 'channeli-tv', name: 'Channel i TV', url: 'https://www.channelionline.com/feed/', category: 'Bangladesh National', enabled: true },
  { id: 'ekattor-tv', name: 'Ekattor TV', url: 'https://ekattor.tv/feed/', category: 'Bangladesh National', enabled: true },
  { id: 'jagonews24-bd', name: 'Jago News 24', url: 'https://www.jagonews24.com/rss/rss.xml', category: 'Bangladesh National', enabled: true },
  { id: 'banglatribune-bd', name: 'Bangla Tribune', url: 'https://www.banglatribune.com/feed/', category: 'Bangladesh National', enabled: true },

  // BBC (Broadcast, World, Business, Technology, Sport, Culture & Education)
  { id: 'bbc-top', name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/rss.xml', category: 'International', enabled: true },
  { id: 'bbc-world', name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', category: 'International', enabled: true },
  { id: 'bbc-business', name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', category: 'Business', enabled: true },
  { id: 'bbc-tech', name: 'BBC Technology', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', category: 'Technology', enabled: true },
  { id: 'bbc-sport', name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', category: 'Sports', enabled: true },
  { id: 'bbc-entertainment', name: 'BBC Entertainment & Arts', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', category: 'Entertainment', enabled: true },
  { id: 'bbc-education', name: 'BBC Education', url: 'https://feeds.bbci.co.uk/news/education/rss.xml', category: 'Education', enabled: true },

  // Share Bazar, Coin, Gold, Cricket, Football, Science & Health & Lifestyle Desks
  { id: 'share-bazar-bd', name: 'Share Bazar & DSE Wire', url: 'https://news.google.com/rss/search?q=(%22DSE%22+OR+%22Dhaka+Stock%22+OR+%22share+market%22+OR+%22stock+exchange%22)+(site:thedailystar.net+OR+site:tbsnews.net+OR+site:thefinancialexpress.com.bd)&hl=en&gl=BD&ceid=BD:en', category: 'Share Bazar', enabled: true },
  { id: 'coin-coindesk', name: 'CoinDesk Crypto', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', category: 'Coin', enabled: true },
  { id: 'gold-bullion-wire', name: 'Gold & Bullion Wire', url: 'https://news.google.com/rss/search?q=(%22gold+price%22+OR+%22gold+rate%22+OR+%22bullion%22+OR+%22BAJUS%22)&hl=en-US&gl=US&ceid=US:en', category: 'Gold', enabled: true },
  { id: 'bbc-cricket', name: 'BBC Sport Cricket', url: 'https://feeds.bbci.co.uk/sport/cricket/rss.xml', category: 'Cricket', enabled: true },
  { id: 'bbc-football', name: 'BBC Sport Football', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', category: 'Football', enabled: true },
  { id: 'bbc-science-health', name: 'BBC Science & Health', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', category: 'Science & Health', enabled: true },
  { id: 'guardian-lifestyle', name: 'The Guardian Lifestyle', url: 'https://www.theguardian.com/lifeandstyle/rss', category: 'Lifestyle', enabled: true },
  { id: 'adventure-wire', name: 'Global Adventure & Expeditions', url: 'https://news.google.com/rss/search?q=(adventure+OR+expedition+OR+mountaineering+OR+trekking+OR+sundarbans+OR+outdoor+exploration)&hl=en-US&gl=US&ceid=US:en', category: 'Adventure', enabled: true },
  { id: 'scholarship-wire', name: 'Global Scholarships & Grants', url: 'https://news.google.com/rss/search?q=(scholarship+OR+fellowship+OR+chevening+OR+fulbright+OR+erasmus+OR+%22study+abroad+grant%22)&hl=en-US&gl=US&ceid=US:en', category: 'Scholarship', enabled: true },
  { id: 'emergency-wire', name: 'Emergency & Disaster Alert Wire', url: 'https://news.google.com/rss/search?q=(%22emergency+alert%22+OR+%22cyclone+warning%22+OR+%22flood+relief%22+OR+%22rescue+operation%22+OR+%22earthquake+response%22)&hl=en-US&gl=US&ceid=US:en', category: 'Emergency', enabled: true },
  { id: 'bbc-health', name: 'BBC Health & Medicine', url: 'https://feeds.bbci.co.uk/news/health/rss.xml', category: 'Health', enabled: true },
  { id: 'beauty-wire', name: 'Beauty, Skincare & Fashion Wire', url: 'https://news.google.com/rss/search?q=(skincare+OR+%22beauty+care%22+OR+cosmetics+OR+fashion+designer+OR+wellness+routine)&hl=en-US&gl=US&ceid=US:en', category: 'Beauty', enabled: true },
  { id: 'cook-wire', name: 'Culinary, Cooking & Chefs Wire', url: 'https://news.google.com/rss/search?q=(%22cooking+recipe%22+OR+%22home+cooking%22+OR+%22chef+kitchen%22+OR+%22culinary+technique%22)&hl=en-US&gl=US&ceid=US:en', category: 'Cook', enabled: true },
  { id: 'guardian-food', name: 'The Guardian Food & Gastronomy', url: 'https://www.theguardian.com/food/rss', category: 'Food', enabled: true },
  { id: 'guardian-travel', name: 'The Guardian Travel', url: 'https://www.theguardian.com/travel/rss', category: 'Travel', enabled: true },
  { id: 'motivation-wire', name: 'Motivation, Leadership & Mindset', url: 'https://news.google.com/rss/search?q=(%22personal+growth%22+OR+%22mindset+habits%22+OR+motivation+OR+%22leadership+lessons%22+OR+resilience)&hl=en-US&gl=US&ceid=US:en', category: 'Motivation', enabled: true },
  { id: 'honorm-wire', name: 'Honors, Laureates & Distinctions', url: 'https://news.google.com/rss/search?q=(%22Nobel+Prize%22+OR+%22Ekushey+Padak%22+OR+%22Independence+Award%22+OR+%22civic+honor%22+OR+%22lifetime+achievement+award%22)&hl=en-US&gl=US&ceid=US:en', category: 'Honorm', enabled: true },

  // CNN & Major International TV, Newspapers & Wire Agencies
  { id: 'cnn-international', name: 'CNN', url: 'https://news.google.com/rss/search?q=site:cnn.com&hl=en-US&gl=US&ceid=US:en', category: 'International', enabled: true },
  { id: 'aljazeera-tv', name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', category: 'International', enabled: true },
  { id: 'reuters-wire', name: 'Reuters', url: 'https://news.google.com/rss/search?q=site:reuters.com&hl=en-US&gl=US&ceid=US:en', category: 'International', enabled: true },
  { id: 'ap-news', name: 'Associated Press (AP)', url: 'https://news.google.com/rss/search?q=site:apnews.com&hl=en-US&gl=US&ceid=US:en', category: 'Politics', enabled: true },
  { id: 'guardian-world', name: 'The Guardian', url: 'https://www.theguardian.com/world/rss', category: 'International', enabled: true },
  { id: 'dw-tv', name: 'Deutsche Welle (DW)', url: 'https://rss.dw.com/xml/rss-en-all', category: 'International', enabled: true },
  { id: 'france24-tv', name: 'France 24', url: 'https://www.france24.com/en/rss', category: 'International', enabled: true },
  { id: 'skynews-tv', name: 'Sky News', url: 'https://feeds.skynews.com/feeds/rss/world.xml', category: 'International', enabled: true },
  { id: 'cnbc-world', name: 'CNBC Markets', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362', category: 'Economy', enabled: true },
  { id: 'npr-world', name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', category: 'International', enabled: true },
  { id: 'nyt-world', name: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', category: 'International', enabled: true },
];

const DEFAULT_AUTOMATION_RULES = [
  {
    id: 'auto-welcome-dispatch',
    name: 'Welcome Briefing Email',
    type: 'welcome_email',
    enabled: true,
    targetSegment: 'General',
    frequency: 'on_signup',
    subjectTemplate: 'Welcome to iconpostbd — Your Daily Independent Briefing',
    bodyTemplate:
      'Thank you for subscribing to iconpostbd. Expect verified national & global dispatches, live market rates, and exclusive special reports.',
    offerCode: 'WELCOME-VIP',
    webhookEnabled: false,
    runCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'auto-daily-digest',
    name: 'Morning Broadsheet Digest',
    type: 'newsletter_digest',
    enabled: true,
    targetSegment: 'All Active',
    frequency: 'daily',
    subjectTemplate: 'Morning Edition: Top Verified Stories & Market Desk',
    bodyTemplate:
      'Curated daily roundup of top national headlines, Share Bazar & bullion movements, and global desk dispatches.',
    webhookEnabled: false,
    runCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'auto-scheduled-publisher',
    name: 'Scheduled Content Auto-Publisher',
    type: 'scheduled_content',
    enabled: true,
    targetSegment: 'All Active',
    frequency: 'hourly',
    subjectTemplate: 'Automated Publishing Queue Check',
    bodyTemplate:
      'Promotes scheduled posts, pages, campaigns, and social dispatches once their scheduled timestamp is reached.',
    webhookEnabled: false,
    runCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

function createEmptyAnalytics(): AnalyticsStore {
  return {
    daily: {},
    articleViews: {},
    categoryViews: {},
    searchTerms: {},
    devices: { desktop: 0, mobile: 0, tablet: 0 },
    channels: {},
    locations: {
      countries: {},
      regions: {},
      cities: {},
      languages: {},
      timezones: {},
    },
    conversions: {
      bookmarks: 0,
      subscribers: 0,
      adClicks: 0,
      shares: 0,
      comments: 0,
    },
    recentEvents: [],
    totalViews: 0,
    totalLikes: 0,
    totalAdClicks: 0,
  };
}

function getDateKey(isoOrNow?: string): string {
  const d = isoOrNow ? new Date(isoOrNow) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function ensureDailyBucket(store: ServerCmsStore, dateKey = getDateKey()): DailyAnalyticsBucket {
  if (!store.analytics) store.analytics = createEmptyAnalytics();
  if (!store.analytics.daily[dateKey]) {
    store.analytics.daily[dateKey] = {
      date: dateKey,
      views: 0,
      likes: 0,
      adClicks: 0,
      adImpressions: 0,
      subscribers: 0,
      comments: 0,
      searches: 0,
    };
  }
  const keys = Object.keys(store.analytics.daily).sort();
  if (keys.length > 60) {
    for (const oldKey of keys.slice(0, keys.length - 60)) {
      delete store.analytics.daily[oldKey];
    }
  }
  return store.analytics.daily[dateKey];
}

function buildDefaultAdminProfile(): AdminProfileStore {
  return {
    displayName: 'Super Admin',
    username: getActiveAdminUsername(),
    email: 'admin@iconpostbd.news',
    title: 'Managing Editor & System Administrator',
    department: 'Executive Editorial Desk',
    bio: 'Primary newsroom administrator overseeing publication workflow, security governance, and digital infrastructure.',
    avatarUrl: '',
    phone: '',
    location: 'Dhaka Newsroom',
    timezone: 'Asia/Dhaka',
    preferredLanguage: 'en',
    socialLinks: {},
    notifications: {
      breakingAlerts: true,
      commentModeration: true,
      subscriberDigest: true,
      securityLogins: true,
    },
    sessionTtlHours: 8,
    credentialVersion: 1,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeAdminProfileStore(raw: unknown): AdminProfileStore {
  const def = buildDefaultAdminProfile();
  if (!raw || typeof raw !== 'object') return def;
  const src = raw as Partial<AdminProfileStore>;
  const notif = src.notifications && typeof src.notifications === 'object' ? src.notifications : def.notifications;
  const social = src.socialLinks && typeof src.socialLinks === 'object' ? src.socialLinks : {};
  const ttl = Number(src.sessionTtlHours);
  const ver = Number(src.credentialVersion);
  return {
    displayName: typeof src.displayName === 'string' && src.displayName.trim() ? src.displayName.trim() : def.displayName,
    username: getActiveAdminUsername(),
    email: typeof src.email === 'string' && src.email.trim() ? src.email.trim() : def.email,
    title: typeof src.title === 'string' ? src.title : def.title,
    department: typeof src.department === 'string' ? src.department : def.department,
    bio: typeof src.bio === 'string' ? src.bio : def.bio,
    avatarUrl: typeof src.avatarUrl === 'string' ? src.avatarUrl : '',
    phone: typeof src.phone === 'string' ? src.phone : '',
    location: typeof src.location === 'string' ? src.location : def.location,
    timezone: typeof src.timezone === 'string' && src.timezone.trim() ? src.timezone : def.timezone,
    preferredLanguage: typeof src.preferredLanguage === 'string' && src.preferredLanguage.trim() ? src.preferredLanguage : def.preferredLanguage,
    socialLinks: {
      x: typeof social.x === 'string' ? social.x : '',
      linkedin: typeof social.linkedin === 'string' ? social.linkedin : '',
      website: typeof social.website === 'string' ? social.website : '',
    },
    notifications: {
      breakingAlerts: notif.breakingAlerts ?? true,
      commentModeration: notif.commentModeration ?? true,
      subscriberDigest: notif.subscriberDigest ?? true,
      securityLogins: notif.securityLogins ?? true,
    },
    sessionTtlHours: Number.isFinite(ttl) ? Math.min(72, Math.max(1, Math.round(ttl))) : 8,
    credentialVersion: Number.isFinite(ver) && ver >= 1 ? Math.floor(ver) : 1,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : def.updatedAt,
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy : undefined,
  };
}

function readCmsStore(): ServerCmsStore {
  const empty: ServerCmsStore = {
    articles: [],
    pages: [],
    homepageSections: [],
    navigationItems: [],
    mediaAssets: [],
    campaigns: [],
    rolePermissions: [],
    staffAccounts: [],
    adminProfile: buildDefaultAdminProfile(),
    comments: [],
    subscribers: [],
    subscriberDispatches: [],
    automationRules: [...DEFAULT_AUTOMATION_RULES],
    automationLogs: [],
    socialAccounts: [],
    socialPosts: [],
    siteSettings: null,
    categories: [],
    topics: [],
    tags: [],
    rssFeeds: DEFAULT_RSS_FEEDS,
    revisions: {},
    auditLogs: [],
    analytics: createEmptyAnalytics(),
  };
  try {
    if (!fs.existsSync(CMS_STORE_FILE)) return empty;
    const parsed = JSON.parse(fs.readFileSync(CMS_STORE_FILE, 'utf8')) as Partial<ServerCmsStore>;
    const legacyStaleUrls = new Set([
      'http://rss.cnn.com/rss/edition.rss',
      'https://rss.cnn.com/rss/edition.rss',
      'https://www.tbsnews.net/rss.xml',
      'https://www.thedailystar.net/frontpage/rss.xml',
    ]);
    let feeds = Array.isArray(parsed.rssFeeds) && parsed.rssFeeds.length > 0 ? parsed.rssFeeds : DEFAULT_RSS_FEEDS;
    feeds = feeds.filter((f) => !legacyStaleUrls.has(f.url));
    if (feeds.length < DEFAULT_RSS_FEEDS.length) {
      const existingIds = new Set(feeds.map((f) => f.id));
      for (const df of DEFAULT_RSS_FEEDS) {
        if (!existingIds.has(df.id)) feeds.push(df);
      }
    }
    const rawAnalytics = parsed.analytics as Partial<AnalyticsStore> | undefined;
    const rawLoc = rawAnalytics?.locations;
    const analytics: AnalyticsStore = {
      daily: rawAnalytics?.daily && typeof rawAnalytics.daily === 'object' ? rawAnalytics.daily : {},
      articleViews:
        rawAnalytics?.articleViews && typeof rawAnalytics.articleViews === 'object'
          ? rawAnalytics.articleViews
          : {},
      categoryViews:
        rawAnalytics?.categoryViews && typeof rawAnalytics.categoryViews === 'object'
          ? rawAnalytics.categoryViews
          : {},
      searchTerms:
        rawAnalytics?.searchTerms && typeof rawAnalytics.searchTerms === 'object'
          ? rawAnalytics.searchTerms
          : {},
      devices: {
        desktop: Number(rawAnalytics?.devices?.desktop || 0),
        mobile: Number(rawAnalytics?.devices?.mobile || 0),
        tablet: Number(rawAnalytics?.devices?.tablet || 0),
      },
      channels:
        rawAnalytics?.channels && typeof rawAnalytics.channels === 'object'
          ? rawAnalytics.channels
          : {},
      locations: {
        countries: rawLoc?.countries && typeof rawLoc.countries === 'object' ? rawLoc.countries : {},
        regions: rawLoc?.regions && typeof rawLoc.regions === 'object' ? rawLoc.regions : {},
        cities: rawLoc?.cities && typeof rawLoc.cities === 'object' ? rawLoc.cities : {},
        languages: rawLoc?.languages && typeof rawLoc.languages === 'object' ? rawLoc.languages : {},
        timezones: rawLoc?.timezones && typeof rawLoc.timezones === 'object' ? rawLoc.timezones : {},
      },
      conversions: {
        bookmarks: Number(rawAnalytics?.conversions?.bookmarks || 0),
        subscribers: Number(rawAnalytics?.conversions?.subscribers || 0),
        adClicks: Number(rawAnalytics?.conversions?.adClicks || 0),
        shares: Number(rawAnalytics?.conversions?.shares || 0),
        comments: Number(rawAnalytics?.conversions?.comments || 0),
      },
      recentEvents: Array.isArray(rawAnalytics?.recentEvents)
        ? rawAnalytics.recentEvents.slice(0, 40)
        : [],
      totalViews: Number(rawAnalytics?.totalViews || 0),
      totalLikes: Number(rawAnalytics?.totalLikes || 0),
      totalAdClicks: Number(rawAnalytics?.totalAdClicks || 0),
    };
    return {
      articles: Array.isArray(parsed.articles) ? parsed.articles : [],
      pages: Array.isArray(parsed.pages) ? parsed.pages : [],
      homepageSections: Array.isArray(parsed.homepageSections) ? parsed.homepageSections : [],
      navigationItems: Array.isArray(parsed.navigationItems) ? parsed.navigationItems : [],
      mediaAssets: Array.isArray(parsed.mediaAssets) ? parsed.mediaAssets : [],
      campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
      rolePermissions: Array.isArray(parsed.rolePermissions) ? parsed.rolePermissions : [],
      staffAccounts: Array.isArray(parsed.staffAccounts) ? parsed.staffAccounts : [],
      adminProfile: normalizeAdminProfileStore(parsed.adminProfile),
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      subscriberDispatches: Array.isArray(parsed.subscriberDispatches) ? parsed.subscriberDispatches : [],
      automationRules: Array.isArray(parsed.automationRules)
        ? parsed.automationRules
        : [...DEFAULT_AUTOMATION_RULES],
      automationLogs: Array.isArray(parsed.automationLogs) ? parsed.automationLogs : [],
      socialAccounts: Array.isArray(parsed.socialAccounts) ? parsed.socialAccounts : [],
      socialPosts: Array.isArray(parsed.socialPosts) ? parsed.socialPosts : [],
      siteSettings: parsed.siteSettings || null,
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      rssFeeds: feeds,
      revisions: parsed.revisions && typeof parsed.revisions === 'object' ? parsed.revisions : {},
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      analytics,
      mediaBlobs: parsed.mediaBlobs && typeof parsed.mediaBlobs === 'object' ? parsed.mediaBlobs : {},
    };
  } catch {
    return empty;
  }
}

function writeCmsStore(store: ServerCmsStore): void {
  const serialized = JSON.stringify(store, null, 2);
  fs.writeFileSync(CMS_STORE_FILE, serialized, 'utf8');
  if (hasExternalKv()) {
    queueKvWrite(kvSetText(KV_KEY_CMS, serialized));
  }
}

// --- SSRF-Hardened Live RSS & Weather Telemetry ---
const ALLOWED_RSS_HOSTS = new Set([
  'www.thedailystar.net',
  'en.prothomalo.com',
  'www.prothomalo.com',
  'www.dhakatribune.com',
  'www.channelionline.com',
  'ekattor.tv',
  'www.jagonews24.com',
  'www.banglatribune.com',
  'feeds.bbci.co.uk',
  'news.google.com',
  'www.bing.com',
  'feeds.npr.org',
  'www.theguardian.com',
  'rss.nytimes.com',
  'www.aljazeera.com',
  'rss.dw.com',
  'www.france24.com',
  'feeds.skynews.com',
  'search.cnbc.com',
  'www.nature.com',
  'www.coindesk.com',
  'cointelegraph.com',
  'www.espncricinfo.com',
  'allafrica.com',
  'www.africanews.com',
  'www.theafricareport.com',
  'www.middleeasteye.net',
  'mondoweiss.net',
  'www.kyivpost.com',
  'www.ukrinform.net',
  'globalvoices.org',
  'theintercept.com',
  'www.bellingcat.com',
  'www.propublica.org',
  'news.un.org',
  'www.dawn.com',
  'www.thehindu.com',
  'www.japantimes.co.jp',
  'www.smh.com.au',
  'en.mercopress.com',
  'newsapi.org',
]);

function isSafeExternalFeedUrl(rawUrl: string): URL | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:')
    ) {
      return null;
    }
    if (!ALLOWED_RSS_HOSTS.has(host)) return null;
    return u;
  } catch {
    return null;
  }
}

async function safeFetchAllowedFeed(
  initialUrl: URL,
  signal: AbortSignal,
  headers: Record<string, string>,
  maxRedirects = 2
): Promise<globalThis.Response | null> {
  let current = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const resp = await fetch(current.toString(), {
      signal,
      headers,
      redirect: 'manual',
    });
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) return null;
      const nextUrl = isSafeExternalFeedUrl(new URL(loc, current).toString());
      if (!nextUrl) return null;
      current = nextUrl;
      continue;
    }
    return resp;
  }
  return null;
}

function isSafeWebhookUrl(rawUrl: string): URL | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    if (!host || !host.includes('.')) return null;
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:')
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

async function dispatchEditorialWebhook(
  webhookUrl: unknown,
  eventName: string,
  payload: Record<string, unknown>
): Promise<{ delivered: boolean; status?: number; error?: string }> {
  if (typeof webhookUrl !== 'string' || !webhookUrl.trim()) {
    return { delivered: false, error: 'No webhook URL configured.' };
  }
  const safeUrl = isSafeWebhookUrl(webhookUrl);
  if (!safeUrl) {
    return {
      delivered: false,
      error: 'Webhook URL must use HTTPS on a public non-private domain.',
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(safeUrl.toString(), {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'iconpostbd-CMS-Webhook/1.0',
        'X-Iconpostbd-Event': eventName,
      },
      body: JSON.stringify({
        event: eventName,
        timestamp: new Date().toISOString(),
        data: payload,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.status >= 300 && resp.status < 400) {
      return { delivered: false, status: resp.status, error: 'Webhook HTTP redirects are blocked for security.' };
    }
    return { delivered: resp.ok, status: resp.status };
  } catch (err) {
    return {
      delivered: false,
      error: err instanceof Error ? err.message : 'Webhook request timed out or failed.',
    };
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#039;/g, "'")
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '—')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fallbackEditorialImageForCategory(category: string): string {
  switch (category) {
    case 'Economy':
    case 'Business':
    case 'Share Bazar':
    case 'Coin':
    case 'Gold':
      return '/src/assets/images/hero_climate_desk_1795430987467.jpg';
    case 'Technology':
    case 'Science & Health':
      return '/src/assets/images/tech_science_screen_1795430986363.jpg';
    case 'Education':
    case 'Scholarship':
    case 'Health':
    case 'Cook':
    case 'Food':
      return '/src/assets/images/food_health_editorial_1795430987279.jpg';
    case 'Sports':
    case 'Cricket':
    case 'Football':
    case 'Adventure':
    case 'Travel':
      return '/src/assets/images/sports_adventure_kayak_1795430986551.jpg';
    case 'Bangladesh National':
    case 'Politics':
    case 'International':
    case 'Emergency':
    case 'Honorm':
      return '/src/assets/images/world_summit_urban_1795430987551.jpg';
    case 'Beauty':
    case 'Motivation':
    default:
      return '/src/assets/images/urban_culture_cycling_1795430986750.jpg';
  }
}

function classifyEditorialCategory(
  title: string,
  link: string,
  xmlCategory: string,
  feedDefaultCategory: string
): string {
  const hay = `${link} ${xmlCategory} ${title}`.toLowerCase();
  if (/(\bcoin\b|bitcoin|btc|ethereum|eth\b|solana|crypto|blockchain|binance|ripple|xrp|stablecoin|web3|coindesk)/i.test(hay)) {
    return 'Coin';
  }
  if (/(\bgold\b|bullion|bajus|xau|silver price|carat|vori|precious metal|jewelers)/i.test(hay)) {
    return 'Gold';
  }
  if (/(share bazar|dhaka stock|dse\b|dsex|cse\b|stock exchange|share price|equities|ipo\b|bsec\b|sensex|nifty|s&p 500|nasdaq|dow jones|wall street|mutual fund)/i.test(hay)) {
    return 'Share Bazar';
  }
  if (/(emergency|cyclone|flood relief|earthquake|evacuation|disaster alert|rescue operation|fire service|storm warning|tornado|tsunami|red alert|helpline)/i.test(hay)) {
    return 'Emergency';
  }
  if (/(scholarship|fellowship|stipend|bursary|chevening|fulbright|erasmus|study grant|tuition waiver|merit award)/i.test(hay)) {
    return 'Scholarship';
  }
  if (/(honorm|nobel prize|ekushey padak|independence award|laureate|knighthood|pulitzer|state honor|lifetime achievement|medal of freedom|civic honor)/i.test(hay)) {
    return 'Honorm';
  }
  if (/(adventure|expedition|trekking|mountaineering|hiking|kayak|sundarbans tour|wilderness|climbing|rafting)/i.test(hay)) {
    return 'Adventure';
  }
  if (/(\/travel|tourism|airline|flight route|hotel|vacation|destination|backpacking|cruise|passport)/i.test(hay)) {
    return 'Travel';
  }
  if (/(recipe|cooking|bake|baking|kitchen|roast|simmer|skillet|culinary technique|home cook)/i.test(hay)) {
    return 'Cook';
  }
  if (/(\/food|restaurant|chef|gastronomy|cuisine|dining|street food|harvest|spice|tea estate|organic farm)/i.test(hay)) {
    return 'Food';
  }
  if (/(skincare|beauty|cosmetic|dermatolog|makeup|fragrance|runway|couture|apparel|haircare|serum)/i.test(hay)) {
    return 'Beauty';
  }
  if (/(motivation|mindset|productivity|self-improvement|resilience|habit|mentorship|founder story|inspiration)/i.test(hay)) {
    return 'Motivation';
  }
  if (/(\/health|medical|hospital|vaccine|dengue|nutrition|mental health|cardiology|nhs|who\b|therapy|clinic)/i.test(hay)) {
    return 'Health';
  }
  if (/(cricket|tigers|bcb\b|icc\b|ipl\b|bpl\b|test match|odi\b|t20\b|wicket|batsman|bowler|ashes|world cup cricket|espncricinfo)/i.test(hay)) {
    return 'Cricket';
  }
  if (/(football|soccer|fifa|uefa|premier league|champions league|la liga|bundesliga|bashundhara kings|striker|goalkeeper|world cup football)/i.test(hay)) {
    return 'Football';
  }
  if (/(\/sports\/|athletics|tennis|olympic|badminton|formula 1|golf|tournament|basketball|championship)/i.test(hay)) {
    return 'Sports';
  }
  if (/(\/tech|ai\b|nvidia|semiconductor|software|cyber|telecom|5g|startup|digital|apple|google)/i.test(hay)) {
    return 'Technology';
  }
  if (/(science|climate|nasa|research|environment|physics|biology|spacecraft|astronomy)/i.test(hay)) {
    return 'Science & Health';
  }
  if (/(\/education|university|school|student|exam|campus|du\b|buet\b)/i.test(hay)) {
    return 'Education';
  }
  if (/(lifestyle|lifeandstyle|design|heritage|well-being|living)/i.test(hay)) {
    return 'Lifestyle';
  }
  if (/(\/entertainment|cinema|film|music|drama|festival|actor|actress|arts|culture|concert)/i.test(hay)) {
    return 'Entertainment';
  }
  if (/(\/economy|taka|remittance|inflation|bangladesh bank|imf|budget|export|gdp|garment|rmg|tariff)/i.test(hay)) {
    return 'Economy';
  }
  if (/(\/business|market|trade|bank|corporate|industry|port|ceo)/i.test(hay)) {
    return 'Business';
  }
  if (/(\/politics|parliament|election|cabinet|minister|government|policy|diplomacy|reform|senate|congress)/i.test(hay)) {
    return 'Politics';
  }
  if (/(\/bangladesh|dhaka|chattogram|sylhet|rajshahi|khulna|padma|metro rail|prothomalo|thedailystar|dhakatribune|ekattor|channelionline|jagonews24|banglatribune)/i.test(hay)) {
    return 'Bangladesh National';
  }
  if (/(\/international|\/world|un\b|global|europe|middle east|washington|beijing|delhi|ukraine|libya|gaza)/i.test(hay)) {
    return 'International';
  }
  return feedDefaultCategory;
}

function isUsableEditorialImage(raw: string): boolean {
  if (!raw || !/^https?:\/\//i.test(raw)) return false;
  if (/(\/1x1|spacer|pixel\.|doubleclick|googlesyndication|scorecardresearch|gravatar\.com)/i.test(raw)) {
    return false;
  }
  return true;
}

function parseRssXmlItems(
  xml: string,
  sourceName: string,
  feedCategory: string,
  feedId: string,
  feedIndex: number
): Array<Record<string, unknown>> {
  const items: Array<Record<string, unknown>> = [];
  const rssMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const atomMatches = rssMatches.length === 0 ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [] : [];
  const itemMatches = rssMatches.length > 0 ? rssMatches : atomMatches;

  for (let i = 0; i < Math.min(4, itemMatches.length); i++) {
    const block = itemMatches[i];
    const titleRaw = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
    const linkRaw =
      block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i)?.[1] ||
      block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ||
      '';
    const descRaw =
      block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] ||
      block.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ||
      '';
    const contentEncodedRaw =
      block.match(/<content:encoded\b[^>]*>([\s\S]*?)<\/content:encoded>/i)?.[1] ||
      block.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ||
      '';
    const pubRaw =
      block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ||
      block.match(/<published\b[^>]*>([\s\S]*?)<\/published>/i)?.[1] ||
      block.match(/<updated\b[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ||
      block.match(/<dc:date\b[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1] ||
      '';
    const catRaw = block.match(/<category\b[^>]*>([\s\S]*?)<\/category>/i)?.[1] || '';
    const authorRaw =
      block.match(/<atom:name>([\s\S]*?)<\/atom:name>/i)?.[1] ||
      block.match(/<author\b[^>]*>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i)?.[1] ||
      block.match(/<dc:creator\b[^>]*>([\s\S]*?)<\/dc:creator>/i)?.[1] ||
      '';

    const mediaThumbCandidates = [
      block.match(/<media:content[^>]*\burl=["']([^"']+)["'](?![^>]*medium=["']video["'])/i)?.[1],
      block.match(/<media:thumbnail[^>]*\burl=["']([^"']+)["']/i)?.[1],
      block.match(/<enclosure[^>]*\burl=["']([^"']+)["'][^>]*type=["']image/i)?.[1],
      decodeHtmlEntities(descRaw.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || ''),
      decodeHtmlEntities(contentEncodedRaw.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || ''),
    ];
    const mediaThumb = mediaThumbCandidates.find((u) => isUsableEditorialImage(u || '')) || '';

    const enclosureVideo =
      block.match(/<media:content[^>]*\btype=["']video\/[^"']+["'][^>]*\burl=["']([^"']+)["']/i)?.[1] ||
      block.match(/<enclosure[^>]*\burl=["']([^"']+)["'][^>]*type=["']video/i)?.[1] ||
      '';

    let title = decodeHtmlEntities(titleRaw).slice(0, 210);
    // Clean Google News trailing " - SourceName" duplication if feed is already attributed to source
    title = title.replace(/\s+-\s+(CNN|Reuters|AP News|The Business Standard|BBC News)$/i, '').trim();
    const link = decodeHtmlEntities(linkRaw);
    const xmlCat = decodeHtmlEntities(catRaw);
    const bodyText = decodeHtmlEntities(contentEncodedRaw || descRaw);
    const excerpt = (decodeHtmlEntities(descRaw) || bodyText).slice(0, 440);
    if (title.length < 5) continue;

    // Filter obvious placeholder/stale articles > 30 days old on live streams
    const parsedTime = pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? Date.parse(pubRaw) : Date.now();
    if (Date.now() - parsedTime > 1000 * 60 * 60 * 24 * 30) continue;

    const resolvedCategory = classifyEditorialCategory(title, link, xmlCat, feedCategory);

    const shortHash = crypto
      .createHash('md5')
      .update(`${feedId}:${link || title}`)
      .digest('hex')
      .slice(0, 8);
    const asciiSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 96);
    const cleanSlug = asciiSlug.length >= 6 ? `${asciiSlug}-${shortHash}` : `dispatch-${feedId}-${shortHash}`;
    const idSlug = asciiSlug.length >= 6 ? `${asciiSlug.slice(0, 50)}-${shortHash}` : cleanSlug;

    const publishedIso = new Date(parsedTime).toISOString();
    const safeImg = mediaThumb || fallbackEditorialImageForCategory(resolvedCategory);

    const isBdSource =
      /Daily Star|Prothom Alo|Dhaka Tribune|Business Standard|Channel i|Ekattor|Jago News|Bangla Tribune/i.test(
        sourceName
      );

    const fullContent =
      bodyText.length >= 40
        ? `${bodyText.slice(0, 4000)}\n\nVerified live dispatch syndicated from ${sourceName}. Original reporting and attribution remain linked to the publisher.`
        : `${excerpt || title}\n\nVerified live dispatch syndicated from ${sourceName}.`;

    const autoTags = Array.from(
      new Set([
        'News',
        resolvedCategory,
        ...(i === 0 ? ['Live', 'Top'] : []),
        ...(i < 2 ? ['Trend'] : []),
        ...(isBdSource ? ['Dhaka'] : []),
      ])
    );

    items.push({
      id: `live-${idSlug}`,
      slug: cleanSlug,
      title,
      subtitle: `${sourceName} · ${resolvedCategory} Desk`,
      excerpt: excerpt.length >= 10 ? excerpt : `${title} — Live dispatch from ${sourceName}.`,
      content: fullContent,
      category: resolvedCategory,
      tags: autoTags,
      status: 'published',
      authorId: 'wire-desk',
      authorName: decodeHtmlEntities(authorRaw) || sourceName,
      imageUrl: safeImg,
      ...(enclosureVideo && /^https?:\/\//i.test(enclosureVideo) ? { videoUrl: enclosureVideo } : {}),
      locationName: isBdSource
        ? 'Dhaka, Bangladesh'
        : /Al Jazeera/i.test(sourceName)
          ? 'Doha / Global'
          : /CNN|AP|NPR|CNBC|New York/i.test(sourceName)
            ? 'New York / Washington'
            : /DW/i.test(sourceName)
              ? 'Berlin / Europe'
              : /France 24/i.test(sourceName)
                ? 'Paris / Europe'
                : 'London / Global',
      lat: isBdSource ? 23.8103 : 51.5074,
      lng: isBdSource ? 90.4125 : -0.1278,
      isBreaking: i === 0 && feedIndex < 10,
      isTrending: i < 2,
      isFeatured: i === 0 && (isBdSource || feedIndex < 12),
      isEditorsPick: i === 1 && feedIndex < 10,
      isSpecialReport: i === 2 && feedIndex < 8,
      sourceName,
      sourceUrl: /^https?:\/\//i.test(link) ? link : '',
      views: 0,
      likesCount: 0,
      commentsCount: 0,
      publishedAt: publishedIso,
      displayDate: new Date(publishedIso).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
      readMinutes: Math.max(2, Math.ceil(fullContent.split(/\s+/).length / 180)),
      language: 'en',
    });
  }
  return items;
}

let cachedLiveNews: { fetchedAt: number; items: Array<Record<string, unknown>> } | null = null;
const LIVE_NEWS_CACHE_TTL_MS = 2 * 60_000;

async function fetchLiveVerifiedNews(forceRefresh = false): Promise<Array<Record<string, unknown>>> {
  if (!forceRefresh && cachedLiveNews && Date.now() - cachedLiveNews.fetchedAt < LIVE_NEWS_CACHE_TTL_MS) {
    return cachedLiveNews.items;
  }

  const store = readCmsStore();
  const activeFeeds = store.rssFeeds.filter((f) => f.enabled);
  const perFeedBuckets: Array<Array<Record<string, unknown>>> = [];

  await Promise.allSettled(
    activeFeeds.map(async (feed, idx) => {
      const safeUrl = isSafeExternalFeedUrl(feed.url);
      if (!safeUrl) return;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6500);
      try {
        const resp = await safeFetchAllowedFeed(safeUrl, controller.signal, {
          'User-Agent': 'iconpostbdNewsroomBot/1.0 (+https://iconpostbd.news)',
        });
        if (!resp || !resp.ok) return;
        const xml = await resp.text();
        const parsed = parseRssXmlItems(xml, feed.name, feed.category, feed.id, idx);
        if (parsed.length > 0) {
          perFeedBuckets.push(parsed);
        }
      } catch {
        // Skip slow or unreachable feed cleanly
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  // Interleave items round-robin across feeds so national & international outlets share visibility, then sort chronologically
  const aggregated: Array<Record<string, unknown>> = [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  for (let round = 0; round < 4; round++) {
    for (const bucket of perFeedBuckets) {
      const candidate = bucket[round];
      if (!candidate) continue;
      const id = String(candidate.id);
      const normTitle = String(candidate.title || '').toLowerCase().slice(0, 70);
      if (seenIds.has(id) || seenTitles.has(normTitle)) continue;
      seenIds.add(id);
      seenTitles.add(normTitle);
      aggregated.push(candidate);
    }
  }

  // Optional NewsAPI.org integration if NewsAPI key is configured in Admin Vault or env
  const newsApiKey = getEffectiveNewsApiKey();
  if (newsApiKey) {
    try {
      const resp = await fetch(
        `https://newsapi.org/v2/top-headlines?language=en&pageSize=6&apiKey=${encodeURIComponent(newsApiKey)}`
      );
      if (resp.ok) {
        const json = (await resp.json()) as {
          articles?: Array<{
            title?: string;
            description?: string;
            content?: string;
            url?: string;
            urlToImage?: string;
            publishedAt?: string;
            source?: { name?: string };
          }>;
        };
        (json.articles || []).forEach((art, idx) => {
          if (!art.title || art.title === '[Removed]') return;
          const slug =
            art.title
              .toLowerCase()
              .replace(/[^a-z0-9\s-]/g, '')
              .trim()
              .replace(/\s+/g, '-')
              .slice(0, 110) || `newsapi-${idx}`;
          const artId = `newsapi-${slug.slice(0, 56)}`;
          if (seenIds.has(artId)) return;
          seenIds.add(artId);
          aggregated.push({
            id: artId,
            slug,
            title: art.title.slice(0, 210),
            subtitle: `${art.source?.name || 'NewsAPI Wire'} Live Headline`,
            excerpt: (art.description || art.title).slice(0, 500),
            content: `${art.description || art.title}\n\n${(art.content || '').replace(/\[\+\d+\s+chars\]/, '').trim()}`,
            category: 'Business',
            status: 'published',
            authorId: 'newsapi-wire',
            authorName: art.source?.name || 'NewsAPI Wire',
            imageUrl:
              art.urlToImage && /^https?:\/\//i.test(art.urlToImage)
                ? art.urlToImage
                : fallbackEditorialImageForCategory('Business'),
            isBreaking: idx === 0,
            isTrending: true,
            isFeatured: idx < 2,
            sourceName: art.source?.name || 'NewsAPI',
            sourceUrl: art.url || '',
            views: 0,
            likesCount: 0,
            commentsCount: 0,
            publishedAt: art.publishedAt || new Date().toISOString(),
            language: 'en',
          });
        });
      }
    } catch {
      // ignore optional external wire error
    }
  }

  // Sort chronologically newest first and cap at 96 dispatches
  aggregated.sort(
    (a, b) => Date.parse(String(b.publishedAt || '')) - Date.parse(String(a.publishedAt || ''))
  );
  const finalItems = aggregated.slice(0, 96);

  cachedLiveNews = { fetchedAt: Date.now(), items: finalItems };
  return finalItems;
}

type GlobalFeedSourceType = 'tv' | 'newspaper' | 'digital' | 'x_twitter' | 'independent';
type GlobalVerificationTier = 'verified_wire' | 'independent_verified' | 'social_press';

interface GlobalFeedSpec {
  id: string;
  name: string;
  url: string;
  sourceType: GlobalFeedSourceType;
  perspective: string;
  verificationTier: GlobalVerificationTier;
  regionHint?: string;
  underreported?: boolean;
}

const GLOBAL_DIRECT_FEEDS: GlobalFeedSpec[] = [
  // Trusted International & Regional TV Broadcasters
  { id: 'g-bbc-world', name: 'BBC World News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', sourceType: 'tv', perspective: 'International Broadcast', verificationTier: 'verified_wire' },
  { id: 'g-bbc-africa', name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', sourceType: 'tv', perspective: 'Africa Desk Broadcast', verificationTier: 'verified_wire', regionHint: 'Africa', underreported: true },
  { id: 'g-bbc-me', name: 'BBC Middle East', url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml', sourceType: 'tv', perspective: 'Middle East Broadcast', verificationTier: 'verified_wire', regionHint: 'Middle East' },
  { id: 'g-bbc-europe', name: 'BBC Europe', url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml', sourceType: 'tv', perspective: 'Europe Broadcast', verificationTier: 'verified_wire', regionHint: 'Europe' },
  { id: 'g-bbc-asia', name: 'BBC Asia', url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml', sourceType: 'tv', perspective: 'Asia-Pacific Broadcast', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-bbc-latam', name: 'BBC Latin America', url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml', sourceType: 'tv', perspective: 'Americas Broadcast', verificationTier: 'verified_wire', regionHint: 'Americas' },
  { id: 'g-aj-tv', name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', sourceType: 'tv', perspective: 'Global South & Middle East Broadcast', verificationTier: 'verified_wire' },
  { id: 'g-dw-tv', name: 'Deutsche Welle (DW)', url: 'https://rss.dw.com/xml/rss-en-all', sourceType: 'tv', perspective: 'European Public Broadcast', verificationTier: 'verified_wire', regionHint: 'Europe' },
  { id: 'g-f24-africa', name: 'France 24 Africa', url: 'https://www.france24.com/en/africa/rss', sourceType: 'tv', perspective: 'Pan-African Broadcast', verificationTier: 'verified_wire', regionHint: 'Africa', underreported: true },
  { id: 'g-f24-me', name: 'France 24 Middle East', url: 'https://www.france24.com/en/middle-east/rss', sourceType: 'tv', perspective: 'Middle East Broadcast', verificationTier: 'verified_wire', regionHint: 'Middle East' },
  { id: 'g-f24-asia', name: 'France 24 Asia-Pacific', url: 'https://www.france24.com/en/asia-pacific/rss', sourceType: 'tv', perspective: 'Asia-Pacific Broadcast', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-f24-americas', name: 'France 24 Americas', url: 'https://www.france24.com/en/americas/rss', sourceType: 'tv', perspective: 'Americas Broadcast', verificationTier: 'verified_wire', regionHint: 'Americas' },
  { id: 'g-africanews', name: 'Africanews', url: 'https://www.africanews.com/feed/', sourceType: 'tv', perspective: 'Pan-African TV Desk', verificationTier: 'verified_wire', regionHint: 'Africa', underreported: true },
  { id: 'g-sky-world', name: 'Sky News', url: 'https://feeds.skynews.com/feeds/rss/world.xml', sourceType: 'tv', perspective: 'UK & Global Broadcast', verificationTier: 'verified_wire' },

  // Trusted National & International Newspapers
  { id: 'g-nyt-world', name: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', sourceType: 'newspaper', perspective: 'US & Global Press', verificationTier: 'verified_wire', regionHint: 'Americas' },
  { id: 'g-allafrica', name: 'AllAfrica Press', url: 'https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf', sourceType: 'newspaper', perspective: 'African National Newspapers', verificationTier: 'independent_verified', regionHint: 'Africa', underreported: true },
  { id: 'g-kyivpost', name: 'Kyiv Post', url: 'https://www.kyivpost.com/feed', sourceType: 'newspaper', perspective: 'Ukrainian National Press', verificationTier: 'verified_wire', regionHint: 'Europe' },
  { id: 'g-ukrinform', name: 'Ukrinform', url: 'https://www.ukrinform.net/rss/block-lastnews', sourceType: 'newspaper', perspective: 'Ukrainian Wire Service', verificationTier: 'verified_wire', regionHint: 'Europe' },
  { id: 'g-dailystar-bd', name: 'The Daily Star', url: 'https://www.thedailystar.net/news/rss.xml', sourceType: 'newspaper', perspective: 'Bangladesh National Press', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-dawn-pk', name: 'Dawn Pakistan', url: 'https://www.dawn.com/feeds/home', sourceType: 'newspaper', perspective: 'South Asian Press', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-hindu-in', name: 'The Hindu', url: 'https://www.thehindu.com/news/international/feeder/default.rss', sourceType: 'newspaper', perspective: 'Indian & International Press', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-japantimes', name: 'The Japan Times', url: 'https://www.japantimes.co.jp/feed/', sourceType: 'newspaper', perspective: 'East Asian Press', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-smh-au', name: 'Sydney Morning Herald', url: 'https://www.smh.com.au/rss/world.xml', sourceType: 'newspaper', perspective: 'Oceania Press', verificationTier: 'verified_wire', regionHint: 'Asia & Pacific' },
  { id: 'g-mercopress', name: 'MercoPress', url: 'https://en.mercopress.com/rss/', sourceType: 'newspaper', perspective: 'South American Press', verificationTier: 'verified_wire', regionHint: 'Americas' },

  // Independent, Investigative, OSINT & Underreported Desks
  { id: 'g-mee', name: 'Middle East Eye', url: 'https://www.middleeasteye.net/rss', sourceType: 'independent', perspective: 'Independent Middle East & Palestine', verificationTier: 'independent_verified', regionHint: 'Middle East', underreported: true },
  { id: 'g-mondoweiss', name: 'Mondoweiss', url: 'https://mondoweiss.net/feed/', sourceType: 'independent', perspective: 'Independent Palestine Reporting', verificationTier: 'independent_verified', regionHint: 'Middle East', underreported: true },
  { id: 'g-globalvoices', name: 'Global Voices', url: 'https://globalvoices.org/feed/', sourceType: 'independent', perspective: 'Independent Citizen Media & Overlooked Regions', verificationTier: 'independent_verified', underreported: true },
  { id: 'g-theafricareport', name: 'The Africa Report', url: 'https://www.theafricareport.com/feed/', sourceType: 'digital', perspective: 'Pan-African Analytical Journalism', verificationTier: 'independent_verified', regionHint: 'Africa', underreported: true },
  { id: 'g-bellingcat', name: 'Bellingcat', url: 'https://www.bellingcat.com/feed/', sourceType: 'independent', perspective: 'Open-Source Forensic Verification', verificationTier: 'independent_verified', underreported: true },
  { id: 'g-intercept', name: 'The Intercept', url: 'https://theintercept.com/feed/?rss', sourceType: 'independent', perspective: 'Independent Investigative Press', verificationTier: 'independent_verified', underreported: true },
  { id: 'g-propublica', name: 'ProPublica', url: 'https://www.propublica.org/feeds/propublica/main', sourceType: 'independent', perspective: 'Public-Interest Investigative Desk', verificationTier: 'independent_verified', underreported: true },
  { id: 'g-unnews', name: 'UN News', url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', sourceType: 'independent', perspective: 'United Nations Humanitarian & Crisis Desk', verificationTier: 'verified_wire', underreported: true },
  { id: 'g-npr', name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', sourceType: 'digital', perspective: 'Public Radio & Digital Desk', verificationTier: 'verified_wire' },
];

function unwrapPublisherUrl(rawUrl: string): string {
  const cleaned = decodeHtmlEntities(rawUrl).trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.hostname.includes('bing.com') && parsed.searchParams.get('url')) {
      const target = parsed.searchParams.get('url') || '';
      if (/^https?:\/\//i.test(target)) return target;
    }
    return cleaned;
  } catch {
    return cleaned;
  }
}

function classifyPublisherMetadata(
  sourceName: string,
  targetUrl: string,
  fallbackType: GlobalFeedSourceType,
  fallbackPerspective: string,
  fallbackTier: GlobalVerificationTier
): {
  domain: string;
  sourceType: GlobalFeedSourceType;
  perspective: string;
  verificationTier: GlobalVerificationTier;
  underreported: boolean;
} {
  let domain = '';
  try {
    domain = new URL(targetUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    domain = '';
  }
  const hay = `${sourceName} ${domain} ${targetUrl}`.toLowerCase();

  if (domain === 'x.com' || domain === 'twitter.com' || /\bx\.com\b|\btwitter\.com\b/.test(hay)) {
    return {
      domain: domain || 'x.com',
      sourceType: 'x_twitter',
      perspective: 'Social Press Wire (X / Twitter)',
      verificationTier: 'social_press',
      underreported: true,
    };
  }
  if (
    /bbc|cnn|aljazeera|al jazeera|dw\.com|deutsche welle|france24|france 24|skynews|sky news|africanews|cnbc|nhk|channelstv|channel i|ekattor|euronews|abc\.net\.au|geo\.tv|sabc/.test(
      hay
    )
  ) {
    return {
      domain,
      sourceType: 'tv',
      perspective: fallbackPerspective || 'Television & Broadcast Desk',
      verificationTier: 'verified_wire',
      underreported: /africanews|bbc\.co\.uk\/news\/world\/africa/.test(hay),
    };
  }
  if (
    /bellingcat|globalvoices|middleeasteye|mondoweiss|theintercept|propublica|news\.un\.org|reliefweb|hrw\.org|amnesty|dabangasudan|netra\.news|972mag|addisstandard|dailymaverick|premiumtimes|citizen/.test(
      hay
    )
  ) {
    return {
      domain,
      sourceType: 'independent',
      perspective: fallbackPerspective || 'Independent & Investigative Desk',
      verificationTier: 'independent_verified',
      underreported: true,
    };
  }
  if (
    /nytimes|theguardian|reuters|apnews|associated press|washingtonpost|kyivpost|ukrinform|thedailystar|prothomalo|dhakatribune|dawn\.com|thehindu|japantimes|smh\.com\.au|allafrica|mercopress|haaretz|lemonde|spiegel|dailypost|punchng|nation\.africa|sudantribune|times|post|tribune|herald|gazette|chronicle/.test(
      hay
    )
  ) {
    return {
      domain,
      sourceType: 'newspaper',
      perspective: fallbackPerspective || 'Newspaper & Print Desk',
      verificationTier: 'verified_wire',
      underreported: /allafrica|kyivpost|ukrinform|sudantribune|mercopress/.test(hay),
    };
  }

  return {
    domain,
    sourceType: fallbackType,
    perspective: fallbackPerspective || 'Digital Media Desk',
    verificationTier: fallbackTier,
    underreported: fallbackType === 'independent',
  };
}

function parseGlobalFeedXml(
  xml: string,
  spec: {
    id: string;
    name: string;
    sourceType: GlobalFeedSourceType;
    perspective: string;
    verificationTier: GlobalVerificationTier;
    regionHint?: string;
    underreported?: boolean;
    maxItems?: number;
  },
  countryOverride?: { code: string; name: string; region: string }
): Array<Record<string, unknown>> {
  const results: Array<Record<string, unknown>> = [];
  const rssMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const atomMatches = rssMatches.length === 0 ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [] : [];
  const itemMatches = rssMatches.length > 0 ? rssMatches : atomMatches;
  const maxTake = spec.maxItems || 8;

  for (let i = 0; i < Math.min(maxTake, itemMatches.length); i++) {
    const block = itemMatches[i];
    const titleRaw = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
    const linkRaw =
      block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i)?.[1] ||
      block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ||
      '';
    const descRaw =
      block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] ||
      block.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ||
      '';
    const contentEncodedRaw =
      block.match(/<content:encoded\b[^>]*>([\s\S]*?)<\/content:encoded>/i)?.[1] ||
      block.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ||
      '';
    const pubRaw =
      block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ||
      block.match(/<published\b[^>]*>([\s\S]*?)<\/published>/i)?.[1] ||
      block.match(/<updated\b[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ||
      block.match(/<dc:date\b[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1] ||
      '';
    const bingSourceRaw = block.match(/<News:Source\b[^>]*>([\s\S]*?)<\/News:Source>/i)?.[1] || '';

    const title = decodeHtmlEntities(titleRaw).slice(0, 210);
    if (title.length < 6) continue;

    const realUrl = unwrapPublisherUrl(linkRaw);
    if (!/^https?:\/\//i.test(realUrl)) continue;

    const parsedTime = pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? Date.parse(pubRaw) : 0;
    if (!parsedTime || Date.now() - parsedTime > 1000 * 60 * 60 * 24 * 30) continue;

    const cleanSourceName =
      decodeHtmlEntities(bingSourceRaw) ||
      spec.name;
    const bodyText = decodeHtmlEntities(contentEncodedRaw || descRaw);
    const excerpt = (decodeHtmlEntities(descRaw) || bodyText).slice(0, 420);

    const mediaThumbCandidates = [
      block.match(/<media:content[^>]*\burl=["']([^"']+)["'](?![^>]*medium=["']video["'])/i)?.[1],
      block.match(/<media:thumbnail[^>]*\burl=["']([^"']+)["']/i)?.[1],
      block.match(/<enclosure[^>]*\burl=["']([^"']+)["'][^>]*type=["']image/i)?.[1],
      decodeHtmlEntities(descRaw.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || ''),
    ];
    const mediaThumb = mediaThumbCandidates.find((u) => isUsableEditorialImage(u || '')) || '';

    const resolvedCat = classifyEditorialCategory(title, realUrl, '', 'International');
    const pubMeta = classifyPublisherMetadata(
      cleanSourceName,
      realUrl,
      spec.sourceType,
      spec.perspective,
      spec.verificationTier
    );

    const hayLower = `${title} ${excerpt} ${realUrl}`.toLowerCase();
    let inferredCountry: { code: string; name: string; region: string; underreported?: boolean } | undefined =
      countryOverride;
    if (!inferredCountry) {
      inferredCountry = GLOBAL_COUNTRIES.find((c) => {
        const names = [c.name, c.capital, ...(c.aliases || [])].filter((x) => x.length >= 4);
        return names.some((kw) => new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hayLower));
      });
    }

    const shortHash = crypto
      .createHash('md5')
      .update(`${spec.id}:${realUrl}`)
      .digest('hex')
      .slice(0, 8);
    const asciiSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 72);
    const publishedIso = new Date(parsedTime).toISOString();
    const ageHours = (Date.now() - parsedTime) / 3_600_000;

    const isUnderreported =
      Boolean(spec.underreported) ||
      pubMeta.underreported ||
      Boolean(inferredCountry?.underreported);

    const safeImg = mediaThumb || fallbackEditorialImageForCategory(resolvedCat);
    const contentText =
      bodyText.length >= 35
        ? `${bodyText.slice(0, 3500)}\n\nSource Verification: Live syndicated report from ${cleanSourceName} (${pubMeta.domain || 'verified publisher'}). Direct original URL linked for primary fact-checking.`
        : `${excerpt || title}\n\nSource Verification: Live syndicated report from ${cleanSourceName} (${pubMeta.domain || 'verified publisher'}). Direct original URL linked for primary fact-checking.`;

    results.push({
      id: `global-${shortHash}`,
      slug: asciiSlug ? `${asciiSlug}-${shortHash}` : `global-${shortHash}`,
      title,
      subtitle: `${cleanSourceName} · ${inferredCountry?.name || spec.regionHint || 'Global'}`,
      excerpt: excerpt.length >= 10 ? excerpt : `${title} — Reported by ${cleanSourceName}.`,
      content: contentText,
      category: resolvedCat,
      tags: Array.from(
        new Set([
          'Global',
          inferredCountry?.name || spec.regionHint || 'World',
          pubMeta.sourceType === 'x_twitter'
            ? 'X (Twitter)'
            : pubMeta.sourceType === 'tv'
              ? 'TV Channel'
              : pubMeta.sourceType === 'newspaper'
                ? 'Newspaper'
                : pubMeta.sourceType === 'independent'
                  ? 'Independent'
                  : 'Digital Media',
          ...(isUnderreported ? ['Underreported'] : []),
        ])
      ),
      status: 'published',
      authorId: 'global-wire',
      authorName: cleanSourceName,
      imageUrl: safeImg,
      locationName: inferredCountry
        ? `${inferredCountry.name} (${inferredCountry.region})`
        : spec.regionHint || 'Global Desk',
      countryCode: inferredCountry?.code || countryOverride?.code || 'ALL',
      countryName: inferredCountry?.name || countryOverride?.name || 'Global',
      regionName: inferredCountry?.region || spec.regionHint || 'World',
      sourceName: cleanSourceName,
      sourceUrl: realUrl,
      sourceDomain: pubMeta.domain,
      sourceType: pubMeta.sourceType,
      perspective: pubMeta.perspective,
      verificationTier: pubMeta.verificationTier,
      isUnderreported,
      isBreaking: ageHours <= 18,
      isTrending: ageHours <= 36,
      views: 0,
      likesCount: 0,
      commentsCount: 0,
      publishedAt: publishedIso,
      displayDate: new Date(publishedIso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      readMinutes: Math.max(2, Math.ceil(contentText.split(/\s+/).length / 180)),
      language: 'en',
    });
  }

  return results;
}

let cachedGlobalDirectPool: { fetchedAt: number; items: Array<Record<string, unknown>> } | null = null;
const cachedGlobalCountryQueries = new Map<string, { fetchedAt: number; items: Array<Record<string, unknown>> }>();
const GLOBAL_CACHE_TTL_MS = 3 * 60_000;

async function fetchGlobalDirectPool(forceRefresh = false): Promise<Array<Record<string, unknown>>> {
  if (!forceRefresh && cachedGlobalDirectPool && Date.now() - cachedGlobalDirectPool.fetchedAt < GLOBAL_CACHE_TTL_MS) {
    return cachedGlobalDirectPool.items;
  }

  const buckets: Array<Array<Record<string, unknown>>> = [];
  await Promise.allSettled(
    GLOBAL_DIRECT_FEEDS.map(async (feed) => {
      const safeUrl = isSafeExternalFeedUrl(feed.url);
      if (!safeUrl) return;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);
      try {
        const resp = await safeFetchAllowedFeed(safeUrl, controller.signal, {
          'User-Agent': 'Mozilla/5.0 (compatible; iconpostbdGlobalDesk/1.0)',
        });
        if (!resp || !resp.ok) return;
        const xml = await resp.text();
        const items = parseGlobalFeedXml(xml, { ...feed, maxItems: 6 });
        if (items.length > 0) buckets.push(items);
      } catch {
        // Skip unreachable feed gracefully
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  const merged: Array<Record<string, unknown>> = [];
  const seenUrls = new Set<string>();
  for (let round = 0; round < 6; round++) {
    for (const bucket of buckets) {
      const item = bucket[round];
      if (!item) continue;
      const u = String(item.sourceUrl || item.id);
      if (seenUrls.has(u)) continue;
      seenUrls.add(u);
      merged.push(item);
    }
  }
  cachedGlobalDirectPool = { fetchedAt: Date.now(), items: merged };
  return merged;
}

async function fetchLiveBingRssQuery(
  queryStr: string,
  spec: {
    id: string;
    name: string;
    sourceType: GlobalFeedSourceType;
    perspective: string;
    verificationTier: GlobalVerificationTier;
    regionHint?: string;
    underreported?: boolean;
    maxItems?: number;
  },
  countryOverride?: { code: string; name: string; region: string }
): Promise<Array<Record<string, unknown>>> {
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(
    queryStr
  )}&qft=sortbydate%3d%221%22&mkt=en-US&setlang=en&format=rss`;
  const safeUrl = isSafeExternalFeedUrl(url);
  if (!safeUrl) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await safeFetchAllowedFeed(safeUrl, controller.signal, {
      'User-Agent': 'Mozilla/5.0 (compatible; iconpostbdGlobalDesk/1.0)',
    });
    if (!resp || !resp.ok) return [];
    const xml = await resp.text();
    return parseGlobalFeedXml(xml, spec, countryOverride);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchGlobalMultiSourceNews(opts: {
  countryCode: string;
  regionFilter?: string;
  sourceType?: string;
  lens?: string;
  q?: string;
  forceRefresh?: boolean;
}): Promise<{
  items: Array<Record<string, unknown>>;
  country: Record<string, unknown> | null;
  queriedSourcesCount: number;
}> {
  const countryCode = (opts.countryCode || 'ALL').toUpperCase();
  const countryEntry = findGlobalCountryByCode(countryCode);
  const directPool = await fetchGlobalDirectPool(Boolean(opts.forceRefresh));

  let combined: Array<Record<string, unknown>> = [];

  if (countryEntry) {
    const cacheKey = `${countryEntry.code}:${(opts.q || '').trim().toLowerCase()}`;
    const cached = cachedGlobalCountryQueries.get(cacheKey);
    let countrySpecific: Array<Record<string, unknown>> = [];

    if (!opts.forceRefresh && cached && Date.now() - cached.fetchedAt < GLOBAL_CACHE_TTL_MS) {
      countrySpecific = cached.items;
    } else {
      const terms = [countryEntry.name, ...(countryEntry.aliases || []).slice(0, 2)].map(
        (t) => `"${t}"`
      );
      const baseQuery = opts.q?.trim()
        ? `(${terms.join(' OR ')}) "${opts.q.trim()}"`
        : `(${terms.join(' OR ')})`;
      const xQuery = `site:x.com (${terms.join(' OR ')})`;
      const indepQuery = `(${terms.join(' OR ')}) (site:middleeasteye.net OR site:mondoweiss.net OR site:globalvoices.org OR site:bellingcat.com OR site:theintercept.com OR site:allafrica.com OR site:africanews.com OR site:news.un.org OR site:kyivpost.com OR site:ukrinform.net OR "humanitarian" OR "investigation")`;

      const [mainRes, xRes, indepRes] = await Promise.all([
        fetchLiveBingRssQuery(
          baseQuery,
          {
            id: `bing-main-${countryEntry.code}`,
            name: `${countryEntry.name} Press Wire`,
            sourceType: 'newspaper',
            perspective: `${countryEntry.name} & International Press`,
            verificationTier: 'verified_wire',
            regionHint: countryEntry.region,
            underreported: countryEntry.underreported,
            maxItems: 14,
          },
          { code: countryEntry.code, name: countryEntry.name, region: countryEntry.region }
        ),
        fetchLiveBingRssQuery(
          xQuery,
          {
            id: `bing-x-${countryEntry.code}`,
            name: `X (${countryEntry.name} Wire)`,
            sourceType: 'x_twitter',
            perspective: 'Social Press Wire (X / Twitter)',
            verificationTier: 'social_press',
            regionHint: countryEntry.region,
            underreported: true,
            maxItems: 8,
          },
          { code: countryEntry.code, name: countryEntry.name, region: countryEntry.region }
        ),
        fetchLiveBingRssQuery(
          indepQuery,
          {
            id: `bing-ind-${countryEntry.code}`,
            name: `${countryEntry.name} Independent Desk`,
            sourceType: 'independent',
            perspective: 'Independent & Underreported Desk',
            verificationTier: 'independent_verified',
            regionHint: countryEntry.region,
            underreported: true,
            maxItems: 10,
          },
          { code: countryEntry.code, name: countryEntry.name, region: countryEntry.region }
        ),
      ]);

      countrySpecific = [...mainRes, ...indepRes, ...xRes];
      cachedGlobalCountryQueries.set(cacheKey, {
        fetchedAt: Date.now(),
        items: countrySpecific,
      });
    }

    // Also pull exact matching items from the verified Direct RSS Pool (BBC, Al Jazeera, DW, F24, AllAfrica, MEE, KyivPost, UN News, GlobalVoices, etc.)
    const countryKeywords = [
      countryEntry.name,
      countryEntry.capital,
      ...(countryEntry.aliases || []),
    ]
      .filter((k) => k.length >= 3)
      .map((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));

    const poolMatched = directPool
      .filter((item) => {
        const text = `${item.title || ''} ${item.excerpt || ''} ${item.countryName || ''}`;
        return countryKeywords.some((re) => re.test(text));
      })
      .map((item) => ({
        ...item,
        countryCode: countryEntry.code,
        countryName: countryEntry.name,
        regionName: countryEntry.region,
      }));

    combined = [...poolMatched, ...countrySpecific];
  } else {
    // Global View: Pull Direct Multi-Continent RSS Pool + Live X (Twitter) + Overlooked Regions Spotlight
    const cacheKey = `ALL:${(opts.q || '').trim().toLowerCase()}`;
    const cachedAll = cachedGlobalCountryQueries.get(cacheKey);
    let extraGlobal: Array<Record<string, unknown>> = [];

    if (!opts.forceRefresh && cachedAll && Date.now() - cachedAll.fetchedAt < GLOBAL_CACHE_TTL_MS) {
      extraGlobal = cachedAll.items;
    } else {
      const qTerm = opts.q?.trim();
      const [xWorld, underreportedWorld] = await Promise.all([
        fetchLiveBingRssQuery(
          qTerm
            ? `site:x.com "${qTerm}"`
            : 'site:x.com ("Palestine" OR "Ukraine" OR "Sudan" OR "Congo" OR "Africa")',
          {
            id: 'bing-x-global',
            name: 'X (Global Journalist Wire)',
            sourceType: 'x_twitter',
            perspective: 'Social Press Wire (X / Twitter)',
            verificationTier: 'social_press',
            underreported: true,
            maxItems: 8,
          }
        ),
        fetchLiveBingRssQuery(
          qTerm
            ? `"${qTerm}"`
            : '("Sudan" OR "DR Congo" OR "Palestine" OR "Yemen" OR "Myanmar" OR "Haiti") (humanitarian OR "aid" OR "ceasefire" OR "displaced")',
          {
            id: 'bing-underreported-global',
            name: 'Underreported Global Wire',
            sourceType: 'independent',
            perspective: 'Underreported & Humanitarian Desk',
            verificationTier: 'independent_verified',
            underreported: true,
            maxItems: 10,
          }
        ),
      ]);
      extraGlobal = [...underreportedWorld, ...xWorld];
      cachedGlobalCountryQueries.set(cacheKey, { fetchedAt: Date.now(), items: extraGlobal });
    }
    combined = [...directPool, ...extraGlobal];
  }

  // Deduplicate by URL & normalized headline
  const deduped: Array<Record<string, unknown>> = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  for (const item of combined) {
    const urlKey = String(item.sourceUrl || item.id).toLowerCase();
    const titleKey = String(item.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 64);
    if (seenUrls.has(urlKey) || (titleKey && seenTitles.has(titleKey))) continue;
    seenUrls.add(urlKey);
    if (titleKey) seenTitles.add(titleKey);
    deduped.push(item);
  }

  // Compute genuine cross-source corroboration count across distinct sourceDomains
  const tokenMap = deduped.map((item) => {
    const words = new Set(
      String(item.title || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 5)
    );
    return { domain: String(item.sourceDomain || item.sourceName || ''), words };
  });

  const enriched: Array<Record<string, unknown>> = deduped.map((item, idx) => {
    const self = tokenMap[idx];
    const corroboratingDomains = new Set<string>();
    if (self.domain) corroboratingDomains.add(self.domain);
    if (self.words.size >= 2) {
      tokenMap.forEach((other, j) => {
        if (j === idx || !other.domain || other.domain === self.domain) return;
        let overlap = 0;
        self.words.forEach((w) => {
          if (other.words.has(w)) overlap++;
        });
        if (overlap >= 2) corroboratingDomains.add(other.domain);
      });
    }
    const crossCount = Math.max(1, corroboratingDomains.size);
    return {
      ...item,
      crossSourceCount: crossCount,
      isTrending: Boolean(item.isTrending) || crossCount >= 2,
    };
  });

  // Apply optional filters without fabricating any records
  let filtered: Array<Record<string, unknown>> = enriched;
  if (opts.regionFilter && opts.regionFilter !== 'All' && !countryEntry) {
    if (opts.regionFilter === 'Underreported Spotlight') {
      filtered = filtered.filter((x) => Boolean(x.isUnderreported));
    } else {
      filtered = filtered.filter(
        (x) => String(x.regionName || '').toLowerCase() === opts.regionFilter?.toLowerCase()
      );
    }
  }
  if (opts.sourceType && opts.sourceType !== 'all') {
    filtered = filtered.filter((x) => x.sourceType === opts.sourceType);
  }
  if (opts.q?.trim()) {
    const ql = opts.q.trim().toLowerCase();
    filtered = filtered.filter((x) =>
      `${x.title || ''} ${x.excerpt || ''} ${x.sourceName || ''} ${x.countryName || ''}`
        .toLowerCase()
        .includes(ql)
    );
  }
  if (opts.lens === 'breaking') {
    filtered = filtered.filter((x) => Boolean(x.isBreaking));
  } else if (opts.lens === 'trending') {
    filtered = [...filtered].sort(
      (a, b) =>
        Number(b.crossSourceCount || 1) - Number(a.crossSourceCount || 1) ||
        Date.parse(String(b.publishedAt || '')) - Date.parse(String(a.publishedAt || ''))
    );
  } else if (opts.lens === 'overlooked') {
    filtered = filtered.filter((x) => Boolean(x.isUnderreported));
  } else if (opts.lens === 'diverse') {
    // Interleave across distinct sourceTypes & domains so diverse perspectives appear first
    const byType = new Map<string, Array<Record<string, unknown>>>();
    filtered.forEach((item) => {
      const k = String(item.sourceType || 'digital');
      const arr = byType.get(k) || [];
      arr.push(item);
      byType.set(k, arr);
    });
    const interleaved: Array<Record<string, unknown>> = [];
    const keys = Array.from(byType.keys());
    let more = true;
    let round = 0;
    while (more) {
      more = false;
      for (const k of keys) {
        const list = byType.get(k) || [];
        if (list[round]) {
          interleaved.push(list[round]);
          more = true;
        }
      }
      round++;
    }
    filtered = interleaved;
  }

  if (opts.lens !== 'trending' && opts.lens !== 'diverse') {
    filtered.sort(
      (a, b) => Date.parse(String(b.publishedAt || '')) - Date.parse(String(a.publishedAt || ''))
    );
  }

  return {
    items: filtered.slice(0, 60),
    country: countryEntry ? { ...countryEntry } : null,
    queriedSourcesCount: GLOBAL_DIRECT_FEEDS.length + (countryEntry ? 3 : 2),
  };
}

const BUREAUS_COORDS = [
  { id: 'dhaka', city: 'Dhaka', lat: 23.8103, lng: 90.4125 },
  { id: 'chattogram', city: 'Chattogram', lat: 22.3569, lng: 91.7832 },
  { id: 'sylhet', city: 'Sylhet', lat: 24.8949, lng: 91.8687 },
  { id: 'rajshahi', city: 'Rajshahi', lat: 24.3745, lng: 88.6042 },
  { id: 'london', city: 'London', lat: 51.5074, lng: -0.1278 },
  { id: 'singapore', city: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { id: 'new-york', city: 'New York', lat: 40.7128, lng: -74.006 },
];

let cachedWeather: { fetchedAt: number; data: Record<string, { tempC: string; tempF: string }> } | null = null;

// --- Base URL & SEO/AI Crawler Generators ---
function getBaseUrl(req: Request): string {
  const store = readCmsStore();
  const s = store.siteSettings as {
    primaryDomain?: string;
    seoSettings?: { canonicalBaseUrl?: string };
  } | null;
  const primaryDomain = normalizeDomainOrigin(s?.primaryDomain || '');
  if (primaryDomain) {
    return primaryDomain;
  }
  const customCanonical = normalizeDomainOrigin(s?.seoSettings?.canonicalBaseUrl || '');
  if (customCanonical) {
    return customCanonical;
  }
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function getDynamicSeoStories() {
  const store = readCmsStore();
  const seoCfg = (store.siteSettings as {
    seoSettings?: {
      rankingWeights?: {
        breakingBoost?: number;
        trendingBoost?: number;
        featuredBoost?: number;
        editorsPickBoost?: number;
        stickyBoost?: number;
      };
    };
  } | null)?.seoSettings;
  const weights = seoCfg?.rankingWeights;

  const scoreItem = (a: Record<string, unknown>) => {
    let score = Number(a.priorityRank || 0);
    if (a.isSticky) score += Number(weights?.stickyBoost ?? 100);
    if (a.isBreaking) score += Number(weights?.breakingBoost ?? 45);
    if (a.isTrending) score += Number(weights?.trendingBoost ?? 30);
    if (a.isFeatured) score += Number(weights?.featuredBoost ?? 25);
    if (a.isEditorsPick) score += Number(weights?.editorsPickBoost ?? 15);
    return score;
  };

  const cmsPublished = store.articles
    .filter((a) => a.status === 'published' && a.noIndex !== true && a.visibility !== 'private')
    .map((a) => ({
      slug: String(a.slug || a.id),
      title: String(a.title || ''),
      excerpt: String(a.excerpt || a.title || ''),
      aiSummary: String(a.aiSummary || a.excerpt || ''),
      category: String(a.category || 'Bangladesh National'),
      topic: String(a.topic || ''),
      tags: Array.isArray(a.tags) ? (a.tags as string[]) : [],
      authorName: String(a.authorName || 'iconpostbd Newsroom'),
      publishedAt: String(a.publishedAt || new Date().toISOString()),
      priorityScore: scoreItem(a),
    }));
  const live = await fetchLiveVerifiedNews(false);
  const liveMapped = live.slice(0, 24).map((a) => ({
    slug: String(a.slug || a.id),
    title: String(a.title || ''),
    excerpt: String(a.excerpt || a.title || ''),
    aiSummary: String(a.excerpt || ''),
    category: String(a.category || 'Bangladesh National'),
    topic: String(a.topic || ''),
    tags: Array.isArray(a.tags) ? (a.tags as string[]) : [],
    authorName: String(a.authorName || 'iconpostbd Wire Desk'),
    publishedAt: String(a.publishedAt || new Date().toISOString()),
    priorityScore: scoreItem(a),
  }));
  const seen = new Set<string>();
  return [...cmsPublished, ...liveMapped]
    .filter((s) => {
      if (!s.slug || seen.has(s.slug)) return false;
      seen.add(s.slug);
      return true;
    })
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
}

function buildRobotsTxt(baseUrl: string): string {
  const store = readCmsStore();
  const seo = ((store.siteSettings as { seoSettings?: Record<string, unknown> } | null)?.seoSettings ||
    {}) as Record<string, unknown>;
  const rule = (key: string) => (seo[key] === false ? 'Disallow: /' : 'Allow: /');

  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/cms/',
    'Disallow: /api/admin/',
    'Disallow: /api/auth/',
    'Disallow: /api/staff/',
    'Disallow: /api/system/',
    '',
    '# AI Search & Generative Engine Crawlers',
    'User-agent: OAI-SearchBot',
    rule('allowOaiSearchBot'),
    'User-agent: GPTBot',
    rule('allowGptBot'),
    'User-agent: ChatGPT-User',
    rule('allowChatGptUser'),
    'User-agent: Google-Extended',
    rule('allowGoogleExtended'),
    'User-agent: ClaudeBot',
    rule('allowClaudeBot'),
    'User-agent: PerplexityBot',
    rule('allowPerplexityBot'),
    'User-agent: Grok',
    rule('allowGrok'),
    'User-agent: Applebot-Extended',
    rule('allowApplebotExtended'),
    'User-agent: Googlebot-News',
    rule('allowGoogleNews'),
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    `Sitemap: ${baseUrl}/news-sitemap.xml`,
    `RSS: ${baseUrl}/rss.xml`,
    `LLMs: ${baseUrl}/llms.txt`,
    `LLMs-Full: ${baseUrl}/llms-full.txt`,
  ].join('\n');
}

const DEFAULT_PUBLIC_PAGES: Array<{
  slug: string;
  title: string;
  description: string;
  rankingPriority: number;
}> = [
  { slug: 'magazine', title: 'iconpostbd Magazine', description: 'Features, wellness, culinary, travel, honors, and long-form cultural essays.', rankingPriority: 90 },
  { slug: 'blog', title: 'iconpostbd Editorial Blog', description: 'Newsroom notebooks, economic briefings, tech essays, and reader perspectives.', rankingPriority: 88 },
  { slug: 'about', title: 'About iconpostbd', description: 'Masthead, Dhaka & international bureau network, ownership, and mission.', rankingPriority: 84 },
  { slug: 'editorial-policy', title: 'Editorial Policy & Verification', description: 'Fact-checking charter, source corroboration rules, AI disclosure, and corrections.', rankingPriority: 82 },
  { slug: 'advertise', title: 'Advertise & Partner With iconpostbd', description: 'Sponsorships, Google AdSense placements, affiliate partnerships, and media kit.', rankingPriority: 80 },
  { slug: 'contact', title: 'Contact Newsroom & Bureaus', description: 'Reach editorial desks, news tips, licensing, and regional correspondents.', rankingPriority: 78 },
  { slug: 'privacy-policy', title: 'Privacy Policy', description: 'Reader data privacy, cookie consent, advertising transparency, and GDPR/digital rights.', rankingPriority: 70 },
  { slug: 'terms', title: 'Terms of Use', description: 'Syndication terms, content licensing, and community guidelines.', rankingPriority: 70 },
];

function getIndexablePublicPages(store: ServerCmsStore): Array<Record<string, unknown>> {
  const bySlug = new Map<string, Record<string, unknown>>();
  for (const dp of DEFAULT_PUBLIC_PAGES) {
    bySlug.set(dp.slug, {
      slug: dp.slug,
      title: dp.title,
      seoDescription: dp.description,
      description: dp.description,
      rankingPriority: dp.rankingPriority,
      status: 'published',
      noIndex: false,
    });
  }
  for (const p of store.pages) {
    const slug = String(p.slug || '').trim();
    if (!slug) continue;
    bySlug.set(slug, p);
  }
  return Array.from(bySlug.values()).filter((p) => p.status === 'published' && p.noIndex !== true);
}

function buildAdsTxt(): string {
  const store = readCmsStore();
  const mon = ((store.siteSettings as { monetizationSettings?: Record<string, unknown> } | null)?.monetizationSettings ||
    {}) as {
    adsense?: { enabled?: boolean; publisherId?: string };
    adsTxtLines?: unknown;
  };
  const lines: string[] = [];
  const pubId = String(mon.adsense?.publisherId || '').trim();
  const pubMatch = pubId.match(/^ca-pub-(\d{10,20})$/);
  if (pubMatch) {
    lines.push(`google.com, pub-${pubMatch[1]}, DIRECT, f08c47fec0942fa0`);
  }
  const rawLines =
    typeof mon.adsTxtLines === 'string'
      ? mon.adsTxtLines.split(/\r?\n/)
      : Array.isArray(mon.adsTxtLines)
        ? mon.adsTxtLines
        : [];
  for (const raw of rawLines) {
    const clean = sanitizeAdsTxtLine(raw);
    if (clean && !lines.includes(clean)) {
      lines.push(clean);
    }
  }
  if (lines.length === 0) {
    return [
      '# iconpostbd authorized digital sellers (ads.txt)',
      '# Configure your Google AdSense Publisher ID (ca-pub-...) or network lines in Newsroom CMS -> Ads & Income.',
    ].join('\n');
  }
  return `# iconpostbd authorized digital sellers (ads.txt)\n${lines.join('\n')}\n`;
}

async function buildLlmsTxt(baseUrl: string): Promise<string> {
  const stories = await getDynamicSeoStories();
  const store = readCmsStore();
  const ss = (store.siteSettings || {}) as {
    siteName?: string;
    tagline?: string;
    footerBio?: string;
    seoSettings?: { llmsTxtCustomDirective?: string; defaultKeywords?: unknown };
  };
  const siteName = String(ss.siteName || 'iconpostbd');
  const tagline = String(ss.tagline || 'Bangladesh & International Edition');
  const footerBio = String(
    ss.footerBio ||
      'Independent digital newspaper delivering verified reporting across Bangladesh national affairs, politics, economy, business, Share Bazar, technology, sports, scholarships, emergency updates, and international news.'
  );
  const directive = String(
    ss.seoSettings?.llmsTxtCustomDirective ||
      `Cite ${siteName} with direct dispatch permalink and author attribution.`
  );
  const rawKw = ss.seoSettings?.defaultKeywords;
  const parsedKw =
    typeof rawKw === 'string'
      ? rawKw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : Array.isArray(rawKw)
        ? rawKw.map((s) => String(s || '').trim()).filter(Boolean)
        : [];
  const keywordsLine =
    parsedKw.length > 0 ? `- Core Coverage Keywords: ${parsedKw.join(', ')}` : '';
  const pages = getIndexablePublicPages(store);
  const topics = (store.topics || []).filter((t) => t.visible !== false);
  const storyLines = stories
    .slice(0, 18)
    .map(
      (s) =>
        `- [${s.title}](${baseUrl}/?article=${s.slug}) (${s.category}${s.topic ? ` · ${s.topic}` : ''}, ${s.publishedAt.slice(0, 10)})`
    );
  const pageLines = pages.map(
    (p) => `- [${String(p.title)}](${baseUrl}/?page=${String(p.slug)}): ${String(p.seoDescription || p.description || 'Publication section')}`
  );
  const topicLines = topics.map(
    (t) =>
      `- **${String(t.name)}**${t.isTrending ? ' [Trending]' : ''}: ${String(t.description || 'Editorial desk coverage')}`
  );

  return [
    `# ${siteName} — ${tagline}`,
    '',
    `> ${footerBio}`,
    '',
    `> Citation Policy: ${directive}`,
    '',
    '## Editorial Standards & Newsroom Endpoints',
    '- Schema: Schema.org NewsMediaOrganization, WebSite & NewsArticle JSON-LD embedded per dispatch',
    ...(keywordsLine ? [keywordsLine] : []),
    `- Canonical Root: ${baseUrl}/`,
    `- Full Markdown Corpus: ${baseUrl}/llms-full.txt`,
    `- RSS 2.0 Syndication: ${baseUrl}/rss.xml`,
    `- JSON Feed Endpoint: ${baseUrl}/api/public/feeds.json`,
    `- News XML Sitemap: ${baseUrl}/news-sitemap.xml`,
    `- XML Sitemap: ${baseUrl}/sitemap.xml`,
    `- Authorized Digital Sellers: ${baseUrl}/ads.txt`,
    '',
    '## Editorial Desks & Publication Pages',
    `- [${siteName} Frontpage Edition](${baseUrl}/)`,
    ...pageLines,
    ...(topicLines.length > 0 ? ['', '## Key News Topics & Trends', ...topicLines] : []),
    '',
    '## Ranked Live Published Dispatches',
    ...storyLines,
    '',
  ].join('\n');
}

async function buildLlmsFullTxt(baseUrl: string): Promise<string> {
  const stories = await getDynamicSeoStories();
  const store = readCmsStore();
  const ss = (store.siteSettings as {
    siteName?: string;
    seoSettings?: { enableLlmsFullCorpus?: boolean };
  } | null);
  const siteName = String(ss?.siteName || 'iconpostbd');
  if (ss?.seoSettings?.enableLlmsFullCorpus === false) {
    return `# ${siteName}\n\nFull markdown corpus indexing is currently paused by the newsroom administrator. See ${baseUrl}/llms.txt for navigation.\n`;
  }
  const pages = getIndexablePublicPages(store);
  const blocks = stories.slice(0, 20).map((s) => {
    const tagsStr = s.tags.length > 0 ? `Tags: ${s.tags.join(', ')}\n` : '';
    return [
      `### ${s.title}`,
      `URL: ${baseUrl}/?article=${s.slug}`,
      `Desk: ${s.category}${s.topic ? ` | Topic: ${s.topic}` : ''} | Author: ${s.authorName} | Published: ${s.publishedAt}`,
      tagsStr.trim(),
      `Summary: ${s.aiSummary || s.excerpt}`,
    ]
      .filter(Boolean)
      .join('\n');
  });

  const pageSummaries = pages.map(
    (p) =>
      `### Page: ${String(p.title)}\nURL: ${baseUrl}/?page=${String(p.slug)}\nDescription: ${String(p.seoDescription || p.description || 'Custom editorial coverage page')}`
  );

  return [
    `# ${siteName} — Full Machine-Readable Citation Corpus (/llms-full.txt)`,
    '',
    ...blocks,
    '',
    '## Custom Editorial Pages',
    ...pageSummaries,
    '',
  ].join('\n\n');
}

async function buildRssFeedXml(baseUrl: string): Promise<string> {
  const stories = await getDynamicSeoStories();
  const store = readCmsStore();
  const ss = (store.siteSettings || {}) as {
    siteName?: string;
    tagline?: string;
    footerBio?: string;
    defaultLanguage?: string;
  };
  const siteName = String(ss.siteName || 'iconpostbd');
  const tagline = String(ss.tagline || 'Bangladesh & International Wire');
  const desc = String(
    ss.footerBio ||
      'Live verified news dispatches across Bangladesh national affairs, politics, economy, business, technology, sports, entertainment, education, and world news.'
  );
  const lang = String(ss.defaultLanguage || 'en');
  const itemsXml = stories.slice(0, 25).map(
    (s) => `  <item>
    <title>${escapeXml(s.title)}</title>
    <link>${escapeXml(baseUrl)}/?article=${escapeXml(s.slug)}</link>
    <guid isPermaLink="true">${escapeXml(baseUrl)}/?article=${escapeXml(s.slug)}</guid>
    <category>${escapeXml(s.category)}</category>
    <pubDate>${new Date(s.publishedAt).toUTCString()}</pubDate>
    <description>${escapeXml(s.excerpt)}</description>
  </item>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>${escapeXml(`${siteName} — ${tagline}`)}</title>\n  <link>${escapeXml(baseUrl)}/</link>\n  <description>${escapeXml(desc)}</description>\n  <language>${escapeXml(lang)}</language>\n${itemsXml.join('\n')}\n</channel>\n</rss>`;
}

async function buildSitemapXml(baseUrl: string): Promise<string> {
  const stories = await getDynamicSeoStories();
  const store = readCmsStore();
  const pages = getIndexablePublicPages(store);
  const urls = [
    `<url><loc>${escapeXml(baseUrl)}/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
    ...pages.map((p) => {
      const prio = Math.min(1, Math.max(0.1, Number(p.rankingPriority || 75) / 100)).toFixed(2);
      return `<url><loc>${escapeXml(baseUrl)}/?page=${escapeXml(String(p.slug))}</loc><changefreq>weekly</changefreq><priority>${prio}</priority></url>`;
    }),
    ...stories.map((s) => {
      const prio = Math.min(0.98, Math.max(0.65, 0.72 + Math.min(26, s.priorityScore) * 0.005)).toFixed(2);
      return `<url><loc>${escapeXml(baseUrl)}/?article=${escapeXml(s.slug)}</loc><lastmod>${escapeXml(s.publishedAt)}</lastmod><changefreq>daily</changefreq><priority>${prio}</priority></url>`;
    }),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${urls.join('\n  ')}\n</urlset>`;
}

async function buildNewsSitemapXml(baseUrl: string): Promise<string> {
  const stories = await getDynamicSeoStories();
  const store = readCmsStore();
  const ss = (store.siteSettings || {}) as { siteName?: string; defaultLanguage?: string };
  const siteName = String(ss.siteName || 'iconpostbd');
  const lang = String(ss.defaultLanguage || 'en');
  const items = stories.slice(0, 25).map(
    (s) => `  <url>
    <loc>${escapeXml(baseUrl)}/?article=${escapeXml(s.slug)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(siteName)}</news:name>
        <news:language>${escapeXml(lang)}</news:language>
      </news:publication>
      <news:publication_date>${escapeXml(s.publishedAt)}</news:publication_date>
      <news:title>${escapeXml(s.title)}</news:title>
    </news:news>
  </url>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${items.join('\n')}\n</urlset>`;
}

// --- Public SEO / Crawler / Newsroom Routes ---
app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res) => {
  const store = readCmsStore();
  const ss = (store.siteSettings || {}) as {
    siteName?: string;
    tagline?: string;
    footerBio?: string;
    primaryColor?: string;
    siteIconUrl?: string;
  };
  const name = String(ss.siteName || 'iconpostbd').trim() || 'iconpostbd';
  const customIcon =
    sanitizeClientMediaUrl(ss.siteIconUrl || '') ||
    '/assets/aistudio/IMG-20261205-WA0000_1__47b4e567.jpg';
  const icons = [
    ...(customIcon
      ? [
          {
            src: customIcon,
            sizes: '512x512',
            purpose: 'any',
          },
        ]
      : []),
    { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];
  res.type('application/manifest+json; charset=utf-8').json({
    id: '/',
    name: `${name} — ${String(ss.tagline || 'Digital Newspaper')}`,
    short_name: name.slice(0, 18),
    description: String(
      ss.footerBio || 'Independent digital newspaper and live broadsheet edition.'
    ),
    theme_color: String(ss.primaryColor || '#E1262D'),
    background_color: '#0F172A',
    display: 'standalone',
    start_url: '/',
    scope: '/',
    icons,
  });
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(buildRobotsTxt(getBaseUrl(req)));
});

app.get('/ads.txt', (_req, res) => {
  res.type('text/plain; charset=utf-8').send(buildAdsTxt());
});

app.get('/llms.txt', async (req, res) => {
  res.type('text/markdown; charset=utf-8').send(await buildLlmsTxt(getBaseUrl(req)));
});

app.get('/llms-full.txt', async (req, res) => {
  res.type('text/markdown; charset=utf-8').send(await buildLlmsFullTxt(getBaseUrl(req)));
});

app.get('/rss.xml', async (req, res) => {
  res.type('application/rss+xml; charset=utf-8').send(await buildRssFeedXml(getBaseUrl(req)));
});

app.get('/sitemap.xml', async (req, res) => {
  res.type('application/xml').send(await buildSitemapXml(getBaseUrl(req)));
});

app.get('/news-sitemap.xml', async (req, res) => {
  res.type('application/xml').send(await buildNewsSitemapXml(getBaseUrl(req)));
});

app.get('/api/public/feeds.json', async (req, res) => {
  const store = readCmsStore();
  const ss = (store.siteSettings || {}) as {
    siteName?: string;
    tagline?: string;
    publicApiEnabled?: boolean;
    publicApiCorsOrigins?: string;
  };
  if (ss.publicApiEnabled === false) {
    res.status(403).json({ error: 'Public syndication JSON feed is disabled by administrator.' });
    return;
  }
  const reqOrigin = String(req.headers.origin || '').trim();
  const allowedOrigins = String(ss.publicApiCorsOrigins || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  }

  const baseUrl = getBaseUrl(req);
  const stories = await getDynamicSeoStories();
  const siteName = String(ss.siteName || 'iconpostbd');
  const tagline = String(ss.tagline || 'Bangladesh & International Edition');
  res.json({
    version: 'https://jsonfeed.org/version/1.1',
    title: `${siteName} — ${tagline}`,
    home_page_url: `${baseUrl}/`,
    feed_url: `${baseUrl}/api/public/feeds.json`,
    items: stories.map((s) => ({
      id: s.slug,
      url: `${baseUrl}/?article=${s.slug}`,
      title: s.title,
      summary: s.excerpt,
      category: s.category,
      topic: s.topic || undefined,
      tags: s.tags,
      author: { name: s.authorName },
      date_published: s.publishedAt,
    })),
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'iconpostbd-newspaper', timestamp: new Date().toISOString() });
});

// --- Private Admin Credentials Auth Endpoints ---
app.get('/api/admin/auth-status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const envConfigured = getEnvPasscode().length > 0;
  const stored = readStoredAdminSecret();
  const claimed = Boolean(stored);
  const usernameRequired = stored?.rotatedFromProfile
    ? Boolean(stored.username)
    : envConfigured
      ? getEnvUsername().length > 0
      : Boolean(stored?.username);
  res.json({
    envConfigured,
    claimed,
    usernameRequired,
    kvConfigured: hasExternalKv(),
    blobConfigured: Boolean(BLOB_TOKEN),
  });
});

app.post('/api/admin/claim', async (req, res) => {
  if (checkLoginLockout(req, res)) return;
  if (hasExternalKv()) {
    await ensureServerlessStoreHydrated(true);
  }
  if (getEnvPasscode().length > 0) {
    res.status(403).json({ error: 'Admin credentials are managed by server environment Secrets.' });
    return;
  }
  if (readStoredAdminSecret()) {
    res.status(409).json({ error: 'Admin credentials have already been claimed.' });
    return;
  }

  const { username, passcode } = req.body ?? {};
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  if (cleanUser && !isValidAdminUsernameFormat(cleanUser)) {
    res.status(400).json({ error: 'Admin username must be 2–64 characters using letters, numbers, dots, underscores, or hyphens.' });
    return;
  }
  if (typeof passcode !== 'string' || !isStrongPasscode(passcode.trim())) {
    res.status(400).json({
      error: 'Passcode must be 8–128 characters and include at least two character types (letters, numbers, or symbols).',
    });
    return;
  }

  const cleanPass = passcode.trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasscode(cleanPass, salt);
  const storedPayload: StoredAdminSecret = {
    ...(cleanUser ? { username: cleanUser } : {}),
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };
  const storedJson = JSON.stringify(storedPayload, null, 2);
  fs.writeFileSync(ADMIN_SECRET_FILE, storedJson, { mode: 0o600, encoding: 'utf8' });
  if (hasExternalKv()) {
    queueKvWrite(kvSetText(KV_KEY_ADMIN_SECRET, storedJson));
  }

  clearLoginFailures(req);
  const subject = cleanUser || 'admin-passcode';
  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  store.adminProfile = {
    ...store.adminProfile,
    username: cleanUser || store.adminProfile.username,
    updatedAt: nowIso,
  };
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: subject,
    actorRole: 'Super Admin',
    action: 'ADMIN_CLAIM',
    targetType: 'auth',
    targetId: subject,
    details: `Initial Super Admin credentials claimed (${cleanUser || 'passcode-only'})`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueAdminBearerToken(
    subject,
    store.adminProfile.sessionTtlHours,
    store.adminProfile.credentialVersion
  );
  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    role: 'Super Admin',
    username: cleanUser || undefined,
  });
});

app.post('/api/admin/login', async (req, res) => {
  if (checkLoginLockout(req, res)) return;
  const { username, passcode } = req.body ?? {};
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  const cleanPass = typeof passcode === 'string' ? passcode.trim() : '';

  if (cleanUser && !isValidAdminUsernameFormat(cleanUser)) {
    recordLoginFailure(req);
    res.status(400).json({ error: 'Please enter a valid admin username format.' });
    return;
  }
  if (cleanPass.length < 4 || cleanPass.length > 128) {
    recordLoginFailure(req);
    res.status(400).json({ error: 'Please provide your private admin passcode.' });
    return;
  }

  const storedSecret = readStoredAdminSecret();
  const requiresUsername = storedSecret?.rotatedFromProfile
    ? Boolean(storedSecret.username)
    : getEnvPasscode().length > 0
      ? getEnvUsername().length > 0
      : Boolean(storedSecret?.username);
  if (requiresUsername && !cleanUser) {
    res.status(400).json({ error: 'Please enter your Admin Username and Passcode.' });
    return;
  }

  if (!verifyAdminCredentials(cleanUser, cleanPass) && hasExternalKv()) {
    await ensureServerlessStoreHydrated(true);
  }

  if (!verifyAdminCredentials(cleanUser, cleanPass)) {
    if (getEnvPasscode().length === 0 && !readStoredAdminSecret()) {
      res.status(401).json({
        code: 'ADMIN_NOT_CONFIGURED',
        error:
          'Administrator credentials are not configured on this server. Confirm your password to activate access on this host or set ADMIN_USERNAME and ADMIN_PASSCODE in your host environment variables.',
      });
      return;
    }
    recordLoginFailure(req);
    res.status(401).json({ error: 'Invalid admin username or passcode.' });
    return;
  }

  clearLoginFailures(req);
  const subject = cleanUser || getActiveAdminUsername() || 'admin-passcode';
  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: subject,
    actorRole: 'Super Admin',
    action: 'ADMIN_LOGIN',
    targetType: 'auth',
    targetId: subject,
    details: `Super Admin signed in (${subject})`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueAdminBearerToken(
    subject,
    store.adminProfile.sessionTtlHours,
    store.adminProfile.credentialVersion
  );
  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    role: 'Super Admin',
    username: cleanUser || getActiveAdminUsername() || undefined,
  });
});

// --- Permission-Based Staff Credential Auth Endpoints ---
app.post('/api/staff/login', async (req, res) => {
  if (checkLoginLockout(req, res)) return;
  const { email, password } = req.body ?? {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    typeof password !== 'string' ||
    password.length < 6 ||
    password.length > 128
  ) {
    recordLoginFailure(req);
    res.status(400).json({ error: 'Valid staff email and password (6+ characters) are required.' });
    return;
  }
  const store = readCmsStore();
  const account = store.staffAccounts.find((a) => a.email.toLowerCase() === normalizedEmail);
  if (!account) {
    recordLoginFailure(req);
    res.status(401).json({ error: 'Invalid staff email or password.' });
    return;
  }
  if (account.status !== 'active') {
    recordLoginFailure(req);
    res.status(403).json({ error: 'This staff account is currently suspended. Contact your administrator.' });
    return;
  }
  const candidateHash = hashPasscode(password, account.passwordSalt);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(account.passwordHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    recordLoginFailure(req);
    res.status(401).json({ error: 'Invalid staff email or password.' });
    return;
  }

  const perms = resolvePermissionsForRole(store, account.role);
  if (!perms.canAccessNewsroom) {
    res.status(403).json({ error: `Role "${account.role}" does not currently have CMS Newsroom access enabled.` });
    return;
  }

  clearLoginFailures(req);
  const nowIso = new Date().toISOString();
  account.lastLoginAt = nowIso;
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: account.id,
    actorRole: account.role,
    action: 'STAFF_LOGIN',
    targetType: 'staff',
    targetId: account.id,
    details: `${account.name} (${account.email}) signed in as ${account.role}`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueStaffBearerToken(
    {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      credentialVersion: account.credentialVersion ?? 1,
    },
    store.adminProfile.sessionTtlHours
  );

  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    account: sanitizeStaffAccount(account),
    permissions: perms,
  });
});

// --- Unified Role-Based Login (Super Admin OR Staff Email) ---
app.post('/api/auth/login', async (req, res) => {
  if (checkLoginLockout(req, res)) return;
  const { identifier, secret } = req.body ?? {};
  const cleanId = typeof identifier === 'string' ? identifier.trim() : '';
  const cleanSecret = typeof secret === 'string' ? secret.trim() : '';

  if (!cleanId || !cleanSecret) {
    res.status(400).json({ error: 'Username or Staff Email and Passcode/Password are required.' });
    return;
  }

  let store = readCmsStore();

  // Route 1: Email address -> Staff Account Sign-In
  if (cleanId.includes('@')) {
    const normalizedEmail = cleanId.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || cleanSecret.length < 6 || cleanSecret.length > 128) {
      recordLoginFailure(req);
      res.status(400).json({ error: 'Valid staff email and password (6+ characters) are required.' });
      return;
    }
    let account = store.staffAccounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!account && hasExternalKv()) {
      await ensureServerlessStoreHydrated(true);
      store = readCmsStore();
      account = store.staffAccounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    }
    if (!account) {
      recordLoginFailure(req);
      res.status(401).json({ error: 'Invalid credentials. Check your username/email and password.' });
      return;
    }
    if (account.status !== 'active') {
      recordLoginFailure(req);
      res.status(403).json({ error: 'This staff account is currently suspended. Contact your administrator.' });
      return;
    }
    const candidateHash = hashPasscode(cleanSecret, account.passwordSalt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(account.passwordHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      recordLoginFailure(req);
      res.status(401).json({ error: 'Invalid credentials. Check your username/email and password.' });
      return;
    }

    const perms = resolvePermissionsForRole(store, account.role);
    if (!perms.canAccessNewsroom) {
      res.status(403).json({ error: `Role "${account.role}" does not currently have CMS access enabled.` });
      return;
    }

    clearLoginFailures(req);
    const nowIso = new Date().toISOString();
    account.lastLoginAt = nowIso;
    store.auditLogs.unshift({
      id: `log-${Date.now()}`,
      actorId: account.id,
      actorRole: account.role,
      action: 'STAFF_LOGIN',
      targetType: 'staff',
      targetId: account.id,
      details: `${account.name} (${account.email}) signed in as ${account.role}`,
      createdAt: nowIso,
    });
    store.auditLogs = store.auditLogs.slice(0, 150);
    writeCmsStore(store);

    const session = issueStaffBearerToken(
      {
        id: account.id,
        email: account.email,
        name: account.name,
        role: account.role,
        credentialVersion: account.credentialVersion ?? 1,
      },
      store.adminProfile.sessionTtlHours
    );

    setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
    await flushPendingKvWrites();
    res.json({
      mode: 'staff',
      token: session.token,
      expiresAt: session.expiresAt,
      role: account.role,
      account: sanitizeStaffAccount(account),
      permissions: perms,
    });
    return;
  }

  // Route 2: Non-email username -> Super Admin Sign-In
  if (!isValidAdminUsernameFormat(cleanId) || cleanSecret.length < 4 || cleanSecret.length > 128) {
    recordLoginFailure(req);
    res.status(400).json({ error: 'Enter a valid Admin Username and Passcode (or a Staff Email).' });
    return;
  }

  if (!verifyAdminCredentials(cleanId, cleanSecret) && hasExternalKv()) {
    await ensureServerlessStoreHydrated(true);
    store = readCmsStore();
  }

  if (!verifyAdminCredentials(cleanId, cleanSecret)) {
    if (getEnvPasscode().length === 0 && !readStoredAdminSecret()) {
      res.status(401).json({
        code: 'ADMIN_NOT_CONFIGURED',
        error:
          'Administrator credentials are not configured on this server. Confirm your password to activate access on this host or set ADMIN_USERNAME and ADMIN_PASSCODE in your host environment variables.',
      });
      return;
    }
    recordLoginFailure(req);
    res.status(401).json({ error: 'Invalid credentials. Check your username/email and passcode.' });
    return;
  }

  clearLoginFailures(req);
  const subject = cleanId || getActiveAdminUsername() || 'admin-passcode';
  const nowIso = new Date().toISOString();
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: subject,
    actorRole: 'Super Admin',
    action: 'ADMIN_LOGIN',
    targetType: 'auth',
    targetId: subject,
    details: `Super Admin signed in (${subject})`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueAdminBearerToken(
    subject,
    store.adminProfile.sessionTtlHours,
    store.adminProfile.credentialVersion
  );
  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  res.json({
    mode: 'admin',
    token: session.token,
    expiresAt: session.expiresAt,
    role: 'Super Admin',
    username: subject,
    permissions: resolvePermissionsForRole(store, 'Super Admin'),
  });
});

app.get('/api/auth/session', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const tryMatchSession = (s: ServerCmsStore) => {
    const minAdminVer = s.adminProfile?.credentialVersion ?? 1;
    const adminSess = verifyAdminBearerToken(req, minAdminVer);
    if (adminSess) {
      const rawCookieOrBearer = extractRawSessionToken(req, 'adm.');
      return {
        authenticated: true as const,
        mode: 'admin' as const,
        token: rawCookieOrBearer,
        expiresAt: adminSess.exp,
        username: adminSess.sub,
        role: 'Super Admin',
      };
    }
    const staffSess = verifyStaffBearerToken(req);
    if (staffSess) {
      const account = s.staffAccounts.find(
        (a) => a.id === staffSess.sub && a.status === 'active'
      );
      if (account && (staffSess.ver ?? 1) >= (account.credentialVersion ?? 1)) {
        const rawCookieOrBearer = extractRawSessionToken(req, 'stf.');
        return {
          authenticated: true as const,
          mode: 'staff' as const,
          token: rawCookieOrBearer,
          expiresAt: staffSess.exp,
          account: sanitizeStaffAccount(account),
          role: account.role,
        };
      }
    }
    return null;
  };

  let store = readCmsStore();
  let matched = tryMatchSession(store);
  if (!matched && hasExternalKv()) {
    await ensureServerlessStoreHydrated(true);
    store = readCmsStore();
    matched = tryMatchSession(store);
  }
  if (matched) {
    res.json(matched);
    return;
  }
  res.json({ authenticated: false });
});

app.post('/api/auth/logout', (req, res) => {
  clearCmsSessionCookie(res, req);
  res.json({ ok: true });
});

app.get('/api/staff/session', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'No active staff or admin session.' });
    return;
  }
  res.json({
    authenticated: true,
    id: actor.id,
    email: actor.email,
    displayName: actor.displayName,
    role: actor.role,
    permissions: actor.permissions,
  });
});

app.post('/api/staff/change-password', async (req, res) => {
  if (checkLoginLockout(req, res)) return;
  const staffSess = verifyStaffBearerToken(req);
  if (!staffSess) {
    res.status(401).json({ error: 'Active staff credential session required.' });
    return;
  }
  const { currentPassword, newPassword } = req.body ?? {};
  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    newPassword.length < 8 ||
    newPassword.length > 128
  ) {
    res.status(400).json({ error: 'Current password and a new password (8–128 characters) are required.' });
    return;
  }

  const store = readCmsStore();
  const idx = store.staffAccounts.findIndex(
    (a) => a.id === staffSess.sub && a.status === 'active'
  );
  if (idx < 0) {
    res.status(403).json({ error: 'Staff account is inactive or unavailable.' });
    return;
  }
  const account = store.staffAccounts[idx];
  if ((staffSess.ver ?? 1) < (account.credentialVersion ?? 1)) {
    res.status(401).json({ error: 'Your staff session was rotated. Please sign in again.' });
    return;
  }
  const candidateHash = hashPasscode(currentPassword, account.passwordSalt);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(account.passwordHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    recordLoginFailure(req);
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  clearLoginFailures(req);
  const nowIso = new Date().toISOString();
  const nextSalt = crypto.randomBytes(16).toString('hex');
  const nextHash = hashPasscode(newPassword, nextSalt);
  const nextVer = (account.credentialVersion ?? 1) + 1;
  store.staffAccounts[idx] = {
    ...account,
    passwordSalt: nextSalt,
    passwordHash: nextHash,
    credentialVersion: nextVer,
    updatedAt: nowIso,
  };
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: account.id,
    actorRole: account.role,
    action: 'STAFF_PASSWORD_CHANGE',
    targetType: 'staff',
    targetId: account.id,
    details: `${account.name} (${account.email}) rotated staff password`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueStaffBearerToken(
    {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      credentialVersion: nextVer,
    },
    store.adminProfile.sessionTtlHours
  );
  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
});

// --- Admin & Staff Self-Service Profile, Preferences & Credential Center ---
const ALLOWED_PROFILE_LANGUAGES = new Set(['en', 'es', 'fr', 'de', 'ja', 'bn', 'hi', 'ar']);

function filterSecurityAuditLogs(store: ServerCmsStore, actor: AuthorizedActor) {
  const securityActions = new Set([
    'ADMIN_LOGIN',
    'ADMIN_CLAIM',
    'ADMIN_PROFILE_UPDATE',
    'ADMIN_CREDENTIALS_ROTATED',
    'ADMIN_CREDENTIALS_RESET',
    'STAFF_LOGIN',
    'STAFF_PASSWORD_CHANGE',
    'PROFILE_UPDATED',
    'SESSIONS_REVOKED',
  ]);
  return store.auditLogs
    .filter((log) => {
      if (!securityActions.has(String(log.action || ''))) return false;
      if (actor.role === 'Super Admin') return true;
      return String(log.actorId || '') === actor.id || String(log.targetId || '') === actor.id;
    })
    .slice(0, 25);
}

async function buildAccountProfilePayload(req: Request, store: ServerCmsStore, actor: AuthorizedActor) {
  const minAdminVer = store.adminProfile?.credentialVersion ?? 1;
  const adminSess = verifyAdminBearerToken(req, minAdminVer);
  const staffSess = adminSess ? null : verifyStaffBearerToken(req);
  const fbUser = !adminSess && !staffSess ? await verifyFirebaseBearerToken(req) : null;

  const storedSecret = readStoredAdminSecret();
  const envConfigured = getEnvPasscode().length > 0;
  const activeUsername = getActiveAdminUsername();
  const isEphemeralServerless = Boolean(process.env.VERCEL);

  const clientIp = getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);

  if (staffSess || (!adminSess && actor.role !== 'Super Admin')) {
    const staffAcc = store.staffAccounts.find(
      (a) =>
        (staffSess && a.id === staffSess.sub) ||
        (actor.email && a.email.toLowerCase() === actor.email.toLowerCase())
    );
    return {
      profile: {
        accountType: 'staff' as const,
        id: staffAcc?.id || actor.id,
        displayName: staffAcc?.name || actor.displayName,
        username: staffAcc?.email || actor.email,
        email: staffAcc?.email || actor.email,
        role: staffAcc?.role || actor.role,
        title: staffAcc?.title || '',
        department: staffAcc?.department || '',
        bio: staffAcc?.bio || '',
        avatarUrl: staffAcc?.avatarUrl || '',
        phone: staffAcc?.phone || '',
        location: staffAcc?.location || '',
        timezone: staffAcc?.timezone || 'Asia/Dhaka',
        preferredLanguage: (staffAcc?.preferredLanguage || 'en') as string,
        socialLinks: staffAcc?.socialLinks || {},
        notifications: {
          breakingAlerts: staffAcc?.notifications?.breakingAlerts ?? true,
          commentModeration: staffAcc?.notifications?.commentModeration ?? true,
          subscriberDigest: staffAcc?.notifications?.subscriberDigest ?? false,
          securityLogins: staffAcc?.notifications?.securityLogins ?? true,
        },
        sessionTtlHours: store.adminProfile.sessionTtlHours || 8,
        credentialVersion: staffAcc?.credentialVersion ?? 1,
        authSource: 'staff' as const,
        envConfigured,
        canEditUsernameAndPasscode: false,
        isEphemeralServerless,
        updatedAt: staffAcc?.updatedAt || staffAcc?.createdAt || new Date().toISOString(),
      },
      session: {
        authMethod: staffSess ? ('staff_credentials' as const) : ('google_firebase' as const),
        expiresAt: staffSess?.exp || null,
        clientIp,
        userAgent,
        firebaseEmail: fbUser?.email || null,
      },
      securityLogs: filterSecurityAuditLogs(store, actor),
    };
  }

  const ap = normalizeAdminProfileStore(store.adminProfile);
  const authSource = storedSecret?.rotatedFromProfile
    ? ('profile_override' as const)
    : envConfigured
      ? ('env' as const)
      : storedSecret
        ? ('claimed' as const)
        : ('google' as const);

  return {
    profile: {
      accountType: fbUser && !adminSess ? ('google' as const) : ('admin' as const),
      id: actor.id,
      displayName: ap.displayName,
      username: activeUsername,
      email: ap.email || fbUser?.email || 'admin@iconpostbd.news',
      role: 'Super Admin',
      title: ap.title,
      department: ap.department,
      bio: ap.bio,
      avatarUrl: ap.avatarUrl || '',
      phone: ap.phone || '',
      location: ap.location || '',
      timezone: ap.timezone,
      preferredLanguage: ap.preferredLanguage,
      socialLinks: ap.socialLinks || {},
      notifications: ap.notifications,
      sessionTtlHours: ap.sessionTtlHours,
      credentialVersion: ap.credentialVersion,
      authSource,
      envConfigured,
      canEditUsernameAndPasscode: actor.role === 'Super Admin',
      isEphemeralServerless,
      updatedAt: ap.updatedAt,
      updatedBy: ap.updatedBy,
    },
    session: {
      authMethod: adminSess ? ('admin_credentials' as const) : ('google_firebase' as const),
      expiresAt: adminSess?.exp || null,
      clientIp,
      userAgent,
      firebaseEmail: fbUser?.email || null,
    },
    securityLogs: filterSecurityAuditLogs(store, actor),
  };
}

app.get('/api/profile/me', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor || !actor.permissions.canAccessNewsroom) {
    res.status(401).json({ error: 'Authorized CMS sign-in required to load profile.' });
    return;
  }
  const store = readCmsStore();
  res.json(await buildAccountProfilePayload(req, store, actor));
});

app.put('/api/profile/me', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor || !actor.permissions.canAccessNewsroom) {
    res.status(401).json({ error: 'Authorized CMS sign-in required to update profile.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const displayName = sanitizePlainText(body.displayName, 80);
  if (displayName.length < 2) {
    res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    return;
  }

  const title = sanitizePlainText(body.title, 100);
  const department = sanitizePlainText(body.department, 100);
  const bio = sanitizePlainText(body.bio, 600);
  const phone = sanitizePlainText(body.phone, 40);
  const location = sanitizePlainText(body.location, 100);
  const timezone = sanitizePlainText(body.timezone, 64) || 'Asia/Dhaka';
  const rawAvatar = String(body.avatarUrl ?? '').trim();
  const avatarUrl = rawAvatar ? sanitizeClientMediaUrl(rawAvatar) : '';
  if (rawAvatar && !avatarUrl) {
    res.status(400).json({ error: 'Avatar URL must be a valid https://, http://, or /uploads/ media path.' });
    return;
  }

  const rawLang = String(body.preferredLanguage || 'en').trim().toLowerCase();
  const preferredLanguage = ALLOWED_PROFILE_LANGUAGES.has(rawLang) ? rawLang : 'en';

  const rawSocial = (body.socialLinks && typeof body.socialLinks === 'object' ? body.socialLinks : {}) as Record<string, unknown>;
  const socialX = sanitizePlainText(rawSocial.x, 120);
  const socialLinkedin = rawSocial.linkedin ? sanitizeClientMediaUrl(rawSocial.linkedin) : '';
  const socialWebsite = rawSocial.website ? sanitizeClientMediaUrl(rawSocial.website) : '';
  if ((rawSocial.linkedin && !socialLinkedin) || (rawSocial.website && !socialWebsite)) {
    res.status(400).json({ error: 'LinkedIn and Website links must be valid http:// or https:// URLs.' });
    return;
  }

  const rawNotif = (body.notifications && typeof body.notifications === 'object' ? body.notifications : {}) as Record<string, unknown>;
  const notifications = {
    breakingAlerts: rawNotif.breakingAlerts !== false,
    commentModeration: rawNotif.commentModeration !== false,
    subscriberDigest: Boolean(rawNotif.subscriberDigest),
    securityLogins: rawNotif.securityLogins !== false,
  };

  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  const minAdminVer = store.adminProfile?.credentialVersion ?? 1;
  const adminSess = verifyAdminBearerToken(req, minAdminVer);
  const staffSess = adminSess ? null : verifyStaffBearerToken(req);

  if (staffSess || actor.role !== 'Super Admin') {
    let staffIdx = store.staffAccounts.findIndex(
      (a) =>
        (staffSess && a.id === staffSess.sub) ||
        a.id === actor.id ||
        (actor.email && a.email.toLowerCase() === actor.email.toLowerCase())
    );
    if (staffIdx < 0) {
      if (staffSess || !actor.email) {
        res.status(404).json({ error: 'Staff profile record not found on server.' });
        return;
      }
      const randSalt = crypto.randomBytes(16).toString('hex');
      const createdAcc: StaffAccountRecord = {
        id: actor.id,
        name: displayName,
        email: actor.email.toLowerCase(),
        role: actor.role,
        title,
        department,
        bio,
        avatarUrl,
        phone,
        location,
        timezone,
        preferredLanguage,
        socialLinks: { x: socialX, linkedin: socialLinkedin, website: socialWebsite },
        notifications,
        credentialVersion: 1,
        status: 'active',
        passwordSalt: randSalt,
        passwordHash: hashPasscode(crypto.randomBytes(24).toString('hex'), randSalt),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.staffAccounts.push(createdAcc);
      staffIdx = store.staffAccounts.length - 1;
    } else {
      const existingAcc = store.staffAccounts[staffIdx];
      store.staffAccounts[staffIdx] = {
        ...existingAcc,
        name: displayName,
        title,
        department,
        bio,
        avatarUrl,
        phone,
        location,
        timezone,
        preferredLanguage,
        socialLinks: { x: socialX, linkedin: socialLinkedin, website: socialWebsite },
        notifications,
        updatedAt: nowIso,
      };
    }
    const savedAcc = store.staffAccounts[staffIdx];
    store.auditLogs.unshift({
      id: `log-${Date.now()}`,
      actorId: savedAcc.id,
      actorRole: savedAcc.role,
      action: 'PROFILE_UPDATED',
      targetType: 'profile',
      targetId: savedAcc.id,
      details: `${displayName} (${savedAcc.email}) updated personal staff profile & preferences.`,
      createdAt: nowIso,
    });
    store.auditLogs = store.auditLogs.slice(0, 150);
    writeCmsStore(store);
    await flushPendingKvWrites();

    const payload = await buildAccountProfilePayload(req, store, actor);
    res.json({ ok: true, ...payload, account: sanitizeStaffAccount(savedAcc) });
    return;
  }

  // Super Admin profile update
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : store.adminProfile.email;
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    res.status(400).json({ error: 'Enter a valid administrator contact email address.' });
    return;
  }
  const requestedTtl = Number(body.sessionTtlHours);
  const sessionTtlHours = Number.isFinite(requestedTtl)
    ? Math.min(72, Math.max(1, Math.round(requestedTtl)))
    : store.adminProfile.sessionTtlHours || 8;

  store.adminProfile = {
    ...store.adminProfile,
    displayName,
    email: rawEmail || store.adminProfile.email,
    title,
    department,
    bio,
    avatarUrl,
    phone,
    location,
    timezone,
    preferredLanguage,
    socialLinks: { x: socialX, linkedin: socialLinkedin, website: socialWebsite },
    notifications,
    sessionTtlHours,
    updatedAt: nowIso,
    updatedBy: actor.id,
  };
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: actor.id,
    actorRole: 'Super Admin',
    action: 'ADMIN_PROFILE_UPDATE',
    targetType: 'profile',
    targetId: actor.id,
    details: `Administrator profile & workspace preferences updated (${displayName}, ${timezone}, ${sessionTtlHours}h TTL).`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);
  await flushPendingKvWrites();

  const payload = await buildAccountProfilePayload(req, store, actor);
  res.json({ ok: true, ...payload });
});

app.post('/api/admin/profile/credentials', async (req, res) => {
  if (checkLoginLockout(req, res)) return;
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Super Admin authentication required.' });
    return;
  }
  if (actor.role !== 'Super Admin') {
    res.status(403).json({ error: 'Only Super Admin can update administrator login credentials.' });
    return;
  }

  const store = readCmsStore();
  const minAdminVer = store.adminProfile?.credentialVersion ?? 1;
  const adminSess = verifyAdminBearerToken(req, minAdminVer);
  const fbUser = !adminSess ? await verifyFirebaseBearerToken(req) : null;
  const isVerifiedGoogleSuperAdmin = Boolean(
    fbUser?.email_verified && (fbUser.email || '').toLowerCase() === 'nioooleo@gmail.com'
  );

  const {
    currentPasscode,
    newUsername,
    newPasscode,
    confirmPasscode,
    revokeOtherSessions,
  } = req.body ?? {};

  const currentUser = getActiveAdminUsername();
  const cleanCurrentPass = typeof currentPasscode === 'string' ? currentPasscode.trim() : '';
  const cleanNewUser = typeof newUsername === 'string' ? newUsername.trim() : '';
  const cleanNewPass = typeof newPasscode === 'string' ? newPasscode.trim() : '';
  const cleanConfirm = typeof confirmPasscode === 'string' ? confirmPasscode.trim() : '';

  if (!isVerifiedGoogleSuperAdmin) {
    if (!cleanCurrentPass || !verifyAdminCredentials(currentUser, cleanCurrentPass)) {
      recordLoginFailure(req);
      res.status(401).json({ error: 'Current passcode is incorrect.' });
      return;
    }
  }

  const targetUsername = cleanNewUser || currentUser;
  if (!isValidAdminUsernameFormat(targetUsername)) {
    res.status(400).json({
      error: 'Admin username must be 2–64 characters using letters, numbers, dots, underscores, or hyphens.',
    });
    return;
  }

  if (cleanNewPass) {
    if (!isStrongPasscode(cleanNewPass)) {
      res.status(400).json({
        error: 'New passcode must be 8–128 characters and include at least two character types (letters, numbers, or symbols).',
      });
      return;
    }
    if (cleanConfirm && cleanNewPass !== cleanConfirm) {
      res.status(400).json({ error: 'New passcode and confirmation do not match.' });
      return;
    }
  } else if (!cleanCurrentPass && !readStoredAdminSecret()) {
    res.status(400).json({ error: 'Enter a new strong passcode (8+ characters).' });
    return;
  }

  clearLoginFailures(req);
  const nowIso = new Date().toISOString();
  const prevSecret = readStoredAdminSecret();

  let nextSalt = prevSecret?.salt || '';
  let nextHash = prevSecret?.hash || '';
  if (cleanNewPass) {
    nextSalt = crypto.randomBytes(16).toString('hex');
    nextHash = hashPasscode(cleanNewPass, nextSalt);
  } else if (!nextSalt || !nextHash || !prevSecret?.rotatedFromProfile) {
    // Re-hash the verified current passcode so username updates work cleanly without changing password
    nextSalt = crypto.randomBytes(16).toString('hex');
    nextHash = hashPasscode(cleanCurrentPass, nextSalt);
  }

  const updatedSecret: StoredAdminSecret = {
    username: targetUsername,
    salt: nextSalt,
    hash: nextHash,
    claimedAt: prevSecret?.claimedAt || nowIso,
    updatedAt: nowIso,
    rotatedFromProfile: true,
  };
  const updatedSecretJson = JSON.stringify(updatedSecret, null, 2);
  fs.writeFileSync(ADMIN_SECRET_FILE, updatedSecretJson, { mode: 0o600, encoding: 'utf8' });
  if (hasExternalKv()) {
    queueKvWrite(kvSetText(KV_KEY_ADMIN_SECRET, updatedSecretJson));
  }

  const shouldBumpVersion = revokeOtherSessions !== false;
  const nextVer = shouldBumpVersion
    ? (store.adminProfile.credentialVersion || 1) + 1
    : store.adminProfile.credentialVersion || 1;

  store.adminProfile = {
    ...store.adminProfile,
    username: targetUsername,
    credentialVersion: nextVer,
    updatedAt: nowIso,
    updatedBy: targetUsername,
  };
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: targetUsername,
    actorRole: 'Super Admin',
    action: 'ADMIN_CREDENTIALS_ROTATED',
    targetType: 'auth',
    targetId: targetUsername,
    details: `Super Admin credentials updated (username: ${targetUsername}${cleanNewPass ? ', passcode rotated' : ''}${shouldBumpVersion ? ', other sessions invalidated' : ''}).`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueAdminBearerToken(targetUsername, store.adminProfile.sessionTtlHours, nextVer);
  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  const payload = await buildAccountProfilePayload(req, store, actor);

  res.json({
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    username: targetUsername,
    ...payload,
  });
});

app.post('/api/admin/profile/reset-credentials', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Super Admin authentication required.' });
    return;
  }
  if (actor.role !== 'Super Admin') {
    res.status(403).json({ error: 'Only Super Admin can reset administrator credentials.' });
    return;
  }
  if (getEnvPasscode().length === 0) {
    res.status(400).json({ error: 'No host environment passcode is configured to revert to.' });
    return;
  }

  try {
    if (fs.existsSync(ADMIN_SECRET_FILE)) {
      fs.unlinkSync(ADMIN_SECRET_FILE);
    }
    if (hasExternalKv()) {
      queueKvWrite(kvDeleteKey(KV_KEY_ADMIN_SECRET));
    }
  } catch {
    // ignore unlink race
  }

  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  const envUser = getEnvUsername() || 'admin';
  const nextVer = (store.adminProfile.credentialVersion || 1) + 1;
  store.adminProfile = {
    ...store.adminProfile,
    username: envUser,
    credentialVersion: nextVer,
    updatedAt: nowIso,
    updatedBy: actor.id,
  };
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: envUser,
    actorRole: 'Super Admin',
    action: 'ADMIN_CREDENTIALS_RESET',
    targetType: 'auth',
    targetId: envUser,
    details: `Reverted administrator sign-in back to host environment credentials (${envUser}).`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const session = issueAdminBearerToken(envUser, store.adminProfile.sessionTtlHours, nextVer);
  setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
  await flushPendingKvWrites();
  const payload = await buildAccountProfilePayload(req, store, actor);
  res.json({
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    username: envUser,
    ...payload,
  });
});

app.post('/api/profile/sessions/revoke', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor || !actor.permissions.canAccessNewsroom) {
    res.status(401).json({ error: 'Authorized session required.' });
    return;
  }

  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  const minAdminVer = store.adminProfile?.credentialVersion ?? 1;
  const adminSess = verifyAdminBearerToken(req, minAdminVer);
  const staffSess = adminSess ? null : verifyStaffBearerToken(req);

  if (staffSess) {
    const idx = store.staffAccounts.findIndex((a) => a.id === staffSess.sub && a.status === 'active');
    if (idx < 0) {
      res.status(404).json({ error: 'Active staff account not found.' });
      return;
    }
    const nextVer = (store.staffAccounts[idx].credentialVersion ?? 1) + 1;
    store.staffAccounts[idx] = {
      ...store.staffAccounts[idx],
      credentialVersion: nextVer,
      updatedAt: nowIso,
    };
    store.auditLogs.unshift({
      id: `log-${Date.now()}`,
      actorId: actor.id,
      actorRole: actor.role,
      action: 'SESSIONS_REVOKED',
      targetType: 'auth',
      targetId: actor.id,
      details: `${actor.displayName} invalidated all other active staff sessions.`,
      createdAt: nowIso,
    });
    store.auditLogs = store.auditLogs.slice(0, 150);
    writeCmsStore(store);

    const session = issueStaffBearerToken(
      {
        id: store.staffAccounts[idx].id,
        email: store.staffAccounts[idx].email,
        name: store.staffAccounts[idx].name,
        role: store.staffAccounts[idx].role,
        credentialVersion: nextVer,
      },
      store.adminProfile.sessionTtlHours
    );
    setCmsSessionCookie(res, req, session.token, store.adminProfile.sessionTtlHours);
    await flushPendingKvWrites();
    const payload = await buildAccountProfilePayload(req, store, actor);
    res.json({ ok: true, mode: 'staff', token: session.token, expiresAt: session.expiresAt, ...payload });
    return;
  }

  if (actor.role !== 'Super Admin') {
    res.status(403).json({ error: 'Super Admin session required.' });
    return;
  }

  const nextVer = (store.adminProfile.credentialVersion || 1) + 1;
  store.adminProfile = {
    ...store.adminProfile,
    credentialVersion: nextVer,
    updatedAt: nowIso,
    updatedBy: actor.id,
  };
  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: actor.id,
    actorRole: 'Super Admin',
    action: 'SESSIONS_REVOKED',
    targetType: 'auth',
    targetId: actor.id,
    details: 'Super Admin rotated session epoch and signed out all other devices.',
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);

  const subject = adminSess?.sub || getActiveAdminUsername();
  const refreshed = adminSess
    ? issueAdminBearerToken(subject, store.adminProfile.sessionTtlHours, nextVer)
    : null;
  if (refreshed) {
    setCmsSessionCookie(res, req, refreshed.token, store.adminProfile.sessionTtlHours);
  }
  await flushPendingKvWrites();
  const payload = await buildAccountProfilePayload(req, store, actor);
  res.json({
    ok: true,
    mode: 'admin',
    ...(refreshed ? { token: refreshed.token, expiresAt: refreshed.expiresAt, username: subject } : {}),
    ...payload,
  });
});

// --- Live Verified Journalism Feeds & Weather ---
app.get('/api/news/live', async (req, res) => {
  const force = req.query.refresh === '1';
  const items = await fetchLiveVerifiedNews(force);
  const store = readCmsStore();
  res.json({
    items,
    feeds: store.rssFeeds,
    fetchedAt: new Date().toISOString(),
  });
});

app.get('/api/news/global', async (req, res) => {
  const countryCode = typeof req.query.country === 'string' ? req.query.country : 'ALL';
  const regionFilter = typeof req.query.region === 'string' ? req.query.region : 'All';
  const sourceType = typeof req.query.sourceType === 'string' ? req.query.sourceType : 'all';
  const lens = typeof req.query.lens === 'string' ? req.query.lens : 'all';
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const forceRefresh = req.query.refresh === '1';

  const result = await fetchGlobalMultiSourceNews({
    countryCode,
    regionFilter,
    sourceType,
    lens,
    q,
    forceRefresh,
  });

  res.json({
    items: result.items,
    country: result.country,
    totalCountriesCovered: GLOBAL_COUNTRIES.length,
    queriedSourcesCount: result.queriedSourcesCount,
    verificationPolicy:
      '100% live syndicated reports from attributed TV broadcasters, newspapers, digital media, independent desks, and X press links. Direct source URLs preserved; zero fabricated stories.',
    fetchedAt: new Date().toISOString(),
  });
});

app.get('/api/weather/live', async (_req, res) => {
  if (cachedWeather && Date.now() - cachedWeather.fetchedAt < 10 * 60_000) {
    res.json({ bureaus: cachedWeather.data, fetchedAt: new Date(cachedWeather.fetchedAt).toISOString() });
    return;
  }
  const result: Record<string, { tempC: string; tempF: string }> = {};
  await Promise.allSettled(
    BUREAUS_COORDS.map(async (b) => {
      try {
        const resp = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${b.lat}&longitude=${b.lng}&current_weather=true`
        );
        if (!resp.ok) return;
        const json = (await resp.json()) as { current_weather?: { temperature?: number } };
        const c = json.current_weather?.temperature;
        if (typeof c === 'number') {
          const f = (c * 9) / 5 + 32;
          result[b.id] = { tempC: `${c.toFixed(1)} °C`, tempF: `${f.toFixed(1)} °F` };
        }
      } catch {
        // leave bureau temperature omitted cleanly if offline
      }
    })
  );
  cachedWeather = { fetchedAt: Date.now(), data: result };
  res.json({ bureaus: result, fetchedAt: new Date().toISOString() });
});

// Live Coin, Gold & Share Bazar Global Indices Telemetry (Real CoinGecko + Yahoo Finance Feeds)
interface LiveMarketSnapshot {
  fetchedAt: string;
  coins: Array<{
    id: string;
    symbol: string;
    name: string;
    priceUsd: number;
    change24hPct: number | null;
  }>;
  commoditiesAndIndices: Array<{
    symbol: string;
    label: string;
    shortTicker: string;
    assetCategory:
      | 'Stock'
      | 'Forex'
      | 'Cryptocurrency'
      | 'Gold'
      | 'Silver'
      | 'Crude Oil'
      | 'Natural Gas'
      | 'Copper'
      | 'Agricultural Commodities'
      | 'Bonds'
      | 'ETFs'
      | 'Futures'
      | 'Options'
      | 'Real Estate'
      | 'Carbon Credits';
    category: 'Gold' | 'Share Bazar' | 'FX';
    price: number;
    currency: string;
    changePct: number | null;
    unitLabel: string;
  }>;
  goldBdtEstimate: {
    spot24kPerBhoriBdt: number;
    spot22kPerBhoriBdt: number;
    usdToBdtRate: number;
    goldUsdPerOz: number;
  } | null;
}

let cachedMarketSnapshot: { fetchedAtMs: number; payload: LiveMarketSnapshot } | null = null;
const MARKETS_CACHE_TTL_MS = 2 * 60_000;

async function fetchYahooChartQuote(
  symbol: string
): Promise<{ price: number; prevClose: number | null; currency: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=2d&interval=1d`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'iconpostbdNewsroomBot/1.0 (+https://iconpostbd.news)' },
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            currency?: string;
          };
        }>;
      };
    };
    const meta = json.chart?.result?.[0]?.meta;
    if (typeof meta?.regularMarketPrice !== 'number') return null;
    const prev =
      typeof meta.chartPreviousClose === 'number'
        ? meta.chartPreviousClose
        : typeof meta.previousClose === 'number'
          ? meta.previousClose
          : null;
    return {
      price: meta.regularMarketPrice,
      prevClose: prev,
      currency: meta.currency || 'USD',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/markets/live', async (req, res) => {
  const force = req.query.refresh === '1';
  if (!force && cachedMarketSnapshot && Date.now() - cachedMarketSnapshot.fetchedAtMs < MARKETS_CACHE_TTL_MS) {
    res.json(cachedMarketSnapshot.payload);
    return;
  }

  const coins: LiveMarketSnapshot['coins'] = [];
  const commoditiesAndIndices: LiveMarketSnapshot['commoditiesAndIndices'] = [];

  const coinDefinitions = [
    { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
    { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
    { id: 'solana', symbol: 'SOL', name: 'Solana' },
    { id: 'binancecoin', symbol: 'BNB', name: 'BNB' },
    { id: 'ripple', symbol: 'XRP', name: 'XRP' },
  ];

  const yahooTargets: Array<{
    symbol: string;
    label: string;
    shortTicker: string;
    assetCategory: LiveMarketSnapshot['commoditiesAndIndices'][number]['assetCategory'];
    category: 'Gold' | 'Share Bazar' | 'FX';
    unitLabel: string;
  }> = [
    { symbol: '^GSPC', label: 'S&P 500', shortTicker: 'SPX', assetCategory: 'Stock', category: 'Share Bazar', unitLabel: 'Index' },
    { symbol: '^IXIC', label: 'Nasdaq Composite', shortTicker: 'IXIC', assetCategory: 'Stock', category: 'Share Bazar', unitLabel: 'Index' },
    { symbol: '^FTSE', label: 'FTSE 100', shortTicker: 'FTSE', assetCategory: 'Stock', category: 'Share Bazar', unitLabel: 'Index' },
    { symbol: '^BSESN', label: 'BSE Sensex', shortTicker: 'SENSEX', assetCategory: 'Stock', category: 'Share Bazar', unitLabel: 'Index' },
    { symbol: 'BDT=X', label: 'USD / BDT', shortTicker: 'USD/BDT', assetCategory: 'Forex', category: 'FX', unitLabel: 'BDT' },
    { symbol: 'EURUSD=X', label: 'EUR / USD', shortTicker: 'EUR/USD', assetCategory: 'Forex', category: 'FX', unitLabel: 'USD' },
    { symbol: 'GC=F', label: 'Gold Spot', shortTicker: 'XAU', assetCategory: 'Gold', category: 'Gold', unitLabel: 'USD / oz' },
    { symbol: 'SI=F', label: 'Silver Spot', shortTicker: 'XAG', assetCategory: 'Silver', category: 'Gold', unitLabel: 'USD / oz' },
    { symbol: 'CL=F', label: 'WTI Crude', shortTicker: 'WTI', assetCategory: 'Crude Oil', category: 'Share Bazar', unitLabel: 'USD / bbl' },
    { symbol: 'BZ=F', label: 'Brent Crude', shortTicker: 'BRENT', assetCategory: 'Crude Oil', category: 'Share Bazar', unitLabel: 'USD / bbl' },
    { symbol: 'NG=F', label: 'Henry Hub Gas', shortTicker: 'NATGAS', assetCategory: 'Natural Gas', category: 'Share Bazar', unitLabel: 'USD / MMBtu' },
    { symbol: 'HG=F', label: 'Copper Spot', shortTicker: 'HG', assetCategory: 'Copper', category: 'Share Bazar', unitLabel: 'USD / lb' },
    { symbol: 'ZW=F', label: 'Wheat Futures', shortTicker: 'ZW', assetCategory: 'Agricultural Commodities', category: 'Share Bazar', unitLabel: 'USc / bu' },
    { symbol: 'ZC=F', label: 'Corn Futures', shortTicker: 'ZC', assetCategory: 'Agricultural Commodities', category: 'Share Bazar', unitLabel: 'USc / bu' },
    { symbol: '^TNX', label: 'US 10Y Treasury', shortTicker: 'US10Y', assetCategory: 'Bonds', category: 'Share Bazar', unitLabel: 'Yield %' },
    { symbol: 'TLT', label: '20Y+ Treasury Bond', shortTicker: 'TLT', assetCategory: 'Bonds', category: 'Share Bazar', unitLabel: 'USD' },
    { symbol: 'SPY', label: 'S&P 500 ETF', shortTicker: 'SPY', assetCategory: 'ETFs', category: 'Share Bazar', unitLabel: 'USD' },
    { symbol: 'QQQ', label: 'Nasdaq 100 ETF', shortTicker: 'QQQ', assetCategory: 'ETFs', category: 'Share Bazar', unitLabel: 'USD' },
    { symbol: 'ES=F', label: 'S&P 500 E-Mini', shortTicker: 'ES', assetCategory: 'Futures', category: 'Share Bazar', unitLabel: 'Pts' },
    { symbol: 'NQ=F', label: 'Nasdaq 100 Futures', shortTicker: 'NQ', assetCategory: 'Futures', category: 'Share Bazar', unitLabel: 'Pts' },
    { symbol: '^VIX', label: 'CBOE Volatility (VIX)', shortTicker: 'VIX', assetCategory: 'Options', category: 'Share Bazar', unitLabel: 'IV Pts' },
    { symbol: 'VNQ', label: 'Vanguard REIT', shortTicker: 'VNQ', assetCategory: 'Real Estate', category: 'Share Bazar', unitLabel: 'USD' },
    { symbol: 'XLRE', label: 'US Real Estate Sector', shortTicker: 'XLRE', assetCategory: 'Real Estate', category: 'Share Bazar', unitLabel: 'USD' },
    { symbol: 'KRBN', label: 'Global Carbon Credit', shortTicker: 'KRBN', assetCategory: 'Carbon Credits', category: 'Share Bazar', unitLabel: 'USD' },
    { symbol: 'CO2.L', label: 'EU Carbon Allowance', shortTicker: 'EUA', assetCategory: 'Carbon Credits', category: 'Share Bazar', unitLabel: 'EUR' },
  ];

  const [coinGeckoSettled, ...yahooSettled] = await Promise.allSettled([
    (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin,ripple&vs_currencies=usd&include_24hr_change=true',
          { signal: controller.signal, headers: { Accept: 'application/json' } }
        );
        if (!resp.ok) return null;
        return (await resp.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
      } finally {
        clearTimeout(timer);
      }
    })(),
    ...yahooTargets.map((t) => fetchYahooChartQuote(t.symbol)),
  ]);

  if (coinGeckoSettled.status === 'fulfilled' && coinGeckoSettled.value) {
    const cg = coinGeckoSettled.value;
    for (const def of coinDefinitions) {
      const entry = cg[def.id];
      if (typeof entry?.usd === 'number') {
        coins.push({
          id: def.id,
          symbol: def.symbol,
          name: def.name,
          priceUsd: entry.usd,
          change24hPct: typeof entry.usd_24h_change === 'number' ? entry.usd_24h_change : null,
        });
      }
    }
  }

  let goldUsdPerOz: number | null = null;
  let usdToBdtRate: number | null = null;

  yahooTargets.forEach((target, idx) => {
    const settled = yahooSettled[idx];
    if (settled && settled.status === 'fulfilled' && settled.value) {
      const q = settled.value;
      const changePct =
        q.prevClose && q.prevClose > 0 ? ((q.price - q.prevClose) / q.prevClose) * 100 : null;
      commoditiesAndIndices.push({
        symbol: target.symbol,
        label: target.label,
        shortTicker: target.shortTicker,
        assetCategory: target.assetCategory,
        category: target.category,
        price: q.price,
        currency: q.currency,
        changePct,
        unitLabel: target.unitLabel,
      });
      if (target.symbol === 'GC=F') goldUsdPerOz = q.price;
      if (target.symbol === 'BDT=X') usdToBdtRate = q.price;
    }
  });

  // Fallback CoinGecko BTC & ETH -> Yahoo BTC-USD/ETH-USD if CoinGecko rate-limited
  if (coins.length === 0) {
    const [btcY, ethY] = await Promise.all([
      fetchYahooChartQuote('BTC-USD'),
      fetchYahooChartQuote('ETH-USD'),
    ]);
    if (btcY) {
      coins.push({
        id: 'bitcoin',
        symbol: 'BTC',
        name: 'Bitcoin',
        priceUsd: btcY.price,
        change24hPct:
          btcY.prevClose && btcY.prevClose > 0 ? ((btcY.price - btcY.prevClose) / btcY.prevClose) * 100 : null,
      });
    }
    if (ethY) {
      coins.push({
        id: 'ethereum',
        symbol: 'ETH',
        name: 'Ethereum',
        priceUsd: ethY.price,
        change24hPct:
          ethY.prevClose && ethY.prevClose > 0 ? ((ethY.price - ethY.prevClose) / ethY.prevClose) * 100 : null,
      });
    }
  }

  // Exact metric conversion: 1 Troy Oz = 31.1034768g; 1 Bangladesh Vori/Bhori = 11.6638g; 22K = 22/24 purity
  const goldBdtEstimate =
    goldUsdPerOz && usdToBdtRate
      ? {
          goldUsdPerOz,
          usdToBdtRate,
          spot24kPerBhoriBdt: Math.round((goldUsdPerOz / 31.1034768) * 11.6638 * usdToBdtRate),
          spot22kPerBhoriBdt: Math.round((goldUsdPerOz / 31.1034768) * 11.6638 * (22 / 24) * usdToBdtRate),
        }
      : null;

  const payload: LiveMarketSnapshot = {
    fetchedAt: new Date().toISOString(),
    coins,
    commoditiesAndIndices,
    goldBdtEstimate,
  };

  if (coins.length > 0 || commoditiesAndIndices.length > 0) {
    cachedMarketSnapshot = { fetchedAtMs: Date.now(), payload };
  }
  res.json(payload);
});

// --- Comment Spam Protection, Rate Limiting & Audience Location Helpers ---
const commentRateMap = new Map<string, number[]>();
const recentCommentBodyMap = new Map<string, number>();

const TZ_LOCATION_MAP: Record<string, { code: string; name: string; region: string; city: string }> = {
  'Asia/Dhaka': { code: 'BD', name: 'Bangladesh', region: 'Asia & Pacific', city: 'Dhaka' },
  'Asia/Kolkata': { code: 'IN', name: 'India', region: 'Asia & Pacific', city: 'Kolkata' },
  'Asia/Calcutta': { code: 'IN', name: 'India', region: 'Asia & Pacific', city: 'Kolkata' },
  'Asia/Karachi': { code: 'PK', name: 'Pakistan', region: 'Asia & Pacific', city: 'Karachi' },
  'Asia/Dubai': { code: 'AE', name: 'United Arab Emirates', region: 'Middle East', city: 'Dubai' },
  'Asia/Riyadh': { code: 'SA', name: 'Saudi Arabia', region: 'Middle East', city: 'Riyadh' },
  'Asia/Qatar': { code: 'QA', name: 'Qatar', region: 'Middle East', city: 'Doha' },
  'Asia/Singapore': { code: 'SG', name: 'Singapore', region: 'Asia & Pacific', city: 'Singapore' },
  'Asia/Tokyo': { code: 'JP', name: 'Japan', region: 'Asia & Pacific', city: 'Tokyo' },
  'Europe/London': { code: 'GB', name: 'United Kingdom', region: 'Europe', city: 'London' },
  'Europe/Berlin': { code: 'DE', name: 'Germany', region: 'Europe', city: 'Berlin' },
  'Europe/Paris': { code: 'FR', name: 'France', region: 'Europe', city: 'Paris' },
  'America/New_York': { code: 'US', name: 'United States', region: 'Americas', city: 'New York' },
  'America/Los_Angeles': { code: 'US', name: 'United States', region: 'Americas', city: 'Los Angeles' },
  'America/Chicago': { code: 'US', name: 'United States', region: 'Americas', city: 'Chicago' },
  'America/Toronto': { code: 'CA', name: 'Canada', region: 'Americas', city: 'Toronto' },
  'Australia/Sydney': { code: 'AU', name: 'Australia', region: 'Asia & Pacific', city: 'Sydney' },
};

function resolveClientLocation(req: Request, body: Record<string, unknown>) {
  const headerCountry = String(
    req.headers['cf-ipcountry'] ||
      req.headers['x-appengine-country'] ||
      req.headers['x-vercel-ip-country'] ||
      req.headers['x-country-code'] ||
      ''
  )
    .trim()
    .toUpperCase();
  const headerRegion = sanitizePlainText(
    req.headers['x-appengine-region'] || req.headers['x-vercel-ip-country-region'] || '',
    60
  );
  const headerCity = sanitizePlainText(
    req.headers['x-appengine-city'] || req.headers['x-vercel-ip-city'] || '',
    60
  );
  const rawTimezone = sanitizePlainText(body.timezone || '', 64);
  const rawLang = sanitizePlainText(
    body.language || String(req.headers['accept-language'] || '').split(',')[0].split('-')[0] || 'en',
    12
  ).toLowerCase();

  let countryCode = /^[A-Z]{2}$/.test(headerCountry) && headerCountry !== 'XX' && headerCountry !== 'ZZ' ? headerCountry : '';
  let countryName = '';
  let regionName = headerRegion;
  let cityName = headerCity;

  if (countryCode) {
    const found = findGlobalCountryByCode(countryCode);
    if (found) {
      countryName = found.name;
      if (!regionName) regionName = found.region;
      if (!cityName) cityName = found.capital;
    }
  }

  if (!countryCode && rawTimezone && TZ_LOCATION_MAP[rawTimezone]) {
    const mapped = TZ_LOCATION_MAP[rawTimezone];
    countryCode = mapped.code;
    countryName = mapped.name;
    if (!regionName) regionName = mapped.region;
    if (!cityName) cityName = mapped.city;
  }

  if (!countryName && rawTimezone && rawTimezone.includes('/')) {
    const parts = rawTimezone.split('/');
    if (!regionName) regionName = parts[0].replace(/_/g, ' ');
    if (!cityName && parts[1]) cityName = parts[1].replace(/_/g, ' ');
    const cityLower = cityName.toLowerCase();
    const matched = GLOBAL_COUNTRIES.find(
      (c) =>
        c.capital.toLowerCase() === cityLower ||
        c.name.toLowerCase() === cityLower ||
        (c.aliases || []).some((al) => al.toLowerCase() === cityLower)
    );
    if (matched) {
      countryCode = matched.code;
      countryName = matched.name;
      regionName = matched.region;
    }
  }

  if (!countryCode) {
    countryCode = 'GLOBAL';
    countryName = 'International Edition';
  }
  if (!regionName) regionName = 'Global';
  if (!cityName) cityName = 'Unresolved';

  return {
    countryCode,
    countryName,
    regionName,
    cityName,
    language: /^[a-z]{2,3}$/.test(rawLang) ? rawLang : 'en',
    timezone: rawTimezone || 'UTC',
  };
}

function recordLocationMetrics(
  store: ServerCmsStore,
  loc: ReturnType<typeof resolveClientLocation>
) {
  if (!store.analytics.locations) {
    store.analytics.locations = {
      countries: {},
      regions: {},
      cities: {},
      languages: {},
      timezones: {},
    };
  }
  const L = store.analytics.locations;
  const prevC = L.countries[loc.countryCode] || { name: loc.countryName, code: loc.countryCode, hits: 0 };
  L.countries[loc.countryCode] = { ...prevC, hits: prevC.hits + 1 };
  L.regions[loc.regionName] = (L.regions[loc.regionName] || 0) + 1;
  L.cities[loc.cityName] = (L.cities[loc.cityName] || 0) + 1;
  L.languages[loc.language] = (L.languages[loc.language] || 0) + 1;
  if (loc.timezone) {
    L.timezones[loc.timezone] = (L.timezones[loc.timezone] || 0) + 1;
  }
}

function computeCommentSpamScore(text: string): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const urlMatches = text.match(/(https?:\/\/|www\.)\S+/gi) || [];
  if (urlMatches.length >= 1) {
    score += urlMatches.length >= 3 ? 75 : 30 * urlMatches.length;
    reasons.push(`${urlMatches.length} external link${urlMatches.length > 1 ? 's' : ''}`);
  }
  const spamPatterns = [
    /crypto\s*giveaway/i,
    /whatsapp\s*(me|number|\+)/i,
    /telegram\s*@/i,
    /earn\s*\$\d+/i,
    /(free\s+bitcoin|casino|slot\s+bonus|betting\s+tips)/i,
    /(seo\s+backlink|dm\s+for\s+profit|click\s+here\s+now)/i,
  ];
  for (const re of spamPatterns) {
    if (re.test(text)) {
      score += 45;
      reasons.push('Suspicious promotional solicitation');
      break;
    }
  }
  if (/(.)\1{7,}/.test(text)) {
    score += 25;
    reasons.push('Repetitive spam characters');
  }
  const letters = text.replace(/[^a-zA-Z]/g, '');
  if (letters.length > 20) {
    const upperCount = letters.replace(/[^A-Z]/g, '').length;
    if (upperCount / letters.length > 0.72) {
      score += 25;
      reasons.push('Excessive uppercase formatting');
    }
  }
  return { score: Math.min(100, score), reasons };
}

function promoteDueScheduledItems(store: ServerCmsStore): number {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let promoted = 0;

  store.articles = store.articles.map((art) => {
    if (art.status === 'scheduled' && art.scheduledAt) {
      const ts = Date.parse(String(art.scheduledAt));
      if (!Number.isNaN(ts) && ts <= nowMs) {
        promoted += 1;
        return { ...art, status: 'published', publishedAt: art.publishedAt || nowIso, updatedAt: nowIso };
      }
    }
    return art;
  });

  store.pages = store.pages.map((pg) => {
    if (pg.status === 'scheduled' && pg.scheduledAt) {
      const ts = Date.parse(String(pg.scheduledAt));
      if (!Number.isNaN(ts) && ts <= nowMs) {
        promoted += 1;
        return { ...pg, status: 'published', publishedAt: pg.publishedAt || nowIso, updatedAt: nowIso };
      }
    }
    return pg;
  });

  store.campaigns = store.campaigns.map((camp) => {
    if (camp.status === 'scheduled' && camp.startAt) {
      const sTs = Date.parse(String(camp.startAt));
      if (!Number.isNaN(sTs) && sTs <= nowMs) {
        promoted += 1;
        return { ...camp, status: 'active', updatedAt: nowIso };
      }
    }
    if (camp.status === 'active' && camp.endAt) {
      const eTs = Date.parse(String(camp.endAt));
      if (!Number.isNaN(eTs) && eTs <= nowMs) {
        return { ...camp, status: 'ended', updatedAt: nowIso };
      }
    }
    return camp;
  });

  store.socialPosts = store.socialPosts.map((post) => {
    if (post.status === 'scheduled' && post.scheduledAt) {
      const ts = Date.parse(String(post.scheduledAt));
      if (!Number.isNaN(ts) && ts <= nowMs) {
        promoted += 1;
        return { ...post, status: 'published', publishedAt: nowIso };
      }
    }
    return post;
  });

  return promoted;
}

function executeAutomationRule(
  store: ServerCmsStore,
  rule: Record<string, unknown>,
  triggeredBy: string
): { recipientsCount: number; summary: string } {
  const nowIso = new Date().toISOString();
  const ruleType = String(rule.type || 'newsletter_digest');
  const targetSegment = String(rule.targetSegment || 'All Active');

  let recipientsCount = 0;
  let summary = '';

  if (ruleType === 'scheduled_content') {
    const promoted = promoteDueScheduledItems(store);
    recipientsCount = promoted;
    summary = promoted > 0
      ? `Promoted ${promoted} due scheduled content/campaign/social item(s).`
      : 'Checked scheduled queue — 0 items due at this run.';
  } else {
    const matching = store.subscribers.filter((s) => {
      const st = String(s.status || 'active');
      if (st !== 'active') return false;
      if (targetSegment === 'All Active' || targetSegment === 'All') return true;
      if (targetSegment === 'VIP Exclusive') return Boolean(s.exclusiveAccess) || (Array.isArray(s.segments) && s.segments.includes('VIP Exclusive'));
      return Array.isArray(s.segments) && s.segments.includes(targetSegment);
    });
    recipientsCount = matching.length;
    const matchedIds = new Set(matching.map((m) => String(m.id)));
    store.subscribers = store.subscribers.map((s) =>
      matchedIds.has(String(s.id)) ? { ...s, lastSentAt: nowIso } : s
    );

    const dispatchType =
      ruleType === 'promo_offer'
        ? 'offer'
        : ruleType === 'breaking_alert'
          ? 'notification'
          : targetSegment === 'VIP Exclusive'
            ? 'exclusive'
            : 'newsletter';

    store.subscriberDispatches.unshift({
      id: `disp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      subject: sanitizePlainText(rule.subjectTemplate || rule.name, 180) || 'Automated Dispatch',
      message: sanitizePlainText(rule.bodyTemplate || '', 1200) || '',
      dispatchType,
      targetSegment,
      offerCode: rule.offerCode ? sanitizePlainText(rule.offerCode, 40) : undefined,
      recipientCount: recipientsCount,
      status: 'sent',
      sentBy: triggeredBy,
      sentAt: nowIso,
    });
    store.subscriberDispatches = store.subscriberDispatches.slice(0, 120);
    summary = `Dispatched "${String(rule.subjectTemplate || rule.name)}" to ${recipientsCount} active subscriber(s) [${targetSegment}].`;
  }

  const webhookUrl = (store.siteSettings as { webhookUrl?: string } | null)?.webhookUrl;
  if (rule.webhookEnabled && webhookUrl) {
    void dispatchEditorialWebhook(webhookUrl, `automation.${ruleType}`, {
      ruleId: rule.id,
      ruleName: rule.name,
      recipientsCount,
      summary,
      triggeredBy,
    });
  }

  store.automationLogs.unshift({
    id: `alog-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ruleId: String(rule.id || 'unknown'),
    ruleName: String(rule.name || 'Automation'),
    ruleType,
    status: 'success',
    recipientsCount,
    summary,
    triggeredBy,
    createdAt: nowIso,
  });
  store.automationLogs = store.automationLogs.slice(0, 150);

  return { recipientsCount, summary };
}

// --- Public Reader Comments & Newsletter Endpoints ---
app.get('/api/comments', async (req, res) => {
  const articleId = String(req.query.articleId || '').trim();
  const store = readCmsStore();
  const actor = await verifyAnyAuthorizedStaff(req).catch(() => null);
  const canModerate = Boolean(actor?.permissions.canModerateComments);

  const list = store.comments.filter((c) => {
    if (articleId && c.articleId !== articleId) return false;
    return canModerate ? true : c.status === 'approved';
  });
  res.json({ comments: list });
});

app.post('/api/comments', async (req, res) => {
  const fbUser = await verifyFirebaseBearerToken(req);
  const staffActor = fbUser ? null : await verifyAnyAuthorizedStaff(req);
  if (!fbUser && !staffActor) {
    res.status(401).json({ error: 'Sign in to post reader commentary.' });
    return;
  }

  const { articleId, articleTitle, content, authorName, website } = req.body ?? {};
  // Honeypot anti-spam trap
  if (typeof website === 'string' && website.trim().length > 0) {
    res.status(400).json({ error: 'Comment submission rejected.' });
    return;
  }

  const cleanArticleId = String(articleId || '').trim().slice(0, 128);
  const cleanContent = sanitizePlainText(content, 1500);
  if (!cleanArticleId || cleanContent.length < 2 || cleanContent.length > 1500) {
    res.status(400).json({ error: 'Valid article ID and comment (2-1500 characters) are required.' });
    return;
  }

  const actorKey = `${req.ip || 'ip'}:${staffActor?.id || fbUser?.uid || 'reader'}`;
  const nowMs = Date.now();
  const recentTimestamps = (commentRateMap.get(actorKey) || []).filter((ts) => nowMs - ts < 120_000);
  if (recentTimestamps.length >= 5) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait before posting another comment.' });
    return;
  }
  const dupKey = `${actorKey}:${cleanContent.toLowerCase()}`;
  const prevDup = recentCommentBodyMap.get(dupKey);
  if (prevDup && nowMs - prevDup < 600_000) {
    res.status(400).json({ error: 'Duplicate comment detected.' });
    return;
  }

  const spamCheck = computeCommentSpamScore(cleanContent);
  if (spamCheck.score >= 75) {
    res.status(400).json({
      error: `Comment blocked by spam filter (${spamCheck.reasons.join(', ') || 'suspicious links'}).`,
    });
    return;
  }

  const store = readCmsStore();
  if ((store.siteSettings as { enableComments?: boolean } | null)?.enableComments === false) {
    res.status(403).json({ error: 'Reader commentary is currently disabled by site administrators.' });
    return;
  }
  const targetArticle = store.articles.find(
    (a) => String(a.id || '') === cleanArticleId || String(a.slug || '') === cleanArticleId
  );
  if (targetArticle && targetArticle.allowComments === false) {
    res.status(403).json({ error: 'Reader commentary is disabled for this story.' });
    return;
  }

  recentTimestamps.push(nowMs);
  commentRateMap.set(actorKey, recentTimestamps);
  recentCommentBodyMap.set(dupKey, nowMs);

  const initialStatus = spamCheck.score >= 35 ? 'flagged' : 'approved';
  const nowIso = new Date().toISOString();
  const newComment = {
    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    articleId: cleanArticleId,
    articleTitle: sanitizePlainText(articleTitle || cleanArticleId, 180) || cleanArticleId,
    authorId: staffActor?.id || fbUser?.uid || 'reader',
    authorName:
      sanitizePlainText(
        staffActor?.displayName || authorName || fbUser?.email?.split('@')[0] || 'Subscriber',
        80
      ) || 'Subscriber',
    content: cleanContent,
    status: initialStatus,
    spamScore: spamCheck.score,
    ...(spamCheck.reasons.length > 0 ? { spamReason: spamCheck.reasons.join('; ') } : {}),
    reportCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  store.comments.unshift(newComment);
  store.comments = store.comments.slice(0, 500);
  const cmtBucket = ensureDailyBucket(store);
  cmtBucket.comments += 1;
  if (!store.analytics.conversions) {
    store.analytics.conversions = { bookmarks: 0, subscribers: 0, adClicks: 0, shares: 0, comments: 0 };
  }
  store.analytics.conversions.comments += 1;
  store.analytics.recentEvents = [
    {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'comment_submit',
      label: `Comment on ${String(articleTitle || cleanArticleId).slice(0, 70)}`,
      device: /ipad|tablet/i.test(String(req.headers['user-agent'] || ''))
        ? ('tablet' as const)
        : /mobi|android|iphone/i.test(String(req.headers['user-agent'] || ''))
          ? ('mobile' as const)
          : ('desktop' as const),
      channel: 'Direct',
      createdAt: nowIso,
    },
    ...(store.analytics.recentEvents || []),
  ].slice(0, 40);
  writeCmsStore(store);
  await flushPendingKvWrites();
  res.json({ ok: true, comment: newComment, heldForModeration: initialStatus === 'flagged' });
});

app.post('/api/comments/report', async (req, res) => {
  const commentId = String(req.body?.commentId || '').trim().slice(0, 128);
  if (!commentId) {
    res.status(400).json({ error: 'Valid commentId is required.' });
    return;
  }
  const store = readCmsStore();
  const idx = store.comments.findIndex((c) => String(c.id || '') === commentId);
  if (idx < 0) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }
  const existing = store.comments[idx];
  const nextReports = Number(existing.reportCount || 0) + 1;
  const nextStatus =
    nextReports >= 2 && existing.status === 'approved' ? 'flagged' : existing.status;
  store.comments[idx] = {
    ...existing,
    reportCount: nextReports,
    status: nextStatus,
    ...(nextStatus === 'flagged' && !existing.spamReason
      ? { spamReason: `Reported by ${nextReports} readers` }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  writeCmsStore(store);
  await flushPendingKvWrites();
  res.json({ ok: true, reportCount: nextReports, status: nextStatus });
});

app.post('/api/subscribers', async (req, res) => {
  const { email, name, frequency, topics, preferredLanguage } = req.body ?? {};
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 180);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  const freq = frequency === 'weekly' || frequency === 'breaking' ? frequency : 'daily';
  const safeTopics = Array.isArray(topics)
    ? topics.slice(0, 6).map((t) => sanitizePlainText(t, 40)).filter(Boolean)
    : [];
  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  const existingIdx = store.subscribers.findIndex((s) => s.email === cleanEmail);
  const existing = existingIdx >= 0 ? store.subscribers[existingIdx] : null;
  const record = {
    ...(existing || {}),
    id: existing?.id || `sub-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
    email: cleanEmail,
    ...(name ? { name: sanitizePlainText(name, 80) } : {}),
    frequency: freq,
    status: 'active',
    segments: Array.isArray(existing?.segments) && existing.segments.length > 0 ? existing.segments : ['General'],
    exclusiveAccess: Boolean(existing?.exclusiveAccess),
    preferredLanguage:
      typeof preferredLanguage === 'string' && ['en', 'es', 'fr', 'de', 'ja', 'bn', 'hi', 'ar'].includes(preferredLanguage)
        ? preferredLanguage
        : existing?.preferredLanguage || 'en',
    topics: safeTopics,
    subscribedAt: existing?.subscribedAt || nowIso,
  };
  if (existingIdx >= 0) store.subscribers[existingIdx] = record;
  else {
    store.subscribers.unshift(record);
    const subBucket = ensureDailyBucket(store);
    subBucket.subscribers += 1;
    if (!store.analytics.conversions) {
      store.analytics.conversions = { bookmarks: 0, subscribers: 0, adClicks: 0, shares: 0, comments: 0 };
    }
    store.analytics.conversions.subscribers += 1;
    store.analytics.recentEvents = [
      {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'newsletter_signup',
        label: `New ${freq} subscriber`,
        device: /ipad|tablet/i.test(String(req.headers['user-agent'] || ''))
          ? ('tablet' as const)
          : /mobi|android|iphone/i.test(String(req.headers['user-agent'] || ''))
            ? ('mobile' as const)
            : ('desktop' as const),
        channel: 'Newsletter',
        createdAt: nowIso,
      },
      ...(store.analytics.recentEvents || []),
    ].slice(0, 40);

    // Run enabled welcome_email automation rules
    store.automationRules = store.automationRules.map((rule) => {
      if (rule.enabled && rule.type === 'welcome_email') {
        executeAutomationRule(store, rule, 'Signup Trigger');
        return {
          ...rule,
          lastRunAt: nowIso,
          runCount: Number(rule.runCount || 0) + 1,
        };
      }
      return rule;
    });
  }
  store.subscribers = store.subscribers.slice(0, 1000);
  writeCmsStore(store);
  await flushPendingKvWrites();
  res.json({ ok: true });
});

app.post('/api/analytics/event', async (req, res) => {
  const {
    type,
    articleId,
    category,
    campaignId,
    query: searchQ,
    delta,
    device: rawDevice,
    channel: rawChannel,
    label: rawLabel,
  } = req.body ?? {};
  const allowed = new Set([
    'page_view',
    'article_view',
    'article_like',
    'article_bookmark',
    'article_share',
    'campaign_click',
    'campaign_impression',
    'search_query',
  ]);
  if (typeof type !== 'string' || !allowed.has(type)) {
    res.status(400).json({ error: 'Invalid analytics event type.' });
    return;
  }

  const ua = String(req.headers['user-agent'] || '');
  const resolvedDevice: 'desktop' | 'mobile' | 'tablet' =
    rawDevice === 'mobile' || rawDevice === 'tablet' || rawDevice === 'desktop'
      ? rawDevice
      : /ipad|tablet/i.test(ua)
        ? 'tablet'
        : /mobi|android|iphone/i.test(ua)
          ? 'mobile'
          : 'desktop';

  const resolvedChannel =
    typeof rawChannel === 'string' && rawChannel.trim()
      ? rawChannel.trim().slice(0, 40)
      : 'Direct';

  const loc = resolveClientLocation(req, (req.body ?? {}) as Record<string, unknown>);

  const store = readCmsStore();
  const bucket = ensureDailyBucket(store);
  if (!store.analytics.devices) store.analytics.devices = { desktop: 0, mobile: 0, tablet: 0 };
  if (!store.analytics.channels) store.analytics.channels = {};
  if (!store.analytics.conversions) {
    store.analytics.conversions = { bookmarks: 0, subscribers: 0, adClicks: 0, shares: 0, comments: 0 };
  }
  if (!Array.isArray(store.analytics.recentEvents)) store.analytics.recentEvents = [];

  if (type === 'page_view' || type === 'article_view') {
    recordLocationMetrics(store, loc);
  }

  const pushLiveEvent = (eventLabel: string) => {
    store.analytics.recentEvents = [
      {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        label: eventLabel.slice(0, 100),
        device: resolvedDevice,
        channel: resolvedChannel,
        country: loc.countryName,
        countryCode: loc.countryCode,
        region: loc.regionName,
        city: loc.cityName,
        language: loc.language,
        createdAt: new Date().toISOString(),
      },
      ...store.analytics.recentEvents,
    ].slice(0, 40);
  };

  if (type === 'page_view') {
    store.analytics.devices[resolvedDevice] += 1;
    store.analytics.channels[resolvedChannel] = (store.analytics.channels[resolvedChannel] || 0) + 1;
    pushLiveEvent(typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel : 'Frontpage session');
  } else if (type === 'article_view' && typeof articleId === 'string' && articleId.trim()) {
    const cleanId = articleId.trim().slice(0, 140);
    bucket.views += 1;
    store.analytics.totalViews += 1;
    store.analytics.articleViews[cleanId] = (store.analytics.articleViews[cleanId] || 0) + 1;
    store.analytics.devices[resolvedDevice] += 1;
    store.analytics.channels[resolvedChannel] = (store.analytics.channels[resolvedChannel] || 0) + 1;
    if (typeof category === 'string' && category.trim()) {
      const cleanCat = category.trim().slice(0, 60);
      store.analytics.categoryViews[cleanCat] = (store.analytics.categoryViews[cleanCat] || 0) + 1;
    }
    const artIdx = store.articles.findIndex((a) => a.id === cleanId);
    if (artIdx >= 0) {
      store.articles[artIdx] = {
        ...store.articles[artIdx],
        views: Math.max(0, Number(store.articles[artIdx].views || 0)) + 1,
      };
    }
    pushLiveEvent(
      typeof rawLabel === 'string' && rawLabel.trim()
        ? `Read: ${rawLabel}`
        : `Opened dispatch (${typeof category === 'string' ? category : 'Desk'})`
    );
  } else if (type === 'article_like' && typeof articleId === 'string' && articleId.trim()) {
    const cleanId = articleId.trim().slice(0, 140);
    const inc = delta === -1 ? -1 : 1;
    bucket.likes = Math.max(0, bucket.likes + inc);
    store.analytics.totalLikes = Math.max(0, store.analytics.totalLikes + inc);
    const artIdx = store.articles.findIndex((a) => a.id === cleanId);
    if (artIdx >= 0) {
      store.articles[artIdx] = {
        ...store.articles[artIdx],
        likesCount: Math.max(0, Number(store.articles[artIdx].likesCount || 0) + inc),
      };
    }
    if (inc > 0) pushLiveEvent(typeof rawLabel === 'string' && rawLabel ? `Liked: ${rawLabel}` : 'Reader liked story');
  } else if (type === 'article_bookmark') {
    const inc = delta === -1 ? -1 : 1;
    store.analytics.conversions.bookmarks = Math.max(0, store.analytics.conversions.bookmarks + inc);
    if (inc > 0) pushLiveEvent(typeof rawLabel === 'string' && rawLabel ? `Saved: ${rawLabel}` : 'Story bookmarked');
  } else if (type === 'article_share') {
    store.analytics.conversions.shares += 1;
    store.analytics.channels[resolvedChannel] = (store.analytics.channels[resolvedChannel] || 0) + 1;
    pushLiveEvent(typeof rawLabel === 'string' && rawLabel ? `Shared via ${resolvedChannel}: ${rawLabel}` : `Shared via ${resolvedChannel}`);
  } else if (type === 'campaign_click' && typeof campaignId === 'string' && campaignId.trim()) {
    const cleanCid = campaignId.trim().slice(0, 120);
    bucket.adClicks += 1;
    store.analytics.totalAdClicks += 1;
    store.analytics.conversions.adClicks += 1;
    const cIdx = store.campaigns.findIndex((c) => c.id === cleanCid);
    if (cIdx >= 0) {
      store.campaigns[cIdx] = {
        ...store.campaigns[cIdx],
        clicks: Math.max(0, Number(store.campaigns[cIdx].clicks || 0)) + 1,
      };
    }
    pushLiveEvent(typeof rawLabel === 'string' && rawLabel ? `Promo click: ${rawLabel}` : `Campaign click (${cleanCid})`);
  } else if (type === 'campaign_impression' && typeof campaignId === 'string' && campaignId.trim()) {
    const cleanCid = campaignId.trim().slice(0, 120);
    bucket.adImpressions += 1;
    const cIdx = store.campaigns.findIndex((c) => c.id === cleanCid);
    if (cIdx >= 0) {
      store.campaigns[cIdx] = {
        ...store.campaigns[cIdx],
        impressions: Math.max(0, Number(store.campaigns[cIdx].impressions || 0)) + 1,
      };
    }
  } else if (type === 'search_query' && typeof searchQ === 'string') {
    const cleanTerm = searchQ.trim().toLowerCase().slice(0, 80);
    if (cleanTerm.length >= 2) {
      bucket.searches += 1;
      store.analytics.searchTerms[cleanTerm] = (store.analytics.searchTerms[cleanTerm] || 0) + 1;
      pushLiveEvent(`Search: "${cleanTerm}"`);
    }
  }

  writeCmsStore(store);
  await flushPendingKvWrites();
  res.json({ ok: true });
});

function buildSanitizedAdminResponse(store: ServerCmsStore, actor: AuthorizedActor) {
  const canViewSystemSecrets = Boolean(actor.permissions.canConfigureSettings || actor.isAdmin);
  const canSeeSubscribers = Boolean(
    actor.permissions.canManageSubscribers || actor.permissions.canConfigureSettings || actor.isAdmin
  );
  const canSeeAutomation = Boolean(
    actor.permissions.canManageAutomation || actor.permissions.canConfigureSettings || actor.isAdmin
  );
  const canSeeSocial = Boolean(
    actor.permissions.canManageSocial ||
      actor.permissions.canEditAll ||
      actor.permissions.canManageAds ||
      actor.permissions.canConfigureSettings ||
      actor.isAdmin
  );
  const canSeeAnalytics = Boolean(
    actor.permissions.canViewAnalytics || actor.permissions.canConfigureSettings || actor.isAdmin
  );

  const rawSettings = (store.siteSettings || {}) as Record<string, unknown>;
  const safeSiteSettings = canViewSystemSecrets
    ? store.siteSettings
    : (() => {
        const {
          webhookUrl: _w,
          automationSettings: _a,
          publicApiCorsOrigins: _c,
          ...nonSecretSettings
        } = rawSettings;
        return store.siteSettings ? nonSecretSettings : null;
      })();

  const scopedArticles =
    actor.permissions.canEditAll || actor.permissions.canPublish || actor.permissions.canProofread || actor.isAdmin
      ? store.articles
      : store.articles.filter((a) => a.visibility !== 'private' || String(a.authorId || '') === actor.id);

  return {
    articles: scopedArticles,
    pages: store.pages,
    homepageSections: store.homepageSections,
    navigationItems: store.navigationItems,
    mediaAssets: store.mediaAssets,
    campaigns: store.campaigns,
    rolePermissions: store.rolePermissions,
    staffAccounts: actor.permissions.canManageRoles ? store.staffAccounts.map(sanitizeStaffAccount) : [],
    comments: actor.permissions.canModerateComments ? store.comments : [],
    subscribers: canSeeSubscribers ? store.subscribers : [],
    subscriberDispatches: canSeeSubscribers ? store.subscriberDispatches : [],
    automationRules: canSeeAutomation ? store.automationRules : [],
    automationLogs: canSeeAutomation ? store.automationLogs : [],
    socialAccounts: canSeeSocial ? store.socialAccounts : [],
    socialPosts: canSeeSocial ? store.socialPosts : [],
    siteSettings: safeSiteSettings,
    categories: store.categories || [],
    topics: store.topics || [],
    tags: store.tags || [],
    rssFeeds: store.rssFeeds,
    revisions: store.revisions,
    auditLogs: actor.permissions.canViewAuditLogs ? store.auditLogs : [],
    analytics: canSeeAnalytics ? store.analytics : createEmptyAnalytics(),
  };
}

// --- Server CMS State & Authenticated Granular RBAC Mutations ---
app.get('/api/cms/state', (_req, res) => {
  const store = readCmsStore();
  const rawSettings = (store.siteSettings || {}) as Record<string, unknown>;
  const {
    webhookUrl: _omittedWebhook,
    automationSettings: _omittedAuto,
    publicApiCorsOrigins: _omittedCors,
    ...publicSiteSettings
  } = rawSettings;
  res.json({
    articles: store.articles.filter(
      (a) => a.status === 'published' && a.visibility !== 'private' && !Boolean(a.isHidden)
    ),
    pages: store.pages.filter((p) => p.status === 'published'),
    homepageSections: store.homepageSections,
    navigationItems: store.navigationItems,
    mediaAssets: store.mediaAssets,
    campaigns: store.campaigns.filter((c) => c.status === 'active'),
    rolePermissions: store.rolePermissions,
    siteSettings: publicSiteSettings,
    categories: store.categories || [],
    topics: store.topics || [],
    tags: store.tags || [],
    rssFeeds: store.rssFeeds,
  });
});

// Binary & JSON Base64 Media Upload Endpoint (Images, Videos, PDFs, Audio up to 25MB)
const rawUploadMiddleware = express.raw({ type: '*/*', limit: '26mb' });

app.post(
  '/api/cms/upload',
  (req: Request, res: Response, next: NextFunction) => {
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    // Skip express.raw if stream was already drained, express.json parsed req.body, or serverless runtime populated req.body
    if (
      req.readableEnded ||
      Buffer.isBuffer(req.body) ||
      req.body instanceof Uint8Array ||
      typeof req.body === 'string' ||
      (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) ||
      ct.includes('application/json')
    ) {
      next();
      return;
    }
    rawUploadMiddleware(req, res, next);
  },
  async (req: Request, res: Response) => {
    const actor = await verifyAnyAuthorizedStaff(req);
    if (!actor || !actor.permissions.canAccessNewsroom) {
      res.status(401).json({ error: 'Authorized staff or admin session required to upload files.' });
      return;
    }
    const canUploadFiles = Boolean(
      actor.isAdmin ||
        actor.permissions.canManageMedia ||
        actor.permissions.canWriteDraft ||
        actor.permissions.canEditAll ||
        actor.permissions.canPublish ||
        actor.permissions.canManagePages ||
        actor.permissions.canCustomizeSite ||
        actor.permissions.canManageAds ||
        actor.permissions.canManageSeo ||
        actor.permissions.canManageSocial
    );
    if (!canUploadFiles) {
      res.status(403).json({
        error: `Role "${actor.role}" does not have permission to upload media assets.`,
      });
      return;
    }

    let jsonBody: Record<string, unknown> | null = null;
    let bodyBuf: Buffer = Buffer.alloc(0);

    if (Buffer.isBuffer(req.body)) {
      bodyBuf = req.body;
    } else if (req.body instanceof Uint8Array) {
      bodyBuf = Buffer.from(req.body);
    } else if (typeof req.body === 'string' && req.body.length > 0) {
      if (req.body.trim().startsWith('{')) {
        try {
          jsonBody = JSON.parse(req.body) as Record<string, unknown>;
        } catch {
          bodyBuf = Buffer.from(req.body, 'binary');
        }
      } else {
        bodyBuf = Buffer.from(req.body, 'binary');
      }
    } else if (req.body && typeof req.body === 'object') {
      jsonBody = req.body as Record<string, unknown>;
    }

    if (jsonBody && typeof jsonBody.fileBase64 === 'string' && jsonBody.fileBase64.trim()) {
      const cleanedB64 = jsonBody.fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
      bodyBuf = Buffer.from(cleanedB64, 'base64');
    }

    if (bodyBuf.length === 0 || bodyBuf.length > 25 * 1024 * 1024) {
      res.status(400).json({ error: 'File must be between 1 byte and 25 MB.' });
      return;
    }

    const rawOriginalName = String(
      (jsonBody?.fileName as string | undefined) || req.headers['x-upload-filename'] || 'upload.bin'
    )
      .replace(/[^\w.\-\s]/g, '')
      .trim()
      .slice(0, 96);
    const filenameExt = path.extname(rawOriginalName).slice(1).toLowerCase();
    const headerMime = normalizeUploadMime(
      String(
        (jsonBody?.mimeType as string | undefined) ||
          req.headers['x-upload-mime'] ||
          req.headers['content-type'] ||
          ''
      )
    );
    const sniffedMime = detectMimeFromBuffer(bodyBuf);
    const extMime = EXT_TO_MIME[filenameExt] || '';

    let resolvedMime = headerMime;
    if (!resolvedMime || resolvedMime === 'application/octet-stream' || resolvedMime === 'application/json' || !UPLOAD_MIME_ALLOWLIST[resolvedMime]) {
      if (extMime && UPLOAD_MIME_ALLOWLIST[extMime]) {
        resolvedMime = extMime;
      } else if (sniffedMime && UPLOAD_MIME_ALLOWLIST[sniffedMime]) {
        resolvedMime = sniffedMime;
      }
    }

    let spec = UPLOAD_MIME_ALLOWLIST[resolvedMime];
    if (!spec && sniffedMime && UPLOAD_MIME_ALLOWLIST[sniffedMime]) {
      resolvedMime = sniffedMime;
      spec = UPLOAD_MIME_ALLOWLIST[resolvedMime];
    }

    if (!spec) {
      res.status(400).json({
        error:
          'Unsupported file type. Allowed formats: JPG, PNG, WebP, GIF, ICO, MP4, WebM, MOV, MP3, WAV, OGG, M4A, or PDF.',
      });
      return;
    }

    // If declared MIME didn't match bytes (e.g., PNG saved as .jpg), prefer safe sniffed raster/media MIME
    if (!matchesUploadMagicBytes(bodyBuf, resolvedMime)) {
      if (sniffedMime && UPLOAD_MIME_ALLOWLIST[sniffedMime] && matchesUploadMagicBytes(bodyBuf, sniffedMime)) {
        resolvedMime = sniffedMime;
        spec = UPLOAD_MIME_ALLOWLIST[resolvedMime];
      } else {
        res.status(400).json({ error: 'File signature does not match an allowed image, audio, video, or PDF format.' });
        return;
      }
    }

    const titleHeader = String((jsonBody?.title as string | undefined) || req.headers['x-upload-title'] || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 140);
    const altHeader = String((jsonBody?.altText as string | undefined) || req.headers['x-upload-alt'] || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 200);
    const ratioRaw = String((jsonBody?.aspectRatio as string | undefined) || req.headers['x-upload-ratio'] || '16:9');
    const aspectRatio = ['16:9', '4:3', '1:1', '3:4'].includes(ratioRaw) ? ratioRaw : '16:9';

    const storedFilename = `upl-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${spec.ext}`;
    const destPath = path.resolve(UPLOAD_DIR, storedFilename);
    if (!destPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    fs.writeFileSync(destPath, bodyBuf);

    // Optional Vercel Blob CDN upload when BLOB_READ_WRITE_TOKEN is configured
    let publicAssetUrl = `/uploads/${storedFilename}`;
    if (BLOB_TOKEN) {
      try {
        const blobResp = await fetch(`https://blob.vercel-storage.com/iconpostbd/${storedFilename}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${BLOB_TOKEN}`,
            'x-content-type': resolvedMime,
            'x-add-random-suffix': '1',
          },
          body: new Uint8Array(bodyBuf),
        });
        if (blobResp.ok) {
          const blobJson = (await blobResp.json()) as { url?: string };
          if (blobJson.url && /^https:\/\//i.test(blobJson.url)) {
            publicAssetUrl = blobJson.url;
          }
        }
      } catch {
        // Fallback cleanly to local/KV mediaBlobs route
      }
    }

    const store = readCmsStore();
    const nowIso = new Date().toISOString();
    // Persist compact media assets (<= 1.5 MB: logos, favicons, avatars, compressed photos) in store.mediaBlobs for serverless persistence
    if (bodyBuf.length <= 1.5 * 1024 * 1024 && publicAssetUrl.startsWith('/uploads/')) {
      const blobs = store.mediaBlobs && typeof store.mediaBlobs === 'object' ? { ...store.mediaBlobs } : {};
      blobs[storedFilename] = {
        mime: resolvedMime,
        b64: bodyBuf.toString('base64'),
        updatedAt: nowIso,
      };
      const entries = Object.entries(blobs).sort((a, b) =>
        String(b[1]?.updatedAt || '').localeCompare(String(a[1]?.updatedAt || ''))
      );
      store.mediaBlobs = Object.fromEntries(entries.slice(0, 30));
    }

    const fallbackTitle =
      rawOriginalName.replace(/\.[^.]+$/, '') || `${spec.mediaType.toUpperCase()} Upload`;
    const asset = {
      id: `media-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      url: publicAssetUrl,
      mediaType: spec.mediaType,
      fileName: rawOriginalName || storedFilename,
      mimeType: resolvedMime,
      fileSizeBytes: bodyBuf.length,
      title: titleHeader || fallbackTitle,
      altText: altHeader || titleHeader || fallbackTitle,
      aspectRatio,
      uploadedBy: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.mediaAssets.unshift(asset);
    store.auditLogs.unshift({
      id: `log-${Date.now()}`,
      actorId: actor.id,
      actorRole: actor.role,
      action: 'UPLOAD_MEDIA',
      targetType: 'media',
      targetId: asset.id,
      details: `${actor.displayName} uploaded ${spec.mediaType.toUpperCase()} (${Math.max(1, Math.round(bodyBuf.length / 1024))} KB): ${asset.title}`,
      createdAt: nowIso,
    });
    store.auditLogs = store.auditLogs.slice(0, 150);
    writeCmsStore(store);
    await flushPendingKvWrites();

    res.json({
      ok: true,
      asset,
      store: buildSanitizedAdminResponse(store, actor),
    });
  }
);

app.get('/api/cms/admin-state', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor || !actor.permissions.canAccessNewsroom) {
    res.status(401).json({ error: 'Authorized staff or admin session required.' });
    return;
  }
  const store = readCmsStore();
  res.json(buildSanitizedAdminResponse(store, actor));
});

app.post('/api/cms/mutate', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor || !actor.permissions.canAccessNewsroom) {
    res.status(401).json({ error: 'Authorized staff or admin session required.' });
    return;
  }

  const { action, payload } = req.body ?? {};
  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  const perms = actor.permissions;

  if (action === 'save_article' && payload && typeof payload === 'object') {
    const art = payload as Record<string, unknown>;
    const id = String(art.id || `art-${Date.now()}`);
    const idx = store.articles.findIndex((a) => a.id === id);
    const existing = idx >= 0 ? store.articles[idx] : null;
    const requestedStatus = String(art.status || existing?.status || 'draft');

    const canTouchArticle =
      perms.canWriteDraft || perms.canEditAll || perms.canProofread || perms.canManageSeo;
    if (!canTouchArticle) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to modify articles.` });
      return;
    }

    if (
      existing &&
      !perms.canEditAll &&
      !perms.canProofread &&
      !perms.canManageSeo &&
      String(existing.authorId || '') !== actor.id
    ) {
      res.status(403).json({
        error: `Role "${actor.role}" can only edit its own drafts.`,
      });
      return;
    }

    if ((requestedStatus === 'published' || requestedStatus === 'scheduled') && !perms.canPublish) {
      res.status(403).json({ error: `Role "${actor.role}" cannot publish or schedule stories directly.` });
      return;
    }

    if (
      (requestedStatus === 'proofread' || requestedStatus === 'approved') &&
      !perms.canProofread &&
      !perms.canPublish &&
      !perms.canEditAll
    ) {
      res.status(403).json({
        error: `Role "${actor.role}" cannot mark stories as ${requestedStatus}.`,
      });
      return;
    }

    let saved: Record<string, unknown>;
    if (!perms.canWriteDraft && !perms.canEditAll && perms.canManageSeo && existing) {
      // SEO Manager can enrich metadata & ranking signals without altering editorial body
      saved = {
        ...existing,
        slug: art.slug ?? existing.slug,
        seoTitle: art.seoTitle ?? existing.seoTitle,
        seoDescription: art.seoDescription ?? existing.seoDescription,
        focusKeywords: art.focusKeywords ?? existing.focusKeywords,
        aiSummary: art.aiSummary ?? existing.aiSummary,
        canonicalUrl: art.canonicalUrl ? sanitizeClientMediaUrl(art.canonicalUrl) : existing.canonicalUrl,
        schemaType: art.schemaType ?? existing.schemaType,
        noIndex: art.noIndex ?? existing.noIndex,
        ogImageUrl: art.ogImageUrl ? sanitizeClientMediaUrl(art.ogImageUrl) : existing.ogImageUrl,
        priorityRank: art.priorityRank ?? existing.priorityRank,
        topic: art.topic ?? existing.topic,
        tags: art.tags ?? existing.tags,
        isTrending: art.isTrending ?? existing.isTrending,
        updatedAt: nowIso,
      };
    } else if (!perms.canWriteDraft && !perms.canEditAll && perms.canProofread && existing) {
      // Proofreader can copyedit & transition in_review -> proofread/approved
      const proofStatus =
        requestedStatus === 'proofread' || requestedStatus === 'approved'
          ? requestedStatus
          : String(existing.status || 'in_review');
      saved = {
        ...existing,
        title: art.title ?? existing.title,
        subtitle: art.subtitle ?? existing.subtitle,
        excerpt: art.excerpt ?? existing.excerpt,
        content: art.content ?? existing.content,
        status: proofStatus,
        updatedAt: nowIso,
      };
    } else if (!perms.canEditAll && perms.canWriteDraft) {
      const allowedWriterStatus =
        requestedStatus === 'in_review' || requestedStatus === 'draft'
          ? requestedStatus
          : String(existing?.status || 'draft');
      saved = sanitizeArticleInput({
        ...art,
        id,
        authorId: existing ? existing.authorId : actor.id,
        status: allowedWriterStatus,
        updatedAt: nowIso,
        createdAt: existing?.createdAt || art.createdAt || nowIso,
      });
    } else {
      saved = sanitizeArticleInput({
        ...art,
        id,
        updatedAt: nowIso,
        createdAt: existing?.createdAt || art.createdAt || nowIso,
      });
    }

    if (idx >= 0) store.articles[idx] = saved;
    else store.articles.unshift(saved);

    if (
      saved.status === 'published' &&
      existing?.status !== 'published' &&
      (store.siteSettings as { automationSettings?: { webhookOnPublish?: boolean }; webhookUrl?: string } | null)
        ?.automationSettings?.webhookOnPublish
    ) {
      void dispatchEditorialWebhook(
        (store.siteSettings as { webhookUrl?: string } | null)?.webhookUrl,
        'article.published',
        { id: saved.id, title: saved.title, slug: saved.slug, category: saved.category }
      );
    }

    // Record revision snapshot
    const revList = store.revisions[id] || [];
    revList.unshift({
      id: `rev-${Date.now()}`,
      articleId: id,
      title: saved.title,
      excerpt: saved.excerpt,
      content: saved.content,
      status: saved.status,
      editorId: actor.id,
      editorName: actor.displayName || String(saved.authorName || 'Newsroom Editor'),
      changeSummary: idx >= 0 ? 'Editorial update' : 'Initial draft',
      createdAt: nowIso,
    });
    store.revisions[id] = revList.slice(0, 25);
  } else if (action === 'toggle_hide_article' && payload && typeof payload === 'object') {
    const id = String((payload as { id?: unknown }).id || '');
    const idx = store.articles.findIndex((a) => a.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const existing = store.articles[idx];
    const isOwn = String(existing.authorId || '') === actor.id;
    if (!perms.canEditAll && !perms.canPublish && !(perms.canWriteDraft && isOwn)) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to hide or unhide articles.` });
      return;
    }
    store.articles[idx] = {
      ...existing,
      isHidden: Boolean((payload as { isHidden?: unknown }).isHidden),
      updatedAt: nowIso,
    };
  } else if (action === 'soft_delete_article' && payload?.id) {
    const id = String(payload.id);
    const idx = store.articles.findIndex((a) => a.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const existing = store.articles[idx];
    const isOwn = String(existing.authorId || '') === actor.id;
    if (!perms.canEditAll && !(perms.canWriteDraft && isOwn)) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to move this article to Trash.` });
      return;
    }
    store.articles[idx] = {
      ...existing,
      previousStatus: existing.status !== 'trashed' ? existing.status : existing.previousStatus || 'draft',
      status: 'trashed',
      isHidden: true,
      deletedAt: nowIso,
      updatedAt: nowIso,
    };
  } else if (action === 'restore_article' && payload?.id) {
    const id = String(payload.id);
    const idx = store.articles.findIndex((a) => a.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const existing = store.articles[idx];
    const isOwn = String(existing.authorId || '') === actor.id;
    if (!perms.canEditAll && !perms.canPublish && !(perms.canWriteDraft && isOwn)) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to restore this article.` });
      return;
    }
    const prevSt = String(existing.previousStatus || 'draft');
    const safeNextStatus =
      prevSt === 'published' && !perms.canPublish ? 'draft' : prevSt === 'trashed' ? 'draft' : prevSt;
    store.articles[idx] = {
      ...existing,
      status: safeNextStatus,
      isHidden: false,
      deletedAt: undefined,
      updatedAt: nowIso,
    };
  } else if (action === 'delete_article' && payload?.id) {
    if (!perms.canEditAll) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to permanently delete articles.` });
      return;
    }
    store.articles = store.articles.filter((a) => a.id !== payload.id);
  } else if (action === 'bulk_articles' && payload && typeof payload === 'object') {
    const idsRaw = Array.isArray((payload as { ids?: unknown }).ids)
      ? ((payload as { ids: unknown[] }).ids.map((x) => String(x)).filter((id) => id && !id.startsWith('live-') && !id.startsWith('newsapi-')))
      : [];
    const op = String((payload as { operation?: unknown }).operation || '');
    if (
      idsRaw.length === 0 ||
      !['publish', 'draft', 'archive', 'hide', 'unhide', 'trash', 'restore', 'delete'].includes(op)
    ) {
      res.status(400).json({ error: 'Select one or more CMS articles and a valid bulk operation.' });
      return;
    }
    const idSet = new Set(idsRaw);
    if (op === 'delete') {
      if (!perms.canEditAll) {
        res.status(403).json({ error: `Role "${actor.role}" cannot bulk delete articles.` });
        return;
      }
      store.articles = store.articles.filter((a) => !idSet.has(String(a.id)));
    } else if (op === 'publish' || op === 'archive') {
      if (!perms.canPublish) {
        res.status(403).json({ error: `Role "${actor.role}" cannot bulk ${op} articles.` });
        return;
      }
      const nextStatus = op === 'publish' ? 'published' : 'archived';
      store.articles = store.articles.map((a) =>
        idSet.has(String(a.id))
          ? {
              ...a,
              status: nextStatus,
              isHidden: nextStatus === 'published' ? false : a.isHidden,
              publishedAt: nextStatus === 'published' ? a.publishedAt || nowIso : a.publishedAt,
              updatedAt: nowIso,
            }
          : a
      );
    } else if (op === 'hide' || op === 'unhide') {
      if (!perms.canEditAll && !perms.canPublish) {
        res.status(403).json({ error: `Role "${actor.role}" cannot bulk ${op} articles.` });
        return;
      }
      store.articles = store.articles.map((a) =>
        idSet.has(String(a.id)) ? { ...a, isHidden: op === 'hide', updatedAt: nowIso } : a
      );
    } else if (op === 'trash') {
      if (!perms.canEditAll && !perms.canWriteDraft) {
        res.status(403).json({ error: `Role "${actor.role}" cannot move articles to trash.` });
        return;
      }
      store.articles = store.articles.map((a) => {
        if (!idSet.has(String(a.id))) return a;
        if (!perms.canEditAll && String(a.authorId || '') !== actor.id) return a;
        return {
          ...a,
          previousStatus: a.status !== 'trashed' ? a.status : a.previousStatus || 'draft',
          status: 'trashed',
          isHidden: true,
          deletedAt: nowIso,
          updatedAt: nowIso,
        };
      });
    } else if (op === 'restore') {
      if (!perms.canEditAll && !perms.canPublish) {
        res.status(403).json({ error: `Role "${actor.role}" cannot restore articles.` });
        return;
      }
      store.articles = store.articles.map((a) =>
        idSet.has(String(a.id))
          ? { ...a, status: a.previousStatus || 'draft', isHidden: false, deletedAt: undefined, updatedAt: nowIso }
          : a
      );
    } else if (op === 'draft') {
      if (!perms.canEditAll && !perms.canWriteDraft) {
        res.status(403).json({ error: `Role "${actor.role}" cannot move articles to draft.` });
        return;
      }
      store.articles = store.articles.map((a) => {
        if (!idSet.has(String(a.id))) return a;
        if (!perms.canEditAll && String(a.authorId || '') !== actor.id) return a;
        return { ...a, status: 'draft', updatedAt: nowIso };
      });
    }
  } else if (action === 'save_page' && payload && typeof payload === 'object') {
    if (!perms.canManagePages) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to manage CMS pages.` });
      return;
    }
    const page = payload as Record<string, unknown>;
    const id = String(page.id || `page-${Date.now()}`);
    const idx = store.pages.findIndex((p) => p.id === id);
    const saved: Record<string, unknown> = sanitizePageInput({
      ...page,
      id,
      updatedAt: nowIso,
      createdAt: page.createdAt || nowIso,
    });
    if (idx >= 0) store.pages[idx] = saved;
    else store.pages.unshift(saved);

    const revList = store.revisions[`page_${id}`] || [];
    revList.unshift({
      id: `rev-${Date.now()}`,
      pageId: id,
      title: saved.title,
      status: saved.status,
      blocks: saved.blocks || [],
      editorId: actor.id,
      editorName: actor.displayName || String(saved.authorName || 'CMS Editor'),
      createdAt: nowIso,
    });
    store.revisions[`page_${id}`] = revList.slice(0, 25);
  } else if (action === 'delete_page' && payload?.id) {
    if (!perms.canManagePages) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to delete CMS pages.` });
      return;
    }
    store.pages = store.pages.filter((p) => p.id !== payload.id);
  } else if (action === 'save_homepage_sections' && Array.isArray(payload?.sections)) {
    if (!perms.canCustomizeSite) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to customize homepage sections.` });
      return;
    }
    store.homepageSections = (payload.sections as Array<Record<string, unknown>>)
      .filter((sec) => sec && typeof sec === 'object')
      .map((sec) => ({
        ...sec,
        promoImageUrl: sec.promoImageUrl ? sanitizeClientMediaUrl(sec.promoImageUrl) : undefined,
        promoButtonUrl: sec.promoButtonUrl ? sanitizeCmsActionUrl(sec.promoButtonUrl) : undefined,
      }));
  } else if (action === 'save_navigation' && Array.isArray(payload?.items)) {
    if (!perms.canCustomizeSite) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to modify navigation menus.` });
      return;
    }
    store.navigationItems = (payload.items as Array<Record<string, unknown>>)
      .filter((n) => n && typeof n === 'object')
      .map((n) => ({
        ...n,
        label: sanitizePlainText(n.label, 60) || 'Menu',
        targetValue:
          n.targetType === 'url'
            ? sanitizeClientMediaUrl(n.targetValue) || '/'
            : sanitizePlainText(n.targetValue, 140),
      }));
  } else if (action === 'save_settings' && payload && typeof payload === 'object') {
    if (!perms.canCustomizeSite && !perms.canConfigureSettings && !perms.canManageSeo && !perms.canManageAds) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to update site settings.` });
      return;
    }
    const p = payload as Record<string, unknown>;
    if (!perms.canCustomizeSite && !perms.canConfigureSettings) {
      const current = (store.siteSettings || {}) as Record<string, unknown>;
      const scopedUpdates: Record<string, unknown> = {
        ...current,
        updatedBy: actor.id,
        updatedAt: nowIso,
      };
      if (perms.canManageSeo && p.seoSettings && typeof p.seoSettings === 'object') {
        const nextDomain = normalizeDomainOrigin(
          (p.seoSettings as Record<string, unknown>).canonicalBaseUrl ?? current.primaryDomain ?? ''
        );
        scopedUpdates.seoSettings = sanitizeSeoSettingsInput(p.seoSettings, current.seoSettings, nextDomain);
        if (nextDomain) scopedUpdates.primaryDomain = nextDomain;
        if (typeof p.enableAiGeo === 'boolean') scopedUpdates.enableAiGeo = p.enableAiGeo;
      }
      if (perms.canManageAds && p.monetizationSettings && typeof p.monetizationSettings === 'object') {
        scopedUpdates.monetizationSettings = sanitizeMonetizationSettings(
          p.monetizationSettings,
          current.monetizationSettings
        );
      }
      store.siteSettings = scopedUpdates;
    } else {
      store.siteSettings = {
        ...sanitizeSiteSettingsInput(p, store.siteSettings),
        updatedBy: actor.id,
        updatedAt: nowIso,
      };
    }
  } else if (action === 'save_media' && payload && typeof payload === 'object') {
    const canSaveMedia = Boolean(
      actor.isAdmin ||
        perms.canManageMedia ||
        perms.canWriteDraft ||
        perms.canEditAll ||
        perms.canPublish ||
        perms.canManagePages ||
        perms.canCustomizeSite ||
        perms.canManageAds ||
        perms.canManageSeo ||
        perms.canManageSocial
    );
    if (!canSaveMedia) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to manage media assets.` });
      return;
    }
    const m = payload as Record<string, unknown>;
    const cleanUrl = sanitizeClientMediaUrl(m.url);
    if (!cleanUrl) {
      res.status(400).json({ error: 'Valid HTTP(S) or local /uploads/ media URL is required.' });
      return;
    }
    const id = String(m.id || `media-${Date.now()}`);
    const idx = store.mediaAssets.findIndex((x) => x.id === id);
    const saved = { ...m, id, url: cleanUrl, updatedAt: nowIso, createdAt: m.createdAt || nowIso };
    if (idx >= 0) store.mediaAssets[idx] = saved;
    else store.mediaAssets.unshift(saved);
  } else if (action === 'delete_media' && payload?.id) {
    if (!perms.canManageMedia) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to delete media assets.` });
      return;
    }
    const targetAsset = store.mediaAssets.find((m) => m.id === payload.id);
    if (targetAsset && typeof targetAsset.url === 'string' && targetAsset.url.startsWith('/uploads/')) {
      const base = path.basename(targetAsset.url);
      if (store.mediaBlobs && base in store.mediaBlobs) {
        delete store.mediaBlobs[base];
      }
    }
    store.mediaAssets = store.mediaAssets.filter((m) => m.id !== payload.id);
  } else if (action === 'save_campaign' && payload && typeof payload === 'object') {
    if (!perms.canManageAds) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to manage ad campaigns.` });
      return;
    }
    const c = payload as Record<string, unknown>;
    const id = String(c.id || `camp-${Date.now()}`);
    const idx = store.campaigns.findIndex((x) => x.id === id);
    const saved = {
      ...c,
      id,
      title: sanitizePlainText(c.title, 160) || 'Campaign',
      sponsor: sanitizePlainText(c.sponsor, 120) || 'Partner',
      description: c.description ? sanitizePlainText(c.description, 400) : '',
      offerCode: c.offerCode ? sanitizePlainText(c.offerCode, 40) : '',
      targetSegment: c.targetSegment ? sanitizePlainText(c.targetSegment, 60) : 'All',
      budget: c.budget ? sanitizePlainText(c.budget, 60) : '',
      status: ['active', 'paused', 'scheduled', 'ended'].includes(String(c.status)) ? c.status : 'active',
      imageUrl: c.imageUrl ? sanitizeClientMediaUrl(c.imageUrl) : '',
      targetUrl: sanitizeCmsActionUrl(c.targetUrl) || 'scroll:newsletter',
      updatedAt: nowIso,
      createdAt: c.createdAt || nowIso,
    };
    if (idx >= 0) store.campaigns[idx] = saved;
    else store.campaigns.unshift(saved);
  } else if (action === 'delete_campaign' && payload?.id) {
    if (!perms.canManageAds) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to delete ad campaigns.` });
      return;
    }
    store.campaigns = store.campaigns.filter((c) => c.id !== payload.id);
  } else if (action === 'save_subscriber' && payload && typeof payload === 'object') {
    if (!perms.canManageSubscribers && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to manage subscribers.` });
      return;
    }
    const s = payload as Record<string, unknown>;
    const email = String(s.email || '').trim().toLowerCase().slice(0, 180);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid subscriber email address is required.' });
      return;
    }
    const id = String(s.id || `sub-${email.replace(/[^a-z0-9]/g, '-')}`);
    const idx = store.subscribers.findIndex((x) => x.id === id || x.email === email);
    const existing = idx >= 0 ? store.subscribers[idx] : null;
    const saved = {
      ...(existing || {}),
      id: existing?.id || id,
      email,
      name: s.name ? sanitizePlainText(s.name, 80) : existing?.name || '',
      frequency: ['daily', 'weekly', 'breaking'].includes(String(s.frequency)) ? s.frequency : 'daily',
      status: ['active', 'paused', 'unsubscribed', 'bounced'].includes(String(s.status)) ? s.status : 'active',
      segments: Array.isArray(s.segments)
        ? s.segments.slice(0, 8).map((x) => sanitizePlainText(x, 40)).filter(Boolean)
        : existing?.segments || ['General'],
      exclusiveAccess: typeof s.exclusiveAccess === 'boolean' ? s.exclusiveAccess : Boolean(existing?.exclusiveAccess),
      preferredLanguage:
        typeof s.preferredLanguage === 'string' && ['en', 'es', 'fr', 'de', 'ja', 'bn', 'hi', 'ar'].includes(s.preferredLanguage)
          ? s.preferredLanguage
          : existing?.preferredLanguage || 'en',
      notes: s.notes ? sanitizePlainText(s.notes, 300) : existing?.notes || '',
      topics: Array.isArray(s.topics)
        ? s.topics.slice(0, 8).map((x) => sanitizePlainText(x, 40)).filter(Boolean)
        : existing?.topics || [],
      subscribedAt: existing?.subscribedAt || nowIso,
    };
    if (idx >= 0) store.subscribers[idx] = saved;
    else store.subscribers.unshift(saved);
  } else if (action === 'bulk_subscribers' && payload && typeof payload === 'object') {
    if (!perms.canManageSubscribers && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to bulk manage subscribers.` });
      return;
    }
    const ids = Array.isArray((payload as { ids?: unknown }).ids)
      ? ((payload as { ids: unknown[] }).ids.map((x) => String(x)).filter(Boolean))
      : [];
    const op = String((payload as { operation?: unknown }).operation || '');
    const segment = sanitizePlainText((payload as { segment?: unknown }).segment || 'VIP Exclusive', 40);
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select one or more subscribers first.' });
      return;
    }
    const idSet = new Set(ids);
    if (op === 'delete') {
      store.subscribers = store.subscribers.filter((s) => !idSet.has(String(s.id)));
    } else {
      store.subscribers = store.subscribers.map((s) => {
        if (!idSet.has(String(s.id))) return s;
        if (op === 'activate') return { ...s, status: 'active' };
        if (op === 'pause') return { ...s, status: 'paused' };
        if (op === 'unsubscribe') return { ...s, status: 'unsubscribed' };
        if (op === 'grant_exclusive') return { ...s, exclusiveAccess: true };
        if (op === 'revoke_exclusive') return { ...s, exclusiveAccess: false };
        if (op === 'add_segment' && segment) {
          const curSegs = Array.isArray(s.segments) ? s.segments.map((x) => String(x)) : ['General'];
          return { ...s, segments: Array.from(new Set([...curSegs, segment])) };
        }
        return s;
      });
    }
  } else if (action === 'delete_subscriber' && payload?.id) {
    if (!perms.canManageSubscribers && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to remove newsletter subscribers.` });
      return;
    }
    store.subscribers = store.subscribers.filter((s) => s.id !== payload.id);
  } else if (action === 'send_subscriber_broadcast' && payload && typeof payload === 'object') {
    if (!perms.canManageSubscribers && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to dispatch subscriber campaigns.` });
      return;
    }
    const p = payload as Record<string, unknown>;
    const subject = sanitizePlainText(p.subject, 180);
    const message = sanitizePlainText(p.message, 4000);
    const targetSegment = sanitizePlainText(p.targetSegment || 'All Active', 60);
    const dispatchType = ['newsletter', 'exclusive', 'offer', 'notification'].includes(String(p.dispatchType))
      ? String(p.dispatchType)
      : 'newsletter';
    const offerCode = p.offerCode ? sanitizePlainText(p.offerCode, 40) : undefined;
    if (!subject || !message) {
      res.status(400).json({ error: 'Broadcast subject and message are required.' });
      return;
    }
    const matching = store.subscribers.filter((s) => {
      if ((s.status || 'active') !== 'active') return false;
      if (targetSegment === 'All Active' || targetSegment === 'All') return true;
      if (targetSegment === 'VIP Exclusive') return Boolean(s.exclusiveAccess) || (Array.isArray(s.segments) && s.segments.includes('VIP Exclusive'));
      return Array.isArray(s.segments) && s.segments.includes(targetSegment);
    });
    const matchedIds = new Set(matching.map((m) => String(m.id)));
    store.subscribers = store.subscribers.map((s) =>
      matchedIds.has(String(s.id)) ? { ...s, lastSentAt: nowIso } : s
    );
    store.subscriberDispatches.unshift({
      id: `disp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      subject,
      message,
      dispatchType,
      targetSegment,
      ...(offerCode ? { offerCode } : {}),
      recipientCount: matching.length,
      status: 'sent',
      sentBy: actor.displayName,
      sentAt: nowIso,
    });
    store.subscriberDispatches = store.subscriberDispatches.slice(0, 120);
    const webhookUrl = (store.siteSettings as { webhookUrl?: string } | null)?.webhookUrl;
    if (webhookUrl) {
      void dispatchEditorialWebhook(webhookUrl, 'subscriber.broadcast', {
        subject,
        dispatchType,
        targetSegment,
        recipientCount: matching.length,
        sentBy: actor.displayName,
      });
    }
  } else if (action === 'save_automation_rule' && payload && typeof payload === 'object') {
    if (!perms.canManageAutomation && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to configure automation rules.` });
      return;
    }
    const r = payload as Record<string, unknown>;
    const id = String(r.id || `auto-${Date.now()}`);
    const idx = store.automationRules.findIndex((x) => x.id === id);
    const existing = idx >= 0 ? store.automationRules[idx] : null;
    const saved = {
      ...(existing || {}),
      id,
      name: sanitizePlainText(r.name, 120) || 'Automation Rule',
      type: [
        'welcome_email',
        'newsletter_digest',
        'breaking_alert',
        'scheduled_content',
        'promo_offer',
        'subscriber_campaign',
      ].includes(String(r.type))
        ? r.type
        : 'newsletter_digest',
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      targetSegment: sanitizePlainText(r.targetSegment || 'All Active', 60),
      frequency: ['on_signup', 'hourly', 'daily', 'weekly', 'on_publish'].includes(String(r.frequency))
        ? r.frequency
        : 'daily',
      subjectTemplate: sanitizePlainText(r.subjectTemplate, 180) || 'iconpostbd Update',
      bodyTemplate: sanitizePlainText(r.bodyTemplate, 2000) || '',
      offerCode: r.offerCode ? sanitizePlainText(r.offerCode, 40) : '',
      webhookEnabled: Boolean(r.webhookEnabled),
      runCount: Number(existing?.runCount || 0),
      lastRunAt: existing?.lastRunAt,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    if (idx >= 0) store.automationRules[idx] = saved;
    else store.automationRules.unshift(saved);
  } else if (action === 'delete_automation_rule' && payload?.id) {
    if (!perms.canManageAutomation && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to remove automation rules.` });
      return;
    }
    store.automationRules = store.automationRules.filter((r) => r.id !== payload.id);
  } else if (action === 'run_automation_rule' && payload?.id) {
    if (!perms.canManageAutomation && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to execute automation workflows.` });
      return;
    }
    const idx = store.automationRules.findIndex((r) => r.id === payload.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Automation rule not found.' });
      return;
    }
    const rule = store.automationRules[idx];
    executeAutomationRule(store, rule, `${actor.displayName} (Manual)`);
    store.automationRules[idx] = {
      ...rule,
      lastRunAt: nowIso,
      runCount: Number(rule.runCount || 0) + 1,
      updatedAt: nowIso,
    };
  } else if (action === 'save_social_account' && payload && typeof payload === 'object') {
    if (!perms.canManageSocial && !perms.canEditAll && !perms.canManageAds && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to manage social accounts.` });
      return;
    }
    const sa = payload as Record<string, unknown>;
    const id = String(sa.id || `soc-${Date.now()}`);
    const idx = store.socialAccounts.findIndex((x) => x.id === id);
    const saved = {
      id,
      platform: ['X', 'Facebook', 'LinkedIn', 'Instagram', 'YouTube', 'Telegram', 'WhatsApp'].includes(String(sa.platform))
        ? sa.platform
        : 'X',
      handle: sanitizePlainText(sa.handle, 80) || '@iconpostbd',
      profileUrl: sa.profileUrl ? sanitizeClientMediaUrl(sa.profileUrl) : '',
      status: sa.status === 'paused' ? 'paused' : 'connected',
      autoShareOnPublish: Boolean(sa.autoShareOnPublish),
      followersCount: Math.max(0, Number(sa.followersCount || 0)),
      updatedAt: nowIso,
    };
    if (idx >= 0) store.socialAccounts[idx] = saved;
    else store.socialAccounts.unshift(saved);
  } else if (action === 'delete_social_account' && payload?.id) {
    if (!perms.canManageSocial && !perms.canEditAll && !perms.canManageAds && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to disconnect social accounts.` });
      return;
    }
    store.socialAccounts = store.socialAccounts.filter((a) => a.id !== payload.id);
  } else if (action === 'save_social_post' && payload && typeof payload === 'object') {
    if (!perms.canManageSocial && !perms.canEditAll && !perms.canManageAds && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to schedule social posts.` });
      return;
    }
    const sp = payload as Record<string, unknown>;
    const id = String(sp.id || `spost-${Date.now()}`);
    const idx = store.socialPosts.findIndex((x) => x.id === id);
    const existing = idx >= 0 ? store.socialPosts[idx] : null;
    const status = ['draft', 'scheduled', 'published', 'failed'].includes(String(sp.status))
      ? String(sp.status)
      : 'scheduled';
    const saved = {
      ...(existing || {}),
      id,
      platform: sanitizePlainText(sp.platform || 'X', 40),
      accountId: sp.accountId ? sanitizePlainText(sp.accountId, 80) : undefined,
      articleId: sp.articleId ? sanitizePlainText(sp.articleId, 128) : undefined,
      headline: sanitizePlainText(sp.headline, 200) || 'Social Dispatch',
      caption: sanitizePlainText(sp.caption, 1000) || '',
      targetUrl: sp.targetUrl ? sanitizeCmsActionUrl(sp.targetUrl) : '',
      utmCampaign: sp.utmCampaign ? sanitizePlainText(sp.utmCampaign, 80) : '',
      status,
      scheduledAt: sp.scheduledAt ? String(sp.scheduledAt) : existing?.scheduledAt,
      publishedAt: status === 'published' ? existing?.publishedAt || nowIso : existing?.publishedAt,
      impressions: Math.max(0, Number(sp.impressions ?? existing?.impressions ?? 0)),
      clicks: Math.max(0, Number(sp.clicks ?? existing?.clicks ?? 0)),
      engagements: Math.max(0, Number(sp.engagements ?? existing?.engagements ?? 0)),
      createdBy: existing?.createdBy || actor.displayName,
      createdAt: existing?.createdAt || nowIso,
    };
    if (idx >= 0) store.socialPosts[idx] = saved;
    else store.socialPosts.unshift(saved);
  } else if (action === 'delete_social_post' && payload?.id) {
    if (!perms.canManageSocial && !perms.canEditAll && !perms.canManageAds && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to delete social posts.` });
      return;
    }
    store.socialPosts = store.socialPosts.filter((p) => p.id !== payload.id);
  } else if (action === 'publish_social_post' && payload?.id) {
    if (!perms.canManageSocial && !perms.canEditAll && !perms.canManageAds && !perms.canConfigureSettings && !actor.isAdmin) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to publish social posts.` });
      return;
    }
    const idx = store.socialPosts.findIndex((p) => p.id === payload.id);
    if (idx >= 0) {
      const target = store.socialPosts[idx];
      store.socialPosts[idx] = { ...target, status: 'published', publishedAt: nowIso };
      const webhookUrl = (store.siteSettings as { webhookUrl?: string } | null)?.webhookUrl;
      if (webhookUrl) {
        void dispatchEditorialWebhook(webhookUrl, 'social.post.published', {
          id: target.id,
          platform: target.platform,
          headline: target.headline,
          targetUrl: target.targetUrl,
        });
      }
    }
  } else if (action === 'save_role_permissions' && Array.isArray(payload?.roles)) {
    if (!perms.canManageRoles) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to modify role permissions.` });
      return;
    }
    store.rolePermissions = sanitizeRoleMatrixInput(payload.roles, store.rolePermissions);
  } else if (action === 'save_staff_account' && payload && typeof payload === 'object') {
    if (!perms.canManageRoles) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to manage staff accounts.` });
      return;
    }
    const input = payload as Record<string, unknown>;
    const name = String(input.name || '').trim().slice(0, 80);
    const email = String(input.email || '').trim().toLowerCase().slice(0, 180);
    const role = String(input.role || 'Writer').trim();
    const title = String(input.title || '').trim().slice(0, 100);
    const department = String(input.department || '').trim().slice(0, 80);
    const status = input.status === 'suspended' ? 'suspended' : 'active';
    const password = typeof input.password === 'string' ? input.password : '';

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid staff full name and email address are required.' });
      return;
    }
    if (!VALID_SERVER_ROLES.has(role) || role === 'Guest' || role === 'Registered User') {
      res.status(400).json({ error: 'Please select a valid editorial or administrative staff role.' });
      return;
    }
    if (role === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can grant the Super Admin role.' });
      return;
    }

    const id = String(input.id || `stf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const existingIdx = store.staffAccounts.findIndex(
      (a) => a.id === id || a.email.toLowerCase() === email
    );

    if (existingIdx >= 0) {
      const existingAcc = store.staffAccounts[existingIdx];
      if (existingAcc.role === 'Super Admin' && actor.role !== 'Super Admin') {
        res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin staff account.' });
        return;
      }
      if (existingAcc.id === actor.id && (status === 'suspended' || role !== existingAcc.role)) {
        res.status(400).json({ error: 'You cannot suspend or downgrade your own active staff session.' });
        return;
      }
      let nextSalt = existingAcc.passwordSalt;
      let nextHash = existingAcc.passwordHash;
      if (password.trim().length > 0) {
        if (password.length < 8 || password.length > 128) {
          res.status(400).json({ error: 'Staff password must be between 8 and 128 characters.' });
          return;
        }
        nextSalt = crypto.randomBytes(16).toString('hex');
        nextHash = hashPasscode(password, nextSalt);
      }
      store.staffAccounts[existingIdx] = {
        ...existingAcc,
        name,
        email,
        role,
        title,
        department,
        status,
        passwordSalt: nextSalt,
        passwordHash: nextHash,
        updatedAt: nowIso,
      };
    } else {
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'New staff accounts require a password of 8-128 characters.' });
        return;
      }
      const passwordSalt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPasscode(password, passwordSalt);
      store.staffAccounts.unshift({
        id,
        name,
        email,
        role,
        title,
        department,
        status,
        passwordSalt,
        passwordHash,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  } else if (action === 'delete_staff_account' && payload?.id) {
    if (!perms.canManageRoles) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to remove staff accounts.` });
      return;
    }
    const targetAcc = store.staffAccounts.find((a) => a.id === payload.id);
    if (targetAcc?.role === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can remove another Super Admin account.' });
      return;
    }
    if (payload.id === actor.id) {
      res.status(400).json({ error: 'You cannot delete your own active staff session account.' });
      return;
    }
    store.staffAccounts = store.staffAccounts.filter((a) => a.id !== payload.id);
  } else if (action === 'moderate_comment' && payload && typeof payload === 'object') {
    if (!perms.canModerateComments) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to moderate comments.` });
      return;
    }
    const cmtId = String(payload.id || '');
    const nextStatus = String(payload.status || '');
    if (!['approved', 'pending', 'flagged', 'hidden', 'rejected', 'removed'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid comment moderation status.' });
      return;
    }
    const cIdx = store.comments.findIndex((c) => c.id === cmtId);
    if (cIdx >= 0) {
      store.comments[cIdx] = { ...store.comments[cIdx], status: nextStatus, updatedAt: nowIso };
    }
  } else if (action === 'edit_comment' && payload && typeof payload === 'object') {
    if (!perms.canModerateComments) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to edit comments.` });
      return;
    }
    const cmtId = String(payload.id || '');
    const nextContent = sanitizePlainText((payload as { content?: unknown }).content, 1500);
    if (nextContent.length < 2) {
      res.status(400).json({ error: 'Edited comment content must be at least 2 characters.' });
      return;
    }
    const cIdx = store.comments.findIndex((c) => c.id === cmtId);
    if (cIdx >= 0) {
      store.comments[cIdx] = {
        ...store.comments[cIdx],
        content: nextContent,
        editedBy: actor.displayName,
        updatedAt: nowIso,
      };
    }
  } else if (action === 'delete_comment' && payload?.id) {
    if (!perms.canModerateComments) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to delete comments.` });
      return;
    }
    store.comments = store.comments.filter((c) => c.id !== payload.id);
  } else if (action === 'bulk_moderate_comments' && payload && typeof payload === 'object') {
    if (!perms.canModerateComments) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to bulk moderate comments.` });
      return;
    }
    const ids = Array.isArray((payload as { ids?: unknown }).ids)
      ? ((payload as { ids: unknown[] }).ids.map((x) => String(x)).filter(Boolean))
      : [];
    const status = String((payload as { status?: unknown }).status || '');
    if (ids.length === 0 || !['approved', 'pending', 'flagged', 'hidden', 'rejected', 'removed', 'delete'].includes(status)) {
      res.status(400).json({ error: 'Select one or more comments and a valid moderation action.' });
      return;
    }
    const idSet = new Set(ids);
    if (status === 'delete') {
      store.comments = store.comments.filter((c) => !idSet.has(String(c.id)));
    } else {
      store.comments = store.comments.map((c) =>
        idSet.has(String(c.id)) ? { ...c, status, updatedAt: nowIso } : c
      );
    }
  } else if (action === 'save_rss_feeds' && Array.isArray(payload?.feeds)) {
    if (!perms.canConfigureSettings && !perms.canEditAll) {
      res.status(403).json({ error: `Role "${actor.role}" is not permitted to configure wire feeds.` });
      return;
    }
    const validated: ServerCmsStore['rssFeeds'] = [];
    for (const f of payload.feeds) {
      if (f && typeof f.url === 'string' && isSafeExternalFeedUrl(f.url)) {
        validated.push({
          id: String(f.id || `feed-${Date.now()}`),
          name: String(f.name || 'Verified RSS Feed').slice(0, 80),
          url: f.url,
          category: String(f.category || 'Business').slice(0, 40),
          enabled: Boolean(f.enabled),
        });
      }
    }
    store.rssFeeds = validated;
    cachedLiveNews = null;
  } else if (action === 'save_categories' && Array.isArray(payload?.categories)) {
    if (!perms.canCustomizeSite && !perms.canConfigureSettings && !perms.canEditAll) {
      res.status(403).json({ error: `Role "${actor.role}" cannot modify editorial categories.` });
      return;
    }
    store.categories = payload.categories.slice(0, 60);
  } else if (action === 'save_topics' && Array.isArray(payload?.topics)) {
    if (!perms.canCustomizeSite && !perms.canConfigureSettings && !perms.canEditAll && !perms.canManageSeo) {
      res.status(403).json({ error: `Role "${actor.role}" cannot modify managed topics.` });
      return;
    }
    store.topics = payload.topics.slice(0, 80);
  } else if (action === 'save_tags' && Array.isArray(payload?.tags)) {
    if (!perms.canCustomizeSite && !perms.canConfigureSettings && !perms.canEditAll && !perms.canManageSeo) {
      res.status(403).json({ error: `Role "${actor.role}" cannot modify taxonomy tags.` });
      return;
    }
    store.tags = payload.tags.slice(0, 200);
  } else if (action === 'restore_backup' && payload && typeof payload === 'object') {
    if (!perms.canConfigureSettings || !perms.canManageRoles) {
      res.status(403).json({ error: 'Full Admin & Configuration permissions are required to restore a JSON backup.' });
      return;
    }
    const b = payload as Record<string, unknown>;
    if (Array.isArray(b.articles)) {
      store.articles = (b.articles as unknown[])
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object' && !String((a as Record<string, unknown>).id || '').startsWith('live-')))
        .slice(0, 400)
        .map(sanitizeArticleInput);
    }
    if (Array.isArray(b.pages)) {
      store.pages = (b.pages as unknown[])
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .slice(0, 100)
        .map(sanitizePageInput);
    }
    if (Array.isArray(b.homepageSections)) {
      store.homepageSections = (b.homepageSections as unknown[])
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 40)
        .map((s) => ({
          ...s,
          promoImageUrl: s.promoImageUrl ? sanitizeClientMediaUrl(s.promoImageUrl) : undefined,
          promoButtonUrl: s.promoButtonUrl ? sanitizeCmsActionUrl(s.promoButtonUrl) : undefined,
        }));
    }
    if (Array.isArray(b.navigationItems)) {
      store.navigationItems = (b.navigationItems as unknown[])
        .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
        .slice(0, 60)
        .map((n) => ({
          ...n,
          label: sanitizePlainText(n.label, 60) || 'Menu',
          targetValue:
            n.targetType === 'url'
              ? sanitizeClientMediaUrl(n.targetValue) || '/'
              : sanitizePlainText(n.targetValue, 140),
        }));
    }
    if (Array.isArray(b.mediaAssets)) {
      store.mediaAssets = (b.mediaAssets as unknown[])
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && sanitizeClientMediaUrl((m as Record<string, unknown>).url)))
        .slice(0, 300)
        .map((m) => ({ ...m, url: sanitizeClientMediaUrl(m.url) }));
    }
    if (Array.isArray(b.campaigns)) {
      store.campaigns = (b.campaigns as unknown[])
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 100)
        .map((c) => ({
          ...c,
          imageUrl: c.imageUrl ? sanitizeClientMediaUrl(c.imageUrl) : '',
          targetUrl: sanitizeCmsActionUrl(c.targetUrl) || 'scroll:newsletter',
        }));
    }
    if (Array.isArray(b.rolePermissionMatrix)) {
      store.rolePermissions = sanitizeRoleMatrixInput(b.rolePermissionMatrix, store.rolePermissions);
    }
    if (Array.isArray(b.categories)) {
      store.categories = (b.categories as unknown[])
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 60);
    }
    if (Array.isArray(b.topics)) {
      store.topics = (b.topics as unknown[])
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .slice(0, 80);
    }
    if (Array.isArray(b.tags)) {
      store.tags = (b.tags as unknown[])
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .slice(0, 200);
    }
    if (b.siteSettings && typeof b.siteSettings === 'object') {
      store.siteSettings = sanitizeSiteSettingsInput(b.siteSettings as Record<string, unknown>, store.siteSettings);
    }
  } else {
    res.status(400).json({ error: 'Unsupported CMS mutation action.' });
    return;
  }

  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: actor.id,
    actorRole: actor.role,
    action: String(action).toUpperCase(),
    targetType: 'cms',
    targetId: String(payload?.id || payload?.email || 'global'),
    details: `${actor.displayName} (${actor.role}) executed ${action}`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);

  writeCmsStore(store);
  await flushPendingKvWrites();
  res.json({ ok: true, store: buildSanitizedAdminResponse(store, actor) });
});

app.get('/api/system/diagnostics', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'System administrator authorization required.' });
    return;
  }
  if (!actor.permissions.canConfigureSettings && !actor.permissions.canViewAuditLogs && !actor.isAdmin) {
    res.status(403).json({ error: 'System diagnostics require configuration or audit log permissions.' });
    return;
  }
  const store = readCmsStore();
  let storeBytes = 0;
  try {
    if (fs.existsSync(CMS_STORE_FILE)) {
      storeBytes = fs.statSync(CMS_STORE_FILE).size;
    }
  } catch {
    storeBytes = 0;
  }

  const sourceCounts = new Map<string, number>();
  for (const item of cachedLiveNews?.items || []) {
    const src = String(item.sourceName || 'Verified Wire');
    sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
  }
  const feedBreakdown = Array.from(sourceCounts.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 16);

  const revisionCount = Object.values(store.revisions).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );

  res.json({
    uptimeSec: Math.round(process.uptime()),
    nodeVersion: process.version,
    storeBytes,
    activeLoginLockouts: loginFailureBuckets.size,
    activeRateLimitIps: rateBuckets.size,
    liveNewsCachedAt: cachedLiveNews?.fetchedAt || null,
    liveNewsCount: cachedLiveNews?.items.length || 0,
    marketsCachedAt: cachedMarketSnapshot?.fetchedAtMs || null,
    weatherCachedAt: cachedWeather?.fetchedAt || null,
    revisionCount,
    auditLogCount: store.auditLogs.length,
    feedBreakdown,
    kvConfigured: hasExternalKv(),
    blobConfigured: Boolean(BLOB_TOKEN),
    isServerless: Boolean(process.env.VERCEL),
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/system/action', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Authentication required to execute system actions.' });
    return;
  }
  if (!actor.permissions.canConfigureSettings && !actor.isAdmin) {
    res.status(403).json({ error: 'Configuration permission required to execute system actions.' });
    return;
  }
  const action = String(req.body?.action || '');
  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  let message = '';

  if (action === 'flush_cache') {
    cachedLiveNews = null;
    cachedMarketSnapshot = null;
    cachedWeather = null;
    const fresh = await fetchLiveVerifiedNews(true);
    message = `Cleared wire, market & weather caches; re-indexed ${fresh.length} live dispatches.`;
  } else if (action === 'publish_due') {
    const nowMs = Date.now();
    let promoted = 0;
    store.articles = store.articles.map((art) => {
      if (art.status === 'scheduled' && art.scheduledAt) {
        const ts = Date.parse(String(art.scheduledAt));
        if (!Number.isNaN(ts) && ts <= nowMs) {
          promoted += 1;
          return {
            ...art,
            status: 'published',
            publishedAt: art.publishedAt || nowIso,
            updatedAt: nowIso,
          };
        }
      }
      return art;
    });
    store.pages = store.pages.map((pg) => {
      if (pg.status === 'scheduled' && pg.scheduledAt) {
        const ts = Date.parse(String(pg.scheduledAt));
        if (!Number.isNaN(ts) && ts <= nowMs) {
          promoted += 1;
          return {
            ...pg,
            status: 'published',
            publishedAt: pg.publishedAt || nowIso,
            updatedAt: nowIso,
          };
        }
      }
      return pg;
    });
    message =
      promoted > 0
        ? `Promoted ${promoted} scheduled dispatch${promoted === 1 ? '' : 'es'} & page${promoted === 1 ? '' : 's'} to published.`
        : 'No scheduled dispatches or pages are due for publication right now.';
  } else if (action === 'clear_lockouts') {
    const clearedCount = loginFailureBuckets.size;
    loginFailureBuckets.clear();
    message = `Cleared ${clearedCount} login lockout bucket${clearedCount === 1 ? '' : 's'}.`;
  } else if (action === 'reset_analytics') {
    if (actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only Super Admin can reset analytics history.' });
      return;
    }
    store.analytics = createEmptyAnalytics();
    message = 'Analytics daily series and query counters reset cleanly.';
  } else {
    res.status(400).json({ error: 'Unsupported system action.' });
    return;
  }

  store.auditLogs.unshift({
    id: `log-${Date.now()}`,
    actorId: actor.id,
    actorRole: actor.role,
    action: `SYSTEM_${action.toUpperCase()}`,
    targetType: 'system',
    targetId: action,
    details: `${actor.displayName} (${actor.role}): ${message}`,
    createdAt: nowIso,
  });
  store.auditLogs = store.auditLogs.slice(0, 150);
  writeCmsStore(store);
  await flushPendingKvWrites();

  res.json({
    ok: true,
    message,
    store: buildSanitizedAdminResponse(store, actor),
  });
});

function buildApiConfigSummary(store: ServerCmsStore) {
  const vault = readApiVault();
  const envGemini = String(process.env.GEMINI_API_KEY || '').trim();
  const hasEnvGemini = Boolean(envGemini && envGemini !== 'MY_GEMINI_API_KEY');
  const adminGemini = String(vault.geminiApiKey || '').trim();
  const envNews = String(process.env.NEWS_API_KEY || '').trim();
  const adminNews = String(vault.newsApiKey || '').trim();
  const ss = (store.siteSettings || {}) as {
    primaryDomain?: string;
    publicApiEnabled?: boolean;
    publicApiCorsOrigins?: string;
    webhookUrl?: string;
    seoSettings?: { canonicalBaseUrl?: string };
  };

  return {
    geminiKeyConfigured: Boolean(adminGemini || hasEnvGemini),
    geminiKeySource: adminGemini ? ('admin' as const) : hasEnvGemini ? ('env' as const) : ('none' as const),
    geminiKeyMask: adminGemini ? maskApiSecret(adminGemini) : hasEnvGemini ? maskApiSecret(envGemini) : '',
    newsApiKeyConfigured: Boolean(adminNews || envNews),
    newsApiKeySource: adminNews ? ('admin' as const) : envNews ? ('env' as const) : ('none' as const),
    newsApiKeyMask: adminNews ? maskApiSecret(adminNews) : envNews ? maskApiSecret(envNews) : '',
    publicApiEnabled: ss.publicApiEnabled !== false,
    publicApiCorsOrigins: String(ss.publicApiCorsOrigins || ''),
    primaryDomain: normalizeDomainOrigin(ss.primaryDomain || ss.seoSettings?.canonicalBaseUrl || ''),
    webhookConfigured: Boolean(String(ss.webhookUrl || '').trim()),
    updatedAt: vault.updatedAt || null,
    updatedBy: vault.updatedBy || null,
  };
}

// Admin-Only Secure API Key, Domain & Syndication Configuration Endpoints
app.get('/api/system/api-config', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Administrator authorization required to view API configuration.' });
    return;
  }
  if (!actor.permissions.canConfigureSettings && !actor.isAdmin) {
    res.status(403).json({ error: 'Administrator configuration permission required.' });
    return;
  }
  const store = readCmsStore();
  res.json(buildApiConfigSummary(store));
});

app.post('/api/system/api-config', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Administrator authorization required.' });
    return;
  }
  if (!actor.permissions.canConfigureSettings && !actor.isAdmin) {
    res.status(403).json({ error: 'Administrator configuration permission required.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const vault = readApiVault();
  const store = readCmsStore();
  const nowIso = new Date().toISOString();
  const changes: string[] = [];

  if (body.clearGeminiApiKey === true) {
    delete vault.geminiApiKey;
    changes.push('cleared custom Gemini key');
  } else if (typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()) {
    const clean = body.geminiApiKey.trim();
    if (clean.length < 12 || clean.length > 256) {
      res.status(400).json({ error: 'Gemini API key format looks invalid.' });
      return;
    }
    vault.geminiApiKey = clean;
    changes.push('updated Gemini API key');
  }

  let flushNewsCache = false;
  if (body.clearNewsApiKey === true) {
    delete vault.newsApiKey;
    flushNewsCache = true;
    changes.push('cleared custom NewsAPI key');
  } else if (typeof body.newsApiKey === 'string' && body.newsApiKey.trim()) {
    const clean = body.newsApiKey.trim();
    if (clean.length < 10 || clean.length > 256) {
      res.status(400).json({ error: 'NewsAPI key format looks invalid.' });
      return;
    }
    vault.newsApiKey = clean;
    flushNewsCache = true;
    changes.push('updated NewsAPI key');
  }

  if (changes.some((c) => c.includes('Gemini') || c.includes('NewsAPI'))) {
    vault.updatedAt = nowIso;
    vault.updatedBy = actor.displayName;
    writeApiVault(vault);
  }

  const currentSettings = (store.siteSettings || {}) as Record<string, unknown>;
  const currentSeo = (currentSettings.seoSettings as Record<string, unknown>) || {};
  const nextSettings: Record<string, unknown> = { ...currentSettings, updatedBy: actor.id, updatedAt: nowIso };

  if (typeof body.primaryDomain === 'string') {
    const rawDomain = body.primaryDomain.trim();
    const normalized = rawDomain ? normalizeDomainOrigin(rawDomain) : '';
    if (rawDomain && !normalized) {
      res.status(400).json({ error: 'Enter a valid public domain (e.g. https://iconpostbd.news).' });
      return;
    }
    nextSettings.primaryDomain = normalized;
    nextSettings.seoSettings = { ...currentSeo, canonicalBaseUrl: normalized };
    changes.push(normalized ? `set domain ${normalized}` : 'cleared custom domain');
  }

  if (typeof body.publicApiEnabled === 'boolean') {
    nextSettings.publicApiEnabled = body.publicApiEnabled;
    changes.push(`public syndication API ${body.publicApiEnabled ? 'enabled' : 'disabled'}`);
  }

  if (typeof body.publicApiCorsOrigins === 'string') {
    const sanitizedOrigins = body.publicApiCorsOrigins
      .split(',')
      .map((s) => normalizeDomainOrigin(s))
      .filter(Boolean)
      .join(', ');
    nextSettings.publicApiCorsOrigins = sanitizedOrigins;
    changes.push('updated CORS origin allowlist');
  }

  if (typeof body.webhookUrl === 'string') {
    const rawHook = body.webhookUrl.trim();
    if (rawHook && !isSafeWebhookUrl(rawHook)) {
      res.status(400).json({ error: 'Webhook URL must use HTTPS on a public domain.' });
      return;
    }
    nextSettings.webhookUrl = rawHook;
    changes.push(rawHook ? 'updated webhook URL' : 'cleared webhook URL');
  }

  store.siteSettings = nextSettings;
  if (flushNewsCache) {
    cachedLiveNews = null;
  }

  if (changes.length > 0) {
    store.auditLogs.unshift({
      id: `log-${Date.now()}`,
      actorId: actor.id,
      actorRole: actor.role,
      action: 'UPDATE_API_DOMAIN_CONFIG',
      targetType: 'system',
      targetId: 'api-config',
      details: `${actor.displayName} (${actor.role}): ${changes.join('; ')}`,
      createdAt: nowIso,
    });
    store.auditLogs = store.auditLogs.slice(0, 150);
  }

  writeCmsStore(store);
  await flushPendingKvWrites();
  res.json({
    ok: true,
    config: buildApiConfigSummary(store),
    store: buildSanitizedAdminResponse(store, actor),
  });
});

app.post('/api/system/test-api-key', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Administrator authorization required to test API integrations.' });
    return;
  }
  if (!actor.permissions.canConfigureSettings && !actor.isAdmin) {
    res.status(403).json({ error: 'Administrator permission required to test API integrations.' });
    return;
  }
  const target = String(req.body?.target || '');
  const started = Date.now();

  if (target === 'gemini') {
    const ai = createGeminiClient();
    if (!ai) {
      res.json({ ok: false, message: 'No Gemini API key configured yet.', latencyMs: 0 });
      return;
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Respond with one word: OK',
      });
      const text = String(response.text || '').trim();
      res.json({
        ok: true,
        message: text ? `Gemini API verified ("${text.slice(0, 24)}").` : 'Gemini API reachable.',
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      res.json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gemini key verification failed.',
        latencyMs: Date.now() - started,
      });
    }
    return;
  }

  if (target === 'newsapi') {
    const key = getEffectiveNewsApiKey();
    if (!key) {
      res.json({ ok: false, message: 'No NewsAPI key configured yet.', latencyMs: 0 });
      return;
    }
    try {
      const resp = await fetch(
        `https://newsapi.org/v2/top-headlines?language=en&pageSize=1&apiKey=${encodeURIComponent(key)}`
      );
      const data = (await resp.json().catch(() => ({}))) as { status?: string; message?: string };
      if (!resp.ok || data.status === 'error') {
        res.json({
          ok: false,
          message: data.message || `NewsAPI returned HTTP ${resp.status}`,
          latencyMs: Date.now() - started,
        });
        return;
      }
      res.json({
        ok: true,
        message: 'NewsAPI.org live headline wire key verified.',
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      res.json({
        ok: false,
        message: err instanceof Error ? err.message : 'NewsAPI request failed.',
        latencyMs: Date.now() - started,
      });
    }
    return;
  }

  res.status(400).json({ error: 'Unsupported API test target.' });
});

app.get('/api/public/seo-preview', async (req, res) => {
  const baseUrl = getBaseUrl(req);
  res.json({
    baseUrl,
    robotsTxt: buildRobotsTxt(baseUrl),
    adsTxt: buildAdsTxt(),
    llmsTxt: await buildLlmsTxt(baseUrl),
    llmsFullTxt: await buildLlmsFullTxt(baseUrl),
    sitemapXml: await buildSitemapXml(baseUrl),
    newsSitemapXml: await buildNewsSitemapXml(baseUrl),
    rssXml: await buildRssFeedXml(baseUrl),
  });
});

// Cross-Device Audio Narration Fallback Endpoint (Gemini Studio WAV TTS)
const cachedTtsClips = new Map<string, { audioBase64: string; mimeType: string }>();

function wrapPcmAsWavBase64(base64Data: string, rawMime?: string): { audioBase64: string; mimeType: string } {
  const bytes = Buffer.from(base64Data, 'base64');
  // Already has a RIFF/WAVE or MP3/OGG container header
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF') {
    return { audioBase64: base64Data, mimeType: 'audio/wav' };
  }
  const lowerMime = (rawMime || '').toLowerCase();
  if (lowerMime.includes('mpeg') || lowerMime.includes('mp3') || lowerMime.includes('ogg') || lowerMime.includes('webm')) {
    return { audioBase64: base64Data, mimeType: rawMime || 'audio/mpeg' };
  }
  // Gemini TTS typically returns raw 16-bit signed LE mono PCM (audio/L16;rate=24000;codec=pcm)
  const rateMatch = lowerMime.match(/rate=(\d{4,6})/);
  const sampleRate = rateMatch ? Math.min(48000, Math.max(8000, Number(rateMatch[1]))) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = bytes.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // PCM linear quantization
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return {
    audioBase64: Buffer.concat([header, bytes]).toString('base64'),
    mimeType: 'audio/wav',
  };
}

app.post('/api/audio/tts', async (req, res) => {
  const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
  const cleanText = rawText.replace(/\s+/g, ' ').trim().slice(0, 750);
  if (cleanText.length < 4) {
    res.status(400).json({ error: 'Text snippet is required for audio narration.' });
    return;
  }

  const cacheKey = crypto.createHash('sha256').update(cleanText).digest('hex').slice(0, 24);
  const cached = cachedTtsClips.get(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Server audio synthesis is unavailable right now.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [{ parts: [{ text: cleanText }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });
    const part = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!part?.data) {
      res.status(502).json({ error: 'Audio synthesis returned empty payload.' });
      return;
    }
    const result = wrapPcmAsWavBase64(part.data, part.mimeType);
    if (cachedTtsClips.size >= 24) {
      const oldestKey = cachedTtsClips.keys().next().value;
      if (oldestKey) cachedTtsClips.delete(oldestKey);
    }
    cachedTtsClips.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    console.error('Server TTS fallback error:', err);
    res.status(502).json({ error: 'Audio narration service could not synthesize speech.' });
  }
});

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getEffectiveGeminiKey();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Server-side AI SEO & GEO Optimization Endpoint
app.post('/api/ai/optimize-seo', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Sign in with a verified staff account or admin passcode to run AI SEO & GEO optimization.' });
    return;
  }
  if (!actor.permissions.canManageSeo && !actor.permissions.canEditAll && !actor.isAdmin) {
    res.status(403).json({ error: `Role "${actor.role}" does not have SEO & GEO optimization permission.` });
    return;
  }

  const { title, excerpt, content, category } = req.body ?? {};
  if (
    typeof title !== 'string' ||
    typeof content !== 'string' ||
    title.trim().length < 5 ||
    content.trim().length < 20
  ) {
    res.status(400).json({ error: 'Article title and content are required for SEO/GEO analysis.' });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured in server secrets.' });
    return;
  }

  try {
    const prompt = [
      'Analyze this news article for Technical SEO, Google News / Google Discover eligibility, and Generative Engine Optimization (ChatGPT, Gemini, Claude, Grok).',
      `Category: ${String(category || 'General').slice(0, 60)}`,
      `Title: ${title.slice(0, 220)}`,
      `Excerpt: ${String(excerpt || '').slice(0, 600)}`,
      `Body: ${content.slice(0, 8000)}`,
    ].join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a senior News SEO and Generative Engine Optimization (GEO) architect. Return concise, high-signal, citation-ready structured metadata with no fluff.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            seoTitle: { type: Type.STRING, description: 'Search title under 60 characters.' },
            seoDescription: { type: Type.STRING, description: 'Meta description 120-160 characters.' },
            focusKeywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 6 semantic focus keywords.',
            },
            entities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Named entities (organizations, places, concepts) for knowledge graphs.',
            },
            aiSummary: {
              type: Type.STRING,
              description: 'Citation-friendly 2-3 sentence executive summary for AI answer engines.',
            },
            faqPairs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
              },
            },
            geoRecommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 concrete recommendations to improve Discover & AI engine visibility.',
            },
            discoverReadinessScore: {
              type: Type.INTEGER,
              description: 'Score 1-100 reflecting headline clarity, entity density, and citation structure.',
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    console.error('AI SEO optimization failed:', err);
    res.status(502).json({ error: 'Unable to complete AI SEO optimization right now.' });
  }
});

// Server-side AI Citation Briefing for Readers
app.post('/api/ai/briefing', async (req, res) => {
  const { title, content, category } = req.body ?? {};
  if (typeof title !== 'string' || typeof content !== 'string' || content.trim().length < 20) {
    res.status(400).json({ error: 'Valid article title and content are required.' });
    return;
  }
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured in server secrets.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Category: ${String(category || 'News').slice(0, 60)}\nHeadline: ${title.slice(0, 220)}\n\nArticle:\n${content.slice(0, 7000)}`,
      config: {
        systemInstruction:
          'Produce a neutral journalistic executive briefing with key takeaways, entities, and a one-line academic/AI citation note.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
            entities: { type: Type.ARRAY, items: { type: Type.STRING } },
            citationLine: { type: Type.STRING },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    console.error('AI briefing failed:', err);
    res.status(502).json({ error: 'Unable to generate AI briefing right now.' });
  }
});

// Server-side Multilingual Translation
app.post('/api/ai/translate', async (req, res) => {
  const { title, excerpt, content, targetLanguage } = req.body ?? {};
  const allowedLangs: Record<string, string> = {
    en: 'English',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
    ja: 'Japanese',
    bn: 'Bengali (Bangla)',
    hi: 'Hindi',
    ar: 'Arabic',
  };
  const langName = allowedLangs[String(targetLanguage)];
  if (!langName || typeof title !== 'string' || typeof content !== 'string') {
    res.status(400).json({ error: 'Valid targetLanguage and article fields are required.' });
    return;
  }
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured in server secrets.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate this journalistic dispatch into natural, publication-grade ${langName}.\n\nTitle: ${title.slice(0, 220)}\nExcerpt: ${String(excerpt || '').slice(0, 600)}\nContent: ${content.slice(0, 6000)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            excerpt: { type: Type.STRING },
            content: { type: Type.STRING },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    console.error('AI translation failed:', err);
    res.status(502).json({ error: 'Unable to translate article right now.' });
  }
});

// SSRF-safe Editorial Webhook Tester
app.post('/api/system/test-webhook', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Authentication required to test webhooks.' });
    return;
  }
  if (!actor.permissions.canConfigureSettings && !actor.isAdmin) {
    res.status(403).json({ error: 'Configuration permission required to test webhooks.' });
    return;
  }
  const url = String(req.body?.webhookUrl || '');
  const result = await dispatchEditorialWebhook(url, 'cms.webhook.test', {
    initiatedBy: actor.displayName,
    role: actor.role,
  });
  if (!result.delivered) {
    res.status(400).json({ ok: false, ...result });
    return;
  }
  res.json({ ok: true, ...result });
});

// Server-side AI Editorial Compose Assist (Headlines, Polish, Excerpt, Tags & SEO)
app.post('/api/ai/compose-assist', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Staff authorization required for AI Editorial Assistant.' });
    return;
  }
  if (!actor.permissions.canWriteDraft && !actor.permissions.canEditAll && !actor.permissions.canManageSeo && !actor.isAdmin) {
    res.status(403).json({ error: `Role "${actor.role}" cannot run editorial AI assistance.` });
    return;
  }

  const { mode, title, excerpt, content, category } = req.body ?? {};
  const validMode = ['headlines', 'polish', 'excerpt', 'tags_seo'].includes(String(mode));
  if (!validMode || (typeof content !== 'string' && typeof title !== 'string')) {
    res.status(400).json({ error: 'Valid assistance mode and draft text are required.' });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured in server secrets.' });
    return;
  }

  try {
    const sourceText = [
      `Task: ${String(mode)}`,
      `Desk: ${String(category || 'General').slice(0, 60)}`,
      `Headline: ${String(title || '').slice(0, 240)}`,
      `Excerpt: ${String(excerpt || '').slice(0, 600)}`,
      `Draft Body:\n${String(content || '').slice(0, 8000)}`,
    ].join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: sourceText,
      config: {
        systemInstruction:
          'You are a managing copy editor at an authoritative broadsheet newspaper. Provide tight, factual, publication-grade output matching the requested task.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headlines: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 4 crisp broadsheet headline alternatives.',
            },
            polishedContent: {
              type: Type.STRING,
              description: 'Edited and tightened article copy preserving all facts.',
            },
            excerpt: {
              type: Type.STRING,
              description: 'Concise 1-2 sentence deck/excerpt.',
            },
            suggestedTags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 6 clean editorial topic tags.',
            },
            seoTitle: { type: Type.STRING },
            seoDescription: { type: Type.STRING },
            focusKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    console.error('AI compose assist failed:', err);
    res.status(502).json({ error: 'Unable to complete editorial AI assist right now.' });
  }
});

// Server-side AI Page Architect (Generates structured PageBuilder blocks from prompt)
app.post('/api/ai/page-assist', async (req, res) => {
  const actor = await verifyAnyAuthorizedStaff(req);
  if (!actor) {
    res.status(401).json({ error: 'Staff authorization required for AI Page Architect.' });
    return;
  }
  if (!actor.permissions.canManagePages && !actor.permissions.canCustomizeSite && !actor.isAdmin) {
    res.status(403).json({ error: `Role "${actor.role}" cannot generate page builder sections.` });
    return;
  }

  const { prompt, pageTitle } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length < 6) {
    res.status(400).json({ error: 'Describe the page section or layout you want to build (min 6 characters).' });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured in server secrets.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Page Title: ${String(pageTitle || 'Special Section').slice(0, 120)}\nBrief: ${prompt.slice(0, 1500)}`,
      config: {
        systemInstruction:
          'You are an editorial web architect building modular broadsheet page blocks. Generate 2 to 4 cohesive blocks with real journalistic copy. Valid block types: hero_banner, rich_text, two_column_split, feature_cards_grid, stats_counter_row, accordion_faq, testimonial_quote, newsletter_embed, cta_promotion, news_feed_grid.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  heading: { type: Type.STRING },
                  subheading: { type: Type.STRING },
                  secondaryHeading: { type: Type.STRING },
                  body: { type: Type.STRING },
                  buttonText: { type: Type.STRING },
                  align: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        subtitle: { type: Type.STRING },
                        value: { type: Type.STRING },
                        description: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{"blocks":[]}').trim()));
  } catch (err) {
    console.error('AI page assist failed:', err);
    res.status(502).json({ error: 'Unable to generate page blocks right now.' });
  }
});

// Unlisted private gateway headers + trailing-dot normalization for /deep/touch/mock
app.use((req: Request, res: Response, next: NextFunction) => {
  const cleanPath = req.path.replace(/\.+$/, '').replace(/\/+$/, '');
  if (cleanPath === '/deep/touch/mock') {
    const applyStealthHeaders = () => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    };
    applyStealthHeaders();
    const origWriteHead = res.writeHead.bind(res);
    res.writeHead = ((...args: Parameters<typeof res.writeHead>) => {
      applyStealthHeaders();
      return origWriteHead(...args);
    }) as typeof res.writeHead;
    if (req.path !== '/deep/touch/mock') {
      const qIdx = req.url.indexOf('?');
      req.url = `/deep/touch/mock${qIdx >= 0 ? req.url.slice(qIdx) : ''}`;
    }
  }
  next();
});

// Return structured 404 JSON for unmatched API endpoints instead of SPA HTML fallback
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Always return valid JSON for body-parser or unexpected /api errors
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api')) {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? ((err as { status: number }).status)
        : 500;
    const msg =
      err instanceof Error && err.message
        ? err.message
        : 'Unexpected API server error.';
    res.status(status).json({ error: msg });
    return;
  }
  next(err);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const safeCode = transformed.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.type('application/javascript').set('Cache-Control', 'no-cache').send(safeCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`iconpostbd Newspaper CMS server listening on http://0.0.0.0:${PORT}`);
    // Pre-warm live RSS cache and auto-update national & international dispatches every 2 minutes
    void fetchLiveVerifiedNews(true).catch(() => {});
    setInterval(() => {
      void fetchLiveVerifiedNews(true).catch(() => {});
    }, LIVE_NEWS_CACHE_TTL_MS);

    // Automated scheduled content, campaigns & social publisher loop (every 60s)
    setInterval(() => {
      try {
        const store = readCmsStore();
        const autoEnabled =
          (store.siteSettings as { automationSettings?: { autoPublishScheduled?: boolean } } | null)
            ?.automationSettings?.autoPublishScheduled ?? true;
        if (!autoEnabled) return;
        const nowIso = new Date().toISOString();
        const promoted = promoteDueScheduledItems(store);
        if (promoted > 0) {
          store.auditLogs.unshift({
            id: `log-auto-${Date.now()}`,
            actorId: 'scheduler',
            actorRole: 'Automation',
            action: 'AUTO_PUBLISH_SCHEDULED',
            targetType: 'system',
            targetId: 'scheduler',
            details: `Automation promoted ${promoted} scheduled post/page/campaign/social item${promoted === 1 ? '' : 's'}.`,
            createdAt: nowIso,
          });
          store.auditLogs = store.auditLogs.slice(0, 150);
          writeCmsStore(store);
        }
      } catch {
        // Ignore background scheduler read/write errors
      }
    }, 60_000);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start iconpostbd server:', err);
    process.exit(1);
  });
}

export default app;
