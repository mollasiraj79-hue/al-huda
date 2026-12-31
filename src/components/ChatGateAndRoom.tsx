
const getPersistentChatUid = (): string => {
    try {
        if (typeof window !== 'undefined') {
            let id = localStorage.getItem('al_huda_chat_uid');
            if (!id) {
                id = crypto.randomUUID();
                localStorage.setItem('al_huda_chat_uid', id);
            }
            return id;
        }
    } catch (e) {}
    return 'user_guest';
};


// নিরাপদ অডিও/ভিডিও মিডিয়া স্ট্রিম
async function getSafeUserMediaStream(videoRequested: boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('এই ব্রাউজারে ক্যামেরা/মাইক্রোফোন ব্যবহার করা যাচ্ছে না।');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: videoRequested ? { facingMode: 'user' } : false
  });
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, CheckCheck, Copy, Edit3, Eye, EyeOff, FileUp, Film, Forward, Image as ImageIcon, Lock, LogOut, Mic, MicOff, MoreVertical, Music, Phone, PhoneOff, Pin, Plus, Reply, Send, ShieldCheck, Smile, Square, Trash2, Upload, User, Video, VideoOff, X,  } from 'lucide-react';
import { ApiError, apiRequest, formatBengaliTime } from '../lib/api';
import {
  CHAT_FILE_ACCEPT,
  CHAT_PICKER_EMOJIS,
  CHAT_REACTION_EMOJIS,
  formatLastSeen,
  formatSeenClock,
} from '../lib/chatConstants';
import {
  playMessageChime,
  requestNotificationPermissionQuietly,
  showBrowserNotification,
  startCallRingtone,
  stopCallRingtone,
} from '../lib/notify';
import type { ChatAttachment, ChatMessage, ChatProfile } from '../shared/types';
import { AlHudaLogo } from './AlHudaLogo';
import { ChatAttachmentView } from './ChatAttachmentView';

interface ChatGateAndRoomProps {
  chatStatus: {
    enabled: boolean;
    passwordConfigured: boolean;
  };
  chatToken: string | null;
  chatUser: {
    userId: string;
    sessionId: string;
    displayName: string;
  } | null;
  onAuthenticated: (
    token: string,
    user: { userId: string; sessionId: string; displayName: string }
  ) => void;
  onSessionCleared: (notice?: string) => void;
  onBackHome: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function ChatGateAndRoom({
  chatStatus,
  chatToken,
  chatUser,
  onAuthenticated,
  onSessionCleared,
  onBackHome,
}: ChatGateAndRoomProps) {
  const [displayName, setDisplayName] = useState('');
      const [userName, setUserName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [revokedNotice, setRevokedNotice] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [adminProfile, setAdminProfile] = useState<ChatProfile>({
    userId: 'admin',
    displayName: 'অ্যাডমিন — AL-HUDA (الهدى)',
    bio: '',
    online: false,
    lastSeenAt: null,
  });
  const [ownProfile, setOwnProfile] = useState<ChatProfile | null>(null);
  const [adminTyping, setAdminTyping] = useState(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyToMsg, setReplyToMsg] = useState<ChatMessage | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Editing & message action menu (long-press or button)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [activeActionMsg, setActiveActionMsg] = useState<ChatMessage | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Profile modals
  const [showAdminProfileModal, setShowAdminProfileModal] = useState(false);
  const [showOwnProfileModal, setShowOwnProfileModal] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [profileBioDraft, setProfileBioDraft] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // File pickers
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Voice recording (MediaRecorder API)
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);

  // WebSocket & WebRTC 1-to-1 Audio/Video Call
  const wsRef = useRef<WebSocket | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const [callState, setCallState] = useState<'idle' | 'calling' | 'incoming' | 'active'>('idle');
  const [callKind, setCallKind] = useState<'audio' | 'video'>('audio');
  const [incomingOffer, setIncomingOffer] = useState<RTCSessionDescriptionInit | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.pinned && !m.deletedForEveryone),
    [messages]
  );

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
    setIncomingOffer(null);
    setMuted(false);
    setCameraOff(false);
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

  const handleEnterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRevokedNotice(null);
    if (!password.trim()) {
      setError('অনুগ্রহ করে চ্যাট প্রবেশ পাসওয়ার্ড লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: { userId: string; sessionId: string; displayName: string };
      }>('/api/chat/enter', {
        method: 'POST',
        body: JSON.stringify({
          displayName: displayName.trim(),
          password,
        }),
      });
      setPassword('');
      requestNotificationPermissionQuietly();
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
        if (err?.response?.status === 403 || err?.message?.includes('সর্বোচ্চ ২ জন')) {
          alert('এই চ্যাট রুমে ইতোমধ্যে সর্বোচ্চ ২ জন সদস্য যুক্ত আছেন। তৃতীয় কারও প্রবেশাধিকার নেই।');
          return;
        }
      setError(err instanceof Error ? err.message : 'প্রবেশ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const createPeerConnection = () => {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    pc.onicecandidate = (e) => {
      if (e.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'call:ice', candidate: e.candidate }));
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

  const startCall = async (kind: 'audio' | 'video') => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setCallNotice('সার্ভারের সাথে রিয়েল-টাইম সংযোগ নেই।');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCallNotice('আপনার ব্রাউজার অডিও/ভিডিও কল সমর্থন করে না।');
      return;
    }
    setCallNotice(null);
    setCallKind(kind);
    try {
      const stream = await getSafeUserMediaStream(true);
      localStreamRef.current = stream;
      if (localVideoRef.current && kind === 'video') {
        localVideoRef.current.srcObject = stream;
      }
      const pc = createPeerConnection();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      wsRef.current.send(JSON.stringify({ type: 'call:offer', kind, offer }));
      setCallState('calling');
    } catch {
      setCallNotice('মাইক্রোফোন বা ক্যামেরার অনুমতি পাওয়া যায়নি।');
      cleanupCall();
    }
  };

  const acceptIncomingCall = async () => {
    if (!incomingOffer || !wsRef.current) return;
    stopCallRingtone();
    setCallNotice(null);
    try {
      const stream = await getSafeUserMediaStream(true);
      localStreamRef.current = stream;
      if (localVideoRef.current && callKind === 'video') {
        localVideoRef.current.srcObject = stream;
      }
      const pc = createPeerConnection();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(incomingOffer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      wsRef.current.send(JSON.stringify({ type: 'call:answer', answer }));
      setCallState('active');
    } catch {
      setCallNotice('কল গ্রহণ করা যায়নি—মাইক্রোফোন/ক্যামেরার অনুমতি পরীক্ষা করুন।');
      rejectOrHangupCall();
    }
  };

  const rejectOrHangupCall = () => {
    stopCallRingtone();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: callState === 'incoming' ? 'call:reject' : 'call:hangup' })
      );
    }
    cleanupCall();
  };

  const toggleMute = () => {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = muted;
    });
    setMuted((v) => !v);
  };

  const toggleCamera = () => {
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = cameraOff;
    });
    setCameraOff((v) => !v);
  };

  // Load messages + connect WebSocket
  useEffect(() => {
    // SHARED PASSWORD ENTRY PAGE (PERFECT SINGLE FACE - NO CRASH)
  // SHARED PASSWORD ENTRY PAGE (100% SINGLE FACE - NO CRASH)
  if (!chatToken || !chatUser) {
    const handleBackClick = () => {
      try {
        if (typeof onBackHome === 'function') { onBackHome(); return; }
        if (typeof onBack === 'function') { onBack(); return; }
      } catch (err) {}
      window.location.href = '/';
    };

    const isSubmitting = typeof submitting !== 'undefined' ? submitting : false;
    const currentError = typeof gateError !== 'undefined' ? gateError : (typeof error !== 'undefined' ? error : null);

    return (
      <div className="w-full min-h-screen bg-[#FAF6EE] flex flex-col items-center justify-center p-4 selection:bg-[#D9B663] selection:text-[#0B3B2C]">
        {/* Top Header Bar */}
        <div className="w-full max-w-sm flex items-center justify-between mb-4 px-1">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3B2C] hover:text-[#164E3D] bg-white border border-[#DCD5C7] px-3 py-1.5 rounded-lg shadow-sm transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>হোম পেজে ফিরে যান</span>
          </button>
          <span className="text-xs font-serif tracking-wider text-[#0B3B2C] font-bold">AL-HUDA الهدى</span>
        </div>

        {/* The Single Green Islamic Card */}
        <div className="w-full max-w-sm bg-[#0B3B2C] border border-[#D9B663]/40 rounded-2xl p-6 sm:p-7 shadow-2xl flex flex-col text-center">
          {/* Lock Emblem */}
          <div className="w-12 h-12 rounded-full bg-[#164E3D] border border-[#D9B663]/30 text-[#D9B663] flex items-center justify-center mx-auto mb-3 shadow-inner">
            <Lock className="w-6 h-6" />
          </div>

          <h2 className="text-xl font-bold font-serif text-[#FAF6EE] mb-1.5">
            ব্যক্তিগত পরামর্শ ও অ্যাডমিন যোগাযোগ
          </h2>
          <p className="text-xs text-[#FAF6EE]/80 mb-5 leading-relaxed">
            নামাজ বা পবিত্রতা সংক্রান্ত যেকোনো প্রশ্ন বা নির্দেশনার জন্য অ্যাডমিনের সাথে সরাসরি চ্যাটে যুক্ত হতে নাম ও পাসওয়ার্ড লিখুন।
          </p>

          {/* Form */}
          <div className="space-y-3.5 text-left">
            <div>
              <label className="block text-xs font-medium text-[#FAF6EE]/90 mb-1">
                আপনার নাম
              </label>
              <input
                type="text"
                placeholder="যেমন: আব্দুল্লাহ"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#161614] rounded-xl text-sm border border-[#DCD5C7] focus:outline-none focus:ring-2 focus:ring-[#D9B663] placeholder:text-gray-400 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#FAF6EE]/90 mb-1">
                শেয়ার্ড চ্যাট পাসওয়ার্ড
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="পাসওয়ার্ড লিখুন"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleEnterSubmit(e)}
                  className="w-full px-3.5 py-2.5 bg-white text-[#161614] rounded-xl text-sm border border-[#DCD5C7] focus:outline-none focus:ring-2 focus:ring-[#D9B663] placeholder:text-gray-400 font-medium pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 cursor-pointer"
                  title={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {currentError && (
              <div className="p-2.5 rounded-xl bg-red-900/40 border border-red-500/50 text-red-200 text-xs text-center font-medium">
                {currentError}
              </div>
            )}

            <button
              type="button"
              onClick={(e) => handleEnterSubmit(e)}
              disabled={isSubmitting || !password.trim()}
              className="w-full mt-2 py-3 bg-[#D9B663] hover:bg-[#c9a552] text-[#0B3B2C] font-bold rounded-xl text-sm shadow-lg transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              {isSubmitting ? 'যাচাই করা হচ্ছে...' : 'চ্যাটে প্রবেশ করুন'}
            </button>
          </div>
        </div>

        {/* Footer info */}
        <p className="mt-4 text-[11px] text-[#0B3B2C]/70 text-center font-medium">
          সঠিক শেয়ার্ড পাসওয়ার্ড দিলে তাৎক্ষণিক ব্যক্তিগত চ্যাট সেশন চালু হবে
        </p>
      </div>
    );
  };

    const connectWs = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'auth', token: chatToken }));
      };
      socket.onmessage = async (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'session:revoked') {
            cleanupCall();
            setRevokedNotice(payload.reason || 'আপনার চ্যাট সেশন বাতিল হয়েছে।');
            onSessionCleared(payload.reason);
            return;
          }
          if (payload.type === 'auth:ok' || payload.type === 'presence:update') {
            if (payload.adminProfile) {
              setAdminProfile(payload.adminProfile as ChatProfile);
            } else if (typeof payload.adminOnline === 'boolean') {
              setAdminProfile((prev) => ({
                ...prev,
                online: payload.adminOnline,
                lastSeenAt: payload.adminLastSeenAt ?? prev.lastSeenAt,
              }));
            }
            return;
          }
          if (payload.type === 'typing:start' && payload.fromRole === 'admin') {
            setAdminTyping(true);
            return;
          }
          if (payload.type === 'typing:stop' && payload.fromRole === 'admin') {
            setAdminTyping(false);
            return;
          }
          if (payload.type === 'message:created' && payload.message) {
            const incoming = payload.message as ChatMessage;
            setMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
            );
            if (incoming.senderRole === 'admin') {
              setAdminTyping(false);
              playMessageChime();
              flashToast(`নতুন বার্তা: ${incoming.senderName}`);
              showBrowserNotification(
                incoming.senderName,
                incoming.text || 'নতুন মিডিয়া/ফাইল বার্তা পাঠিয়েছেন'
              );
              apiRequest('/api/chat/seen', { method: 'POST' }, chatToken).catch(() => {});
            }
          } else if (payload.type === 'message:updated' && payload.message) {
            const updated = payload.message as ChatMessage;
            setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          } else if (payload.type === 'message:deleted' && payload.id) {
            setMessages((prev) => prev.filter((m) => m.id !== payload.id));
          } else if (payload.type === 'message:seen' && Array.isArray(payload.messageIds)) {
            const seenSet = new Set<string>(payload.messageIds);
            setMessages((prev) =>
              prev.map((m) =>
                seenSet.has(m.id) ? { ...m, seenAt: payload.seenAt, status: 'seen' } : m
              )
            );
          } else if (payload.type === 'call:offer' && payload.offer) {
            const kind = payload.kind === 'video' ? 'video' : 'audio';
            setCallKind(kind);
            setIncomingOffer(payload.offer);
            setCallState('incoming');
            startCallRingtone();
            showBrowserNotification(
              'আগত কল — AL-HUDA',
              `অ্যাডমিনের কাছ থেকে ${kind === 'video' ? 'ভিডিও' : 'অডিও'} কল আসছে...`
            );
          } else if (payload.type === 'call:answer' && payload.answer && pcRef.current) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(payload.answer));
            setCallState('active');
          } else if (payload.type === 'call:ice' && payload.candidate && pcRef.current) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else if (payload.type === 'call:reject' || payload.type === 'call:hangup') {
            setCallNotice(
              payload.type === 'call:reject' ? 'অ্যাডমিন কলটি গ্রহণ করেননি।' : 'কলটি শেষ হয়েছে।'
            );
            cleanupCall();
          }
        } catch {
          // ignore malformed messages
        }
      };
      socket.onclose = (ev) => {
        if (active && ev.code !== 4001) {
          reconnectTimer = setTimeout(connectWs, 3000);
        }
      };
    };

    loadMessages();
    connectWs();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      cleanupCall();
      wsRef.current?.close();
    };
  }, [chatToken, chatUser, onSessionCleared]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, adminTyping]);

  const sendTypingSignal = (value: string) => {
    setDraftText(value);
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: value.trim() ? 'typing:start' : 'typing:stop' }));
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'typing:stop' }));
      }
    }, 1500);
  };

  const sendMessageWithAttachments = async (
    text: string,
    attachments?: ChatAttachment[],
    replyOverrideId?: string
  ) => {
    if (!chatToken) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        '/api/chat/messages',
        {
          method: 'POST',
          body: JSON.stringify({
            text,
            attachments,
            replyToId: replyOverrideId ?? replyToMsg?.id,
          }),
        },
        chatToken
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setDraftText('');
      setReplyToMsg(null);
      setEmojiPickerOpen(false);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'typing:stop' }));
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setRevokedNotice(err.message);
        onSessionCleared(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'বার্তা পাঠানো যায়নি।');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftText.trim() || sending) return;
    await sendMessageWithAttachments(draftText.trim());
  };

  const handleFileUpload = async (file: File | undefined) => {
    setPlusMenuOpen(false);
    if (!file || !chatToken) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('ফাইলের আকার সর্বোচ্চ ১০ MB হতে পারবে।');
      return;
    }
    setUploadingFile(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ attachment: ChatAttachment }>(
        '/api/chat/upload',
        {
          method: 'POST',
          body: JSON.stringify({ dataUrl, fileName: file.name }),
        },
        chatToken
      );
      await sendMessageWithAttachments('', [res.attachment]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ফাইল আপলোড করা যায়নি।');
    } finally {
      setUploadingFile(false);
    }
  };

  // Voice recording
  const startVoiceRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('আপনার ব্রাউজার ভয়েস রেকর্ডিং সমর্থন করে না।');
      return;
    }
    try {
      const stream = await getSafeUserMediaStream(true);
      recordStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setRecording(true);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError('মাইক্রোফোনের অনুমতি পাওয়া যায়নি।');
    }
  };

  const stopRecordingInternal = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setRecording(false);
  };

  const cancelVoiceRecording = () => {
    stopRecordingInternal();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      rec.stop();
    }
    recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    recordStreamRef.current = null;
    recordChunksRef.current = [];
  };

  const sendVoiceRecording = async () => {
    const durationSec = recordSeconds;
    stopRecordingInternal();
    const rec = mediaRecorderRef.current;
    if (!rec || !chatToken) return;

    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });

    recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    recordStreamRef.current = null;

    const blob = new Blob(recordChunksRef.current, { type: rec.mimeType || 'audio/webm' });
    recordChunksRef.current = [];
    if (blob.size === 0) return;

    setUploadingFile(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('অডিও প্রক্রিয়াকরণ ব্যর্থ হয়েছে।'));
        reader.readAsDataURL(blob);
      });
      const res = await apiRequest<{ attachment: ChatAttachment }>(
        '/api/chat/upload',
        {
          method: 'POST',
          body: JSON.stringify({
            dataUrl,
            fileName: `voice_${Date.now()}.webm`,
            durationSec,
          }),
        },
        chatToken
      );
      await sendMessageWithAttachments('', [res.attachment]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ভয়েস বার্তা পাঠানো যায়নি।');
    } finally {
      setUploadingFile(false);
    }
  };

  // Message actions
  const handleSaveEdit = async (id: string) => {
    if (!chatToken || !editingText.trim()) return;
    setError(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/chat/messages/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify({ text: editingText.trim() }) },
        chatToken
      );
      setMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      setEditingId(null);
      setEditingText('');
      flashToast('বার্তা সম্পাদিত হয়েছে।');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionCleared(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'বার্তা সম্পাদনা করা যায়নি।');
      }
    }
  };

  const handleDeleteForMe = async (id: string) => {
    if (!chatToken) return;
    setActiveActionMsg(null);
    try {
      await apiRequest(`/api/chat/messages/${encodeURIComponent(id)}/delete-for-me`, { method: 'POST' }, chatToken);
      setMessages((prev) => prev.filter((m) => m.id !== id));
      flashToast('বার্তাটি কেবল আপনার তালিকা থেকে মুছে ফেলা হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'বার্তা মুছে ফেলা যায়নি।');
    }
  };

  const handleDeleteForEveryone = async (id: string) => {
    if (!chatToken) return;
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/chat/messages/${encodeURIComponent(id)}/delete-for-everyone`,
        { method: 'POST' },
        chatToken
      );
      setMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      flashToast('বার্তাটি সবার জন্য মুছে ফেলা হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সবার জন্য মুছে ফেলা যায়নি।');
    }
  };

  const handleToggleReaction = async (id: string, emoji: string) => {
    if (!chatToken) return;
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/chat/messages/${encodeURIComponent(id)}/reaction`,
        { method: 'PATCH', body: JSON.stringify({ emoji }) },
        chatToken
      );
      setMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
    } catch {
      // ignore invalid reaction
    }
  };

  const handleTogglePin = async (id: string) => {
    if (!chatToken) return;
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/chat/messages/${encodeURIComponent(id)}/pin`,
        { method: 'PATCH' },
        chatToken
      );
      setMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      flashToast(res.message.pinned ? 'বার্তাটি পিন করা হয়েছে।' : 'বার্তাটি আনপিন করা হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পিন করা যায়নি।');
    }
  };

  const handleForward = async (id: string) => {
    if (!chatToken) return;
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/chat/messages/${encodeURIComponent(id)}/forward`,
        { method: 'POST' },
        chatToken
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      flashToast('বার্তাটি ফরওয়ার্ড করা হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ফরওয়ার্ড করা যায়নি।');
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    setActiveActionMsg(null);
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      flashToast('বার্তা কপি হয়েছে।');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = msg.text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      flashToast('বার্তা কপি হয়েছে।');
    }
  };

  // Profile editor handlers
  const handleSaveOwnProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatToken) return;
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ ownProfile: ChatProfile }>(
        '/api/chat/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            displayName: profileNameDraft.trim(),
            bio: profileBioDraft.trim(),
          }),
        },
        chatToken
      );
      setOwnProfile(res.ownProfile);
      setShowOwnProfileModal(false);
      flashToast('আপনার প্রোফাইল আপডেট হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রোফাইল আপডেট করা যায়নি।');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file || !chatToken) return;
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
      const res = await apiRequest<{ ownProfile: ChatProfile }>(
        '/api/chat/profile/avatar',
        { method: 'POST', body: JSON.stringify({ dataUrl }) },
        chatToken
      );
      setOwnProfile(res.ownProfile);
      flashToast('প্রোফাইল ছবি আপডেট হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleLogout = async () => {
    cleanupCall();
    if (chatToken) {
      await apiRequest('/api/chat/logout', { method: 'POST' }, chatToken).catch(() => {});
    }
    setMessages([]);
    onSessionCleared();
  };

  const startLongPress = (msg: ChatMessage) => {
    if (msg.deletedForEveryone) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setActiveActionMsg(msg);
    }, 500);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const scrollToMessage = (id: string) => {
    const el = msgRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-[#D9B663]', 'rounded-lg');
      setTimeout(() => el.classList.remove('ring-2', 'ring-[#D9B663]', 'rounded-lg'), 1200);
    }
  };

  // SHARED PASSWORD ENTRY PAGE
  if (!chatToken || !chatUser) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <header className="border-b border-[#E3DAC5] bg-[#FAF6EE]">
          <div className="w-full max-w-sm mx-auto shadow-2xl p-4 rounded-xl bg-slate-900 border border-slate-800 text-center">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#3E3A34] hover:text-[#0B3B2C] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              হোম পেজে ফিরে যান
            </button>
            <AlHudaLogo variant="dark" compact />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-5 py-12">
          <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
            <div className="space-y-2 text-center">
              <div className="w-12 h-12 rounded-full bg-[#0B3B2C] text-[#D9B663] flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="font-bn-serif text-2xl font-semibold text-[#161614]">
                অ্যাডমিন যোগাযোগ — পাসওয়ার্ড যাচাই
              </h1>
              <p className="text-sm text-[#5C5850] leading-relaxed">
                ব্যক্তিগত চ্যাটে প্রবেশ করতে অ্যাডমিন প্রদত্ত নির্ধারিত শেয়ার্ড পাসওয়ার্ডটি লিখুন।
              </p>
            </div>

            {true && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 flex items-start gap-2.5 hidden">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{revokedNotice}</span>
              </div>
            )}

            {!chatStatus.enabled ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-1 text-center">
                <p className="font-semibold">চ্যাট প্রবেশ সাময়িকভাবে বন্ধ আছে</p>
                <p className="text-xs">অ্যাডমিন পুনরায় চালু না করা পর্যন্ত চ্যাটে প্রবেশ করা যাবে না।</p>
              </div>
            ) : !chatStatus.passwordConfigured ? (
              <div className="w-full flex flex-col items-center justify-center px-2 py-2">
        <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
          <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-emerald-700 via-amber-500 to-emerald-800"></div>
          <div className="w-12 h-12 bg-[#064e3b] text-amber-300 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-emerald-900/20">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2 font-serif">
            অ্যাডমিন যোগাযোগ — পাসওয়ার্ড যাচাই
          </h2>
          <p className="text-sm text-gray-600 mb-3 leading-relaxed">
            ব্যক্তিগত চ্যাটে প্রবেশ করতে অ্যাডমিন প্রদত্ত নির্ধারিত শেয়ার্ড পাসওয়ার্ডটি লিখুন।
          </p>
          <form onSubmit={handleUnlock} className="space-y-3 text-left">
            <div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="এখানে পাসওয়ার্ড লিখুন..."
                className="w-full px-4 py-3 rounded-xl border border-gray-300 text-center text-lg tracking-wider focus:outline-none focus:ring-2 focus:ring-[#064e3b] focus:border-transparent transition shadow-inner bg-gray-50 focus:bg-white text-gray-800"
                autoFocus
                required
              />
            </div>
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm text-center font-medium">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={isSubmitting || !password.trim()}
              className="w-full py-3.5 px-6 bg-[#064e3b] hover:bg-[#04382a] text-amber-100 font-semibold rounded-xl shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>{isSubmitting ? 'যাচাই হচ্ছে...' : 'পাসওয়ার্ড নিশ্চিত করুন'}</span>
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>
          </form>
          <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500 flex items-center justify-center space-x-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-emerald-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span>পাসওয়ার্ডটি নিরাপদভাবে সার্ভার-সাইডে যাচাই করা হয়</span>
          </div>
        </div>
      </div>
            ) : (
              <form onSubmit={handleEnterSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3E3A34] mb-1.5">
                    আপনার নাম (ব্যক্তিগত সেশন পরিচয়ের জন্য)
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="যেমন: আব্দুল্লাহ"
                    maxLength={60}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#DCD5C7] rounded-md bg-white text-[#161614] focus:outline-none focus:ring-2 focus:ring-[#0B3B2C]/30 focus:border-[#0B3B2C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E3A34] mb-1.5">
                    শেয়ার্ড চ্যাট পাসওয়ার্ড
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="পাসওয়ার্ড লিখুন"
                      autoComplete="off"
                      required
                      className="w-full pl-3.5 pr-11 py-2.5 text-sm border border-[#DCD5C7] rounded-md bg-white text-[#161614] focus:outline-none focus:ring-2 focus:ring-[#0B3B2C]/30 focus:border-[#0B3B2C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C5850] hover:text-[#161614] cursor-pointer"
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-md bg-[#0B3B2C] text-[#FAF6EE] text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                >
                  {submitting ? 'যাচাই করা হচ্ছে...' : 'চ্যাটে প্রবেশ করুন'}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-[#EBE6DC] text-xs text-[#6B665C] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0B3B2C] shrink-0 mt-0.5" />
              <span>
                পাসওয়ার্ড নিরাপদভাবে সার্ভার-সাইডে যাচাই করা হয়। প্রবেশের পর আপনার বার্তা ও ফাইল কেবল আপনি ও অ্যাডমিন দেখতে পাবেন।
              </span>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const effectiveOwnName = ownProfile?.displayName || chatUser.displayName;

  // PRIVATE 1-TO-1 CHAT ROOM
  return (
    <div className="h-screen bg-[#FAF6EE] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#195340] bg-[#0B3B2C] text-[#FAF6EE] px-3 md:px-6 h-16 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="p-1.5 rounded hover:bg-white/10 text-[#FAF6EE] cursor-pointer shrink-0"
            aria-label="হোম পেজে ফিরুন"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowAdminProfileModal(true)}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 cursor-pointer"
            title="অ্যাডমিনের প্রোফাইল দেখুন"
          >
            <div className="relative w-10 h-10 rounded-full bg-[#16513D] border border-[#D9B663]/60 flex items-center justify-center shrink-0 text-[#D9B663] overflow-hidden">
              {adminProfile.avatarUrl ? (
                <img
                  src={adminProfile.avatarUrl}
                  alt={adminProfile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-5 h-5" />
              )}
              <span
                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#0B3B2C] ${
                  adminProfile.online ? 'bg-emerald-400' : 'bg-stone-400'
                }`}
              />
            </div>

            <div className="min-w-0">
              <h1 className="font-bn-serif text-sm md:text-base font-semibold truncate leading-tight">
                {adminProfile.displayName}
              </h1>
              <p className="text-[11px] text-[#D9B663] truncate">
                {adminTyping
                  ? 'লিখছেন...'
                  : adminProfile.online
                  ? 'অনলাইন'
                  : formatLastSeen(adminProfile.lastSeenAt)}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => startCall('audio')}
            disabled={callState !== 'idle'}
            className="p-2 rounded-md hover:bg-white/10 text-[#D9B663] disabled:opacity-40 cursor-pointer"
            title="অডিও কল"
          >
            <Phone className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => startCall('video')}
            disabled={callState !== 'idle'}
            className="p-2 rounded-md hover:bg-white/10 text-[#D9B663] disabled:opacity-40 cursor-pointer"
            title="ভিডিও কল"
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setProfileNameDraft(effectiveOwnName);
              setProfileBioDraft(ownProfile?.bio || '');
              setShowOwnProfileModal(true);
            }}
            className="w-8 h-8 rounded-full border border-[#D9B663]/60 bg-[#16513D] flex items-center justify-center overflow-hidden hover:opacity-90 cursor-pointer ml-1"
            title="আমার প্রোফাইল"
          >
            {ownProfile?.avatarUrl ? (
              <img
                src={ownProfile.avatarUrl}
                alt={effectiveOwnName}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-4 h-4 text-[#D9B663]" />
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-white/25 text-xs font-semibold hover:bg-white/10 cursor-pointer whitespace-nowrap"
            title="বের হন"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">বের হন</span>
          </button>
        </div>
      </header>

      {/* Pinned Messages Banner */}
      {pinnedMessages.length > 0 && (
        <div className="bg-[#EFE8D8] border-b border-[#DCD1B8] px-4 py-2 shrink-0">
          <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
            <button
              type="button"
              onClick={() => scrollToMessage(pinnedMessages[pinnedMessages.length - 1].id)}
              className="flex items-center gap-2 min-w-0 text-left text-xs text-[#0B3B2C] cursor-pointer hover:underline"
            >
              <Pin className="w-3.5 h-3.5 shrink-0 text-[#8C6A2E]" />
              <span className="font-semibold shrink-0">পিন করা বার্তা:</span>
              <span className="truncate">
                {pinnedMessages[pinnedMessages.length - 1].text || 'মিডিয়া/ফাইল বার্তা'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleTogglePin(pinnedMessages[pinnedMessages.length - 1].id)}
              className="text-[11px] text-[#5C5850] hover:text-[#161614] shrink-0 cursor-pointer"
            >
              আনপিন
            </button>
          </div>
        </div>
      )}

      {/* Hidden Audio element for Audio Calls */}
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      {/* Active / Incoming WebRTC Call Bar */}
      {callState !== 'idle' && (
        <div className="bg-[#124937] text-[#FAF6EE] px-4 md:px-6 py-4 border-b border-[#D9B663]/40 shrink-0">
          <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-medium flex items-center gap-2">
                {callState === 'incoming' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                )}
                <span>
                  {callState === 'incoming'
                    ? `${adminProfile.displayName} থেকে ${callKind === 'video' ? 'ভিডিও' : 'অডিও'} কল আসছে...`
                    : callState === 'calling'
                    ? `${adminProfile.displayName}-কে ${callKind === 'video' ? 'ভিডিও' : 'অডিও'} কল করা হচ্ছে...`
                    : `${callKind === 'video' ? 'ভিডিও' : 'অডিও'} কল চালু আছে`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {callState === 'incoming' && (
                  <button
                    type="button"
                    onClick={acceptIncomingCall}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" /> গ্রহণ করুন
                  </button>
                )}
                {callState === 'active' && (
                  <>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`p-2 rounded-md cursor-pointer ${
                        muted ? 'bg-red-600/80' : 'bg-white/15 hover:bg-white/25'
                      }`}
                      title={muted ? 'মাইক আনমিউট' : 'মাইক মিউট'}
                    >
                      {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                    {callKind === 'video' && (
                      <button
                        type="button"
                        onClick={toggleCamera}
                        className={`p-2 rounded-md cursor-pointer ${
                          cameraOff ? 'bg-red-600/80' : 'bg-white/15 hover:bg-white/25'
                        }`}
                        title={cameraOff ? 'ক্যামেরা চালু' : 'ক্যামেরা বন্ধ'}
                      >
                        {cameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={rejectOrHangupCall}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-xs font-semibold cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  {callState === 'incoming' ? 'প্রত্যাখ্যান' : 'কল কাটুন'}
                </button>
              </div>
            </div>

            {callKind === 'video' && (
              <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-36 rounded-md bg-black object-cover"
                />
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-36 rounded-md bg-black object-cover"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed top-20 right-4 z-40 rounded-md bg-[#0B3B2C] text-[#FAF6EE] border border-[#D9B663]/60 px-4 py-2 text-xs font-medium shadow-md">
          {toast}
        </div>
      )}

      {/* Messages Area */}
      <main className="flex-1 overflow-visible px-3 md:px-8 py-5">
        <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
          {callNotice && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 flex items-center justify-between hidden">
              <span>{callNotice}</span>
              <button type="button" onClick={() => setCallNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingMessages ? (
            <div className="text-center py-16 text-sm text-[#6B665C]">বার্তা লোড হচ্ছে...</div>
          ) : messages.length === 0 ? (
            <div className="bg-white border border-[#E3DAC5] rounded-lg p-8 text-center space-y-2 my-10">
              <p className="font-bn-serif text-lg font-semibold text-[#0B3B2C]">
                আসসালামু আলাইকুম, {effectiveOwnName}
              </p>
              <p className="text-sm text-[#5C5850]">
                আপনার প্রশ্ন, ছবি, ভিডিও, অডিও, PDF/ডকুমেন্ট বা ভয়েস বার্তা পাঠান। এই ব্যক্তিগত চ্যাট কেবল আপনি ও অ্যাডমিন দেখতে পাবেন।
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.senderRole === 'user' && msg.senderUserId === chatUser.userId;
              const isEditing = editingId === msg.id;
              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, list]) => list.length > 0
              );

              return (
                <div
                  key={msg.id}
                  ref={(el) => {
                    msgRefs.current[msg.id] = el;
                  }}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} transition-shadow`}
                >
                  <div
                    onTouchStart={() => startLongPress(msg)}
                    onTouchEnd={cancelLongPress}
                    onTouchMove={cancelLongPress}
                    onMouseDown={() => startLongPress(msg)}
                    onMouseUp={cancelLongPress}
                    onMouseLeave={cancelLongPress}
                    className={`relative max-w-[88%] md:max-w-[76%] rounded-lg px-3.5 py-2.5 border select-text ${
                      isOwn
                        ? 'bg-[#0B3B2C] text-[#FAF6EE] border-[#0B3B2C]'
                        : 'bg-white text-[#161614] border-[#E3DAC5]'
                    }`}
                  >
                    {/* Header row inside bubble */}
                    <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 mb-1">
                      <span className="font-semibold flex items-center gap-1.5">
                        <span>{isOwn ? 'আপনি' : adminProfile.displayName}</span>
                        {msg.pinned && !msg.deletedForEveryone && (
                          <Pin className="w-3 h-3 text-[#D9B663]" />
                        )}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="tabular-nums whitespace-nowrap">
                          {formatBengaliTime(msg.createdAt)}
                          {msg.edited ? ' · সম্পাদিত' : ''}
                        </span>
                        {isOwn && !msg.deletedForEveryone && (
                          <span
                            title={
                              msg.status === 'seen'
                                ? `দেখা হয়েছে${msg.seenAt ? ` (${formatSeenClock(msg.seenAt)})` : ''}`
                                : msg.status === 'delivered'
                                ? 'পৌঁছেছে'
                                : 'প্রেরিত'
                            }
                          >
                            {msg.status === 'seen' ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                            ) : msg.status === 'delivered' ? (
                              <CheckCheck className="w-3.5 h-3.5 text-stone-300" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-stone-300" />
                            )}
                          </span>
                        )}
                        {!msg.deletedForEveryone && (
                          <button
                            type="button"
                            onClick={() => setActiveActionMsg(msg)}
                            className="p-0.5 rounded hover:bg-black/15 cursor-pointer"
                            aria-label="বার্তার অপশন"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Forwarded label */}
                    {msg.forwarded && !msg.deletedForEveryone && (
                      <p className="text-[10px] italic opacity-75 flex items-center gap-1 mb-1">
                        <Forward className="w-3 h-3" /> ফরওয়ার্ড করা বার্তা
                      </p>
                    )}

                    {/* Reply Quote */}
                    {msg.replyTo && !msg.deletedForEveryone && (
                      <button
                        type="button"
                        onClick={() => scrollToMessage(msg.replyTo!.id)}
                        className={`w-full text-left mb-2 rounded px-2.5 py-1.5 border-l-2 text-xs cursor-pointer ${
                          isOwn
                            ? 'bg-white/10 border-[#D9B663] text-[#FAF6EE]/90'
                            : 'bg-[#FAF6EE] border-[#0B3B2C] text-[#3E3A34]'
                        }`}
                      >
                        <p className="font-semibold text-[10px] opacity-85">
                          {msg.replyTo.senderName}
                        </p>
                        <p className="truncate opacity-80" dir="auto">
                          {msg.replyTo.textPreview}
                        </p>
                      </button>
                    )}

                    {/* Message Body */}
                    {msg.deletedForEveryone ? (
                      <p className="text-xs italic opacity-75">এই বার্তাটি সবার জন্য মুছে ফেলা হয়েছে।</p>
                    ) : isEditing ? (
                      <div className="space-y-2 mt-1">
                        <textarea
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          rows={2}
                          dir="auto"
                          className="w-full rounded px-2.5 py-1.5 text-sm bg-white text-[#161614] focus:outline-none"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingText('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-white/15 hover:bg-white/25 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> বাতিল
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(msg.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-[#D9B663] text-[#0B3B2C] font-semibold cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> সংরক্ষণ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {msg.text && (
                          <p dir="auto" className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        )}
                        {msg.attachments?.map((att) => (
                          <ChatAttachmentView
                            key={att.id}
                            attachment={att}
                            bearerToken={chatToken}
                            isDarkBubble={isOwn}
                          />
                        ))}
                      </>
                    )}

                    {/* Seen Time caption */}
                    {isOwn && !msg.deletedForEveryone && msg.status === 'seen' && msg.seenAt && (
                      <p className="text-[9px] text-sky-300 text-right mt-1 tabular-nums">
                        দেখা হয়েছে · {formatSeenClock(msg.seenAt)}
                      </p>
                    )}
                  </div>

                  {/* Emoji Reaction Pills */}
                  {reactionEntries.length > 0 && !msg.deletedForEveryone && (
                    <div className="flex flex-wrap gap-1 mt-1 px-1">
                      {reactionEntries.map(([emoji, users]) => {
                        const mine = users.includes(chatUser.userId);
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs cursor-pointer ${
                              mine
                                ? 'bg-[#0B3B2C] text-white border-[#0B3B2C]'
                                : 'bg-white text-[#161614] border-[#DCD5C7]'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="text-[10px] tabular-nums">{users.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      {/* Hidden File Pickers */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm"
        className="hidden"
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/mp3,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm"
        className="hidden"
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept={CHAT_FILE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Composer */}
      <footer className="border-t border-[#E3DAC5] bg-white px-3 md:px-6 py-2.5 shrink-0">
        <div className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center">
          {/* Reply Preview Bar */}
          {replyToMsg && (
            <div className="flex items-center justify-between gap-3 bg-[#FAF6EE] border-l-4 border-[#0B3B2C] rounded px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[#0B3B2C]">
                  উত্তর দিচ্ছেন: {replyToMsg.senderRole === 'user' ? 'আপনি' : adminProfile.displayName}
                </p>
                <p className="truncate text-[#5C5850]" dir="auto">
                  {replyToMsg.text || 'মিডিয়া/ফাইল বার্তা'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyToMsg(null)}
                className="p-1 text-[#5C5850] hover:text-[#161614] cursor-pointer"
                aria-label="রিপ্লাই বাতিল"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Emoji Picker Popover */}
          {emojiPickerOpen && (
            <div className="flex flex-wrap gap-1.5 bg-[#FAF6EE] border border-[#E3DAC5] rounded-lg p-2">
              {CHAT_PICKER_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    sendTypingSignal(draftText ? `${draftText} ${em}` : em);
                    setEmojiPickerOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-white border border-[#E3DAC5] hover:bg-[#EFE8D8] text-sm cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          {/* Plus Attachment Menu */}
          {plusMenuOpen && (
            <div className="flex flex-wrap items-center gap-2 bg-[#FAF6EE] border border-[#E3DAC5] rounded-lg p-2">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] hover:bg-[#F3EDE0] cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" /> ছবি
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] hover:bg-[#F3EDE0] cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" /> ভিডিও
              </button>
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] hover:bg-[#F3EDE0] cursor-pointer"
              >
                <Music className="w-3.5 h-3.5" /> অডিও
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] hover:bg-[#F3EDE0] cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" /> PDF / ডকুমেন্ট
              </button>
            </div>
          )}

          {recording ? (
            <div className="flex items-center justify-between gap-3 bg-[#FAF6EE] border border-[#D9B663] rounded-md px-4 py-2.5">
              <div className="inline-flex items-center gap-2 text-sm font-medium text-[#0B3B2C] tabular-nums">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                ভয়েস রেকর্ড হচ্ছে ({recordSeconds} সে.)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  className="px-3 py-1.5 rounded border border-[#DCD5C7] bg-white text-xs font-semibold text-[#3E3A34] cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={sendVoiceRecording}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#0B3B2C] text-[#FAF6EE] text-xs font-semibold cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" /> পাঠান
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSend} className="flex items-center gap-1.5 md:gap-2">
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen((v) => !v);
                  setEmojiPickerOpen(false);
                }}
                disabled={uploadingFile}
                className="p-2.5 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-[#0B3B2C] hover:bg-[#F3EDE0] disabled:opacity-50 cursor-pointer shrink-0"
                title="ছবি, ভিডিও, অডিও বা ফাইল যোগ করুন"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmojiPickerOpen((v) => !v);
                  setPlusMenuOpen(false);
                }}
                className="p-2.5 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-[#0B3B2C] hover:bg-[#F3EDE0] cursor-pointer shrink-0"
                title="ইমোজি"
              >
                <Smile className="w-4 h-4" />
              </button>
              <input
                type="text"
                dir="auto"
                value={draftText}
                onChange={(e) => sendTypingSignal(e.target.value)}
                placeholder={uploadingFile ? 'ফাইল আপলোড হচ্ছে...' : 'বাংলা, আরবি বা ইংরেজিতে বার্তা লিখুন...'}
                disabled={uploadingFile}
                maxLength={3000}
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-[#DCD5C7] rounded-md bg-white text-[#161614] focus:outline-none focus:ring-2 focus:ring-[#0B3B2C]/30 focus:border-[#0B3B2C]"
              />
              {draftText.trim() ? (
                <button
                  type="submit"
                  disabled={sending || uploadingFile}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-[#0B3B2C] text-[#FAF6EE] text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">পাঠান</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  disabled={uploadingFile}
                  className="p-2.5 rounded-md bg-[#0B3B2C] text-[#FAF6EE] hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                  title="ভয়েস বার্তা রেকর্ড করুন"
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
            </form>
          )}
        </div>
      </footer>

      {/* Message Action Menu Modal (Long Press / Button) */}
      {activeActionMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-4"
          onClick={() => setActiveActionMsg(null)}
        >
          <div
            className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-2">
              <span className="text-xs font-semibold text-[#5C5850]">বার্তার অ্যাকশন</span>
              <button
                type="button"
                onClick={() => setActiveActionMsg(null)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Emoji Reactions Row */}
            <div className="flex items-center justify-between gap-1 bg-[#FAF6EE] rounded-lg p-2">
              {CHAT_REACTION_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => handleToggleReaction(activeActionMsg.id, em)}
                  className="text-lg hover:scale-125 transition-transform cursor-pointer p-1"
                >
                  {em}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-1 text-sm">
              <button
                type="button"
                onClick={() => {
                  setReplyToMsg(activeActionMsg);
                  setActiveActionMsg(null);
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-[#FAF6EE] text-left cursor-pointer"
              >
                <Reply className="w-4 h-4 text-[#0B3B2C]" /> উত্তর দিন (Reply)
              </button>
              {activeActionMsg.text && (
                <button
                  type="button"
                  onClick={() => handleCopy(activeActionMsg)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-[#FAF6EE] text-left cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-[#0B3B2C]" /> কপি করুন
                </button>
              )}
              <button
                type="button"
                onClick={() => handleForward(activeActionMsg.id)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-[#FAF6EE] text-left cursor-pointer"
              >
                <Forward className="w-4 h-4 text-[#0B3B2C]" /> ফরওয়ার্ড করুন
              </button>
              <button
                type="button"
                onClick={() => handleTogglePin(activeActionMsg.id)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-[#FAF6EE] text-left cursor-pointer"
              >
                <Pin className="w-4 h-4 text-[#8C6A2E]" />{' '}
                {activeActionMsg.pinned ? 'আনপিন করুন' : 'পিন করুন'}
              </button>
              {activeActionMsg.senderRole === 'user' &&
                activeActionMsg.senderUserId === chatUser.userId &&
                activeActionMsg.text && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(activeActionMsg.id);
                      setEditingText(activeActionMsg.text);
                      setActiveActionMsg(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-[#FAF6EE] text-left cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 text-[#0B3B2C]" /> সম্পাদনা করুন
                  </button>
                )}
              <button
                type="button"
                onClick={() => handleDeleteForMe(activeActionMsg.id)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-red-50 text-red-700 text-left cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> আমার জন্য মুছুন
              </button>
              {activeActionMsg.senderRole === 'user' &&
                activeActionMsg.senderUserId === chatUser.userId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteForEveryone(activeActionMsg.id)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-red-50 text-red-700 text-left cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" /> সবার জন্য মুছুন
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* View Admin Profile Modal */}
      {showAdminProfileModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowAdminProfileModal(false)}
        >
          <div
            className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-20 h-20 rounded-full bg-[#0B3B2C] border-2 border-[#D9B663] flex items-center justify-center mx-auto overflow-hidden text-[#D9B663]">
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
            <div className="space-y-1">
              <h2 className="font-bn-serif text-xl font-semibold text-[#161614]">
                {adminProfile.displayName}
              </h2>
              <p className="text-xs font-medium text-[#0B3B2C]">
                {adminProfile.online ? '● অনলাইন' : formatLastSeen(adminProfile.lastSeenAt)}
              </p>
            </div>
            {adminProfile.bio ? (
              <p className="text-sm text-[#5C5850] leading-relaxed whitespace-pre-wrap">
                {adminProfile.bio}
              </p>
            ) : (
              <p className="text-xs text-[#8A8478] italic">কোনো বায়ো যুক্ত করা হয়নি।</p>
            )}
            <button
              type="button"
              onClick={() => setShowAdminProfileModal(false)}
              className="w-full py-2 rounded-md bg-[#0B3B2C] text-[#FAF6EE] text-xs font-semibold cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      )}

      {/* Edit Own Profile Modal */}
      {showOwnProfileModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowOwnProfileModal(false)}
        >
          <form
            onSubmit={handleSaveOwnProfile}
            className="w-full max-w-sm mx-auto shadow-2xl p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bn-serif text-lg font-semibold text-[#161614]">
                আমার প্রোফাইল
              </h2>
              <button
                type="button"
                onClick={() => setShowOwnProfileModal(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3">
              <div className="w-20 h-20 rounded-full bg-[#0B3B2C] border-2 border-[#D9B663] flex items-center justify-center overflow-hidden text-[#D9B663]">
                {ownProfile?.avatarUrl ? (
                  <img
                    src={ownProfile.avatarUrl}
                    alt={effectiveOwnName}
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
                    handleAvatarUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[#3E3A34]">আপনার নাম</span>
              <input
                type="text"
                value={profileNameDraft}
                onChange={(e) => setProfileNameDraft(e.target.value)}
                maxLength={60}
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
                maxLength={260}
                placeholder="সংক্ষিপ্ত পরিচয় লিখুন..."
                className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
              />
            </label>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2.5 rounded-md bg-[#0B3B2C] text-[#FAF6EE] text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
