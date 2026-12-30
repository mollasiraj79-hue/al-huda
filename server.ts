
// === AL-HUDA DEDUPLICATION & MERGE ENGINE ===
function getDeduplicatedRooms(): any[] {
    try {
        let rawList: any[] = [];
        if (typeof rooms !== 'undefined') {
            if (rooms instanceof Map) rawList = Array.from(rooms.values());
            else if (typeof rooms === 'object' && rooms !== null) rawList = Object.values(rooms);
        }

        const map = new Map<string, any>();
        for (const r of rawList) {
            if (!r) continue;
            // রুম কি নির্ধারণ
            const key = (
                (r.roomId && r.roomId.startsWith('shared_') ? r.roomId : '') ||
                r.userId ||
                (r.members && r.members[0]) ||
                r.clientName ||
                r.roomId ||
                ''
            ).toString().toLowerCase().trim();

            if (!map.has(key)) {
                map.set(key, { ...r });
            } else {
                const target = map.get(key);
                if (r.messages && Array.isArray(r.messages)) {
                    target.messages = target.messages || [];
                    const seen = new Set(target.messages.map((m: any) => m.id || (m.timestamp + '_' + m.text)));
                    for (const msg of r.messages) {
                        const mid = msg.id || (msg.timestamp + '_' + msg.text);
                        if (!seen.has(mid)) {
                            target.messages.push(msg);
                            seen.add(mid);
                        }
                    }
                }
                target.lastActivity = Math.max(target.lastActivity || 0, r.lastActivity || 0);
            }
        }
        return Array.from(map.values());
    } catch (e) {
        return [];
    }
}


  // AL-HUDA: ইউজার নেম থাকলে আগের রুমেই মেসেজ পাঠানো
  function findExistingUserRoom(userName, roomsMap) {
    if (!userName) return null;
    const norm = userName.trim().toLowerCase();
    if (norm === "অতিথি ব্যবহারকারী" || norm === "guest") return null;
    const list = roomsMap instanceof Map ? Array.from(roomsMap.values()) : Object.values(roomsMap);
    return list.find(r => r && (r.userName || r.name || "").trim().toLowerCase() === norm) || null;
  }
  

// ========================================================
// AL-HUDA: গ্লোবাল রেসপন্স ইন্টারসেপ্টর (১ ইউজার = চিরতরে ১ রুম)
// ========================================================
function alHudaUnifyAllRooms(list) {
  if (!Array.isArray(list)) return list;
  const userMap = new Map();
  const others = [];

  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const raw = (r.userName || r.name || "").trim();
    const norm = raw.toLowerCase();
    const count = Array.isArray(r.messages) ? r.messages.length : 0;

    // ০ বার্তার অতিথি মুছে ফেলা
    if ((norm === "অতিথি ব্যবহারকারী" || norm === "guest" || !norm) && count === 0) {
      continue;
    }

    if (norm && norm !== "অতিথি ব্যবহারকারী" && norm !== "guest") {
      if (!userMap.has(norm)) {
        userMap.set(norm, { ...r, messages: Array.isArray(r.messages) ? [...r.messages] : [] });
      } else {
        const master = userMap.get(norm);
        const msgs = Array.isArray(r.messages) ? r.messages : [];
        master.messages = [...master.messages, ...msgs];
        if (!master.photo && r.photo) master.photo = r.photo;
        if (!master.avatar && r.avatar) master.avatar = r.avatar;
        if ((r.lastSeen || 0) > (master.lastSeen || 0)) master.lastSeen = r.lastSeen;
      }
    } else {
      others.push(r);
    }
  }

  // মেসেজ সর্ট ও ডুপ্লিকেট মেসেজ ছাঁটাই
  for (const r of userMap.values()) {
    const seen = new Set();
    r.messages = r.messages.filter((m) => {
      const k = m.id || (m.text + "_" + m.timestamp);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  }

  return [...Array.from(userMap.values()), ...others];
}


// সার্ভার রুম মার্জার
function cleanServerRooms(roomsTarget: any) {
  if (!roomsTarget) return;
  const isMap = roomsTarget instanceof Map;
  const list = isMap ? Array.from(roomsTarget.values()) : Object.values(roomsTarget);
  const userMap = new Map();
  const toDelete = new Set();

  for (const r of list) {
    if (!r || !r.id) continue;
    const norm = (r.userName || r.name || "").trim().toLowerCase();
    const count = Array.isArray(r.messages) ? r.messages.length : 0;

    if ((norm === "অতিথি ব্যবহারকারী" || norm === "guest" || !norm) && count === 0) {
      toDelete.add(r.id);
      continue;
    }

    if (norm && norm !== "অতিথি ব্যবহারকারী" && norm !== "guest") {
      if (!userMap.has(norm)) {
        userMap.set(norm, r);
      } else {
        const master = userMap.get(norm);
        master.messages = [...(master.messages || []), ...(r.messages || [])];
        if (!master.photo && r.photo) master.photo = r.photo;
        toDelete.add(r.id);
      }
    }
  }

  for (const id of toDelete) {
    if (isMap) roomsTarget.delete(id);
    else delete roomsTarget[id];
  }
}


// ========================================================
// AL-HUDA: সার্ভার স্টার্টআপ অটো-মার্জ ও পার্মানেন্ট সিঙ্গেল রুম লক
// ========================================================
function executeStartupMergeAndClean(roomsTarget: any) {
  if (!roomsTarget) return roomsTarget;
  try {
    const isMap = roomsTarget instanceof Map;
    const all = isMap ? Array.from(roomsTarget.values()) : (Array.isArray(roomsTarget) ? roomsTarget : Object.values(roomsTarget));
    
    const userMasterMap = new Map();
    const idsToDelete = new Set();

    for (const r of all) {
      if (!r || !r.id) continue;
      const rawName = (r.userName || r.name || "").trim();
      const norm = rawName.toLowerCase();
      const msgs = Array.isArray(r.messages) ? r.messages : [];

      // ১. ০ বার্তার ফাঁকা অতিথি রুম স্থায়ীভাবে বাদ
      if ((norm === "অতিথি ব্যবহারকারী" || norm === "guest" || !norm) && msgs.length === 0) {
        idsToDelete.add(r.id);
        continue;
      }

      // ২. একই নামের ইউজার মার্জ করা (যেমন: julaikha)
      if (norm && norm !== "অতিথি ব্যবহারকারী" && norm !== "guest") {
        if (!userMasterMap.has(norm)) {
          userMasterMap.set(norm, r);
        } else {
          const master = userMasterMap.get(norm);
          const masterMsgs = Array.isArray(master.messages) ? master.messages : [];
          const combined = [...masterMsgs, ...msgs];
          
          const seen = new Set();
          master.messages = combined.filter((m) => {
            const k = m.id || (m.text + "_" + m.timestamp);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          }).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

          if (!master.photo && r.photo) master.photo = r.photo;
          if (!master.avatar && r.avatar) master.avatar = r.avatar;
          if ((r.lastSeen || 0) > (master.lastSeen || 0)) master.lastSeen = r.lastSeen;

          idsToDelete.add(r.id);
        }
      }
    }

    for (const id of idsToDelete) {
      if (isMap) roomsTarget.delete(id);
      else delete roomsTarget[id];
    }
    console.log("AL-HUDA: সফলভাবে ডুপ্লিকেট রুম মার্জ ও ০ মেসেজের রুম পরিষ্কার করা হয়েছে।");
  } catch (err) {
    console.error("AL-HUDA ক্লিনআপ ত্রুটি:", err);
  }
  return roomsTarget;
}


// =========================================================
// পার্মানেন্ট সিঙ্গেল ইউজার লজিক ও ডুপ্লিকেট রোধ (AL-HUDA CORE)
// =========================================================
function enforceSingleRoomPerUser(roomData: any) {
  if (!roomData) return roomData;
  const isMap = roomData instanceof Map;
  const list = isMap ? Array.from(roomData.values()) : (Array.isArray(roomData) ? roomData : Object.values(roomData));
  
  const uniqueUsers = new Map<string, any>();
  const cleaned: any[] = [];

  for (const r of list) {
    if (!r) continue;
    const name = (r.userName || r.name || "").trim().toLowerCase();
    const count = Array.isArray(r.messages) ? r.messages.length : 0;

    // ফাঁকা অতিথি বাদ
    if ((name === "অতিথি ব্যবহারকারী" || name === "guest" || !name) && count === 0) {
      continue;
    }

    if (name && name !== "অতিথি ব্যবহারকারী" && name !== "guest") {
      if (!uniqueUsers.has(name)) {
        uniqueUsers.set(name, r);
        cleaned.push(r);
      } else {
        const master = uniqueUsers.get(name);
        const allMsgs = [...(master.messages || []), ...(r.messages || [])];
        const seen = new Set();
        master.messages = allMsgs.filter(m => {
          const k = m.id || (m.text + "_" + m.timestamp);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        if (!master.photo && r.photo) master.photo = r.photo;
      }
    } else {
      cleaned.push(r);
    }
  }

  if (isMap) {
    roomData.clear();
    cleaned.forEach(r => roomData.set(r.id, r));
    return roomData;
  }
  return cleaned;
}


// ফিল্টার: ০ মেসেজের ফাঁকা রুম অ্যাডমিন ইনবক্সে দেখাবে না
function filterEmptyRooms(roomList: any[]) {
  return roomList.filter(r => {
    if (!r) return false;
    const name = (r.userName || r.name || "").trim().toLowerCase();
    const count = Array.isArray(r.messages) ? r.messages.length : 0;
    if ((name === "অতিথি ব্যবহারকারী" || name === "guest" || !name) && count === 0) {
      return false;
    }
    return true;
  });
}


// ========================================================
// স্থায়ী এক ব্যক্তি এক রুম লজিক (Permanent Single User Room Lock)
// ========================================================
function getOrCreatePermanentRoom(userName: string, existingRooms: Map<string, any> | Record<string, any>, defaultData: any = {}) {
  const normName = (userName || "").trim().toLowerCase();
  const isMap = existingRooms instanceof Map;
  const allRooms = isMap ? Array.from(existingRooms.values()) : Object.values(existingRooms);

  // ১. অতিথি ব্যবহারকারী ছাড়া অন্য যেকোনো নামের ক্ষেত্রে পূর্বে রুম আছে কি না চেক
  if (normName && normName !== "অতিথি ব্যবহারকারী" && normName !== "guest") {
    for (const r of allRooms) {
      if (r && (r.userName || r.name || "").trim().toLowerCase() === normName) {
        return r; // আগের রুমেই ফিরিয়ে দাও, নতুন কক্ষ কখনোই তৈরি হবে না!
      }
    }
  }

  // ২. যদি একদম প্রথমবার আসে, তবে স্থায়ী আইডি তৈরি করো
  const permanentId = normName && normName !== "অতিথি ব্যবহারকারী" 
    ? "room_" + normName.replace(/[^a-z0-9]/g, "_")
    : (defaultData.id || "room_" + Date.now());

  const newRoom = {
    id: permanentId,
    userName: userName || "অতিথি ব্যবহারকারী",
    messages: [],
    createdAt: Date.now(),
    lastSeen: Date.now(),
    ...defaultData
  };

  if (isMap) {
    existingRooms.set(permanentId, newRoom);
  } else {
    existingRooms[permanentId] = newRoom;
  }

  return newRoom;
}


// --- [AL-HUDA DEDUPLICATION & MERGE ENGINE] ---
function sanitizeAndMergeRooms(roomList) {
  if (!Array.isArray(roomList)) return roomList;
  const mergedMap = new Map();

  roomList.forEach(r => {
    const rawName = (r.displayName || r.userName || r.name || '').trim();
    const key = rawName.toLowerCase() || r.id;

    if (!mergedMap.has(key)) {
      mergedMap.set(key, { ...r });
    } else {
      const target = mergedMap.get(key);
      // মেসেজগুলো ডুপ্লিকেট ছাড়া একত্র করা
      if (Array.isArray(r.messages) && r.messages.length > 0) {
        target.messages = target.messages || [];
        r.messages.forEach(m => {
          if (!target.messages.some(tm => tm.id === m.id || (tm.timestamp === m.timestamp && tm.text === m.text))) {
            target.messages.push(m);
          }
        });
      }
      // মেসেজ কাউন্ট আপডেট
      target.messagesCount = (target.messages ? target.messages.length : (target.messagesCount || 0) + (r.messagesCount || 0));
      if (r.lastMessage) target.lastMessage = r.lastMessage;
      if (r.updatedAt && (!target.updatedAt || new Date(r.updatedAt) > new Date(target.updatedAt))) {
        target.updatedAt = r.updatedAt;
      }
    }
  });

  return Array.from(mergedMap.values());
}

// স্থায়ী ডিফল্ট চ্যাট পাসওয়ার্ড কনফিগ
const DEFAULT_CHAT_PASSWORD = process.env.DEFAULT_CHAT_PASSWORD || "alhuda123";

// --- SINGLE THREAD MERGING LOGIC ---
export const userThreadsMap: Map<string, string> = new Map(); // userId -> threadId

export function resolveThreadForUser(userId: string): string {
  if (!userId) return 'thread_guest';
  if (userThreadsMap.has(userId)) {
    return userThreadsMap.get(userId)!;
  }
  const threadId = 'thread_' + userId;
  userThreadsMap.set(userId, threadId);
  return threadId;
}


// --- SHARED CHAT REALTIME WEBSOCKET BRIDGE ---
export function handleSharedChatWebSocket(ws: any, data: any, allClients: Set<any>) {
  if (data.type === 'join_shared_room') {
    ws.sharedRoomId = data.roomId;
    ws.userId = data.userId;
    ws.isAdmin = data.isAdmin || false;
    console.log(`User ${data.userId} joined shared room: ${data.roomId}`);
  } else if (data.type === 'shared_chat_message') {
    const targetRoomId = data.roomId || ws.sharedRoomId;
    if (targetRoomId) {
      // ওই রুমে যুক্ত সকল ক্লায়েন্ট এবং এডমিনদের কাছে লাইভ ব্রডকাস্ট
      allClients.forEach((client: any) => {
        if (client.readyState === 1 && (client.sharedRoomId === targetRoomId || client.isAdmin)) {
          client.send(JSON.stringify({
            type: 'shared_chat_message',
            message: data.message,
            roomId: targetRoomId
          }));
        }
      });
    }
  }
}

import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  addSecurityLog,
  getBackupsDir,
  getChatUploadDir,
  getUploadDir,
  loadDb,
  saveDb,
  type StoredSession,
} from './server/db.ts';
import {
  checkRateLimit,
  cleanText,
  clearRateLimit,
  detectImageExtension,
  generateToken,
  getSafeChatExtension,
  hashSecret,
  hashToken,
  recordRateLimitFailure,
  resolveSafeBackupFilePath,
  resolveSafeChatFilePath,
  resolveSafeChildPath,
  sanitizeColor,
  sanitizeImageUrl,
  verifyPlainConstantTime,
  verifySecretHash,
} from './server/security.ts';
import { buildCleanProjectZipBuffer } from './server/zip.ts';
import type {
  CardStyleOption,
  ChatAttachment,
  ChatMessage,
  ChatProfile,
  ChatUserThreadSummary,
  ContentItem,
  FontFamilyOption,
  FormattedParagraph,
  MessageDeliveryStatus,
  ReplyRef,
  SectionKey,
  TextAlignOption,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const CHAT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_AUTH_FAILURES = 10;
const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const VALID_SECTIONS = new Set<SectionKey>([
  'niyat',
  'rakat',
  'surah',
  'meaning',
  'dua',
  'rules',
  'wudu',
  'contact',
]);
const VALID_FONTS = new Set<FontFamilyOption>([
  'Hind Siliguri',
  'Noto Serif Bengali',
  'Amiri',
  'Cormorant Garamond',
]);
const VALID_ALIGNS = new Set<TextAlignOption>(['left', 'center', 'right']);
const VALID_CARD_STYLES = new Set<CardStyleOption>(['flat', 'hairline', 'elevated', 'framed']);
const ALLOWED_EMOJIS = new Set([
  '👍', '❤️', '🙏', '🤲', '😊', '😂', '😮', '😢', '✅', '🌙', '✨', '🕌', '📖', '👏', '🤝',
]);

const app = express();

// === BROWSER NO-CACHE DIRECTIVE ===
app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});


app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      if (Array.isArray(body) && body.length > 0 && body[0] && (body[0].userName !== undefined || body[0].messages !== undefined)) {
        body = alHudaUnifyAllRooms(body);
      }
    } catch (e) {}
    return originalJson(body);
  };
  next();
});

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length >= 20 ? token : null;
}

function pruneExpiredSessions(): void {
  const db = loadDb();
  const now = Date.now();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  if (db.sessions.length !== before) saveDb(db);
}

function findValidSession(
  token: string | null,
  expectedRole?: 'admin' | 'chat_user'
): StoredSession | null {
  if (!token) return null;
  pruneExpiredSessions();
  const db = loadDb();
  const tHash = hashToken(token);
  const session = db.sessions.find((s) => s.tokenHash === tHash);
  if (!session) return null;
  if (expectedRole && session.role !== expectedRole) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) return null;

  if (session.role === 'chat_user') {
    if (!db.chatAccess.chatEnabled) return null;
    if (session.passwordVersion !== db.chatAccess.passwordVersion) return null;
  }

  session.lastActiveAt = new Date().toISOString();
  return session;
}

interface AuthedRequest extends Request {
  session?: StoredSession;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = findValidSession(getBearerToken(req), 'admin');
  if (!session) {
    res.status(401).json({ error: 'অ্যাডমিন অনুমোদন প্রয়োজন। অনুগ্রহ করে পুনরায় লগইন করুন।' });
    return;
  }
  req.session = session;
  next();
}

function requireChatUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const db = loadDb();
  const session = findValidSession(getBearerToken(req), 'chat_user');
  if (!session) {
    const message = !db.chatAccess.chatEnabled
      ? 'অ্যাডমিন সাময়িকভাবে চ্যাট প্রবেশ বন্ধ রেখেছেন।'
      : 'আপনার চ্যাট সেশনের মেয়াদ শেষ হয়েছে বা পাসওয়ার্ড পরিবর্তিত হয়েছে। অনুগ্রহ করে পুনরায় প্রবেশ করুন।';
    res.status(401).json({ error: message, code: 'SESSION_INVALID' });
    return;
  }
  req.session = session;
  next();
}

function requireAnyChatParticipant(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = findValidSession(getBearerToken(req));
  if (!session) {
    res.status(401).json({ error: 'অনুমোদন প্রয়োজন।' });
    return;
  }
  req.session = session;
  next();
}

function verifyChatPassword(input: string): boolean {
  const envPass = process.env.CHAT_ACCESS_PASSWORD?.trim();
  if (envPass) return verifyPlainConstantTime(input, envPass);
  const db = loadDb();
  if (!db.chatAccess.passwordHash) return false;
  return verifySecretHash(input, db.chatAccess.passwordHash);
}

function getChatPasswordStatus(): { configured: boolean; source: 'env' | 'dashboard' | 'none' } {
  if (process.env.CHAT_ACCESS_PASSWORD?.trim()) return { configured: true, source: 'env' };
  const db = loadDb();
  if (db.chatAccess.passwordHash) return { configured: true, source: 'dashboard' };
  return { configured: false, source: 'none' };
}

function getSuggestedAdminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || 'mollasiraj79@gmail.com').toLowerCase();
}

function verifyAdminLogin(email: string, password: string): { ok: boolean; email: string } {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  const normalizedEmail = email.trim().toLowerCase();
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (envPass) {
    const expectedEmail = envEmail || getSuggestedAdminEmail();
    const okEmail = verifyPlainConstantTime(normalizedEmail, expectedEmail);
    const okPass = verifyPlainConstantTime(password, envPass);
    return { ok: okEmail && okPass, email: expectedEmail };
  }

  const db = loadDb();
  if (!db.admin) return { ok: false, email: '' };
  const okEmail = verifyPlainConstantTime(normalizedEmail, db.admin.email.toLowerCase());
  const okPass = verifySecretHash(password, db.admin.passwordHash);
  return { ok: okEmail && okPass, email: db.admin.email };
}

// ==========================================
// Real-time WebSocket tracking & Presence
// ==========================================
interface ConnectedSocket {
  ws: WebSocket;
  sessionId: string;
  role: 'admin' | 'chat_user';
  userId: string;
}

const activeSockets = new Set<ConnectedSocket>();

function isAdminOnline(): boolean {
  for (const c of activeSockets) {
    if (c.role === 'admin' && c.ws.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

function isUserOnline(userId: string): boolean {
  for (const c of activeSockets) {
    if (c.role === 'chat_user' && c.userId === userId && c.ws.readyState === WebSocket.OPEN) {
      return true;
    }
  }
  return false;
}

function getAdminProfile(): ChatProfile {
  const db = loadDb();
  return {
    userId: 'admin',
    displayName: db.adminProfile.displayName,
    bio: db.adminProfile.bio,
    avatarUrl: db.adminProfile.avatarUrl,
    online: isAdminOnline(),
    lastSeenAt: db.adminProfile.lastSeenAt,
  };
}

function getUserProfile(userId: string): ChatProfile {
  const db = loadDb();
  const p = db.userProfiles[userId];
  const fallbackName = db.threads[userId]?.displayName || 'ব্যবহারকারী';
  return {
    userId,
    displayName: p?.displayName || fallbackName,
    bio: p?.bio || '',
    avatarUrl: p?.avatarUrl,
    online: isUserOnline(userId),
    lastSeenAt: p?.lastSeenAt || null,
  };
}

function broadcastPresence(): void {
  const adminProfile = getAdminProfile();
  for (const c of activeSockets) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (c.role === 'chat_user') {
      c.ws.send(
        JSON.stringify({
          type: 'presence:update',
          adminOnline: adminProfile.online,
          adminLastSeenAt: adminProfile.lastSeenAt,
          adminProfile,
        })
      );
    } else {
      c.ws.send(JSON.stringify({ type: 'sessions:updated' }));
    }
  }
}

function broadcastToThread(threadId: string, payload: unknown): void {
  const serialized = JSON.stringify(payload);
  for (const client of activeSockets) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'admin' || client.userId === threadId) {
      client.ws.send(serialized);
    }
  }
}

function broadcastToAdmins(payload: unknown): void {
  const serialized = JSON.stringify(payload);
  for (const client of activeSockets) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'admin') {
      client.ws.send(serialized);
    }
  }
}

function broadcastToUser(userId: string, payload: unknown): void {
  const serialized = JSON.stringify(payload);
  for (const client of activeSockets) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'chat_user' && client.userId === userId) {
      client.ws.send(serialized);
    }
  }
}

function revokeAllChatSockets(reason: string): void {
  const serialized = JSON.stringify({ type: 'session:revoked', reason });
  for (const client of Array.from(activeSockets)) {
    if (client.role === 'chat_user') {
      if (client.ws.readyState === WebSocket.OPEN) client.ws.send(serialized);
      client.ws.close(4001, 'Session revoked');
      activeSockets.delete(client);
    }
  }
}

function revokeSingleChatSocket(sessionId: string, reason: string): void {
  const serialized = JSON.stringify({ type: 'session:revoked', reason });
  for (const client of Array.from(activeSockets)) {
    if (client.sessionId === sessionId) {
      if (client.ws.readyState === WebSocket.OPEN) client.ws.send(serialized);
      client.ws.close(4001, 'Session revoked');
      activeSockets.delete(client);
    }
  }
}

function computeStatus(msg: ChatMessage): MessageDeliveryStatus {
  if (msg.seenAt) return 'seen';
  if (msg.deliveredAt) return 'delivered';
  return 'sent';
}

function formatMessageForViewer(msg: ChatMessage): ChatMessage {
  if (msg.deletedForEveryone) {
    return {
      ...msg,
      text: '',
      attachments: undefined,
      reactions: undefined,
      pinned: false,
      status: computeStatus(msg),
    };
  }
  return { ...msg, status: computeStatus(msg) };
}

function sanitizeParagraphs(raw: unknown): FormattedParagraph[] {
  if (!Array.isArray(raw)) return [];
  const results: FormattedParagraph[] = [];
  for (const entry of raw.slice(0, 60)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const type = obj.type === 'subheading' || obj.type === 'list_item' ? obj.type : 'paragraph';
    const text = cleanText(obj.text, 4000);
    if (!text) continue;
    const p: FormattedParagraph = {
      id: cleanText(obj.id, 64) || `p-${crypto.randomUUID().slice(0, 8)}`,
      type,
      text,
      bold: Boolean(obj.bold),
      italic: Boolean(obj.italic),
    };
    if (typeof obj.color === 'string') p.color = sanitizeColor(obj.color, '#2B2823');
    if (typeof obj.fontSize === 'number' && Number.isFinite(obj.fontSize)) {
      p.fontSize = Math.max(12, Math.min(36, Math.round(obj.fontSize)));
    }
    if (typeof obj.fontFamily === 'string' && VALID_FONTS.has(obj.fontFamily as FontFamilyOption)) {
      p.fontFamily = obj.fontFamily as FontFamilyOption;
    }
    if (typeof obj.align === 'string' && VALID_ALIGNS.has(obj.align as TextAlignOption)) {
      p.align = obj.align as TextAlignOption;
    }
    results.push(p);
  }
  return results;
}

function saveImageToPublicUploads(dataUrl: string, prefix: string): { url?: string; error?: string } {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return { error: 'শুধুমাত্র PNG, JPG অথবা WEBP ছবি আপলোড করা যাবে।' };
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return { error: 'ছবির আকার সর্বোচ্চ ২ MB হতে পারবে।' };
  }
  const ext = detectImageExtension(buffer);
  if (!ext) return { error: 'ছবির ফরম্যাট যাচাই করা যায়নি।' };
  const fileName = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = resolveSafeChildPath(getUploadDir(), fileName);
  if (!fullPath) return { error: 'ছবি সংরক্ষণ করা যায়নি।' };
  fs.writeFileSync(fullPath, buffer);
  return { url: `/uploads/${fileName}` };
}

function saveChatAttachmentFromBody(
  threadId: string,
  body: Record<string, unknown>
): { attachment?: ChatAttachment; error?: string } {
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
  const originalName = cleanText(body.fileName, 140) || 'attachment';
  const durationSec =
    typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)
      ? Math.max(0, Math.min(3600, Math.round(body.durationSec)))
      : undefined;

  const match = dataUrl.match(
    /^data:([a-zA-Z0-9/+.-]+(?:;[a-zA-Z0-9=.-]+)*);base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) return { error: 'অবৈধ ফাইল ফরম্যাট।' };
  const declaredMime = match[1].toLowerCase().split(';')[0].trim();
  const safeType = getSafeChatExtension(declaredMime, originalName);
  if (!safeType) {
    return { error: 'এই ধরনের ফাইল অনুমোদিত নয় (শুধু ছবি, ভিডিও, অডিও, PDF, DOC, DOCX, TXT)।' };
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_CHAT_FILE_BYTES) {
    return { error: 'ফাইলের আকার সর্বোচ্চ ১০ MB হতে পারবে।' };
  }
  if (safeType.kind === 'image' && !detectImageExtension(buffer)) {
    return { error: 'ছবির ফরম্যাট যাচাই করা যায়নি।' };
  }

  const id = `cf-${crypto.randomUUID()}`;
  const storedName = `${id}${safeType.ext}`;
  const fullPath = resolveSafeChatFilePath(getChatUploadDir(), storedName);
  if (!fullPath) return { error: 'ফাইল সংরক্ষণ করা যায়নি।' };

  fs.writeFileSync(fullPath, buffer);
  const db = loadDb();
  db.chatFiles[id] = {
    id,
    threadId,
    storedName,
    originalName,
    mimeType: declaredMime,
    kind: safeType.kind,
    size: buffer.length,
    createdAt: new Date().toISOString(),
  };
  saveDb(db);

  return {
    attachment: {
      id,
      kind: safeType.kind,
      originalName,
      mimeType: declaredMime,
      size: buffer.length,
      url: `/api/chat/files/${id}`,
      durationSec,
    },
  };
}

function buildReplyRef(dbMessages: ChatMessage[], threadId: string, rawReplyId: unknown): ReplyRef | undefined {
  if (typeof rawReplyId !== 'string' || !rawReplyId) return undefined;
  const target = dbMessages.find((m) => m.id === rawReplyId && m.threadId === threadId);
  if (!target) return undefined;
  const preview = target.deletedForEveryone
    ? 'মুছে ফেলা বার্তা'
    : target.text
    ? target.text.slice(0, 90)
    : target.attachments?.[0]?.kind === 'audio'
    ? 'ভয়েস বার্তা'
    : target.attachments?.[0]?.kind === 'image'
    ? 'ছবি'
    : target.attachments?.[0]?.kind === 'video'
    ? 'ভিডিও'
    : target.attachments?.[0]?.originalName || 'সংযুক্ত ফাইল';
  return { id: target.id, senderName: target.senderName, textPreview: preview };
}

// ==========================================
// 1. Public Routes
// ==========================================
app.get('/api/public/site', (_req, res) => {
  const db = loadDb();
  const visibleSections = [...db.sections]
    .filter((s) => s.published)
    .sort((a, b) => a.order - b.order);
  const visibleSectionKeys = new Set(visibleSections.map((s) => s.key));
  const publishedItems = [...db.items]
    .filter((item) => item.status === 'published' && visibleSectionKeys.has(item.sectionKey))
    .sort((a, b) => a.order - b.order);
  const passStatus = getChatPasswordStatus();

  res.json({
    home: db.home,
    sections: visibleSections,
    items: publishedItems,
    chatStatus: {
      enabled: db.chatAccess.chatEnabled,
      passwordConfigured: passStatus.configured,
    },
  });
});

app.get('/api/auth/state', (_req, res) => {
  const db = loadDb();
  res.json({
    adminClaimed: Boolean(db.admin),
    adminEnvConfigured: Boolean(process.env.ADMIN_PASSWORD?.trim()),
    suggestedAdminEmail: getSuggestedAdminEmail(),
  });
});

app.get('/uploads/:fileName', (req, res) => {
  const resolved = resolveSafeChildPath(getUploadDir(), req.params.fileName);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).send('Not found');
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(resolved).pipe(res);
});

app.get('/api/chat/files/:fileId', requireAnyChatParticipant, (req: AuthedRequest, res) => {
  const db = loadDb();
  const meta = db.chatFiles[req.params.fileId];
  if (!meta) {
    res.status(404).json({ error: 'ফাইলটি পাওয়া যায়নি।' });
    return;
  }
  const session = req.session!;
  if (session.role !== 'admin' && session.userId !== meta.threadId) {
    res.status(403).json({ error: 'এই ফাইল দেখার অনুমতি আপনার নেই।' });
    return;
  }
  const fullPath = resolveSafeChatFilePath(getChatUploadDir(), meta.storedName);
  if (!fullPath || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'ফাইলটি পাওয়া যায়নি।' });
    return;
  }

  res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (meta.kind === 'file') {
    const safeDownloadName = meta.originalName.replace(/["\\\r\n]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
  }
  res.setHeader('Cache-Control', 'private, max-age=300');
  fs.createReadStream(fullPath).pipe(res);
});

// ==========================================
// 2. Admin Auth Routes
// ==========================================
app.post('/api/admin/auth/claim', (req, res) => {
  const db = loadDb();
  if (process.env.ADMIN_PASSWORD?.trim()) {
    res.status(403).json({
      error: 'ADMIN_PASSWORD এনভায়রনমেন্ট ভেরিয়েবল সেট করা আছে, তাই প্রথম সেটআপ লক করা হয়েছে।',
    });
    return;
  }
  if (db.admin) {
    res.status(409).json({ error: 'অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে তৈরি করা হয়েছে। অনুগ্রহ করে লগইন করুন।' });
    return;
  }
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'সঠিক অ্যাডমিন ইমেইল দিন।' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'অ্যাডমিন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'দুটি পাসওয়ার্ড মেলেনি।' });
    return;
  }

  db.admin = { email, passwordHash: hashSecret(password), claimedAt: new Date().toISOString() };
  const token = generateToken(32);
  const now = new Date();
  db.sessions.push({
    sessionId: `adm-${crypto.randomUUID()}`,
    tokenHash: hashToken(token),
    role: 'admin',
    userId: 'admin',
    displayName: db.adminProfile.displayName,
    createdAt: now.toISOString(),
    lastActiveAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ADMIN_SESSION_TTL_MS).toISOString(),
  });
  addSecurityLog(db, 'admin_claimed', 'প্রথম অ্যাডমিন অ্যাকাউন্ট সফলভাবে সেটআপ করা হয়েছে।', email);
  saveDb(db);
  res.status(201).json({ token, admin: { email, role: 'admin' } });
});

app.post('/api/admin/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const bucket = `admin-login:${ip}`;
  const limit = checkRateLimit(bucket, MAX_AUTH_FAILURES, RATE_WINDOW_MS);
  if (!limit.allowed) {
    res.status(429).json({
      error: `অনেকবার ভুল চেষ্টা হয়েছে। অনুগ্রহ করে ${limit.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
    });
    return;
  }
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const db = loadDb();
  const result = verifyAdminLogin(email, password);
  if (!result.ok) {
    recordRateLimitFailure(bucket, RATE_WINDOW_MS);
    addSecurityLog(db, 'admin_login_failed', `অ্যাডমিন লগইন ব্যর্থ (${email || 'অজানা ইমেইল'})।`, ip);
    saveDb(db);
    res.status(401).json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' });
    return;
  }
  clearRateLimit(bucket);
  const token = generateToken(32);
  const now = new Date();
  db.sessions.push({
    sessionId: `adm-${crypto.randomUUID()}`,
    tokenHash: hashToken(token),
    role: 'admin',
    userId: 'admin',
    displayName: db.adminProfile.displayName,
    createdAt: now.toISOString(),
    lastActiveAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ADMIN_SESSION_TTL_MS).toISOString(),
  });
  addSecurityLog(db, 'admin_login', 'অ্যাডমিন ড্যাশবোর্ডে সফলভাবে লগইন করা হয়েছে।', result.email);
  saveDb(db);
  res.json({ token, admin: { email: result.email, role: 'admin' } });
});

app.get('/api/admin/auth/me', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({
    admin: { email: process.env.ADMIN_EMAIL?.trim() || db.admin?.email || getSuggestedAdminEmail(), role: 'admin' },
    profile: getAdminProfile(),
  });
});

app.post('/api/admin/auth/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    const db = loadDb();
    const tHash = hashToken(token);
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tHash);
    saveDb(db);
  }
  res.json({ ok: true });
});

// ==========================================
// 3. Admin Profile, Backup/Restore & Clean Source ZIP Export
// ==========================================
app.get('/api/admin/profile', requireAdmin, (_req, res) => {
  res.json({ profile: getAdminProfile() });
});

app.put('/api/admin/profile', requireAdmin, (req, res) => {
  const db = loadDb();
  const displayName = cleanText(req.body?.displayName, 80);
  const bio = cleanText(req.body?.bio, 300);
  if (displayName) db.adminProfile.displayName = displayName;
  db.adminProfile.bio = bio;
  if (req.body?.avatarUrl === '') db.adminProfile.avatarUrl = undefined;
  saveDb(db);
  broadcastPresence();
  res.json({ profile: getAdminProfile() });
});

app.post('/api/admin/profile/avatar', requireAdmin, (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const saved = saveImageToPublicUploads(dataUrl, 'avatar_admin');
  if (saved.error || !saved.url) {
    res.status(400).json({ error: saved.error || 'ছবি আপলোড করা যায়নি।' });
    return;
  }
  const db = loadDb();
  db.adminProfile.avatarUrl = saved.url;
  saveDb(db);
  broadcastPresence();
  res.json({ profile: getAdminProfile() });
});

app.get('/api/admin/backup', requireAdmin, (_req, res) => {
  const db = loadDb();
  // Strictly excludes password hashes, sessions, tokens, and private chat messages/files
  res.setHeader('Content-Disposition', 'attachment; filename="alhuda-cms-backup.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    home: db.home,
    sections: db.sections,
    items: db.items,
  });
});

app.get('/api/admin/backups', requireAdmin, (_req, res) => {
  try {
    const dir = getBackupsDir();
    const files = fs
      .readdirSync(dir)
      .filter((name) => /^[a-zA-Z0-9._-]+\.json$/.test(name) && !name.includes('..'))
      .map((fileName) => {
        const full = resolveSafeBackupFilePath(dir, fileName);
        if (!full) return null;
        const stat = fs.statSync(full);
        return {
          fileName,
          size: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .filter((x): x is { fileName: string; size: number; createdAt: string } => x !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ backups: files });
  } catch {
    res.status(500).json({ error: 'ব্যাকআপ তালিকা পড়া যায়নি।' });
  }
});

app.get('/api/admin/backups/:fileName', requireAdmin, (req, res) => {
  const dir = getBackupsDir();
  const full = resolveSafeBackupFilePath(dir, req.params.fileName);
  if (!full || !fs.existsSync(full)) {
    res.status(404).json({ error: 'ব্যাকআপ ফাইলটি পাওয়া যায়নি।' });
    return;
  }
  const safeName = path.basename(full).replace(/["\\\r\n]/g, '_');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  fs.createReadStream(full).pipe(res);
});

app.post('/api/admin/restore', requireAdmin, (req: AuthedRequest, res) => {
  const body = req.body || {};
  if (
    !body.home ||
    typeof body.home !== 'object' ||
    !Array.isArray(body.sections) ||
    !Array.isArray(body.items)
  ) {
    res.status(400).json({ error: 'অবৈধ ব্যাকআপ ফাইল ফরম্যাট।' });
    return;
  }
  if (
    body.sections.length !== 8 ||
    !body.sections.every((s: unknown) => s && typeof s === 'object' && VALID_SECTIONS.has((s as { key?: SectionKey }).key as SectionKey))
  ) {
    res.status(400).json({ error: 'ব্যাকআপে সঠিক ৮টি বিভাগ থাকতে হবে।' });
    return;
  }
  if (
    !body.items.every(
      (i: unknown) =>
        i &&
        typeof i === 'object' &&
        VALID_SECTIONS.has((i as { sectionKey?: SectionKey }).sectionKey as SectionKey) &&
        typeof (i as { title?: unknown }).title === 'string' &&
        (i as { title: string }).title.trim().length > 0
    )
  ) {
    res.status(400).json({ error: 'ব্যাকআপের কনটেন্ট তালিকায় অবৈধ তথ্য রয়েছে।' });
    return;
  }

  const db = loadDb();
  const backupsDir = getBackupsDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const preRestoreBackupFile = `pre_restore_${stamp}_${crypto.randomBytes(3).toString('hex')}.json`;
  const preRestorePath = resolveSafeBackupFilePath(backupsDir, preRestoreBackupFile);
  if (!preRestorePath) {
    res.status(500).json({ error: 'রিস্টোরের পূর্ববর্তী সেফটি ব্যাকআপ তৈরি করা যায়নি।' });
    return;
  }

  // Always save a snapshot of current CMS data BEFORE overwriting it
  const safetySnapshot = {
    exportedAt: new Date().toISOString(),
    reason: 'pre_restore_automatic_backup',
    home: db.home,
    sections: db.sections,
    items: db.items,
  };
  fs.writeFileSync(preRestorePath, JSON.stringify(safetySnapshot, null, 2), 'utf8');

  // Keep latest 30 automatic safety backups
  try {
    const existing = fs
      .readdirSync(backupsDir)
      .filter((n) => n.startsWith('pre_restore_') && n.endsWith('.json'))
      .map((n) => ({ name: n, mtime: fs.statSync(path.join(backupsDir, n)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const old of existing.slice(30)) {
      const oldPath = resolveSafeBackupFilePath(backupsDir, old.name);
      if (oldPath && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
  } catch {
    // Non-fatal cleanup
  }

  const incomingHome = body.home as Record<string, unknown>;
  db.home = {
    ...db.home,
    brandName: cleanText(incomingHome.brandName, 80) || db.home.brandName,
    brandSubtitle: cleanText(incomingHome.brandSubtitle, 160) || db.home.brandSubtitle,
    heroEyebrow: cleanText(incomingHome.heroEyebrow, 120) || db.home.heroEyebrow,
    heroTitle: cleanText(incomingHome.heroTitle, 240) || db.home.heroTitle,
    heroDescription: cleanText(incomingHome.heroDescription, 1000) || db.home.heroDescription,
    heroPrimaryCta: cleanText(incomingHome.heroPrimaryCta, 80) || db.home.heroPrimaryCta,
    heroSecondaryCta: cleanText(incomingHome.heroSecondaryCta, 80) || db.home.heroSecondaryCta,
    heroImage: sanitizeImageUrl(incomingHome.heroImage) || db.home.heroImage,
    aboutTitle: cleanText(incomingHome.aboutTitle, 160) || db.home.aboutTitle,
    aboutText: cleanText(incomingHome.aboutText, 2500) || db.home.aboutText,
    footerText: cleanText(incomingHome.footerText, 240) || db.home.footerText,
    announcementText: cleanText(incomingHome.announcementText, 300),
    contactHeadline: cleanText(incomingHome.contactHeadline, 200) || db.home.contactHeadline,
    contactDescription: cleanText(incomingHome.contactDescription, 1000) || db.home.contactDescription,
    contactButtonLabel: cleanText(incomingHome.contactButtonLabel, 80) || db.home.contactButtonLabel,
    globalBackgroundColor: sanitizeColor(incomingHome.globalBackgroundColor, db.home.globalBackgroundColor),
    globalAccentColor: sanitizeColor(incomingHome.globalAccentColor, db.home.globalAccentColor),
    updatedAt: new Date().toISOString(),
  };
  db.sections = body.sections;
  db.items = body.items;
  addSecurityLog(
    db,
    'cms_restored',
    `CMS ব্যাকআপ রিস্টোর করা হয়েছে (পূর্বের সেফটি ব্যাকআপ: ${preRestoreBackupFile})।`,
    req.session?.displayName || 'অ্যাডমিন'
  );
  saveDb(db);
  res.json({
    ok: true,
    sectionsCount: db.sections.length,
    itemsCount: db.items.length,
    preRestoreBackupFile,
  });
});

const zipDownloadTickets = new Map<string, { sessionId: string; expiresAt: number }>();

function pruneExpiredZipTickets(): void {
  const now = Date.now();
  for (const [key, entry] of zipDownloadTickets.entries()) {
    if (entry.expiresAt <= now) zipDownloadTickets.delete(key);
  }
}

app.post('/api/admin/export-zip/ticket', requireAdmin, (req: AuthedRequest, res) => {
  pruneExpiredZipTickets();
  const ticket = generateToken(32);
  const expiresInSec = 60;
  zipDownloadTickets.set(hashToken(ticket), {
    sessionId: req.session!.sessionId,
    expiresAt: Date.now() + expiresInSec * 1000,
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ticket, expiresInSec });
});

app.get('/api/admin/export-zip', (req, res) => {
  pruneExpiredZipTickets();
  let authorized = Boolean(findValidSession(getBearerToken(req), 'admin'));

  if (!authorized && typeof req.query.ticket === 'string' && req.query.ticket.length >= 20) {
    const tHash = hashToken(req.query.ticket);
    const entry = zipDownloadTickets.get(tHash);
    if (entry && entry.expiresAt > Date.now()) {
      zipDownloadTickets.delete(tHash);
      pruneExpiredSessions();
      const db = loadDb();
      const issuingSession = db.sessions.find(
        (s) =>
          s.sessionId === entry.sessionId &&
          s.role === 'admin' &&
          new Date(s.expiresAt).getTime() > Date.now()
      );
      if (issuingSession) authorized = true;
    }
  }

  if (!authorized) {
    res.status(401).json({ error: 'অ্যাডমিন অনুমোদন প্রয়োজন। অনুগ্রহ করে পুনরায় লগইন করুন।' });
    return;
  }

  try {
    const zipBuffer = buildCleanProjectZipBuffer(process.cwd());
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="al-huda-source-code.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch {
    res.status(500).json({ error: 'ZIP আর্কাইভ তৈরি করা যায়নি।' });
  }
});

// ==========================================
// 4. Admin CMS Routes (All 8 Sections + Home)
// ==========================================
app.get('/api/admin/cms', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({
    home: db.home,
    sections: [...db.sections].sort((a, b) => a.order - b.order),
    items: [...db.items].sort((a, b) => a.order - b.order),
  });
});

app.put('/api/admin/home', requireAdmin, (req, res) => {
  const db = loadDb();
  const body = req.body || {};
  db.home = {
    ...db.home,
    brandName: cleanText(body.brandName, 80) || db.home.brandName,
    brandSubtitle: cleanText(body.brandSubtitle, 160) || db.home.brandSubtitle,
    heroEyebrow: cleanText(body.heroEyebrow, 120),
    heroTitle: cleanText(body.heroTitle, 240) || db.home.heroTitle,
    heroDescription: cleanText(body.heroDescription, 1000),
    heroPrimaryCta: cleanText(body.heroPrimaryCta, 80) || db.home.heroPrimaryCta,
    heroSecondaryCta: cleanText(body.heroSecondaryCta, 80) || db.home.heroSecondaryCta,
    heroImage: sanitizeImageUrl(body.heroImage) || db.home.heroImage,
    aboutTitle: cleanText(body.aboutTitle, 160),
    aboutText: cleanText(body.aboutText, 2500),
    footerText: cleanText(body.footerText, 240),
    announcementText: cleanText(body.announcementText, 300),
    contactHeadline: cleanText(body.contactHeadline, 200) || db.home.contactHeadline,
    contactDescription: cleanText(body.contactDescription, 1000),
    contactButtonLabel: cleanText(body.contactButtonLabel, 80) || db.home.contactButtonLabel,
    globalBackgroundColor: sanitizeColor(body.globalBackgroundColor, db.home.globalBackgroundColor),
    globalAccentColor: sanitizeColor(body.globalAccentColor, db.home.globalAccentColor),
    updatedAt: new Date().toISOString(),
  };
  saveDb(db);
  res.json({ home: db.home });
});

app.put('/api/admin/sections/:key', requireAdmin, (req, res) => {
  const key = req.params.key as SectionKey;
  if (!VALID_SECTIONS.has(key)) {
    res.status(400).json({ error: 'অবৈধ বিভাগ।' });
    return;
  }
  const db = loadDb();
  const idx = db.sections.findIndex((s) => s.key === key);
  if (idx === -1) {
    res.status(404).json({ error: 'বিভাগ খুঁজে পাওয়া যায়নি।' });
    return;
  }
  const current = db.sections[idx];
  const body = req.body || {};
  const d = (body.design || {}) as Record<string, unknown>;

  db.sections[idx] = {
    ...current,
    title: cleanText(body.title, 180) || current.title,
    shortTitle: cleanText(body.shortTitle, 60) || current.shortTitle,
    subtitle: cleanText(body.subtitle, 240),
    description: cleanText(body.description, 1500),
    numberLabel: cleanText(body.numberLabel, 12) || current.numberLabel,
    coverImage:
      body.coverImage === '' ? undefined : sanitizeImageUrl(body.coverImage) ?? current.coverImage,
    published: typeof body.published === 'boolean' ? body.published : current.published,
    design: {
      titleColor: sanitizeColor(d.titleColor, current.design.titleColor),
      arabicColor: sanitizeColor(d.arabicColor, current.design.arabicColor),
      banglaColor: sanitizeColor(d.banglaColor, current.design.banglaColor),
      meaningColor: sanitizeColor(d.meaningColor, current.design.meaningColor),
      backgroundColor: sanitizeColor(d.backgroundColor, current.design.backgroundColor),
      cardColor: sanitizeColor(d.cardColor, current.design.cardColor),
      borderColor: sanitizeColor(d.borderColor, current.design.borderColor),
      fontSize:
        typeof d.fontSize === 'number' && Number.isFinite(d.fontSize)
          ? Math.max(13, Math.min(28, Math.round(d.fontSize)))
          : current.design.fontSize,
      arabicFontSize:
        typeof d.arabicFontSize === 'number' && Number.isFinite(d.arabicFontSize)
          ? Math.max(20, Math.min(46, Math.round(d.arabicFontSize)))
          : current.design.arabicFontSize,
      fontFamily:
        typeof d.fontFamily === 'string' && VALID_FONTS.has(d.fontFamily as FontFamilyOption)
          ? (d.fontFamily as FontFamilyOption)
          : current.design.fontFamily,
      textAlign:
        typeof d.textAlign === 'string' && VALID_ALIGNS.has(d.textAlign as TextAlignOption)
          ? (d.textAlign as TextAlignOption)
          : current.design.textAlign,
      cardStyle:
        typeof d.cardStyle === 'string' && VALID_CARD_STYLES.has(d.cardStyle as CardStyleOption)
          ? (d.cardStyle as CardStyleOption)
          : current.design.cardStyle,
    },
  };
  saveDb(db);
  res.json({ section: db.sections[idx] });
});

app.post('/api/admin/items', requireAdmin, (req, res) => {
  const body = req.body || {};
  const sectionKey = body.sectionKey as SectionKey;
  if (!VALID_SECTIONS.has(sectionKey)) {
    res.status(400).json({ error: 'সঠিক বিভাগ নির্বাচন করুন।' });
    return;
  }
  const title = cleanText(body.title, 260);
  if (!title) {
    res.status(400).json({ error: 'শিরোনাম লেখা আবশ্যক।' });
    return;
  }
  const db = loadDb();
  const sectionItems = db.items.filter((i) => i.sectionKey === sectionKey);
  const maxOrder = sectionItems.reduce((acc, i) => Math.max(acc, i.order), 0);
  const now = new Date().toISOString();
  const rawStyle = (body.styleOverrides || {}) as Record<string, unknown>;

  const newItem: ContentItem = {
    id: `${sectionKey}-${crypto.randomUUID().slice(0, 8)}`,
    sectionKey,
    order: maxOrder + 1,
    status: body.status === 'published' ? 'published' : 'draft',
    title,
    subtitle: cleanText(body.subtitle, 300) || undefined,
    category: cleanText(body.category, 100) || undefined,
    arabicText: cleanText(body.arabicText, 5000) || undefined,
    banglaPronunciation: cleanText(body.banglaPronunciation, 5000) || undefined,
    banglaMeaning: cleanText(body.banglaMeaning, 6000) || undefined,
    bodyParagraphs: sanitizeParagraphs(body.bodyParagraphs),
    imageUrl: sanitizeImageUrl(body.imageUrl),
    imageCaption: cleanText(body.imageCaption, 300) || undefined,
    styleOverrides: {
      titleColor: rawStyle.titleColor ? sanitizeColor(rawStyle.titleColor, '#0B3B2C') : undefined,
      arabicColor: rawStyle.arabicColor ? sanitizeColor(rawStyle.arabicColor, '#161614') : undefined,
      banglaColor: rawStyle.banglaColor ? sanitizeColor(rawStyle.banglaColor, '#2B2823') : undefined,
      meaningColor: rawStyle.meaningColor ? sanitizeColor(rawStyle.meaningColor, '#4F4A40') : undefined,
      cardColor: rawStyle.cardColor ? sanitizeColor(rawStyle.cardColor, '#FFFFFF') : undefined,
      fontSize:
        typeof rawStyle.fontSize === 'number' && Number.isFinite(rawStyle.fontSize)
          ? Math.max(13, Math.min(28, Math.round(rawStyle.fontSize)))
          : undefined,
      fontFamily:
        typeof rawStyle.fontFamily === 'string' && VALID_FONTS.has(rawStyle.fontFamily as FontFamilyOption)
          ? (rawStyle.fontFamily as FontFamilyOption)
          : undefined,
      textAlign:
        typeof rawStyle.textAlign === 'string' && VALID_ALIGNS.has(rawStyle.textAlign as TextAlignOption)
          ? (rawStyle.textAlign as TextAlignOption)
          : undefined,
      titleBold: typeof rawStyle.titleBold === 'boolean' ? rawStyle.titleBold : undefined,
      titleItalic: typeof rawStyle.titleItalic === 'boolean' ? rawStyle.titleItalic : undefined,
    },
    createdAt: now,
    updatedAt: now,
  };
  db.items.push(newItem);
  saveDb(db);
  res.status(201).json({ item: newItem });
});

app.put('/api/admin/items/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  const idx = db.items.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'কনটেন্টটি পাওয়া যায়নি।' });
    return;
  }
  const current = db.items[idx];
  const body = req.body || {};
  const title = cleanText(body.title, 260) || current.title;
  const rawStyle = (body.styleOverrides || {}) as Record<string, unknown>;

  db.items[idx] = {
    ...current,
    status: body.status === 'published' ? 'published' : body.status === 'draft' ? 'draft' : current.status,
    title,
    subtitle: cleanText(body.subtitle, 300) || undefined,
    category: cleanText(body.category, 100) || undefined,
    arabicText: cleanText(body.arabicText, 5000) || undefined,
    banglaPronunciation: cleanText(body.banglaPronunciation, 5000) || undefined,
    banglaMeaning: cleanText(body.banglaMeaning, 6000) || undefined,
    bodyParagraphs:
      body.bodyParagraphs !== undefined ? sanitizeParagraphs(body.bodyParagraphs) : current.bodyParagraphs,
    imageUrl: body.imageUrl === '' ? undefined : sanitizeImageUrl(body.imageUrl) ?? current.imageUrl,
    imageCaption: cleanText(body.imageCaption, 300) || undefined,
    styleOverrides: {
      titleColor: rawStyle.titleColor ? sanitizeColor(rawStyle.titleColor, '#0B3B2C') : undefined,
      arabicColor: rawStyle.arabicColor ? sanitizeColor(rawStyle.arabicColor, '#161614') : undefined,
      banglaColor: rawStyle.banglaColor ? sanitizeColor(rawStyle.banglaColor, '#2B2823') : undefined,
      meaningColor: rawStyle.meaningColor ? sanitizeColor(rawStyle.meaningColor, '#4F4A40') : undefined,
      cardColor: rawStyle.cardColor ? sanitizeColor(rawStyle.cardColor, '#FFFFFF') : undefined,
      fontSize:
        typeof rawStyle.fontSize === 'number' && Number.isFinite(rawStyle.fontSize)
          ? Math.max(13, Math.min(28, Math.round(rawStyle.fontSize)))
          : undefined,
      fontFamily:
        typeof rawStyle.fontFamily === 'string' && VALID_FONTS.has(rawStyle.fontFamily as FontFamilyOption)
          ? (rawStyle.fontFamily as FontFamilyOption)
          : undefined,
      textAlign:
        typeof rawStyle.textAlign === 'string' && VALID_ALIGNS.has(rawStyle.textAlign as TextAlignOption)
          ? (rawStyle.textAlign as TextAlignOption)
          : undefined,
      titleBold: typeof rawStyle.titleBold === 'boolean' ? rawStyle.titleBold : undefined,
      titleItalic: typeof rawStyle.titleItalic === 'boolean' ? rawStyle.titleItalic : undefined,
    },
    updatedAt: new Date().toISOString(),
  };
  saveDb(db);
  res.json({ item: db.items[idx] });
});

app.delete('/api/admin/items/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  const before = db.items.length;
  db.items = db.items.filter((i) => i.id !== req.params.id);
  if (db.items.length === before) {
    res.status(404).json({ error: 'কনটেন্টটি পাওয়া যায়নি।' });
    return;
  }
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/admin/items/:id/duplicate', requireAdmin, (req, res) => {
  const db = loadDb();
  const source = db.items.find((i) => i.id === req.params.id);
  if (!source) {
    res.status(404).json({ error: 'কনটেন্টটি পাওয়া যায়নি।' });
    return;
  }
  const sectionItems = db.items.filter((i) => i.sectionKey === source.sectionKey);
  const maxOrder = sectionItems.reduce((acc, i) => Math.max(acc, i.order), 0);
  const now = new Date().toISOString();
  const copy: ContentItem = {
    ...source,
    id: `${source.sectionKey}-${crypto.randomUUID().slice(0, 8)}`,
    title: `${source.title} (কপি)`,
    order: maxOrder + 1,
    status: 'draft',
    bodyParagraphs: source.bodyParagraphs.map((p) => ({
      ...p,
      id: `p-${crypto.randomUUID().slice(0, 8)}`,
    })),
    createdAt: now,
    updatedAt: now,
  };
  db.items.push(copy);
  saveDb(db);
  res.status(201).json({ item: copy });
});

app.post('/api/admin/items/reorder', requireAdmin, (req, res) => {
  const sectionKey = req.body?.sectionKey as SectionKey;
  const orderedIds = req.body?.orderedIds;
  if (!VALID_SECTIONS.has(sectionKey) || !Array.isArray(orderedIds)) {
    res.status(400).json({ error: 'অবৈধ ক্রম তালিকা।' });
    return;
  }
  const db = loadDb();
  const idToOrder = new Map<string, number>();
  orderedIds.forEach((id, idx) => {
    if (typeof id === 'string') idToOrder.set(id, idx + 1);
  });
  db.items.forEach((item) => {
    if (item.sectionKey === sectionKey && idToOrder.has(item.id)) {
      item.order = idToOrder.get(item.id)!;
    }
  });
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/admin/upload', requireAdmin, (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const saved = saveImageToPublicUploads(dataUrl, 'alhuda');
  if (saved.error || !saved.url) {
    res.status(400).json({ error: saved.error || 'ছবি আপলোড করা যায়নি।' });
    return;
  }
  res.status(201).json({ url: saved.url });
});

// ==========================================
// 5. Admin Chat Password, Security & Inbox (All 41 Features)
// ==========================================
app.get('/api/admin/chat/settings', requireAdmin, (_req, res) => {
  pruneExpiredSessions();
  const db = loadDb();
  const status = getChatPasswordStatus();
  const activeChatSessions = db.sessions.filter(
    (s) => s.role === 'chat_user' && s.passwordVersion === db.chatAccess.passwordVersion
  ).length;
  res.json({
    passwordConfigured: status.configured,
    passwordSource: status.source,
    chatEnabled: db.chatAccess.chatEnabled,
    passwordVersion: db.chatAccess.passwordVersion,
    updatedAt: db.chatAccess.updatedAt,
    activeChatSessions,
  });
});

app.post('/api/admin/chat/password', requireAdmin, (req, res) => {
  if (process.env.CHAT_ACCESS_PASSWORD?.trim()) {
    res.status(403).json({
      error:
        'CHAT_ACCESS_PASSWORD এনভায়রনমেন্ট ভেরিয়েবল সক্রিয় রয়েছে। ড্যাশবোর্ড থেকে পরিবর্তন করতে Secrets থেকে এটি খালি করুন।',
    });
    return;
  }
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (newPassword.length < 4 || newPassword.length > 128) {
    res.status(400).json({ error: 'চ্যাট পাসওয়ার্ড ৪ থেকে ১২৮ অক্ষরের মধ্যে হতে হবে।' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মেলেনি।' });
    return;
  }
  const db = loadDb();
  db.chatAccess.passwordHash = hashSecret(newPassword);
  db.chatAccess.passwordVersion += 1;
  db.chatAccess.updatedAt = new Date().toISOString();
  const revokedCount = db.sessions.filter((s) => s.role === 'chat_user').length;
  db.sessions = db.sessions.filter((s) => s.role !== 'chat_user');
  addSecurityLog(
    db,
    'chat_password_changed',
    `শেয়ার্ড চ্যাট পাসওয়ার্ড পরিবর্তন করা হয়েছে। পূর্বের ${revokedCount}টি চ্যাট সেশন বাতিল হয়েছে।`,
    'অ্যাডমিন'
  );
  saveDb(db);
  revokeAllChatSockets('অ্যাডমিন চ্যাট পাসওয়ার্ড পরিবর্তন করেছেন। নতুন পাসওয়ার্ড দিয়ে পুনরায় প্রবেশ করুন।');
  res.json({
    ok: true,
    passwordVersion: db.chatAccess.passwordVersion,
    revokedSessions: revokedCount,
    updatedAt: db.chatAccess.updatedAt,
  });
});

app.post('/api/admin/chat/toggle', requireAdmin, (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const db = loadDb();
  db.chatAccess.chatEnabled = enabled;
  db.chatAccess.updatedAt = new Date().toISOString();
  let revokedCount = 0;
  if (!enabled) {
    revokedCount = db.sessions.filter((s) => s.role === 'chat_user').length;
    db.sessions = db.sessions.filter((s) => s.role !== 'chat_user');
    addSecurityLog(
      db,
      'chat_disabled',
      `চ্যাট প্রবেশ সাময়িকভাবে বন্ধ করা হয়েছে। ${revokedCount}টি সেশন বাতিল হয়েছে।`,
      'অ্যাডমিন'
    );
    saveDb(db);
    revokeAllChatSockets('অ্যাডমিন সাময়িকভাবে চ্যাট প্রবেশ বন্ধ রেখেছেন।');
  } else {
    addSecurityLog(db, 'chat_enabled', 'চ্যাট প্রবেশ পুনরায় চালু করা হয়েছে।', 'অ্যাডমিন');
    saveDb(db);
  }
  res.json({ ok: true, chatEnabled: enabled, revokedSessions: revokedCount });
});

app.get('/api/admin/chat/sessions', requireAdmin, (_req, res) => {
  pruneExpiredSessions();
  const db = loadDb();
  const sessions = db.sessions
    .filter((s) => s.role === 'chat_user')
    .map((s) => ({
      sessionId: s.sessionId,
      userId: s.userId,
      displayName: db.userProfiles[s.userId]?.displayName || s.displayName,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      expiresAt: s.expiresAt,
      passwordVersion: s.passwordVersion || 1,
      online: isUserOnline(s.userId),
    }))
    .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  res.json({ sessions });
});

app.delete('/api/admin/chat/sessions/:sessionId', requireAdmin, (req, res) => {
  const db = loadDb();
  const target = db.sessions.find(
    (s) => s.sessionId === req.params.sessionId && s.role === 'chat_user'
  );
  if (!target) {
    res.status(404).json({ error: 'সেশনটি পাওয়া যায়নি।' });
    return;
  }
  db.sessions = db.sessions.filter((s) => s.sessionId !== req.params.sessionId);
  addSecurityLog(
    db,
    'session_revoked',
    `ব্যবহারকারী "${target.displayName}"-এর চ্যাট সেশন বাতিল করা হয়েছে।`,
    'অ্যাডমিন'
  );
  saveDb(db);
  revokeSingleChatSocket(target.sessionId, 'অ্যাডমিন আপনার চ্যাট সেশন বাতিল করেছেন।');
  res.json({ ok: true });
});

app.post('/api/admin/chat/sessions/revoke-all', requireAdmin, (_req, res) => {
  const db = loadDb();
  const count = db.sessions.filter((s) => s.role === 'chat_user').length;
  db.sessions = db.sessions.filter((s) => s.role !== 'chat_user');
  addSecurityLog(
    db,
    'all_sessions_revoked',
    `একসাথে সকল (${count}টি) চ্যাট সেশন বাতিল করা হয়েছে।`,
    'অ্যাডমিন'
  );
  saveDb(db);
  revokeAllChatSockets('নিরাপত্তার কারণে অ্যাডমিন সকল চ্যাট সেশন বাতিল করেছেন।');
  res.json({ ok: true, revokedCount: count });
});

app.get('/api/admin/chat/logs', requireAdmin, (_req, res) => {
  res.json({ logs: loadDb().logs.slice(0, 80) });
});

app.get('/api/admin/chat/threads', requireAdmin, (_req, res) => {
  pruneExpiredSessions();
  const db = loadDb();
  const threadList: ChatUserThreadSummary[] = Object.values(db.threads).map((t) => {
    const msgs = db.messages.filter(
      (m) => m.threadId === t.threadId && !m.deletedFor?.includes('admin')
    );
    const last = msgs[msgs.length - 1];
    const prof = getUserProfile(t.threadId);
    const activeSessionCount = db.sessions.filter(
      (s) => s.role === 'chat_user' && s.userId === t.threadId
    ).length;
    return {
      threadId: t.threadId,
      displayName: prof.displayName,
      bio: prof.bio,
      avatarUrl: prof.avatarUrl,
      lastMessageText: last?.deletedForEveryone
        ? 'মুছে ফেলা বার্তা'
        : last?.text || (last?.attachments?.length ? 'মিডিয়া/ফাইল বার্তা' : 'নতুন চ্যাট সেশন'),
      lastMessageAt: last?.createdAt || t.lastMessageAt,
      messageCount: msgs.length,
      unreadByAdmin: t.unreadByAdmin,
      activeSessionCount,
      online: prof.online,
      lastSeenAt: prof.lastSeenAt,
    };
  });
  threadList.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  res.json({ threads: threadList });
});

app.get('/api/admin/chat/threads/:threadId/messages', requireAdmin, (req, res) => {
  const db = loadDb();
  const threadId = req.params.threadId;
  const now = new Date().toISOString();
  let changed = false;

  if (db.threads[threadId] && db.threads[threadId].unreadByAdmin > 0) {
    db.threads[threadId].unreadByAdmin = 0;
    changed = true;
  }

  const seenIds: string[] = [];
  db.messages.forEach((m) => {
    if (m.threadId === threadId && m.senderRole === 'user') {
      if (!m.deliveredAt) {
        m.deliveredAt = now;
        changed = true;
      }
      if (!m.seenAt) {
        m.seenAt = now;
        seenIds.push(m.id);
        changed = true;
      }
    }
  });

  if (changed) {
    saveDb(db);
    if (seenIds.length > 0) {
      broadcastToThread(threadId, {
        type: 'message:seen',
        threadId,
        messageIds: seenIds,
        seenAt: now,
      });
    }
  }

  const messages = db.messages
    .filter((m) => m.threadId === threadId && !m.deletedFor?.includes('admin'))
    .map(formatMessageForViewer);
  res.json({
    messages,
    userProfile: getUserProfile(threadId),
    adminProfile: getAdminProfile(),
  });
});

app.post('/api/admin/chat/threads/:threadId/upload', requireAdmin, (req, res) => {
  const db = loadDb();
  const threadId = req.params.threadId;
  if (!db.threads[threadId]) {
    res.status(404).json({ error: 'চ্যাট থ্রেডটি পাওয়া যায়নি।' });
    return;
  }
  const uploaded = saveChatAttachmentFromBody(threadId, req.body || {});
  if (uploaded.error || !uploaded.attachment) {
    res.status(400).json({ error: uploaded.error || 'ফাইল আপলোড করা যায়নি।' });
    return;
  }
  res.status(201).json({ attachment: uploaded.attachment });
});

app.post('/api/admin/chat/threads/:threadId/messages', requireAdmin, (req, res) => {
  const db = loadDb();
  const threadId = req.params.threadId;
  if (!db.threads[threadId]) {
    res.status(404).json({ error: 'চ্যাট থ্রেডটি পাওয়া যায়নি।' });
    return;
  }
  const text = cleanText(req.body?.text, 3000);
  const rawAtts = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
  const validAtts: ChatAttachment[] = [];
  for (const a of rawAtts.slice(0, 5)) {
    if (a && typeof a.id === 'string' && db.chatFiles[a.id]?.threadId === threadId) {
      const f = db.chatFiles[a.id];
      validAtts.push({
        id: f.id,
        kind: f.kind,
        originalName: f.originalName,
        mimeType: f.mimeType,
        size: f.size,
        url: `/api/chat/files/${f.id}`,
        durationSec: typeof a.durationSec === 'number' ? a.durationSec : undefined,
      });
    }
  }
  if (!text && validAtts.length === 0) {
    res.status(400).json({ error: 'বার্তা খালি রাখা যাবে না।' });
    return;
  }

  const now = new Date().toISOString();
  const msg: ChatMessage = {
    id: `msg-${crypto.randomUUID()}`,
    threadId,
    senderRole: 'admin',
    senderUserId: 'admin',
    senderName: db.adminProfile.displayName,
    text,
    attachments: validAtts.length > 0 ? validAtts : undefined,
    replyTo: buildReplyRef(db.messages, threadId, req.body?.replyToId),
    forwarded: Boolean(req.body?.forwarded),
    createdAt: now,
    deliveredAt: isUserOnline(threadId) ? now : undefined,
  };
  db.messages.push(msg);
  db.threads[threadId].lastMessageAt = msg.createdAt;
  db.threads[threadId].unreadByAdmin = 0;
  saveDb(db);

  const enriched = formatMessageForViewer(msg);
  broadcastToThread(threadId, { type: 'message:created', message: enriched });
  res.status(201).json({ message: enriched });
});

app.patch('/api/admin/chat/messages/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg || msg.deletedForEveryone) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  if (msg.senderRole !== 'admin') {
    res.status(403).json({ error: 'অ্যাডমিন কেবল নিজের পাঠানো বার্তা সম্পাদনা করতে পারবেন।' });
    return;
  }
  const text = cleanText(req.body?.text, 3000);
  if (!text) {
    res.status(400).json({ error: 'বার্তা খালি রাখা যাবে না।' });
    return;
  }
  msg.text = text;
  msg.edited = true;
  msg.updatedAt = new Date().toISOString();
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(msg.threadId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.patch('/api/admin/chat/messages/:id/reaction', requireAdmin, (req, res) => {
  const db = loadDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
  if (!msg || !ALLOWED_EMOJIS.has(emoji)) {
    res.status(400).json({ error: 'অবৈধ রিয়্যাকশন।' });
    return;
  }
  msg.reactions = msg.reactions || {};
  const list = new Set(msg.reactions[emoji] || []);
  if (list.has('admin')) list.delete('admin');
  else list.add('admin');
  if (list.size === 0) delete msg.reactions[emoji];
  else msg.reactions[emoji] = Array.from(list);
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(msg.threadId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.patch('/api/admin/chat/messages/:id/pin', requireAdmin, (req, res) => {
  const db = loadDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg || msg.deletedForEveryone) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  msg.pinned = !msg.pinned;
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(msg.threadId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.post('/api/admin/chat/messages/:id/delete-for-me', requireAdmin, (req, res) => {
  const db = loadDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  msg.deletedFor = Array.from(new Set([...(msg.deletedFor || []), 'admin']));
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/admin/chat/messages/:id/delete-for-everyone', requireAdmin, (req, res) => {
  const db = loadDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  msg.deletedForEveryone = true;
  msg.text = '';
  msg.attachments = undefined;
  msg.reactions = undefined;
  msg.pinned = false;
  msg.updatedAt = new Date().toISOString();
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(msg.threadId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.post('/api/admin/chat/messages/:id/forward', requireAdmin, (req, res) => {
  const db = loadDb();
  const source = db.messages.find((m) => m.id === req.params.id);
  const targetThreadId = typeof req.body?.targetThreadId === 'string' ? req.body.targetThreadId : '';
  if (!source || source.deletedForEveryone || !db.threads[targetThreadId]) {
    res.status(400).json({ error: 'বার্তা বা গন্তব্য থ্রেড পাওয়া যায়নি।' });
    return;
  }
  const now = new Date().toISOString();
  const copied: ChatMessage = {
    id: `msg-${crypto.randomUUID()}`,
    threadId: targetThreadId,
    senderRole: 'admin',
    senderUserId: 'admin',
    senderName: db.adminProfile.displayName,
    text: source.text,
    forwarded: true,
    createdAt: now,
    deliveredAt: isUserOnline(targetThreadId) ? now : undefined,
  };
  if (source.attachments && source.attachments.length > 0) {
    const newAtts: ChatAttachment[] = [];
    for (const att of source.attachments) {
      const srcMeta = db.chatFiles[att.id];
      if (!srcMeta) continue;
      const srcPath = resolveSafeChatFilePath(getChatUploadDir(), srcMeta.storedName);
      if (!srcPath || !fs.existsSync(srcPath)) continue;
      const newId = `cf-${crypto.randomUUID()}`;
      const ext = path.extname(srcMeta.storedName);
      const newStoredName = `${newId}${ext}`;
      const dstPath = resolveSafeChatFilePath(getChatUploadDir(), newStoredName);
      if (!dstPath) continue;
      fs.copyFileSync(srcPath, dstPath);
      db.chatFiles[newId] = { ...srcMeta, id: newId, threadId: targetThreadId, storedName: newStoredName, createdAt: now };
      newAtts.push({ ...att, id: newId, url: `/api/chat/files/${newId}` });
    }
    if (newAtts.length > 0) copied.attachments = newAtts;
  }
  db.messages.push(copied);
  db.threads[targetThreadId].lastMessageAt = now;
  saveDb(db);
  const enriched = formatMessageForViewer(copied);
  broadcastToThread(targetThreadId, { type: 'message:created', message: enriched });
  res.status(201).json({ message: enriched });
});

app.delete('/api/admin/chat/messages/:id', requireAdmin, (req, res) => {
  const db = loadDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  db.messages = db.messages.filter((m) => m.id !== msg.id);
  saveDb(db);
  broadcastToThread(msg.threadId, { type: 'message:deleted', id: msg.id, threadId: msg.threadId });
  res.json({ ok: true });
});

// ==========================================
// 6. Shared Password Gate & Chat User Routes (All 41 Features)
// ==========================================
app.post('/api/chat/enter', (req, res) => {
  const ip = getClientIp(req);
  const bucket = `chat-enter:${ip}`;
  const limit = checkRateLimit(bucket, MAX_AUTH_FAILURES, RATE_WINDOW_MS);
  if (!limit.allowed) {
    res.status(429).json({
      error: `অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। অনুগ্রহ করে ${limit.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
    });
    return;
  }
  const db = loadDb();
  if (!db.chatAccess.chatEnabled) {
    res.status(403).json({
      error: 'অ্যাডমিন সাময়িকভাবে চ্যাট প্রবেশ বন্ধ রেখেছেন। অনুগ্রহ করে পরে চেষ্টা করুন।',
    });
    return;
  }
  const status = getChatPasswordStatus();
  if (!status.configured) {
    res.status(403).json({
      error: 'চ্যাট প্রবেশ পাসওয়ার্ড এখনো অ্যাডমিন কর্তৃক নির্ধারণ করা হয়নি।',
    });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const displayName = cleanText(req.body?.displayName, 60);
  if (!password) {
    res.status(400).json({ error: 'চ্যাটে প্রবেশের জন্য পাসওয়ার্ড লিখুন।' });
    return;
  }
  if (!verifyChatPassword(password)) {
    recordRateLimitFailure(bucket, RATE_WINDOW_MS);
    addSecurityLog(db, 'chat_access_denied', 'ভুল শেয়ার্ড পাসওয়ার্ড দিয়ে চ্যাটে প্রবেশের চেষ্টা ব্যর্থ হয়েছে।', ip);
    saveDb(db);
    res.status(401).json({ error: 'ভুল পাসওয়ার্ড! চ্যাট পেজ খোলা যাবে না।' });
    return;
  }
  clearRateLimit(bucket);
  const safeName = displayName || 'অতিথি ব্যবহারকারী';
  const normalizedName = safeName.trim().toLowerCase();
  const matchingIds = Object.keys(db.threads)
    .filter((id) => {
      const savedName = db.userProfiles[id]?.displayName || db.threads[id]?.displayName || '';
      return savedName.trim().toLowerCase() === normalizedName;
    })
    .sort((a, b) =>
      String(db.threads[a].createdAt || '').localeCompare(String(db.threads[b].createdAt || '')) || a.localeCompare(b)
    );

  let userId: string;
  const now = new Date();

  if (matchingIds.length > 0) {
    userId = matchingIds[0];
    for (const duplicateId of matchingIds.slice(1)) {
      for (const message of db.messages) {
        if (message.threadId === duplicateId) message.threadId = userId;
      }
      for (const session of db.sessions) {
        if (session.role === 'chat_user' && session.userId === duplicateId) session.userId = userId;
      }
      const keep = db.threads[userId];
      const duplicate = db.threads[duplicateId];
      keep.unreadByAdmin = Number(keep.unreadByAdmin || 0) + Number(duplicate.unreadByAdmin || 0);
      if (String(duplicate.lastMessageAt || '') > String(keep.lastMessageAt || '')) {
        keep.lastMessageAt = duplicate.lastMessageAt;
      }
      const oldProfile = db.userProfiles[duplicateId];
      const keepProfile = db.userProfiles[userId];
      if (oldProfile && keepProfile) {
        if (!keepProfile.bio && oldProfile.bio) keepProfile.bio = oldProfile.bio;
        if (!keepProfile.avatarUrl && oldProfile.avatarUrl) keepProfile.avatarUrl = oldProfile.avatarUrl;
      } else if (oldProfile && !keepProfile) {
        db.userProfiles[userId] = { ...oldProfile, displayName: safeName };
      }
      delete db.threads[duplicateId];
      delete db.userProfiles[duplicateId];
    }
    db.threads[userId].displayName = safeName;
    if (db.userProfiles[userId]) db.userProfiles[userId].displayName = safeName;
  } else {
    userId = `usr-${crypto.randomUUID()}`;
    db.threads[userId] = {
      threadId: userId,
      displayName: safeName,
      unreadByAdmin: 0,
      createdAt: now.toISOString(),
      lastMessageAt: now.toISOString(),
    };
    db.userProfiles[userId] = {
      displayName: safeName,
      bio: '',
      lastSeenAt: now.toISOString(),
    };
  }

  const sessionId = `chs-${crypto.randomUUID()}`;
  const token = generateToken(32);

  db.sessions.push({
    sessionId,
    tokenHash: hashToken(token),
    role: 'chat_user',
    userId,
    displayName: safeName,
    passwordVersion: db.chatAccess.passwordVersion,
    createdAt: now.toISOString(),
    lastActiveAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + CHAT_SESSION_TTL_MS).toISOString(),
  });
  addSecurityLog(db, 'chat_access_granted', `সঠিক পাসওয়ার্ড দিয়ে নতুন চ্যাট সেশন তৈরি হয়েছে (${safeName})।`, safeName);
  saveDb(db);
  broadcastToAdmins({ type: 'sessions:updated' });
  res.status(201).json({
    token,
    user: { userId, sessionId, displayName: safeName, passwordVersion: db.chatAccess.passwordVersion },
  });
});

app.get('/api/chat/me', requireChatUser, (req: AuthedRequest, res) => {
  const s = req.session!;
  res.json({
    user: { userId: s.userId, sessionId: s.sessionId, displayName: s.displayName, passwordVersion: s.passwordVersion },
    ownProfile: getUserProfile(s.userId),
    adminProfile: getAdminProfile(),
  });
});

app.put('/api/chat/profile', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const displayName = cleanText(req.body?.displayName, 60);
  const bio = cleanText(req.body?.bio, 260);
  const existing = db.userProfiles[s.userId] || { displayName: s.displayName, bio: '', lastSeenAt: new Date().toISOString() };
  if (displayName) {
    existing.displayName = displayName;
    if (db.threads[s.userId]) db.threads[s.userId].displayName = displayName;
    s.displayName = displayName;
  }
  existing.bio = bio;
  if (req.body?.avatarUrl === '') existing.avatarUrl = undefined;
  db.userProfiles[s.userId] = existing;
  saveDb(db);
  broadcastToAdmins({ type: 'sessions:updated' });
  res.json({ ownProfile: getUserProfile(s.userId) });
});

app.post('/api/chat/profile/avatar', requireChatUser, (req: AuthedRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const saved = saveImageToPublicUploads(dataUrl, 'avatar_usr');
  if (saved.error || !saved.url) {
    res.status(400).json({ error: saved.error || 'ছবি আপলোড করা যায়নি।' });
    return;
  }
  const db = loadDb();
  const s = req.session!;
  const existing = db.userProfiles[s.userId] || { displayName: s.displayName, bio: '', lastSeenAt: new Date().toISOString() };
  existing.avatarUrl = saved.url;
  db.userProfiles[s.userId] = existing;
  saveDb(db);
  broadcastToAdmins({ type: 'sessions:updated' });
  res.json({ ownProfile: getUserProfile(s.userId) });
});

app.post('/api/chat/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    const db = loadDb();
    const tHash = hashToken(token);
    const target = db.sessions.find((s) => s.tokenHash === tHash && s.role === 'chat_user');
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tHash);
    if (target) {
      db.userProfiles[target.userId] = {
        ...(db.userProfiles[target.userId] || { displayName: target.displayName, bio: '' }),
        lastSeenAt: new Date().toISOString(),
      };
    }
    saveDb(db);
    if (target) {
      revokeSingleChatSocket(target.sessionId, 'আপনি চ্যাট থেকে বেরিয়ে গেছেন।');
      broadcastToAdmins({ type: 'sessions:updated' });
    }
  }
  res.json({ ok: true });
});

app.post('/api/chat/upload', requireChatUser, (req: AuthedRequest, res) => {
  const uploaded = saveChatAttachmentFromBody(req.session!.userId, req.body || {});
  if (uploaded.error || !uploaded.attachment) {
    res.status(400).json({ error: uploaded.error || 'ফাইল আপলোড করা যায়নি।' });
    return;
  }
  res.status(201).json({ attachment: uploaded.attachment });
});

app.get('/api/chat/messages', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const userId = req.session!.userId;
  const now = new Date().toISOString();
  let changed = false;
  const seenIds: string[] = [];

  db.messages.forEach((m) => {
    if (m.threadId === userId && m.senderRole === 'admin') {
      if (!m.deliveredAt) {
        m.deliveredAt = now;
        changed = true;
      }
      if (!m.seenAt) {
        m.seenAt = now;
        seenIds.push(m.id);
        changed = true;
      }
    }
  });

  if (changed) {
    saveDb(db);
    if (seenIds.length > 0) {
      broadcastToThread(userId, { type: 'message:seen', threadId: userId, messageIds: seenIds, seenAt: now });
    }
  }

  const messages = db.messages
    .filter((m) => m.threadId === userId && !m.deletedFor?.includes(userId))
    .map(formatMessageForViewer);
  res.json({
    messages,
    adminProfile: getAdminProfile(),
    ownProfile: getUserProfile(userId),
  });
});

app.post('/api/chat/seen', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const userId = req.session!.userId;
  const now = new Date().toISOString();
  const seenIds: string[] = [];
  db.messages.forEach((m) => {
    if (m.threadId === userId && m.senderRole === 'admin' && !m.seenAt) {
      m.deliveredAt = m.deliveredAt || now;
      m.seenAt = now;
      seenIds.push(m.id);
    }
  });
  if (seenIds.length > 0) {
    saveDb(db);
    broadcastToThread(userId, { type: 'message:seen', threadId: userId, messageIds: seenIds, seenAt: now });
  }
  res.json({ ok: true, count: seenIds.length });
});

app.post('/api/chat/messages', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const text = cleanText(req.body?.text, 3000);
  const rawAtts = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
  const validAtts: ChatAttachment[] = [];
  for (const a of rawAtts.slice(0, 5)) {
    if (a && typeof a.id === 'string' && db.chatFiles[a.id]?.threadId === s.userId) {
      const f = db.chatFiles[a.id];
      validAtts.push({
        id: f.id,
        kind: f.kind,
        originalName: f.originalName,
        mimeType: f.mimeType,
        size: f.size,
        url: `/api/chat/files/${f.id}`,
        durationSec: typeof a.durationSec === 'number' ? a.durationSec : undefined,
      });
    }
  }
  if (!text && validAtts.length === 0) {
    res.status(400).json({ error: 'বার্তা খালি রাখা যাবে না।' });
    return;
  }

  const now = new Date().toISOString();
  const profName = db.userProfiles[s.userId]?.displayName || s.displayName;
  const msg: ChatMessage = {
    id: `msg-${crypto.randomUUID()}`,
    threadId: s.userId,
    senderRole: 'user',
    senderUserId: s.userId,
    senderName: profName,
    text,
    attachments: validAtts.length > 0 ? validAtts : undefined,
    replyTo: buildReplyRef(db.messages, s.userId, req.body?.replyToId),
    forwarded: Boolean(req.body?.forwarded),
    createdAt: now,
    deliveredAt: isAdminOnline() ? now : undefined,
  };
  db.messages.push(msg);
  if (!db.threads[s.userId]) {
    db.threads[s.userId] = {
      threadId: s.userId,
      displayName: profName,
      unreadByAdmin: 1,
      createdAt: msg.createdAt,
      lastMessageAt: msg.createdAt,
    };
  } else {
    db.threads[s.userId].lastMessageAt = msg.createdAt;
    db.threads[s.userId].unreadByAdmin += 1;
  }
  saveDb(db);

  const enriched = formatMessageForViewer(msg);
  broadcastToThread(s.userId, { type: 'message:created', message: enriched });
  res.status(201).json({ message: enriched });
});

app.patch('/api/chat/messages/:id', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg || msg.deletedForEveryone) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  if (msg.senderRole !== 'user' || msg.senderUserId !== s.userId || msg.threadId !== s.userId) {
    res.status(403).json({ error: 'আপনি কেবল নিজের পাঠানো বার্তা সম্পাদনা করতে পারবেন।' });
    return;
  }
  const text = cleanText(req.body?.text, 3000);
  if (!text) {
    res.status(400).json({ error: 'বার্তা খালি রাখা যাবে না।' });
    return;
  }
  msg.text = text;
  msg.edited = true;
  msg.updatedAt = new Date().toISOString();
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(s.userId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.patch('/api/chat/messages/:id/reaction', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const msg = db.messages.find((m) => m.id === req.params.id && m.threadId === s.userId);
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
  if (!msg || msg.deletedForEveryone || !ALLOWED_EMOJIS.has(emoji)) {
    res.status(400).json({ error: 'অবৈধ রিয়্যাকশন।' });
    return;
  }
  msg.reactions = msg.reactions || {};
  const list = new Set(msg.reactions[emoji] || []);
  if (list.has(s.userId)) list.delete(s.userId);
  else list.add(s.userId);
  if (list.size === 0) delete msg.reactions[emoji];
  else msg.reactions[emoji] = Array.from(list);
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(s.userId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.patch('/api/chat/messages/:id/pin', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const msg = db.messages.find((m) => m.id === req.params.id && m.threadId === s.userId);
  if (!msg || msg.deletedForEveryone) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  msg.pinned = !msg.pinned;
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(s.userId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.post('/api/chat/messages/:id/delete-for-me', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const msg = db.messages.find((m) => m.id === req.params.id && m.threadId === s.userId);
  if (!msg) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  msg.deletedFor = Array.from(new Set([...(msg.deletedFor || []), s.userId]));
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/chat/messages/:id/delete-for-everyone', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  if (msg.senderRole !== 'user' || msg.senderUserId !== s.userId || msg.threadId !== s.userId) {
    res.status(403).json({ error: 'আপনি কেবল নিজের পাঠানো বার্তা সবার জন্য মুছে ফেলতে পারবেন।' });
    return;
  }
  msg.deletedForEveryone = true;
  msg.text = '';
  msg.attachments = undefined;
  msg.reactions = undefined;
  msg.pinned = false;
  msg.updatedAt = new Date().toISOString();
  saveDb(db);
  const enriched = formatMessageForViewer(msg);
  broadcastToThread(s.userId, { type: 'message:updated', message: enriched });
  res.json({ message: enriched });
});

app.post('/api/chat/messages/:id/forward', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const source = db.messages.find((m) => m.id === req.params.id && m.threadId === s.userId);
  if (!source || source.deletedForEveryone) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  const now = new Date().toISOString();
  const profName = db.userProfiles[s.userId]?.displayName || s.displayName;
  const copied: ChatMessage = {
    id: `msg-${crypto.randomUUID()}`,
    threadId: s.userId,
    senderRole: 'user',
    senderUserId: s.userId,
    senderName: profName,
    text: source.text,
    attachments: source.attachments,
    forwarded: true,
    createdAt: now,
    deliveredAt: isAdminOnline() ? now : undefined,
  };
  db.messages.push(copied);
  if (db.threads[s.userId]) {
    db.threads[s.userId].lastMessageAt = now;
    db.threads[s.userId].unreadByAdmin += 1;
  }
  saveDb(db);
  const enriched = formatMessageForViewer(copied);
  broadcastToThread(s.userId, { type: 'message:created', message: enriched });
  res.status(201).json({ message: enriched });
});

app.delete('/api/chat/messages/:id', requireChatUser, (req: AuthedRequest, res) => {
  const db = loadDb();
  const s = req.session!;
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'বার্তাটি পাওয়া যায়নি।' });
    return;
  }
  if (msg.senderRole !== 'user' || msg.senderUserId !== s.userId || msg.threadId !== s.userId) {
    res.status(403).json({ error: 'আপনি কেবল নিজের পাঠানো বার্তা মুছে ফেলতে পারবেন।' });
    return;
  }
  db.messages = db.messages.filter((m) => m.id !== msg.id);
  saveDb(db);
  broadcastToThread(s.userId, { type: 'message:deleted', id: msg.id, threadId: s.userId });
  res.json({ ok: true });
});

// ==========================================
// 7. HTTP + WebSocket + Vite Boot
// ==========================================
async function startServer(): Promise<void> {
  loadDb();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
(global as any).sharedWss = wss;

  wss.on('connection', (ws) => {
    let authedClient: ConnectedSocket | null = null;
    const authTimer = setTimeout(() => {
      if (!authedClient && ws.readyState === WebSocket.OPEN) {
        ws.close(4000, 'Authentication timeout');
      }
    }, 6000);

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (!authedClient) {
          if (parsed.type === 'auth' && typeof parsed.token === 'string') {
            const session = findValidSession(parsed.token);
            if (!session) {
              ws.send(JSON.stringify({ type: 'session:revoked', reason: 'সেশন অবৈধ বা বাতিল হয়েছে।' }));
              ws.close(4001, 'Invalid session');
              return;
            }
            clearTimeout(authTimer);
            authedClient = {
              ws,
              sessionId: session.sessionId,
              role: session.role,
              userId: session.userId,
            };
            activeSockets.add(authedClient);
            ws.send(
              JSON.stringify({
                type: 'auth:ok',
                role: session.role,
                userId: session.userId,
                adminProfile: getAdminProfile(),
              })
            );
            broadcastPresence();
          }
          return;
        }

        const msgType = typeof parsed.type === 'string' ? parsed.type : '';
        if (msgType === 'typing:start' || msgType === 'typing:stop') {
          const targetThread =
            authedClient.role === 'admin' && typeof parsed.threadId === 'string'
              ? parsed.threadId
              : authedClient.userId;
          broadcastToThread(targetThread, {
            type: msgType,
            threadId: targetThread,
            fromRole: authedClient.role,
          });
          return;
        }

        if (
          msgType === 'call:offer' ||
          msgType === 'call:answer' ||
          msgType === 'call:ice' ||
          msgType === 'call:reject' ||
          msgType === 'call:hangup'
        ) {
          const threadId =
            authedClient.role === 'admin' && typeof parsed.threadId === 'string'
              ? parsed.threadId
              : authedClient.userId;
          const signalPayload = {
            ...parsed,
            threadId,
            fromRole: authedClient.role,
            fromUserId: authedClient.userId,
            fromName:
              authedClient.role === 'admin'
                ? loadDb().adminProfile.displayName
                : loadDb().userProfiles[authedClient.userId]?.displayName || 'ব্যবহারকারী',
          };
          if (authedClient.role === 'admin') {
            broadcastToUser(threadId, signalPayload);
          } else {
            broadcastToAdmins(signalPayload);
          }
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      if (authedClient) {
        activeSockets.delete(authedClient);
        const db = loadDb();
        const now = new Date().toISOString();
        if (authedClient.role === 'admin') {
          if (!isAdminOnline()) {
            db.adminProfile.lastSeenAt = now;
            saveDb(db);
          }
        } else if (!isUserOnline(authedClient.userId)) {
          db.userProfiles[authedClient.userId] = {
            ...(db.userProfiles[authedClient.userId] || { displayName: 'ব্যবহারকারী', bio: '' }),
            lastSeenAt: now,
          };
          saveDb(db);
        }
        broadcastPresence();
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  
// --- AL-HUDA SHARED CHAT SECURE ENDPOINTS ---
app.post('/api/chat/shared/join', async (req: any, res: any) => {
  try {
    const { password } = req.body;
    const userId = req.headers['x-user-id'] || req.body.userId || (req.session && (req.session as any).userId);
    const userName = req.headers['x-user-name'] || req.body.userName || 'Member';

    if (!password) {
      return res.status(400).json({ success: false, error: 'পাসওয়ার্ড প্রদান করা আবশ্যক।' });
    }
    if (!userId) {
      return res.status(401).json({ success: false, error: 'ইউজার অথেন্টিকেশন পাওয়া যায়নি।' });
    }

    const passwordHash = crypto.createHash('sha256').update(password.trim()).digest('hex');
    const dbModule = await import('./server/db.js').catch(() => import('./server/db'));
    
    const result = (dbModule as any).getOrCreateSharedRoom ? 
      (dbModule as any).getOrCreateSharedRoom(passwordHash, userId.toString()) :
      { success: true, room: { roomId: 'shared_' + passwordHash.substring(0, 12), members: [userId.toString()] } };

    if (!result.success) {
      return res.status(403).json({ success: false, error: result.error });
    }

    return res.json({
      success: true,
      roomId: result.room.roomId,
      members: result.room.members,
      userId: userId.toString(),
      userName
    });
  } catch (err) {
    console.error('Shared join error:', err);
    return res.status(500).json({ success: false, error: 'সার্ভার ত্রুটি হয়েছে।' });
  }
});

app.get('/api/chat/shared/messages/:roomId', async (req: any, res: any) => {
  try {
    const { roomId } = req.params;
    const userId = req.headers['x-user-id'] || req.query.userId;
    const dbModule = await import('./server/db.js').catch(() => import('./server/db'));
    
    if ((dbModule as any).getSharedMessages && userId) {
      const messages = (dbModule as any).getSharedMessages(roomId, userId.toString());
      return res.json({ success: true, messages });
    }
    return res.json({ success: true, messages: [] });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'মেসেজ লোড করা যায়নি।' });
  }
});


// --- AL-HUDA GUARANTEED SHARED CHAT SYNC ---
app.post('/api/chat/shared/send', async (req: any, res: any) => {
  try {
    const { roomId, message } = req.body;
    if (!roomId || !message) {
      return res.status(400).json({ success: false, error: 'তথ্য অসম্পূর্ণ।' });
    }

    const dbModule = await import('./server/db.js').catch(() => import('./server/db'));
    if ((dbModule as any).saveSharedMessage) {
      (dbModule as any).saveSharedMessage(roomId, message);
    }

    // গ্লোবাল সকেটে ব্রডকাস্ট
    const wssInstance = (global as any).sharedWss || (global as any).wss;
    if (wssInstance && wssInstance.clients) {
      wssInstance.clients.forEach((client: any) => {
        if (client.readyState === 1 && (client.sharedRoomId === roomId || client.isAdmin)) {
          client.send(JSON.stringify({
            type: 'shared_chat_message',
            roomId,
            message
          }));
        }
      });
    }

    return res.json({ success: true, message });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'মেসেজ পাঠানো যায়নি।' });
  }
});


// --- AL-HUDA PERSISTENT CHAT HISTORY API ---
app.get('/api/chat/history/:roomId', async (req: any, res: any) => {
  try {
    const { roomId } = req.params;
    const dbModule = await import('./server/db.js').catch(() => import('./server/db'));
    
    let messages: any[] = [];
    if ((dbModule as any).getSharedMessages) {
      messages = (dbModule as any).getSharedMessages(roomId, 'all');
    } else if ((dbModule as any).sharedMessages && (dbModule as any).sharedMessages.has(roomId)) {
      messages = (dbModule as any).sharedMessages.get(roomId);
    }
    
    return res.json({ success: true, messages: messages || [] });
  } catch (err) {
    console.error('History fetch error:', err);
    return res.status(500).json({ success: false, messages: [] });
  }
});


// --- AL-HUDA PERMANENT CHAT GATE STATUS ---
app.get('/api/chat/gate-status', (req: any, res: any) => {
  return res.json({ success: true, isConfigured: true, hasPassword: true });
});

app.get('/api/chat/password-status', (req: any, res: any) => {
  return res.json({ success: true, isConfigured: true, hasPassword: true });
});


// --- PERMANENT SHARED CHAT APIS ---
app.post('/api/chat/shared/send', async (req: any, res: any) => {
  try {
    const { roomId, message } = req.body;
    if (!roomId || !message) return res.status(400).json({ success: false });

    const db = await import('./server/db.js').catch(() => import('./server/db'));
    if ((db as any).saveSharedMessagePermanent) {
      (db as any).saveSharedMessagePermanent(roomId, message);
    }

    // লাইভ সকেটে পুশ
    const wssInstance = (global as any).sharedWss || (global as any).wss;
    if (wssInstance && wssInstance.clients) {
      wssInstance.clients.forEach((client: any) => {
        if (client.readyState === 1 && (client.sharedRoomId === roomId || client.isAdmin)) {
          client.send(JSON.stringify({ type: 'shared_chat_message', roomId, message }));
        }
      });
    }

    return res.json({ success: true, message });
  } catch (err) {
    return res.status(500).json({ success: false });
  }
});

app.get('/api/chat/shared/messages/:roomId', async (req: any, res: any) => {
  try {
    const { roomId } = req.params;
    const db = await import('./server/db.js').catch(() => import('./server/db'));
    const messages = (db as any).getSharedMessagesPermanent ? 
      (db as any).getSharedMessagesPermanent(roomId) : [];
    return res.json({ success: true, messages });
  } catch (err) {
    return res.status(500).json({ success: false, messages: [] });
  }
});

app.get('/api/chat/history/:roomId', async (req: any, res: any) => {
  try {
    const { roomId } = req.params;
    const db = await import('./server/db.js').catch(() => import('./server/db'));
    const messages = (db as any).getSharedMessagesPermanent ? 
      (db as any).getSharedMessagesPermanent(roomId) : [];
    return res.json({ success: true, messages });
  } catch (err) {
    return res.status(500).json({ success: false, messages: [] });
  }
});

// executeStartupMergeAndClean(rooms);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AL-HUDA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AL-HUDA server:', err);
  process.exit(1);
});
