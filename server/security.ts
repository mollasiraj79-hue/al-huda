import crypto from 'node:crypto';
import path from 'node:path';

export interface PasswordHashRecord {
  salt: string;
  hash: string;
  algorithm: 'scrypt';
}

/** Hash a secret using Node built-in scrypt with random 16-byte salt */
export function hashSecret(plain: string): PasswordHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { salt, hash: derived, algorithm: 'scrypt' };
}

/** Constant-time comparison against stored scrypt hash */
export function verifySecretHash(plain: string, record: PasswordHashRecord | null | undefined): boolean {
  if (!record || !plain || typeof plain !== 'string') return false;
  try {
    const derived = crypto.scryptSync(plain, record.salt, 64);
    const stored = Buffer.from(record.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

/** Constant-time comparison for plaintext env override values */
export function verifyPlainConstantTime(input: string, expected: string): boolean {
  if (!input || !expected) return false;
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Generate cryptographically secure random token */
export function generateToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/** Hash a session token before storing or looking up */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Validate CSS hex color (#rgb or #rrggbb) to prevent CSS injection */
export function sanitizeColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/** Validate safe URL for images (allows relative /uploads/... or /src/assets/... or https/http) */
export function sanitizeImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    if (trimmed.includes('..') || trimmed.includes('\\')) return undefined;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** Check magic bytes of uploaded image buffer */
export function detectImageExtension(buffer: Buffer): '.png' | '.jpg' | '.webp' | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

/** Safe path containment check for CMS public images */
export function resolveSafeChildPath(baseDir: string, fileName: string): string | null {
  const safeBase = path.resolve(baseDir);
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(fileName)) return null;
  const resolved = path.resolve(safeBase, fileName);
  if (!resolved.startsWith(safeBase + path.sep)) return null;
  return resolved;
}

/** Safe path containment check for admin safety backup JSON files */
export function resolveSafeBackupFilePath(baseDir: string, fileName: string): string | null {
  const safeBase = path.resolve(baseDir);
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(fileName) || fileName.includes('..')) return null;
  const resolved = path.resolve(safeBase, fileName);
  if (!resolved.startsWith(safeBase + path.sep)) return null;
  return resolved;
}

const ALLOWED_CHAT_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pdf',
  '.txt',
  '.doc',
  '.docx',
  '.webm',
  '.ogg',
  '.mp3',
  '.m4a',
  '.wav',
  '.mp4',
  '.mov',
]);

/** Safe path containment check for protected chat attachments (strictly blocks HTML/SVG/JS/EXE) */
export function resolveSafeChatFilePath(baseDir: string, storedName: string): string | null {
  const safeBase = path.resolve(baseDir);
  if (!/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(storedName)) return null;
  const ext = path.extname(storedName).toLowerCase();
  if (!ALLOWED_CHAT_EXTS.has(ext)) return null;
  const resolved = path.resolve(safeBase, storedName);
  if (!resolved.startsWith(safeBase + path.sep)) return null;
  return resolved;
}

/** Validate chat attachment MIME + extension and map to safe stored extension */
export function getSafeChatExtension(
  mimeType: string,
  originalName: string
): { ext: string; kind: 'image' | 'video' | 'audio' | 'file' } | null {
  const mime = mimeType.toLowerCase().split(';')[0].trim();
  const origExt = path.extname(originalName || '').toLowerCase();

  if (mime === 'image/png' || origExt === '.png') return { ext: '.png', kind: 'image' };
  if (mime === 'image/jpeg' || mime === 'image/jpg' || origExt === '.jpg' || origExt === '.jpeg') {
    return { ext: '.jpg', kind: 'image' };
  }
  if (mime === 'image/webp' || origExt === '.webp') return { ext: '.webp', kind: 'image' };
  if (mime === 'video/mp4' || origExt === '.mp4') return { ext: '.mp4', kind: 'video' };
  if (mime === 'video/quicktime' || origExt === '.mov') return { ext: '.mov', kind: 'video' };
  if (mime === 'video/webm') return { ext: '.webm', kind: 'video' };
  if (mime === 'audio/webm' || origExt === '.webm') return { ext: '.webm', kind: 'audio' };
  if (mime === 'audio/ogg' || origExt === '.ogg') return { ext: '.ogg', kind: 'audio' };
  if (mime === 'audio/mpeg' || mime === 'audio/mp3' || origExt === '.mp3') {
    return { ext: '.mp3', kind: 'audio' };
  }
  if (mime === 'audio/mp4' || mime === 'audio/x-m4a' || origExt === '.m4a') {
    return { ext: '.m4a', kind: 'audio' };
  }
  if (mime === 'audio/wav' || origExt === '.wav') return { ext: '.wav', kind: 'audio' };
  if (mime === 'application/pdf' || origExt === '.pdf') return { ext: '.pdf', kind: 'file' };
  if (mime === 'text/plain' || origExt === '.txt') return { ext: '.txt', kind: 'file' };
  if (
    mime === 'application/msword' ||
    origExt === '.doc'
  ) {
    return { ext: '.doc', kind: 'file' };
  }
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    origExt === '.docx'
  ) {
    return { ext: '.docx', kind: 'file' };
  }
  return null;
}

/** Simple in-memory rate limiter per IP + bucket */
interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

export function checkRateLimit(
  bucket: string,
  maxAttempts: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateBuckets.get(bucket);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordRateLimitFailure(bucket: string, windowMs: number): void {
  const now = Date.now();
  const entry = rateBuckets.get(bucket);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(bucket, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
}

export function clearRateLimit(bucket: string): void {
  rateBuckets.delete(bucket);
}

/** Clean plain text string bounded by maxLength */
export function cleanText(value: unknown, maxLength = 5000): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLength);
}
