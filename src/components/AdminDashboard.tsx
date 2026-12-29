
// AL-HUDA: ড্যাশবোর্ডে ডুপ্লিকেট রুম মার্জ ও ০ মেসেজ অতিথি ফিল্টার
function deduplicateAdminRooms(rawRooms: any[]) {
  if (!Array.isArray(rawRooms)) return [];
  const map = new Map<string, any>();
  const result: any[] = [];

  for (const r of rawRooms) {
    if (!r) continue;
    const name = (r.userName || r.name || "").trim();
    const norm = name.toLowerCase();
    const count = Array.isArray(r.messages) ? r.messages.length : 0;

    // ০ বার্তার অতিথি বাতিল
    if ((norm === "অতিথি ব্যবহারকারী" || norm === "guest" || !norm) && count === 0) {
      continue;
    }

    if (norm && norm !== "অতিথি ব্যবহারকারী" && norm !== "guest") {
      if (!map.has(norm)) {
        const copy = { ...r, messages: [...(r.messages || [])] };
        map.set(norm, copy);
        result.push(copy);
      } else {
        const master = map.get(norm);
        const combined = [...(master.messages || []), ...(r.messages || [])];
        const seen = new Set();
        master.messages = combined.filter((m: any) => {
          const k = m.id || (m.text + "_" + m.timestamp);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        }).sort((a: any, b: any) => (a.timestamp || 0) - (b.timestamp || 0));

        if (!master.photo && r.photo) master.photo = r.photo;
        if (!master.avatar && r.avatar) master.avatar = r.avatar;
        if ((r.lastSeen || 0) > (master.lastSeen || 0)) master.lastSeen = r.lastSeen;
      }
    } else {
      result.push(r);
    }
  }
  return result;
}


// --- [AL-HUDA INBOX SMART MERGER] ---
function mergeDuplicateInboxRooms(roomsList) {
  if (!Array.isArray(roomsList)) return [];
  const map = new Map();

  roomsList.forEach(rm => {
    const rawName = (rm.displayName || rm.userName || rm.name || rm.id || '').trim();
    const key = rawName.toLowerCase();

    if (!map.has(key)) {
      map.set(key, { 
        ...rm, 
        messages: Array.isArray(rm.messages) ? [...rm.messages] : [],
        messagesCount: rm.messagesCount || (rm.messages ? rm.messages.length : 0)
      });
    } else {
      const existing = map.get(key);
      // মেসেজ মার্জ করা
      if (Array.isArray(rm.messages)) {
        rm.messages.forEach(m => {
          if (!existing.messages.some(em => em.id === m.id || (em.timestamp === m.timestamp && em.text === m.text))) {
            existing.messages.push(m);
          }
        });
      }
      existing.messagesCount = existing.messages.length || ((existing.messagesCount || 0) + (rm.messagesCount || 0));
      if (rm.lastMessage) existing.lastMessage = rm.lastMessage;
      if (rm.status === 'online' || rm.isOnline) existing.status = 'online';
      if (rm.updatedAt && (!existing.updatedAt || new Date(rm.updatedAt) > new Date(existing.updatedAt))) {
        existing.updatedAt = rm.updatedAt;
      }
    }
  });

  return Array.from(map.values());
}

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Home,
  KeyRound,
  Layout,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  Plus,
  Shield,
  ShieldOff,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { ApiError, apiRequest, formatBengaliTime } from '../lib/api';
import {
  playMessageChime,
  requestNotificationPermissionQuietly,
  showBrowserNotification,
  startCallRingtone,
  stopCallRingtone,
} from '../lib/notify';
import type {
  ActiveChatSessionInfo,
  AdminChatSettingsResponse,
  CardStyleOption,
  ChatMessage,
  ChatProfile,
  ChatUserThreadSummary,
  ContentItem,
  FontFamilyOption,
  HomePageConfig,
  SectionKey,
  SectionMeta,
  SecurityEventLog,
  TextAlignOption,
} from '../shared/types';
import { AdminContentEditorModal } from './AdminContentEditorModal';
import { ResilientImage } from './ContentRenderer';
import { AlHudaLogo } from './AlHudaLogo';
import { AdminCallOverlay, AdminChatInbox } from './AdminChatInbox';

type AdminNavKey =
  | 'home'
  | 'niyat'
  | 'rakat'
  | 'surah'
  | 'meaning'
  | 'dua'
  | 'rules'
  | 'wudu'
  | 'chat_password'
  | 'chat_security';

const NAV_ITEMS: { key: AdminNavKey; label: string; sub: string }[] = [
  { key: 'home', label: '১. হোম পেজ কনটেন্ট', sub: 'হোম ও যোগাযোগ ডিজাইন' },
  { key: 'niyat', label: '২. নামাজের নিয়তসমূহ', sub: 'Niyat Management' },
  { key: 'rakat', label: '৩. নামাজের রাকাতসমূহ', sub: 'Rakat Management' },
  { key: 'surah', label: '৪. প্রয়োজনীয় সূরাসমূহ', sub: 'Surah Management' },
  { key: 'meaning', label: '৫. নামাজের অর্থসমূহ', sub: 'Namaz Meaning' },
  { key: 'dua', label: '৬. প্রয়োজনীয় দোয়াসমূহ', sub: 'Dua Management' },
  { key: 'rules', label: '৭. সুন্নাত, ওয়াজিব ও মুস্তাহাব', sub: 'Rules Management' },
  { key: 'wudu', label: '৮. ওজুর বিষয়', sub: 'Wudu Management' },
  { key: 'chat_password', label: '৯. চ্যাট পাসওয়ার্ড সেটিংস', sub: 'Shared Password Control' },
  { key: 'chat_security', label: '১০. চ্যাট ও নিরাপত্তা', sub: 'Users, Inbox & Sessions' },
];

const FONT_OPTIONS: FontFamilyOption[] = [
  'Hind Siliguri',
  'Noto Serif Bengali',
  'Amiri',
  'Cormorant Garamond',
];

interface AdminDashboardProps {
  adminToken: string;
  adminEmail: string;
  onSiteUpdated: () => Promise<void>;
  onLogout: () => void;
  onBackHome: () => void;
}

export function AdminDashboard({
  adminToken,
  adminEmail,
  onSiteUpdated,
  onLogout,
  onBackHome,
}: AdminDashboardProps) {
  const [activeNav, setActiveNav] = useState<AdminNavKey>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [home, setHome] = useState<HomePageConfig | null>(null);
  const [sections, setSections] = useState<SectionMeta[]>([]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // CMS section sub-tab
  const [sectionTab, setSectionTab] = useState<'items' | 'design'>('items');
  const [editingItem, setEditingItem] = useState<ContentItem | null | undefined>(undefined);
  const [savingHome, setSavingHome] = useState(false);
  const [savingSection, setSavingSection] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Contact section editing inside Home nav
  const [homeSubTab, setHomeSubTab] = useState<'hero' | 'contact_cms'>('hero');

  // Chat password settings
  const [chatSettings, setChatSettings] = useState<AdminChatSettingsResponse | null>(null);
  const [newChatPassword, setNewChatPassword] = useState('');
  const [confirmChatPassword, setConfirmChatPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Chat users, inbox & security
  const [sessions, setSessions] = useState<ActiveChatSessionInfo[]>([]);
  const [threads, setThreads] = useState<ChatUserThreadSummary[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [selectedUserProfile, setSelectedUserProfile] = useState<ChatProfile | null>(null);
  const [typingByThread, setTypingByThread] = useState<Record<string, boolean>>({});
  const [securityLogs, setSecurityLogs] = useState<SecurityEventLog[]>([]);
  const [securityTab, setSecurityTab] = useState<'inbox' | 'sessions' | 'logs' | 'backup'>('inbox');

  // Admin Profile Editor
  const [adminProfile, setAdminProfile] = useState<ChatProfile>({
    userId: 'admin',
    displayName: 'অ্যাডমিন — AL-HUDA (الهدى)',
    bio: '',
    online: true,
    lastSeenAt: null,
  });
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [profileBioDraft, setProfileBioDraft] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Backup / ZIP export state
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [preparingZipLink, setPreparingZipLink] = useState(false);
  const [zipDirectUrl, setZipDirectUrl] = useState<string | null>(null);
  const zipLinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [safetyBackups, setSafetyBackups] = useState<
    { fileName: string; size: number; createdAt: string }[]
  >([]);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    payload: Record<string, unknown>;
    sectionsCount: number;
    itemsCount: number;
  } | null>(null);
  const [lastPreRestoreFile, setLastPreRestoreFile] = useState<string | null>(null);

  // Admin 1-to-1 WebRTC Audio/Video Call state
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [callState, setCallState] = useState<'idle' | 'calling' | 'incoming' | 'active'>('idle');
  const [callKind, setCallKind] = useState<'audio' | 'video'>('audio');
  const [callThreadId, setCallThreadId] = useState<string | null>(null);
  const [callPeerName, setCallPeerName] = useState('ব্যবহারকারী');
  const [incomingOffer, setIncomingOffer] = useState<RTCSessionDescriptionInit | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [callCameraOff, setCallCameraOff] = useState(false);
  const selectedThreadIdRef = useRef<string | null>(null);
  selectedThreadIdRef.current = selectedThreadId;
  const callThreadIdRef = useRef<string | null>(null);
  callThreadIdRef.current = callThreadId;
  const callStateRef = useRef<'idle' | 'calling' | 'incoming' | 'active'>('idle');
  callStateRef.current = callState;

  const cleanupCall = () => {
    stopCallRingtone();
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    setCallState('idle');
    setCallThreadId(null);
    setIncomingOffer(null);
    setCallMuted(false);
    setCallCameraOff(false);
  };

  useEffect(() => {
    if (callState === 'idle') return;
    if (callKind === 'video' && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (callKind === 'video' && remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
  }, [callState, callKind]);

  const createPeerConnection = (targetThreadId: string) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pc.onicecandidate = (e) => {
      if (e.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: 'call:ice', threadId: targetThreadId, candidate: e.candidate })
        );
      }
    };
    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (!stream) return;
      remoteStreamRef.current = stream;
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = stream;
    };
    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === 'disconnected' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed'
      ) {
        cleanupCall();
      }
    };
    pcRef.current = pc;
    return pc;
  };

  const startAdminCall = async (threadId: string, peerName: string, kind: 'audio' | 'video') => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setError('সার্ভারের সাথে রিয়েল-টাইম সংযোগ নেই।');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('আপনার ব্রাউজার অডিও/ভিডিও কল সমর্থন করে না।');
      return;
    }
    setCallThreadId(threadId);
    setCallPeerName(peerName);
    setCallKind(kind);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && kind === 'video') localVideoRef.current.srcObject = stream;
      const pc = createPeerConnection(threadId);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      wsRef.current.send(JSON.stringify({ type: 'call:offer', threadId, kind, offer }));
      setCallState('calling');
    } catch {
      setError('মাইক্রোফোন বা ক্যামেরার অনুমতি পাওয়া যায়নি।');
      cleanupCall();
    }
  };

  const acceptIncomingCall = async () => {
    if (!incomingOffer || !callThreadId || !wsRef.current) return;
    stopCallRingtone();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callKind === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && callKind === 'video') localVideoRef.current.srcObject = stream;
      const pc = createPeerConnection(callThreadId);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(incomingOffer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      wsRef.current.send(
        JSON.stringify({ type: 'call:answer', threadId: callThreadId, answer })
      );
      setCallState('active');
    } catch {
      setError('কল গ্রহণ করা যায়নি—মাইক্রোফোন/ক্যামেরার অনুমতি পরীক্ষা করুন।');
      rejectOrHangupCall();
    }
  };

  const rejectOrHangupCall = () => {
    stopCallRingtone();
    if (wsRef.current?.readyState === WebSocket.OPEN && callThreadId) {
      wsRef.current.send(
        JSON.stringify({
          type: callState === 'incoming' ? 'call:reject' : 'call:hangup',
          threadId: callThreadId,
        })
      );
    }
    cleanupCall();
  };

  const toggleCallMute = () => {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = callMuted;
    });
    setCallMuted((v) => !v);
  };

  const toggleCallCamera = () => {
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = callCameraOff;
    });
    setCallCameraOff((v) => !v);
  };

  const sendAdminTyping = (threadId: string, typing: boolean) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: typing ? 'typing:start' : 'typing:stop', threadId })
      );
    }
  };

  const flash = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => setNotice(null), 3200);
  };

  const handleAuthFail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      onLogout();
      return true;
    }
    setError(err instanceof Error ? err.message : 'একটি ত্রুটি ঘটেছে।');
    return false;
  };

  const loadAllCms = async () => {
    try {
      const res = await apiRequest<{
        home: HomePageConfig;
        sections: SectionMeta[];
        items: ContentItem[];
      }>('/api/admin/cms', {}, adminToken);
      setHome(res.home);
      setSections(res.sections);
      setItems(res.items);
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setLoading(false);
    }
  };

  const loadChatSecurityData = async () => {
    try {
      const [settingsRes, sessionsRes, threadsRes, logsRes, profileRes, backupsRes] = await Promise.all([
        apiRequest<AdminChatSettingsResponse>('/api/admin/chat/settings', {}, adminToken),
        apiRequest<{ sessions: ActiveChatSessionInfo[] }>('/api/admin/chat/sessions', {}, adminToken),
        apiRequest<{ threads: ChatUserThreadSummary[] }>('/api/admin/chat/threads', {}, adminToken),
        apiRequest<{ logs: SecurityEventLog[] }>('/api/admin/chat/logs', {}, adminToken),
        apiRequest<{ profile: ChatProfile }>('/api/admin/profile', {}, adminToken),
        apiRequest<{ backups: { fileName: string; size: number; createdAt: string }[] }>(
          '/api/admin/backups',
          {},
          adminToken
        ),
      ]);
      setChatSettings(settingsRes);
      setSessions(sessionsRes.sessions);
      setThreads(threadsRes.threads);
      setSecurityLogs(logsRes.logs);
      setAdminProfile(profileRes.profile);
      setSafetyBackups(backupsRes.backups);
    } catch (err) {
      handleAuthFail(err);
    }
  };

  useEffect(() => {
    requestNotificationPermissionQuietly();
    loadAllCms();
    loadChatSecurityData();
  }, [adminToken]);

  // Persistent real-time WebSocket for Admin Inbox, Typing, Presence & WebRTC Calls
  useEffect(() => {
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connectWs = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: adminToken }));
      };
      ws.onmessage = async (event) => {
        if (!active) return;
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'typing:start' && data.fromRole === 'chat_user' && data.threadId) {
            setTypingByThread((prev) => ({ ...prev, [data.threadId]: true }));
          } else if (data.type === 'typing:stop' && data.fromRole === 'chat_user' && data.threadId) {
            setTypingByThread((prev) => ({ ...prev, [data.threadId]: false }));
          } else if (data.type === 'message:created' && data.message) {
            const msg = data.message as ChatMessage;
            if (msg.senderRole === 'user') {
              setTypingByThread((prev) => ({ ...prev, [msg.threadId]: false }));
              playMessageChime();
              showBrowserNotification(
                msg.senderName,
                msg.text || 'নতুন মিডিয়া/ফাইল বার্তা পাঠিয়েছেন'
              );
              if (selectedThreadIdRef.current !== msg.threadId) {
                flash(`নতুন বার্তা: ${msg.senderName}`);
              }
            }
            if (selectedThreadIdRef.current === msg.threadId) {
              setThreadMessages((prev) =>
                prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
              );
              if (msg.senderRole === 'user') {
                apiRequest(
                  `/api/admin/chat/threads/${encodeURIComponent(msg.threadId)}/messages`,
                  {},
                  adminToken
                ).catch(() => {});
              }
            }
            loadChatSecurityData();
          } else if (data.type === 'message:updated' && data.message) {
            const msg = data.message as ChatMessage;
            setThreadMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
          } else if (data.type === 'message:deleted' && data.id) {
            setThreadMessages((prev) => prev.filter((m) => m.id !== data.id));
          } else if (data.type === 'message:seen' && Array.isArray(data.messageIds)) {
            const seenSet = new Set<string>(data.messageIds);
            setThreadMessages((prev) =>
              prev.map((m) =>
                seenSet.has(m.id) ? { ...m, seenAt: data.seenAt, status: 'seen' } : m
              )
            );
          } else if (data.type === 'sessions:updated') {
            loadChatSecurityData();
          } else if (data.type === 'call:offer' && data.offer && data.threadId) {
            if (callStateRef.current !== 'idle') {
              ws.send(JSON.stringify({ type: 'call:reject', threadId: data.threadId }));
              return;
            }
            const kind = data.kind === 'video' ? 'video' : 'audio';
            setCallThreadId(data.threadId);
            setCallPeerName(data.fromName || 'ব্যবহারকারী');
            setCallKind(kind);
            setIncomingOffer(data.offer);
            setCallState('incoming');
            startCallRingtone();
            showBrowserNotification(
              'আগত কল — AL-HUDA',
              `${data.fromName || 'ব্যবহারকারী'} আপনাকে ${kind === 'video' ? 'ভিডিও' : 'অডিও'} কল করছেন...`
            );
          } else if (data.type === 'call:answer' && data.answer && pcRef.current) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            setCallState('active');
          } else if (data.type === 'call:ice' && data.candidate && pcRef.current) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
          } else if (
            (data.type === 'call:reject' || data.type === 'call:hangup') &&
            (!data.threadId || data.threadId === callThreadIdRef.current)
          ) {
            flash(data.type === 'call:reject' ? 'ব্যবহারকারী কলটি গ্রহণ করেননি।' : 'কলটি শেষ হয়েছে।');
            cleanupCall();
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = (ev) => {
        if (active && ev.code !== 4001) {
          reconnectTimer = setTimeout(connectWs, 3000);
        }
      };
    };

    connectWs();
    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      cleanupCall();
      wsRef.current?.close();
    };
  }, [adminToken]);

  const openThread = async (threadId: string) => {
    setSelectedThreadId(threadId);
    try {
      const res = await apiRequest<{
        messages: ChatMessage[];
        userProfile?: ChatProfile;
        adminProfile?: ChatProfile;
      }>(`/api/admin/chat/threads/${encodeURIComponent(threadId)}/messages`, {}, adminToken);
      setThreadMessages(res.messages);
      if (res.userProfile) setSelectedUserProfile(res.userProfile);
      if (res.adminProfile) setAdminProfile(res.adminProfile);
      setThreads((prev) =>
        prev.map((t) => (t.threadId === threadId ? { ...t, unreadByAdmin: 0 } : t))
      );
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleUploadImage = async (file: File): Promise<string | null> => {
    if (file.size > 2 * 1024 * 1024) {
      setError('ছবির আকার সর্বোচ্চ ২ MB হতে পারবে।');
      return null;
    }
    setUploadingCover(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string }>(
        '/api/admin/upload',
        { method: 'POST', body: JSON.stringify({ dataUrl }) },
        adminToken
      );
      return res.url;
    } catch (err) {
      handleAuthFail(err);
      return null;
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveHome = async () => {
    if (!home) return;
    setSavingHome(true);
    try {
      const res = await apiRequest<{ home: HomePageConfig }>(
        '/api/admin/home',
        { method: 'PUT', body: JSON.stringify(home) },
        adminToken
      );
      setHome(res.home);
      await onSiteUpdated();
      flash('হোম পেজের তথ্য ও ডিজাইন সংরক্ষিত হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setSavingHome(false);
    }
  };

  const handleSaveSection = async (section: SectionMeta) => {
    setSavingSection(true);
    try {
      const res = await apiRequest<{ section: SectionMeta }>(
        `/api/admin/sections/${encodeURIComponent(section.key)}`,
        { method: 'PUT', body: JSON.stringify(section) },
        adminToken
      );
      setSections((prev) => prev.map((s) => (s.key === res.section.key ? res.section : s)));
      await onSiteUpdated();
      flash(`"${section.title}" বিভাগের সেটিংস ও ডিজাইন সংরক্ষিত হয়েছে।`);
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setSavingSection(false);
    }
  };

  const updateLocalSection = (key: SectionKey, updater: (prev: SectionMeta) => SectionMeta) => {
    setSections((prev) => prev.map((s) => (s.key === key ? updater(s) : s)));
  };

  const handleToggleItemStatus = async (item: ContentItem) => {
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    try {
      const res = await apiRequest<{ item: ContentItem }>(
        `/api/admin/items/${encodeURIComponent(item.id)}`,
        { method: 'PUT', body: JSON.stringify({ ...item, status: nextStatus }) },
        adminToken
      );
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      await onSiteUpdated();
      flash(nextStatus === 'published' ? 'বিষয়টি প্রকাশিত হয়েছে।' : 'বিষয়টি খসড়ায় সরানো হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleDuplicateItem = async (id: string) => {
    try {
      const res = await apiRequest<{ item: ContentItem }>(
        `/api/admin/items/${encodeURIComponent(id)}/duplicate`,
        { method: 'POST' },
        adminToken
      );
      setItems((prev) => [...prev, res.item]);
      flash('বিষয়টির একটি খসড়া কপি তৈরি হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await apiRequest(`/api/admin/items/${encodeURIComponent(id)}`, { method: 'DELETE' }, adminToken);
      setItems((prev) => prev.filter((i) => i.id !== id));
      await onSiteUpdated();
      flash('বিষয়টি মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleMoveItem = async (sectionKey: SectionKey, index: number, direction: -1 | 1) => {
    const sectionItems = items
      .filter((i) => i.sectionKey === sectionKey)
      .sort((a, b) => a.order - b.order);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sectionItems.length) return;
    const reordered = [...sectionItems];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const orderedIds = reordered.map((i) => i.id);

    try {
      await apiRequest(
        '/api/admin/items/reorder',
        { method: 'POST', body: JSON.stringify({ sectionKey, orderedIds }) },
        adminToken
      );
      setItems((prev) =>
        prev.map((item) => {
          const newPos = orderedIds.indexOf(item.id);
          return newPos === -1 ? item : { ...item, order: newPos + 1 };
        })
      );
      await onSiteUpdated();
      flash('বিষয়ের ক্রম আপডেট হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    }
  };

  // Shared Chat Password Submit
  const handleSetChatPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newChatPassword.length < 4) {
      setError('চ্যাট পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (newChatPassword !== confirmChatPassword) {
      setError('নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মেলেনি।');
      return;
    }
    setSavingPassword(true);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        passwordVersion: number;
        revokedSessions: number;
      }>(
        '/api/admin/chat/password',
        {
          method: 'POST',
          body: JSON.stringify({
            newPassword: newChatPassword,
            confirmPassword: confirmChatPassword,
          }),
        },
        adminToken
      );
      setNewChatPassword('');
      setConfirmChatPassword('');
      await Promise.all([loadChatSecurityData(), onSiteUpdated()]);
      flash(
        `নতুন শেয়ার্ড পাসওয়ার্ড সেট হয়েছে। পূর্বের ${res.revokedSessions}টি চ্যাট সেশন বাতিল করা হয়েছে।`
      );
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleChatEnabled = async (enabled: boolean) => {
    try {
      const res = await apiRequest<{ chatEnabled: boolean; revokedSessions: number }>(
        '/api/admin/chat/toggle',
        { method: 'POST', body: JSON.stringify({ enabled }) },
        adminToken
      );
      await Promise.all([loadChatSecurityData(), onSiteUpdated()]);
      flash(
        res.chatEnabled
          ? 'চ্যাট প্রবেশ পুনরায় চালু করা হয়েছে।'
          : `চ্যাট প্রবেশ বন্ধ করা হয়েছে (${res.revokedSessions}টি সেশন বাতিল)।`
      );
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await apiRequest(
        `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}`,
        { method: 'DELETE' },
        adminToken
      );
      await loadChatSecurityData();
      flash('নির্বাচিত চ্যাট সেশন বাতিল করা হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleRevokeAllSessions = async () => {
    try {
      const res = await apiRequest<{ revokedCount: number }>(
        '/api/admin/chat/sessions/revoke-all',
        { method: 'POST' },
        adminToken
      );
      await loadChatSecurityData();
      flash(`সকল (${res.revokedCount}টি) চ্যাট সেশন বাতিল করা হয়েছে।`);
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const handleSaveAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ profile: ChatProfile }>(
        '/api/admin/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            displayName: profileNameDraft.trim(),
            bio: profileBioDraft.trim(),
          }),
        },
        adminToken
      );
      setAdminProfile(res.profile);
      setProfileModalOpen(false);
      flash('অ্যাডমিন প্রোফাইল আপডেট হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadAdminAvatar = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('প্রোফাইল ছবির আকার সর্বোচ্চ ২ MB হতে পারবে।');
      return;
    }
    setUploadingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ profile: ChatProfile }>(
        '/api/admin/profile/avatar',
        { method: 'POST', body: JSON.stringify({ dataUrl }) },
        adminToken
      );
      setAdminProfile(res.profile);
      flash('অ্যাডমিন প্রোফাইল ছবি আপডেট হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('ব্যাকআপ তৈরি করা যায়নি।');
      const blob = await res.blob();
      triggerBlobDownload(blob, `alhuda-cms-backup-${new Date().toISOString().slice(0, 10)}.json`);
      flash('CMS ব্যাকআপ JSON ডাউনলোড হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleSelectRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed.home || !Array.isArray(parsed.sections) || !Array.isArray(parsed.items)) {
        throw new Error('অবৈধ ব্যাকআপ ফাইল—এতে home, sections এবং items থাকতে হবে।');
      }
      setPendingRestore({
        fileName: file.name,
        payload: parsed,
        sectionsCount: parsed.sections.length,
        itemsCount: parsed.items.length,
      });
    } catch (err) {
      setPendingRestore(null);
      setError(err instanceof Error ? err.message : 'ফাইলটি পড়া যায়নি—সঠিক JSON ব্যাকআপ দিন।');
    }
  };

  const handleConfirmRestoreBackup = async () => {
    if (!pendingRestore) return;
    setRestoringBackup(true);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        sectionsCount: number;
        itemsCount: number;
        preRestoreBackupFile: string;
      }>(
        '/api/admin/restore',
        { method: 'POST', body: JSON.stringify(pendingRestore.payload) },
        adminToken
      );
      setPendingRestore(null);
      setLastPreRestoreFile(res.preRestoreBackupFile);
      await Promise.all([loadAllCms(), loadChatSecurityData(), onSiteUpdated()]);
      flash(
        `রিস্টোর সম্পন্ন (${res.sectionsCount} বিভাগ, ${res.itemsCount} কনটেন্ট)। পূর্বের ডেটার সেফটি ব্যাকআপ সংরক্ষিত হয়েছে।`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'রিস্টোর ব্যর্থ হয়েছে—ফাইলটি সঠিক কি না দেখুন।');
    } finally {
      setRestoringBackup(false);
    }
  };

  const handleDownloadSafetyBackup = async (fileName: string) => {
    try {
      const res = await fetch(`/api/admin/backups/${encodeURIComponent(fileName)}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('ব্যাকআপ ডাউনলোড করা যায়নি।');
      const blob = await res.blob();
      triggerBlobDownload(blob, fileName);
    } catch (err) {
      handleAuthFail(err);
    }
  };

  const requestZipTicketUrl = async (): Promise<string> => {
    const data = await apiRequest<{ ticket: string; expiresInSec: number }>(
      '/api/admin/export-zip/ticket',
      { method: 'POST' },
      adminToken
    );
    return `/api/admin/export-zip?ticket=${encodeURIComponent(data.ticket)}`;
  };

  const handleDownloadCleanZip = async () => {
    setDownloadingZip(true);
    setError(null);
    try {
      const downloadUrl = await requestZipTicketUrl();
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = 'al-huda-source-code.zip';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      flash('ক্লিন সোর্স কোড ZIP ডাউনলোড শুরু হয়েছে।');
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handlePrepareDirectZipLink = async () => {
    setPreparingZipLink(true);
    setError(null);
    try {
      const downloadUrl = await requestZipTicketUrl();
      if (zipLinkTimerRef.current) clearTimeout(zipLinkTimerRef.current);
      setZipDirectUrl(downloadUrl);
      zipLinkTimerRef.current = setTimeout(() => setZipDirectUrl(null), 55000);
    } catch (err) {
      handleAuthFail(err);
    } finally {
      setPreparingZipLink(false);
    }
  };

  const currentCmsSectionKey: SectionKey | null =
    activeNav === 'home' && homeSubTab === 'contact_cms'
      ? 'contact'
      : activeNav !== 'home' && activeNav !== 'chat_password' && activeNav !== 'chat_security'
      ? activeNav
      : null;

  const activeSectionMeta = currentCmsSectionKey
    ? sections.find((s) => s.key === currentCmsSectionKey) || null
    : null;

  const renderSectionCms = (sec: SectionMeta) => {
    const secItems = items
      .filter((i) => i.sectionKey === sec.key)
      .sort((a, b) => a.order - b.order);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DED2] pb-4">
          <div>
            <p className="text-xs font-semibold text-[#8C6A2E]">
              বিভাগ {sec.numberLabel} · {sec.published ? 'প্রকাশিত' : 'লুকানো'}
            </p>
            <h2 className="font-bn-serif text-2xl font-semibold text-[#181816]">{sec.title}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-[#DCD5C7] bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSectionTab('items')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer ${
                  sectionTab === 'items' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> বিষয়বস্তু ({secItems.length})
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('design')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer ${
                  sectionTab === 'design' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                }`}
              >
                <Palette className="w-3.5 h-3.5" /> ডিজাইন ও শিরোনাম
              </button>
            </div>

            {sectionTab === 'items' && (
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F3D2E] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> নতুন বিষয় যোগ করুন
              </button>
            )}
          </div>
        </div>

        {sectionTab === 'items' ? (
          secItems.length === 0 ? (
            <div className="bg-white border border-[#E4DED2] rounded-lg p-10 text-center space-y-3">
              <p className="text-sm text-[#5C5850]">এই বিভাগে এখনো কোনো বিষয়বস্তু নেই।</p>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F3D2E] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" /> প্রথম বিষয় যোগ করুন
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {secItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#E4DED2] rounded-lg p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B665C]">
                      <span className="tabular-nums font-semibold">ক্রম #{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.status === 'published'
                            ? 'text-emerald-800 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {item.status === 'published' ? 'প্রকাশিত' : 'খসড়া (Draft)'}
                      </span>
                      {item.category && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.category}</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-bn-serif text-lg font-semibold text-[#181816] truncate">
                      {item.title}
                    </h3>
                    {item.subtitle && (
                      <p className="text-xs text-[#5C5850] truncate">{item.subtitle}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveItem(sec.key, idx, -1)}
                      disabled={idx === 0}
                      className="p-2 rounded border border-[#DCD5C7] hover:bg-[#F2EFE8] disabled:opacity-30 cursor-pointer"
                      title="উপরে নিন"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(sec.key, idx, 1)}
                      disabled={idx === secItems.length - 1}
                      className="p-2 rounded border border-[#DCD5C7] hover:bg-[#F2EFE8] disabled:opacity-30 cursor-pointer"
                      title="নিচে নিন"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleItemStatus(item)}
                      className="px-2.5 py-1.5 rounded border border-[#DCD5C7] text-xs font-semibold hover:bg-[#F2EFE8] cursor-pointer"
                    >
                      {item.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateItem(item.id)}
                      className="p-2 rounded border border-[#DCD5C7] hover:bg-[#F2EFE8] cursor-pointer"
                      title="কপি তৈরি করুন"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingItem(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0F3D2E] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-2 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="bg-white border border-[#E4DED2] rounded-lg p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-[#3E3A34]">বিভাগের শিরোনাম</span>
                <input
                  type="text"
                  value={sec.title}
                  onChange={(e) =>
                    updateLocalSection(sec.key, (s) => ({ ...s, title: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-[#3E3A34]">সংক্ষিপ্ত নাম</span>
                <input
                  type="text"
                  value={sec.shortTitle}
                  onChange={(e) =>
                    updateLocalSection(sec.key, (s) => ({ ...s, shortTitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                />
              </label>
              <label className="space-y-1 text-xs md:col-span-2">
                <span className="font-semibold text-[#3E3A34]">উপশিরোনাম</span>
                <input
                  type="text"
                  value={sec.subtitle}
                  onChange={(e) =>
                    updateLocalSection(sec.key, (s) => ({ ...s, subtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                />
              </label>
              <label className="space-y-1 text-xs md:col-span-2">
                <span className="font-semibold text-[#3E3A34]">বিভাগের বিবরণ</span>
                <textarea
                  rows={2}
                  value={sec.description}
                  onChange={(e) =>
                    updateLocalSection(sec.key, (s) => ({ ...s, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                />
              </label>
            </div>

            <div className="border-t border-[#E4DED2] pt-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#181816]">বিভাগের কভার ছবি</h3>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F3D2E] text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingCover ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await handleUploadImage(f);
                      if (url) {
                        updateLocalSection(sec.key, (s) => ({ ...s, coverImage: url }));
                      }
                    }}
                  />
                </label>
                {sec.coverImage && (
                  <button
                    type="button"
                    onClick={() => updateLocalSection(sec.key, (s) => ({ ...s, coverImage: '' }))}
                    className="px-3 py-2 rounded-md border border-red-200 text-xs font-semibold text-red-700 cursor-pointer"
                  >
                    ছবি মুছুন
                  </button>
                )}
                {sec.coverImage && (
                  <ResilientImage
                    src={sec.coverImage}
                    alt={sec.title}
                    className="h-16 w-28 object-cover rounded border border-[#E4DED2]"
                  />
                )}
              </div>
            </div>

            <div className="border-t border-[#E4DED2] pt-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#181816]">
                রং, ফন্ট ও কার্ড ডিজাইন কন্ট্রোল (Color Pickers)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
                {(
                  [
                    ['titleColor', 'শিরোনামের রং'],
                    ['arabicColor', 'আরবি লেখার রং'],
                    ['banglaColor', 'বাংলা লেখার রং'],
                    ['meaningColor', 'অর্থের রং'],
                    ['backgroundColor', 'Background'],
                    ['cardColor', 'Card Color'],
                    ['borderColor', 'Border Color'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="space-y-1">
                    <span className="block text-[#5C5850] font-medium truncate">{label}</span>
                    <input
                      type="color"
                      value={sec.design[field]}
                      onChange={(e) =>
                        updateLocalSection(sec.key, (s) => ({
                          ...s,
                          design: { ...s.design, [field]: e.target.value },
                        }))
                      }
                      className="w-full h-9 rounded border border-[#DCD5C7] cursor-pointer"
                    />
                    <span className="block text-[10px] font-mono text-[#6B665C]">
                      {sec.design[field]}
                    </span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-[#3E3A34]">বাংলা ফন্ট সাইজ (px)</span>
                  <input
                    type="number"
                    min={13}
                    max={28}
                    value={sec.design.fontSize}
                    onChange={(e) =>
                      updateLocalSection(sec.key, (s) => ({
                        ...s,
                        design: { ...s.design, fontSize: Number(e.target.value) || 16 },
                      }))
                    }
                    className="w-full px-3 py-2 border border-[#DCD5C7] rounded-md"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#3E3A34]">আরবি ফন্ট সাইজ (px)</span>
                  <input
                    type="number"
                    min={20}
                    max={46}
                    value={sec.design.arabicFontSize}
                    onChange={(e) =>
                      updateLocalSection(sec.key, (s) => ({
                        ...s,
                        design: { ...s.design, arabicFontSize: Number(e.target.value) || 28 },
                      }))
                    }
                    className="w-full px-3 py-2 border border-[#DCD5C7] rounded-md"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#3E3A34]">ফন্ট স্টাইল</span>
                  <select
                    value={sec.design.fontFamily}
                    onChange={(e) =>
                      updateLocalSection(sec.key, (s) => ({
                        ...s,
                        design: { ...s.design, fontFamily: e.target.value as FontFamilyOption },
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-[#DCD5C7] rounded-md bg-white"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#3E3A34]">অ্যালাইনমেন্ট</span>
                  <select
                    value={sec.design.textAlign}
                    onChange={(e) =>
                      updateLocalSection(sec.key, (s) => ({
                        ...s,
                        design: { ...s.design, textAlign: e.target.value as TextAlignOption },
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-[#DCD5C7] rounded-md bg-white"
                  >
                    <option value="left">বাম (Left)</option>
                    <option value="center">মাঝে (Center)</option>
                    <option value="right">ডান (Right)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#3E3A34]">কার্ড স্টাইল</span>
                  <select
                    value={sec.design.cardStyle}
                    onChange={(e) =>
                      updateLocalSection(sec.key, (s) => ({
                        ...s,
                        design: { ...s.design, cardStyle: e.target.value as CardStyleOption },
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-[#DCD5C7] rounded-md bg-white"
                  >
                    <option value="flat">Flat (বর্ডার ছাড়া)</option>
                    <option value="hairline">Hairline Border</option>
                    <option value="framed">Framed (স্পষ্ট বর্ডার)</option>
                    <option value="elevated">Elevated (হালকা ছায়া)</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="border-t border-[#E4DED2] pt-5 flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={sec.published}
                  onChange={(e) =>
                    updateLocalSection(sec.key, (s) => ({ ...s, published: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0F3D2E]"
                />
                <span>এই বিভাগটি সাধারণ দর্শকদের জন্য প্রকাশ করুন</span>
              </label>

              <button
                type="button"
                disabled={savingSection}
                onClick={() => handleSaveSection(sec)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-[#0F3D2E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {savingSection ? 'সংরক্ষণ হচ্ছে...' : 'ডিজাইন ও তথ্য সংরক্ষণ করুন'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F2EB] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (10 Dedicated Admin Sections) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-72 bg-[#0B3B2C] text-[#FAF6EE] flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/15 flex items-center justify-between">
          <div>
            <AlHudaLogo variant="light" compact />
            <p className="text-[11px] text-[#CFC8BA] mt-1">অ্যাডমিন কন্ট্রোল প্যানেল</p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-white/80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeNav === item.key;
            const Icon =
              item.key === 'home'
                ? Home
                : item.key === 'chat_password'
                ? KeyRound
                : item.key === 'chat_security'
                ? Shield
                : BookOpen;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveNav(item.key);
                  setSectionTab('items');
                  setHomeSubTab('hero');
                  setSidebarOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-md transition-colors flex items-start gap-2.5 cursor-pointer ${
                  active ? 'bg-[#E8CFA0] text-[#0F3D2E]' : 'text-[#E8E3D9] hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{item.label}</p>
                  <p
                    className={`text-[10px] truncate ${
                      active ? 'text-[#0F3D2E]/80' : 'text-[#CFC8BA]/80'
                    }`}
                  >
                    {item.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/15 space-y-2 text-xs">
          <p className="text-[#CFC8BA] truncate">{adminEmail}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded border border-white/25 hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> সাইট দেখুন
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> লগআউট
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E4DED2] px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded border border-[#DCD5C7] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-bn-serif text-lg md:text-xl font-semibold text-[#181816] truncate">
              {NAV_ITEMS.find((n) => n.key === activeNav)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileNameDraft(adminProfile.displayName);
                setProfileBioDraft(adminProfile.bio || '');
                setProfileModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-xs font-semibold text-[#0F3D2E] hover:bg-[#EFE8D8] cursor-pointer"
              title="অ্যাডমিন প্রোফাইল"
            >
              {adminProfile.avatarUrl ? (
                <img
                  src={adminProfile.avatarUrl}
                  alt={adminProfile.displayName}
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <User className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">প্রোফাইল</span>
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-semibold text-[#0F3D2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              প্রকাশিত সাইট দেখুন
            </button>
          </div>
        </header>

        <AdminCallOverlay
          callState={callState}
          callKind={callKind}
          peerName={callPeerName}
          muted={callMuted}
          cameraOff={callCameraOff}
          localVideoRef={localVideoRef}
          remoteVideoRef={remoteVideoRef}
          remoteAudioRef={remoteAudioRef}
          onAccept={acceptIncomingCall}
          onRejectOrHangup={rejectOrHangupCall}
          onToggleMute={toggleCallMute}
          onToggleCamera={toggleCallCamera}
        />

        <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto space-y-6">
          {notice && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-[#5C5850]">তথ্য লোড হচ্ছে...</div>
          ) : activeNav === 'home' && home ? (
            <div className="space-y-6">
              <div className="inline-flex rounded-md border border-[#DCD5C7] bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setHomeSubTab('hero')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded cursor-pointer ${
                    homeSubTab === 'hero' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                  }`}
                >
                  <Layout className="w-3.5 h-3.5" /> হোম পেজ ও গ্লোবাল ডিজাইন
                </button>
                <button
                  type="button"
                  onClick={() => setHomeSubTab('contact_cms')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded cursor-pointer ${
                    homeSubTab === 'contact_cms' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" /> ৮. অ্যাডমিন যোগাযোগ কনটেন্ট ও ডিজাইন
                </button>
              </div>

              {homeSubTab === 'contact_cms' && activeSectionMeta ? (
                renderSectionCms(activeSectionMeta)
              ) : (
                <div className="bg-white border border-[#E4DED2] rounded-lg p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">ব্র্যান্ড নাম</span>
                      <input
                        type="text"
                        value={home.brandName}
                        onChange={(e) => setHome({ ...home, brandName: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">ব্র্যান্ড উপশিরোনাম</span>
                      <input
                        type="text"
                        value={home.brandSubtitle}
                        onChange={(e) => setHome({ ...home, brandSubtitle: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1 md:col-span-2">
                      <span className="font-semibold text-[#3E3A34]">হিরো শিরোনাম</span>
                      <input
                        type="text"
                        value={home.heroTitle}
                        onChange={(e) => setHome({ ...home, heroTitle: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1 md:col-span-2">
                      <span className="font-semibold text-[#3E3A34]">হিরো বিবরণ</span>
                      <textarea
                        rows={3}
                        value={home.heroDescription}
                        onChange={(e) => setHome({ ...home, heroDescription: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">হিরো ছোট লাইন (Eyebrow)</span>
                      <input
                        type="text"
                        value={home.heroEyebrow}
                        onChange={(e) => setHome({ ...home, heroEyebrow: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">জরুরি ঘোষণা ব্যানার (ঐচ্ছিক)</span>
                      <input
                        type="text"
                        value={home.announcementText || ''}
                        onChange={(e) => setHome({ ...home, announcementText: e.target.value })}
                        placeholder="খালি রাখলে দেখাবে না"
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">গ্লোবাল ব্যাকগ্রাউন্ড রং</span>
                      <input
                        type="color"
                        value={home.globalBackgroundColor}
                        onChange={(e) =>
                          setHome({ ...home, globalBackgroundColor: e.target.value })
                        }
                        className="w-full h-9 rounded border border-[#DCD5C7] cursor-pointer"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">গ্লোবাল অ্যাকসেন্ট রং</span>
                      <input
                        type="color"
                        value={home.globalAccentColor}
                        onChange={(e) => setHome({ ...home, globalAccentColor: e.target.value })}
                        className="w-full h-9 rounded border border-[#DCD5C7] cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="border-t border-[#E4DED2] pt-5 space-y-3">
                    <h3 className="text-sm font-semibold text-[#181816]">হিরো ছবি পরিবর্তন</h3>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F3D2E] text-white text-xs font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingCover ? 'আপলোড হচ্ছে...' : 'নতুন ছবি আপলোড'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await handleUploadImage(f);
                            if (url) setHome({ ...home, heroImage: url });
                          }}
                        />
                      </label>
                      <ResilientImage
                        src={home.heroImage}
                        alt="Hero preview"
                        className="h-16 w-28 object-cover rounded border border-[#E4DED2]"
                      />
                    </div>
                  </div>

                  <div className="border-t border-[#E4DED2] pt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <label className="space-y-1 md:col-span-2">
                      <span className="font-semibold text-[#3E3A34]">যোগাযোগ কার্ডের শিরোনাম</span>
                      <input
                        type="text"
                        value={home.contactHeadline}
                        onChange={(e) => setHome({ ...home, contactHeadline: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1 md:col-span-2">
                      <span className="font-semibold text-[#3E3A34]">যোগাযোগ কার্ডের বিবরণ</span>
                      <textarea
                        rows={2}
                        value={home.contactDescription}
                        onChange={(e) => setHome({ ...home, contactDescription: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">যোগাযোগ বাটন লেখা</span>
                      <input
                        type="text"
                        value={home.contactButtonLabel}
                        onChange={(e) => setHome({ ...home, contactButtonLabel: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#3E3A34]">ফুটার লেখা</span>
                      <input
                        type="text"
                        value={home.footerText}
                        onChange={(e) => setHome({ ...home, footerText: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                    <label className="space-y-1 md:col-span-2">
                      <span className="font-semibold text-[#3E3A34]">পরিচিতি বিবরণ (About)</span>
                      <textarea
                        rows={3}
                        value={home.aboutText}
                        onChange={(e) => setHome({ ...home, aboutText: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end pt-3">
                    <button
                      type="button"
                      disabled={savingHome}
                      onClick={handleSaveHome}
                      className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-md bg-[#0F3D2E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      {savingHome ? 'সংরক্ষণ হচ্ছে...' : 'হোম পেজ পরিবর্তন সংরক্ষণ করুন'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activeNav === 'chat_password' ? (
            <div className="space-y-6">
              <div className="bg-white border border-[#E4DED2] rounded-lg p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DED2] pb-5">
                  <div className="space-y-1">
                    <h2 className="font-bn-serif text-xl font-semibold text-[#181816]">
                      Chat Access Password Settings
                    </h2>
                    <p className="text-sm text-[#5C5850]">
                      পুরো চ্যাট ব্যবস্থার জন্য একটি মাত্র শেয়ার্ড পাসওয়ার্ড। এটি শুধুমাত্র সার্ভারে এনক্রিপ্টেড (scrypt hash) অবস্থায় সংরক্ষিত থাকে।
                    </p>
                  </div>

                  <div className="text-right text-xs space-y-1 tabular-nums">
                    <p className="font-semibold text-[#181816]">
                      পাসওয়ার্ড অবস্থা:{' '}
                      <span
                        className={
                          chatSettings?.passwordConfigured ? 'text-emerald-800' : 'text-amber-700'
                        }
                      >
                        {chatSettings?.passwordConfigured ? 'নির্ধারিত আছে' : 'নির্ধারিত নয়'}
                      </span>
                    </p>
                    <p className="text-[#6B665C]">
                      সংস্করণ: v{chatSettings?.passwordVersion || 1} · সক্রিয় সেশন:{' '}
                      {chatSettings?.activeChatSessions || 0}টি
                    </p>
                  </div>
                </div>

                {/* Temporary Disable / Re-enable Toggle */}
                <div className="rounded-lg border border-[#E4DED2] bg-[#FAF8F4] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#181816]">
                      চ্যাট প্রবেশ নিয়ন্ত্রণ:{' '}
                      <span
                        className={chatSettings?.chatEnabled ? 'text-emerald-800' : 'text-red-700'}
                      >
                        {chatSettings?.chatEnabled ? 'চালু আছে' : 'সাময়িকভাবে বন্ধ আছে'}
                      </span>
                    </p>
                    <p className="text-xs text-[#5C5850]">
                      বন্ধ করলে সাথে সাথে সকল পূর্বের চ্যাট সেশন বাতিল হবে এবং কেউ নতুন করে প্রবেশ করতে পারবে না।
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleChatEnabled(!chatSettings?.chatEnabled)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      chatSettings?.chatEnabled
                        ? 'bg-red-700 text-white hover:bg-red-800'
                        : 'bg-[#0F3D2E] text-white hover:opacity-90'
                    }`}
                  >
                    {chatSettings?.chatEnabled ? (
                      <>
                        <ShieldOff className="w-4 h-4" /> চ্যাট প্রবেশ সাময়িকভাবে বন্ধ করুন
                      </>
                    ) : (
                      <>
                        <Shield className="w-4 h-4" /> চ্যাট প্রবেশ পুনরায় চালু করুন
                      </>
                    )}
                  </button>
                </div>

                {/* Set / Change Shared Password Form */}
                {chatSettings?.passwordSource === 'env' ? (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    বর্তমানে <code className="font-mono">CHAT_ACCESS_PASSWORD</code> এনভায়রনমেন্ট ভেরিয়েবল সক্রিয় রয়েছে। ড্যাশবোর্ড থেকে পাসওয়ার্ড পরিবর্তন করতে Secrets থেকে এটি খালি করুন।
                  </div>
                ) : (
                  <form onSubmit={handleSetChatPassword} className="space-y-4 max-w-lg">
                    <h3 className="text-sm font-semibold text-[#181816]">
                      {chatSettings?.passwordConfigured
                        ? 'শেয়ার্ড চ্যাট পাসওয়ার্ড পরিবর্তন করুন'
                        : 'নতুন শেয়ার্ড চ্যাট পাসওয়ার্ড পরিবর্তন / রিসেট করুন'}
                    </h3>

                    <div>
                      <label className="block text-xs font-semibold text-[#3E3A34] mb-1">
                        নতুন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          value={newChatPassword}
                          onChange={(e) => setNewChatPassword(e.target.value)}
                          minLength={4}
                          required
                          autoComplete="new-password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-[#DCD5C7] rounded-md"
                          placeholder="নতুন শেয়ার্ড পাসওয়ার্ড লিখুন"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C5850] cursor-pointer"
                        >
                          {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#3E3A34] mb-1">
                        নতুন পাসওয়ার্ড নিশ্চিত করুন
                      </label>
                      <input
                        type={showNewPass ? 'text' : 'password'}
                        value={confirmChatPassword}
                        onChange={(e) => setConfirmChatPassword(e.target.value)}
                        minLength={4}
                        required
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 text-sm border border-[#DCD5C7] rounded-md"
                        placeholder="পুনরায় পাসওয়ার্ডটি লিখুন"
                      />
                    </div>

                    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        পাসওয়ার্ড পরিবর্তন করলে আগের পাসওয়ার্ড আর কাজ করবে না এবং বর্তমানে অনুমোদিত সকল ব্যবহারকারীর চ্যাট সেশন তাৎক্ষণিকভাবে বাতিল হবে।
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-md bg-[#0F3D2E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      {savingPassword
                        ? 'আপডেট হচ্ছে...'
                        : chatSettings?.passwordConfigured
                        ? 'পাসওয়ার্ড পরিবর্তন নিশ্চিত করুন'
                        : 'পাসওয়ার্ড পরিবর্তন / রিসেট করুন'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : activeNav === 'chat_security' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap rounded-md border border-[#DCD5C7] bg-white p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setSecurityTab('inbox')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded cursor-pointer ${
                      securityTab === 'inbox' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> ব্যক্তিগত ইনবক্স ({mergeDuplicateInboxRooms(threads.length).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecurityTab('sessions')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded cursor-pointer ${
                      securityTab === 'sessions' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" /> সক্রিয় সেশন ({sessions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecurityTab('logs')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded cursor-pointer ${
                      securityTab === 'logs' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" /> নিরাপত্তা লগ
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecurityTab('backup')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded cursor-pointer ${
                      securityTab === 'backup' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                    }`}
                  >
                    <FileArchive className="w-3.5 h-3.5" /> ব্যাকআপ ও ZIP
                  </button>
                </div>

                {securityTab === 'sessions' && sessions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRevokeAllSessions}
                    className="px-4 py-2 rounded-md bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer"
                  >
                    সকল সেশন বাতিল করুন
                  </button>
                )}
              </div>

              {securityTab === 'inbox' ? (
                <AdminChatInbox
                  adminToken={adminToken}
                  threads={threads}
                  selectedThreadId={selectedThreadId}
                  threadMessages={threadMessages}
                  typingByThread={typingByThread}
                  userProfile={selectedUserProfile}
                  onSelectThread={openThread}
                  onThreadMessagesChange={setThreadMessages}
                  onRefreshThreads={loadChatSecurityData}
                  onSendTyping={sendAdminTyping}
                  onStartCall={startAdminCall}
                  callBusy={callState !== 'idle'}
                  onError={(msg) => setError(msg)}
                  onFlash={flash}
                  onAuthFail={handleAuthFail}
                />
              ) : securityTab === 'sessions' ? (
                <div className="bg-white border border-[#E4DED2] rounded-lg overflow-x-auto">
                  {sessions.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#6B665C]">
                      বর্তমানে কোনো সক্রিয় চ্যাট ব্যবহারকারী সেশন নেই।
                    </div>
                  ) : (
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#FAF8F4] border-b border-[#E4DED2] text-xs text-[#5C5850]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">ব্যবহারকারী</th>
                          <th className="px-4 py-3 font-semibold">অবস্থা</th>
                          <th className="px-4 py-3 font-semibold">পাসওয়ার্ড সংস্করণ</th>
                          <th className="px-4 py-3 font-semibold">প্রবেশের সময়</th>
                          <th className="px-4 py-3 font-semibold text-right">নিয়ন্ত্রণ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0ECE4]">
                        {sessions.map((s) => (
                          <tr key={s.sessionId}>
                            <td className="px-4 py-3 font-medium text-[#181816]">{s.displayName}</td>
                            <td className="px-4 py-3 text-xs">
                              <span
                                className={
                                  s.online ? 'text-emerald-700 font-semibold' : 'text-[#8A8478]'
                                }
                              >
                                {s.online ? '● অনলাইন' : 'অফলাইন'}
                              </span>
                            </td>
                            <td className="px-4 py-3 tabular-nums text-[#5C5850]">
                              v{s.passwordVersion}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-[#5C5850]">
                              {formatBengaliTime(s.createdAt)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleRevokeSession(s.sessionId)}
                                className="px-3 py-1.5 rounded border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                বাতিল করুন
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : securityTab === 'backup' ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="bg-white border border-[#E4DED2] rounded-lg p-6 space-y-4">
                      <div className="space-y-1">
                        <h3 className="font-bn-serif text-lg font-semibold text-[#181816]">
                          CMS ব্যাকআপ ও রিস্টোর (JSON)
                        </h3>
                        <p className="text-xs text-[#5C5850] leading-relaxed">
                          হোম পেজ, ৮টি বিভাগ ও সমস্ত ইসলামিক কনটেন্ট ব্যাকআপ নিন বা পূর্বের ব্যাকআপ ফাইল পুনরুদ্ধার করুন। রিস্টোর করার আগে বর্তমান ডেটার একটি স্বয়ংক্রিয় সেফটি ব্যাকআপ সার্ভারে সংরক্ষিত হয়।
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleDownloadBackup}
                          disabled={downloadingBackup}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-[#0F3D2E] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloadingBackup ? 'তৈরি হচ্ছে...' : 'ব্যাকআপ ডাউনলোড'}
                        </button>
                        <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-[#0F3D2E] text-xs font-semibold hover:bg-[#EFE8D8] cursor-pointer">
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          {restoringBackup ? 'রিস্টোর হচ্ছে...' : 'ব্যাকআপ রিস্টোর'}
                          <input
                            type="file"
                            accept="application/json,.json"
                            className="hidden"
                            onChange={(e) => {
                              handleSelectRestoreFile(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      {pendingRestore && (
                        <div className="rounded-md border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-950">
                          <p className="font-semibold">
                            নিশ্চিতকরণ: “{pendingRestore.fileName}” ({pendingRestore.sectionsCount} বিভাগ, {pendingRestore.itemsCount} কনটেন্ট) রিস্টোর করবেন?
                          </p>
                          <p className="text-amber-900">
                            রিস্টোর শুরু হওয়ার আগে বর্তমান CMS ডেটার একটি স্বয়ংক্রিয় সেফটি ব্যাকআপ <code className="font-mono">.data/backups/</code> ফোল্ডারে সংরক্ষিত হবে।
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={handleConfirmRestoreBackup}
                              disabled={restoringBackup}
                              className="px-3.5 py-1.5 rounded bg-[#0F3D2E] text-white font-semibold disabled:opacity-60 cursor-pointer"
                            >
                              {restoringBackup ? 'রিস্টোর হচ্ছে...' : 'রিস্টোর নিশ্চিত করুন'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingRestore(null)}
                              disabled={restoringBackup}
                              className="px-3.5 py-1.5 rounded border border-amber-300 bg-white font-semibold cursor-pointer"
                            >
                              বাতিল
                            </button>
                          </div>
                        </div>
                      )}

                      {lastPreRestoreFile && (
                        <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
                          সর্বশেষ রিস্টোরের পূর্বে সংরক্ষিত সেফটি ব্যাকআপ:{' '}
                          <code className="font-mono">{lastPreRestoreFile}</code>
                        </p>
                      )}
                    </div>

                    <div className="bg-white border border-[#E4DED2] rounded-lg p-6 space-y-4">
                      <div className="space-y-1">
                        <h3 className="font-bn-serif text-lg font-semibold text-[#181816]">
                          ক্লিন সোর্স কোড ZIP এক্সপোর্ট
                        </h3>
                        <p className="text-xs text-[#5C5850] leading-relaxed">
                          সম্পূর্ণ প্রজেক্টের পরিষ্কার সোর্স কোড ZIP আকারে ডাউনলোড করুন। এতে <code className="font-mono">.data/</code>, <code className="font-mono">.backup/</code>, <code className="font-mono">.aistudio/</code>, <code className="font-mono">.env</code>, <code className="font-mono">node_modules/</code>, <code className="font-mono">dist/</code> ও <code className="font-mono">.git/</code> বাদ দেওয়া হয়েছে (শুধু <code className="font-mono">.env.example</code> ও <code className="font-mono">README.md</code> রাখা হয়েছে)।
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleDownloadCleanZip}
                          disabled={downloadingZip}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B3B2C] text-[#FAF6EE] text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                        >
                          <FileArchive className="w-4 h-4 text-[#D9B663]" />
                          {downloadingZip ? 'ZIP তৈরি হচ্ছে...' : 'al-huda-source-code.zip ডাউনলোড'}
                        </button>
                        <button
                          type="button"
                          onClick={handlePrepareDirectZipLink}
                          disabled={preparingZipLink}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-[#0B3B2C] text-xs font-semibold hover:bg-[#EFE8D8] disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {preparingZipLink ? 'লিংক তৈরি হচ্ছে...' : 'সরাসরি ডাউনলোড লিংক (Android)'}
                        </button>
                      </div>
                      {zipDirectUrl && (
                        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-emerald-900">
                            একবার ব্যবহারযোগ্য ডাউনলোড লিংক প্রস্তুত (মেয়াদ ৫৫ সেকেন্ড):
                          </span>
                          <a
                            href={zipDirectUrl}
                            download="al-huda-source-code.zip"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (zipLinkTimerRef.current) clearTimeout(zipLinkTimerRef.current);
                              setTimeout(() => setZipDirectUrl(null), 1500);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#0B3B2C] text-[#FAF6EE] font-semibold"
                          >
                            <Download className="w-3.5 h-3.5 text-[#D9B663]" /> এখানে ট্যাপ করে ডাউনলোড করুন
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {safetyBackups.length > 0 && (
                    <div className="bg-white border border-[#E4DED2] rounded-lg p-5 space-y-3">
                      <h4 className="font-bn-serif text-base font-semibold text-[#181816]">
                        স্বয়ংক্রিয় প্রি-রিস্টোর সেফটি ব্যাকআপ ({safetyBackups.length})
                      </h4>
                      <div className="divide-y divide-[#F0ECE4]">
                        {safetyBackups.map((b) => (
                          <div key={b.fileName} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-mono text-[#181816] truncate">{b.fileName}</p>
                              <p className="text-[#6B665C] tabular-nums">
                                {formatBengaliTime(b.createdAt)} · {(b.size / 1024).toFixed(1)} KB
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownloadSafetyBackup(b.fileName)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#DCD5C7] bg-[#FAF6EE] text-[#0F3D2E] font-semibold cursor-pointer"
                            >
                              <Download className="w-3 h-3" /> ডাউনলোড
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-[#E4DED2] rounded-lg divide-y divide-[#F0ECE4]">
                  {securityLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#6B665C]">
                      এখনো কোনো নিরাপত্তা ইভেন্ট রেকর্ড হয়নি।
                    </div>
                  ) : (
                    securityLogs.map((log) => (
                      <div key={log.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <p className="font-medium text-[#181816]">{log.summary}</p>
                          <p className="text-[#6B665C]">উৎস: {log.actor}</p>
                        </div>
                        <span className="tabular-nums text-[#8A8478]">
                          {formatBengaliTime(log.timestamp)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : activeSectionMeta ? (
            renderSectionCms(activeSectionMeta)
          ) : null}
        </main>
      </div>

      {/* Content Editor Modal */}
      {editingItem !== undefined && activeSectionMeta && (
        <AdminContentEditorModal
          adminToken={adminToken}
          sectionKey={activeSectionMeta.key}
          sectionDesign={activeSectionMeta.design}
          initialItem={editingItem}
          onClose={() => setEditingItem(undefined)}
          onSave={async (saved) => {
            setItems((prev) => {
              const exists = prev.some((i) => i.id === saved.id);
              return exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [...prev, saved];
            });
            setEditingItem(undefined);
            await onSiteUpdated();
            flash(
              saved.status === 'published'
                ? 'বিষয়টি সংরক্ষিত ও প্রকাশিত হয়েছে।'
                : 'বিষয়টি খসড়া হিসেবে সংরক্ষিত হয়েছে।'
            );
          }}
        />
      )}
      {/* Admin Profile Editor Modal */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setProfileModalOpen(false)}
        >
          <form
            onSubmit={handleSaveAdminProfile}
            className="w-full max-w-sm bg-white border border-[#E3DAC5] rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bn-serif text-lg font-semibold text-[#161614]">
                অ্যাডমিন প্রোফাইল
              </h2>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col items-center gap-3">
              <div className="w-20 h-20 rounded-full bg-[#0B3B2C] border-2 border-[#D9B663] flex items-center justify-center overflow-hidden text-[#D9B663]">
                {adminProfile.avatarUrl ? (
                  <img
                    src={adminProfile.avatarUrl}
                    alt={adminProfile.displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-9 h-9" />
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-xs font-semibold text-[#0B3B2C] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingAvatar ? 'আপলোড হচ্ছে...' : 'প্রোফাইল ছবি পরিবর্তন'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadAdminAvatar(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[#3E3A34]">প্রদর্শিত নাম</span>
              <input
                type="text"
                value={profileNameDraft}
                onChange={(e) => setProfileNameDraft(e.target.value)}
                maxLength={80}
                required
                className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[#3E3A34]">পরিচিতি (Bio)</span>
              <textarea
                rows={3}
                value={profileBioDraft}
                onChange={(e) => setProfileBioDraft(e.target.value)}
                maxLength={300}
                placeholder="সংক্ষিপ্ত পরিচয় লিখুন..."
                className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
              />
            </label>
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2.5 rounded-md bg-[#0B3B2C] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
