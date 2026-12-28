import fs from 'node:fs';
import path from 'node:path';
import type {
  ChatMessage,
  ContentItem,
  HomePageConfig,
  SectionMeta,
  SecurityEventLog,
} from '../src/shared/types.ts';
import type { PasswordHashRecord } from './security.ts';
import { INITIAL_HOME, INITIAL_ITEMS, INITIAL_SECTIONS } from './seedData.ts';

export interface AdminRecord {
  email: string;
  passwordHash: PasswordHashRecord;
  claimedAt: string;
}

export interface StoredProfile {
  displayName: string;
  bio: string;
  avatarUrl?: string;
  lastSeenAt: string | null;
}

export interface ChatAccessConfig {
  passwordHash: PasswordHashRecord | null;
  chatEnabled: boolean;
  passwordVersion: number;
  updatedAt: string | null;
}

export interface StoredSession {
  sessionId: string;
  tokenHash: string;
  role: 'admin' | 'chat_user';
  userId: string;
  displayName: string;
  passwordVersion?: number;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface ThreadMeta {
  threadId: string;
  displayName: string;
  unreadByAdmin: number;
  createdAt: string;
  lastMessageAt: string;
}

export interface StoredChatFile {
  id: string;
  threadId: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  kind: 'image' | 'video' | 'audio' | 'file';
  size: number;
  createdAt: string;
}

export interface DatabaseSchema {
  home: HomePageConfig;
  sections: SectionMeta[];
  items: ContentItem[];
  admin: AdminRecord | null;
  adminProfile: StoredProfile;
  userProfiles: Record<string, StoredProfile>;
  chatAccess: ChatAccessConfig;
  sessions: StoredSession[];
  threads: Record<string, ThreadMeta>;
  messages: ChatMessage[];
  chatFiles: Record<string, StoredChatFile>;
  logs: SecurityEventLog[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const CHAT_UPLOAD_DIR = path.resolve(DATA_DIR, 'chat_uploads');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const DB_FILE = path.resolve(DATA_DIR, 'alhuda.json');

export function getUploadDir(): string {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  return UPLOAD_DIR;
}

export function getChatUploadDir(): string {
  if (!fs.existsSync(CHAT_UPLOAD_DIR)) {
    fs.mkdirSync(CHAT_UPLOAD_DIR, { recursive: true });
  }
  return CHAT_UPLOAD_DIR;
}

export function getBackupsDir(): string {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  return BACKUPS_DIR;
}

function createDefaultDb(): DatabaseSchema {
  return {
    home: INITIAL_HOME,
    sections: INITIAL_SECTIONS,
    items: INITIAL_ITEMS,
    admin: null,
    adminProfile: {
      displayName: 'অ্যাডমিন — AL-HUDA',
      bio: 'AL-HUDA (الهدى) ব্যবস্থাপক ও সহায়তাকারী',
      lastSeenAt: null,
    },
    userProfiles: {},
    chatAccess: {
      passwordHash: null,
      chatEnabled: true,
      passwordVersion: 1,
      updatedAt: null,
    },
    sessions: [],
    threads: {},
    messages: [],
    chatFiles: {},
    logs: [],
  };
}

let cachedDb: DatabaseSchema | null = null;

export function loadDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  getUploadDir();
  getChatUploadDir();

  if (!fs.existsSync(DB_FILE)) {
    const initial = createDefaultDb();
    saveDb(initial);
    cachedDb = initial;
    return initial;
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const defaults = createDefaultDb();
    const merged: DatabaseSchema = {
      home: parsed.home ? { ...defaults.home, ...parsed.home } : defaults.home,
      sections:
        Array.isArray(parsed.sections) && parsed.sections.length === 8
          ? parsed.sections
          : defaults.sections,
      items: Array.isArray(parsed.items) ? parsed.items : defaults.items,
      admin: parsed.admin ?? null,
      adminProfile: parsed.adminProfile
        ? { ...defaults.adminProfile, ...parsed.adminProfile }
        : defaults.adminProfile,
      userProfiles:
        parsed.userProfiles && typeof parsed.userProfiles === 'object' ? parsed.userProfiles : {},
      chatAccess: parsed.chatAccess
        ? { ...defaults.chatAccess, ...parsed.chatAccess }
        : defaults.chatAccess,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      threads: parsed.threads && typeof parsed.threads === 'object' ? parsed.threads : {},
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      chatFiles: parsed.chatFiles && typeof parsed.chatFiles === 'object' ? parsed.chatFiles : {},
      logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 200) : [],
    };
    cachedDb = merged;
    return merged;
  } catch {
    const fallback = createDefaultDb();
    saveDb(fallback);
    cachedDb = fallback;
    return fallback;
  }
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  cachedDb = db;
}

export function addSecurityLog(
  db: DatabaseSchema,
  type: SecurityEventLog['type'],
  summary: string,
  actor: string
): void {
  db.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    type,
    summary,
    actor,
  });
  if (db.logs.length > 150) {
    db.logs = db.logs.slice(0, 150);
  }
}


// --- AL-HUDA STRICT 2-MEMBER SHARED ROOM LOGIC ---
export const sharedRooms: Map<string, {
  roomId: string;
  passwordHash: string;
  members: string[];
  createdAt: number;
  lastActivity: number;
  isLocked: boolean;
}> = new Map();

export const sharedMessages: Map<string, any[]> = new Map();

export function getOrCreateSharedRoom(passwordHash: string, userId: string): { success: boolean; room?: any; error?: string } {
  let foundRoom = Array.from(sharedRooms.values()).find(r => r.passwordHash === passwordHash);
  
  if (!foundRoom) {
    const roomId = 'shared_' + Buffer.from(passwordHash).toString('hex').substring(0, 16);
    foundRoom = {
      roomId,
      passwordHash,
      members: [userId],
      createdAt: Date.now(),
      lastActivity: Date.now(),
      isLocked: false
    };
    sharedRooms.set(roomId, foundRoom);
    return { success: true, room: foundRoom };
  }
  
  if (foundRoom.members.includes(userId)) {
    return { success: true, room: foundRoom };
  }
  
  if (foundRoom.members.length < 2) {
    foundRoom.members.push(userId);
    foundRoom.lastActivity = Date.now();
    return { success: true, room: foundRoom };
  }
  
  return { 
    success: false, 
    error: 'এই চ্যাট রুমে ইতোমধ্যে সর্বোচ্চ ২ জন সদস্য যুক্ত আছেন। তৃতীয় কারও প্রবেশাধিকার নেই।' 
  };
}

export function saveSharedMessage(roomId: string, message: any): boolean {
  if (!sharedMessages.has(roomId)) {
    sharedMessages.set(roomId, []);
  }
  const msgs = sharedMessages.get(roomId)!;
  msgs.push(message);
  return true;
}

export function getSharedMessages(roomId: string, userId?: string): any[] {
  const msgs = sharedMessages.get(roomId) || [];
  if (!userId || userId === 'all') return msgs;
  return msgs.filter(m => !m.deletedFor || !m.deletedFor.includes(userId));
}

// --- PERMANENT FILE-BASED STORAGE FOR SHARED CHAT ---
import fs from 'fs';
import path from 'path';

const STORE_PATH = path.join(process.cwd(), 'server/data/shared_chat_store.json');

function loadStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    }
  } catch (e) {}
  return { rooms: {}, messages: {} };
}

function saveStore(data: any) {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to save store:', e);
  }
}

export function saveSharedMessagePermanent(roomId: string, message: any) {
  const store = loadStore();
  if (!store.messages[roomId]) {
    store.messages[roomId] = [];
  }
  // ডুপ্লিকেট মেসেজ রোধ
  const exists = store.messages[roomId].some((m: any) => m.id === message.id);
  if (!exists) {
    store.messages[roomId].push(message);
    saveStore(store);
  }
  return true;
}

export function getSharedMessagesPermanent(roomId: string): any[] {
  const store = loadStore();
  return store.messages[roomId] || [];
}
