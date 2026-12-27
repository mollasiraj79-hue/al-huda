import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Edit3,
  FileUp,
  Film,
  Forward,
  Image as ImageIcon,
  Mic,
  MicOff,
  MoreVertical,
  Music,
  Phone,
  PhoneOff,
  Pin,
  Plus,
  Reply,
  Send,
  Smile,
  Square,
  Trash2,
  User,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { apiRequest, formatBengaliTime } from '../lib/api';
import {
  CHAT_FILE_ACCEPT,
  CHAT_PICKER_EMOJIS,
  CHAT_REACTION_EMOJIS,
  formatLastSeen,
  formatSeenClock,
} from '../lib/chatConstants';
import type {
  ChatAttachment,
  ChatMessage,
  ChatProfile,
  ChatUserThreadSummary,
} from '../shared/types';
import { ChatAttachmentView } from './ChatAttachmentView';

interface AdminChatInboxProps {
  adminToken: string;
  threads: ChatUserThreadSummary[];
  selectedThreadId: string | null;
  threadMessages: ChatMessage[];
  typingByThread: Record<string, boolean>;
  userProfile: ChatProfile | null;
  onSelectThread: (threadId: string) => void;
  onThreadMessagesChange: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onRefreshThreads: () => void;
  onSendTyping: (threadId: string, typing: boolean) => void;
  onStartCall: (threadId: string, displayName: string, kind: 'audio' | 'video') => void;
  callBusy: boolean;
  onError: (msg: string) => void;
  onFlash: (msg: string) => void;
  onAuthFail: (err: unknown) => boolean;
}

export function AdminChatInbox({
  adminToken,
  threads,
  selectedThreadId,
  threadMessages,
  typingByThread,
  userProfile,
  onSelectThread,
  onThreadMessagesChange,
  onRefreshThreads,
  onSendTyping,
  onStartCall,
  callBusy,
  onError,
  onFlash,
  onAuthFail,
}: AdminChatInboxProps) {
  const [adminReply, setAdminReply] = useState('');
  const [replyToMsg, setReplyToMsg] = useState<ChatMessage | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [activeActionMsg, setActiveActionMsg] = useState<ChatMessage | null>(null);
  const [forwardSourceMsg, setForwardSourceMsg] = useState<ChatMessage | null>(null);
  const [viewUserProfileOpen, setViewUserProfileOpen] = useState(false);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedThread = useMemo(
    () => threads.find((t) => t.threadId === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const pinnedMessages = useMemo(
    () => threadMessages.filter((m) => m.pinned && !m.deletedForEveryone),
    [threadMessages]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length, selectedThreadId]);

  useEffect(() => {
    setReplyToMsg(null);
    setEditingId(null);
    setEditingText('');
    setPlusMenuOpen(false);
    setEmojiPickerOpen(false);
  }, [selectedThreadId]);

  const handleTypingChange = (value: string) => {
    setAdminReply(value);
    if (!selectedThreadId) return;
    onSendTyping(selectedThreadId, Boolean(value.trim()));
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onSendTyping(selectedThreadId, false);
    }, 1500);
  };

  const sendMessage = async (text: string, attachments?: ChatAttachment[]) => {
    if (!selectedThreadId) return;
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/admin/chat/threads/${encodeURIComponent(selectedThreadId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            text,
            attachments,
            replyToId: replyToMsg?.id,
          }),
        },
        adminToken
      );
      onThreadMessagesChange((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setAdminReply('');
      setReplyToMsg(null);
      setEmojiPickerOpen(false);
      onSendTyping(selectedThreadId, false);
      onRefreshThreads();
    } catch (err) {
      onAuthFail(err);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThreadId || !adminReply.trim()) return;
    await sendMessage(adminReply.trim());
  };

  const handleFileUpload = async (file: File | undefined) => {
    setPlusMenuOpen(false);
    if (!file || !selectedThreadId) return;
    if (file.size > 10 * 1024 * 1024) {
      onError('ফাইলের আকার সর্বোচ্চ ১০ MB হতে পারবে।');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
        reader.readAsDataURL(file);
      });
      const up = await apiRequest<{ attachment: ChatAttachment }>(
        `/api/admin/chat/threads/${encodeURIComponent(selectedThreadId)}/upload`,
        { method: 'POST', body: JSON.stringify({ dataUrl, fileName: file.name }) },
        adminToken
      );
      await sendMessage('', [up.attachment]);
    } catch (err) {
      onAuthFail(err);
    } finally {
      setUploading(false);
    }
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('আপনার ব্রাউজার ভয়েস রেকর্ডিং সমর্থন করে না।');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      const rec = new MediaRecorder(stream);
      recordChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setRecordSeconds(0);
      setRecording(true);
      recordTimerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      onError('মাইক্রোফোনের অনুমতি পাওয়া যায়নি।');
    }
  };

  const cancelRecording = () => {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    setRecording(false);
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
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    setRecording(false);
    const rec = mediaRecorderRef.current;
    if (!rec || !selectedThreadId) return;

    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });
    recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    recordStreamRef.current = null;

    const blob = new Blob(recordChunksRef.current, { type: rec.mimeType || 'audio/webm' });
    recordChunksRef.current = [];
    if (blob.size === 0) return;

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('অডিও প্রক্রিয়াকরণ ব্যর্থ হয়েছে।'));
        reader.readAsDataURL(blob);
      });
      const up = await apiRequest<{ attachment: ChatAttachment }>(
        `/api/admin/chat/threads/${encodeURIComponent(selectedThreadId)}/upload`,
        {
          method: 'POST',
          body: JSON.stringify({ dataUrl, fileName: `voice_${Date.now()}.webm`, durationSec }),
        },
        adminToken
      );
      await sendMessage('', [up.attachment]);
    } catch (err) {
      onAuthFail(err);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editingText.trim()) return;
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/admin/chat/messages/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify({ text: editingText.trim() }) },
        adminToken
      );
      onThreadMessagesChange((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      setEditingId(null);
      setEditingText('');
      onFlash('বার্তা সম্পাদিত হয়েছে।');
    } catch (err) {
      onAuthFail(err);
    }
  };

  const handleToggleReaction = async (id: string, emoji: string) => {
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/admin/chat/messages/${encodeURIComponent(id)}/reaction`,
        { method: 'PATCH', body: JSON.stringify({ emoji }) },
        adminToken
      );
      onThreadMessagesChange((prev) => prev.map((m) => (m.id === id ? res.message : m)));
    } catch {
      // ignore
    }
  };

  const handleTogglePin = async (id: string) => {
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/admin/chat/messages/${encodeURIComponent(id)}/pin`,
        { method: 'PATCH' },
        adminToken
      );
      onThreadMessagesChange((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      onFlash(res.message.pinned ? 'বার্তাটি পিন করা হয়েছে।' : 'বার্তাটি আনপিন করা হয়েছে।');
    } catch (err) {
      onAuthFail(err);
    }
  };

  const handleDeleteForMe = async (id: string) => {
    setActiveActionMsg(null);
    try {
      await apiRequest(
        `/api/admin/chat/messages/${encodeURIComponent(id)}/delete-for-me`,
        { method: 'POST' },
        adminToken
      );
      onThreadMessagesChange((prev) => prev.filter((m) => m.id !== id));
      onFlash('বার্তাটি কেবল আপনার ইনবক্স থেকে মুছে ফেলা হয়েছে।');
    } catch (err) {
      onAuthFail(err);
    }
  };

  const handleDeleteForEveryone = async (id: string) => {
    setActiveActionMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/admin/chat/messages/${encodeURIComponent(id)}/delete-for-everyone`,
        { method: 'POST' },
        adminToken
      );
      onThreadMessagesChange((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      onFlash('বার্তাটি সবার জন্য মুছে ফেলা হয়েছে।');
    } catch (err) {
      onAuthFail(err);
    }
  };

  const handleForwardToThread = async (targetThreadId: string) => {
    if (!forwardSourceMsg) return;
    const srcId = forwardSourceMsg.id;
    setForwardSourceMsg(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/admin/chat/messages/${encodeURIComponent(srcId)}/forward`,
        { method: 'POST', body: JSON.stringify({ targetThreadId }) },
        adminToken
      );
      if (targetThreadId === selectedThreadId) {
        onThreadMessagesChange((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
      onRefreshThreads();
      onFlash('বার্তাটি নির্বাচিত ব্যক্তিগত থ্রেডে ফরওয়ার্ড হয়েছে।');
    } catch (err) {
      onAuthFail(err);
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    setActiveActionMsg(null);
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      onFlash('বার্তা কপি হয়েছে।');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = msg.text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onFlash('বার্তা কপি হয়েছে।');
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

  const startLongPress = (msg: ChatMessage) => {
    if (msg.deletedForEveryone) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => setActiveActionMsg(msg), 500);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const effectiveProfile: ChatProfile | null = userProfile
    ? userProfile
    : selectedThread
    ? {
        userId: selectedThread.threadId,
        displayName: selectedThread.displayName,
        bio: selectedThread.bio || '',
        avatarUrl: selectedThread.avatarUrl,
        online: selectedThread.online,
        lastSeenAt: selectedThread.lastSeenAt,
      }
    : null;

  return (
    <div className="bg-white border border-[#E4DED2] rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[540px]">
      {/* Thread List (1-to-1 Users Only — NO Groups) */}
      <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#E4DED2] overflow-y-auto max-h-[600px]">
        {threads.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6B665C]">
            এখনো কোনো ব্যবহারকারী চ্যাটে প্রবেশ করেননি।
          </div>
        ) : (
          threads.map((t) => (
            <button
              key={t.threadId}
              type="button"
              onClick={() => onSelectThread(t.threadId)}
              className={`w-full text-left p-3.5 border-b border-[#F0ECE4] hover:bg-[#FAF8F4] cursor-pointer flex items-start gap-2.5 ${
                selectedThreadId === t.threadId ? 'bg-[#0F3D2E]/8' : ''
              }`}
            >
              <div className="relative w-10 h-10 rounded-full bg-[#0B3B2C] text-[#D9B663] flex items-center justify-center shrink-0 overflow-hidden">
                {t.avatarUrl ? (
                  <img src={t.avatarUrl} alt={t.displayName} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-5 h-5" />
                )}
                <span
                  className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${
                    t.online ? 'bg-emerald-500' : 'bg-stone-300'
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#181816] truncate">
                    {t.displayName}
                  </span>
                  {t.unreadByAdmin > 0 && (
                    <span className="text-[11px] font-bold text-[#0B3B2C] tabular-nums shrink-0">
                      ({t.unreadByAdmin} নতুন)
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5C5850] truncate" dir="auto">
                  {typingByThread[t.threadId] ? 'লিখছেন...' : t.lastMessageText}
                </p>
                <p className="text-[10px] text-[#8A8478] tabular-nums truncate">
                  {t.online ? 'অনলাইন' : formatLastSeen(t.lastSeenAt)} · {t.messageCount} বার্তা
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Selected 1-to-1 Thread Panel */}
      <div className="md:col-span-8 flex flex-col max-h-[600px]">
        {!selectedThreadId || !effectiveProfile ? (
          <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#6B665C] text-center">
            বাম পাশ থেকে একটি ব্যবহারকারীর ব্যক্তিগত থ্রেড নির্বাচন করুন।
          </div>
        ) : (
          <>
            {/* Thread Header with Profile Modal + Audio/Video Call Controls */}
            <div className="px-4 py-3 border-b border-[#E4DED2] bg-[#FAF6EE] flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setViewUserProfileOpen(true)}
                className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 cursor-pointer"
                title="ব্যবহারকারীর প্রোফাইল দেখুন"
              >
                <div className="relative w-9 h-9 rounded-full bg-[#0B3B2C] text-[#D9B663] flex items-center justify-center shrink-0 overflow-hidden">
                  {effectiveProfile.avatarUrl ? (
                    <img
                      src={effectiveProfile.avatarUrl}
                      alt={effectiveProfile.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                  <span
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#FAF6EE] ${
                      effectiveProfile.online ? 'bg-emerald-500' : 'bg-stone-300'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#181816] truncate">
                    {effectiveProfile.displayName}
                  </p>
                  <p className="text-[11px] text-[#0B3B2C] truncate">
                    {typingByThread[selectedThreadId]
                      ? 'লিখছেন...'
                      : effectiveProfile.online
                      ? 'অনলাইন'
                      : formatLastSeen(effectiveProfile.lastSeenAt)}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onStartCall(selectedThreadId, effectiveProfile.displayName, 'audio')
                  }
                  disabled={callBusy}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DCD5C7] bg-white text-[#0B3B2C] text-xs font-semibold hover:bg-[#F3EDE0] disabled:opacity-40 cursor-pointer"
                  title="অডিও কল করুন"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">অডিও কল</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall(selectedThreadId, effectiveProfile.displayName, 'video')
                  }
                  disabled={callBusy}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DCD5C7] bg-white text-[#0B3B2C] text-xs font-semibold hover:bg-[#F3EDE0] disabled:opacity-40 cursor-pointer"
                  title="ভিডিও কল করুন"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ভিডিও কল</span>
                </button>
              </div>
            </div>

            {/* Pinned Message Banner */}
            {pinnedMessages.length > 0 && (
              <div className="bg-[#EFE8D8] border-b border-[#DCD1B8] px-4 py-1.5 flex items-center justify-between gap-2 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => scrollToMessage(pinnedMessages[pinnedMessages.length - 1].id)}
                  className="flex items-center gap-1.5 min-w-0 text-[#0B3B2C] hover:underline cursor-pointer"
                >
                  <Pin className="w-3 h-3 shrink-0 text-[#8C6A2E]" />
                  <span className="font-semibold shrink-0">পিন:</span>
                  <span className="truncate">
                    {pinnedMessages[pinnedMessages.length - 1].text || 'মিডিয়া/ফাইল বার্তা'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePin(pinnedMessages[pinnedMessages.length - 1].id)}
                  className="text-[11px] text-[#5C5850] cursor-pointer shrink-0"
                >
                  আনপিন
                </button>
              </div>
            )}

            {/* Messages Scroll */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF8F4]">
              {threadMessages.length === 0 ? (
                <p className="text-xs text-center text-[#6B665C] py-8">
                  এই থ্রেডে এখনো কোনো বার্তা নেই।
                </p>
              ) : (
                threadMessages.map((msg) => {
                  const isAdmin = msg.senderRole === 'admin';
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
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        onTouchStart={() => startLongPress(msg)}
                        onTouchEnd={cancelLongPress}
                        onTouchMove={cancelLongPress}
                        onMouseDown={() => startLongPress(msg)}
                        onMouseUp={cancelLongPress}
                        onMouseLeave={cancelLongPress}
                        className={`max-w-[85%] rounded-lg px-3.5 py-2.5 border text-sm ${
                          isAdmin
                            ? 'bg-[#0B3B2C] text-white border-[#0B3B2C]'
                            : 'bg-white text-[#181816] border-[#E4DED2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 mb-1">
                          <span className="font-semibold flex items-center gap-1">
                            {msg.senderName}
                            {msg.pinned && !msg.deletedForEveryone && (
                              <Pin className="w-3 h-3 text-[#D9B663]" />
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="tabular-nums whitespace-nowrap">
                              {formatBengaliTime(msg.createdAt)}
                              {msg.edited ? ' · সম্পাদিত' : ''}
                            </span>
                            {isAdmin &&
                              !msg.deletedForEveryone &&
                              (msg.status === 'seen' ? (
                                <CheckCheck
                                  className="w-3.5 h-3.5 text-sky-400"
                                  aria-label="দেখা হয়েছে"
                                />
                              ) : msg.status === 'delivered' ? (
                                <CheckCheck
                                  className="w-3.5 h-3.5 text-stone-300"
                                  aria-label="পৌঁছেছে"
                                />
                              ) : (
                                <Check
                                  className="w-3.5 h-3.5 text-stone-300"
                                  aria-label="প্রেরিত"
                                />
                              ))}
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

                        {msg.forwarded && !msg.deletedForEveryone && (
                          <p className="text-[10px] italic opacity-75 flex items-center gap-1 mb-1">
                            <Forward className="w-3 h-3" /> ফরওয়ার্ড করা বার্তা
                          </p>
                        )}

                        {msg.replyTo && !msg.deletedForEveryone && (
                          <button
                            type="button"
                            onClick={() => scrollToMessage(msg.replyTo!.id)}
                            className={`w-full text-left mb-2 rounded px-2 py-1 border-l-2 text-xs cursor-pointer ${
                              isAdmin
                                ? 'bg-white/10 border-[#D9B663]'
                                : 'bg-[#FAF6EE] border-[#0B3B2C]'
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

                        {msg.deletedForEveryone ? (
                          <p className="text-xs italic opacity-75">এই বার্তাটি সবার জন্য মুছে ফেলা হয়েছে।</p>
                        ) : isEditing ? (
                          <div className="space-y-2 mt-1">
                            <textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              rows={2}
                              dir="auto"
                              className="w-full rounded px-2.5 py-1.5 text-sm bg-white text-[#161614]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingText('');
                                }}
                                className="px-2.5 py-1 text-xs rounded bg-white/15 cursor-pointer"
                              >
                                বাতিল
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(msg.id)}
                                className="px-2.5 py-1 text-xs rounded bg-[#D9B663] text-[#0B3B2C] font-semibold cursor-pointer"
                              >
                                সংরক্ষণ
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {msg.text && (
                              <p dir="auto" className="whitespace-pre-wrap leading-relaxed break-words">
                                {msg.text}
                              </p>
                            )}
                            {msg.attachments?.map((att) => (
                              <ChatAttachmentView
                                key={att.id}
                                attachment={att}
                                bearerToken={adminToken}
                                isDarkBubble={isAdmin}
                              />
                            ))}
                          </>
                        )}

                        {isAdmin && !msg.deletedForEveryone && msg.status === 'seen' && msg.seenAt && (
                          <p className="text-[9px] text-sky-300 text-right mt-1 tabular-nums">
                            দেখা হয়েছে · {formatSeenClock(msg.seenAt)}
                          </p>
                        )}
                      </div>

                      {reactionEntries.length > 0 && !msg.deletedForEveryone && (
                        <div className="flex flex-wrap gap-1 mt-1 px-1">
                          {reactionEntries.map(([emoji, users]) => {
                            const mine = users.includes('admin');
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
            <div className="p-3 border-t border-[#E4DED2] bg-white space-y-2 shrink-0">
              {replyToMsg && (
                <div className="flex items-center justify-between gap-2 bg-[#FAF6EE] border-l-4 border-[#0B3B2C] rounded px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0B3B2C]">উত্তর দিচ্ছেন: {replyToMsg.senderName}</p>
                    <p className="truncate text-[#5C5850]" dir="auto">
                      {replyToMsg.text || 'মিডিয়া/ফাইল বার্তা'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyToMsg(null)}
                    className="p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {emojiPickerOpen && (
                <div className="flex flex-wrap gap-1 bg-[#FAF6EE] border border-[#E3DAC5] rounded-lg p-2">
                  {CHAT_PICKER_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        handleTypingChange(adminReply ? `${adminReply} ${em}` : em);
                        setEmojiPickerOpen(false);
                      }}
                      className="px-2 py-1 rounded bg-white border border-[#E3DAC5] hover:bg-[#EFE8D8] text-sm cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {plusMenuOpen && (
                <div className="flex flex-wrap gap-2 bg-[#FAF6EE] border border-[#E3DAC5] rounded-lg p-2">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> ছবি
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" /> ভিডিও
                  </button>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5" /> অডিও
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DCD5C7] text-xs font-semibold text-[#0B3B2C] cursor-pointer"
                  >
                    <FileUp className="w-3.5 h-3.5" /> PDF / ডকুমেন্ট
                  </button>
                </div>
              )}

              {recording ? (
                <div className="flex items-center justify-between gap-2 bg-[#FAF6EE] border border-[#D9B663] rounded-md px-3 py-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[#0B3B2C] tabular-nums">
                    <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                    ভয়েস রেকর্ড হচ্ছে ({recordSeconds} সে.)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cancelRecording}
                      className="px-2.5 py-1 rounded border border-[#DCD5C7] bg-white text-xs cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={sendVoiceRecording}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#0B3B2C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" /> পাঠান
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitReply} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen((v) => !v);
                      setEmojiPickerOpen(false);
                    }}
                    disabled={uploading}
                    className="p-2 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-[#0B3B2C] cursor-pointer shrink-0"
                    title="ছবি, ভিডিও, অডিও বা ফাইল"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmojiPickerOpen((v) => !v);
                      setPlusMenuOpen(false);
                    }}
                    className="p-2 rounded-md border border-[#DCD5C7] bg-[#FAF6EE] text-[#0B3B2C] cursor-pointer shrink-0"
                    title="ইমোজি"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    dir="auto"
                    value={adminReply}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    disabled={uploading}
                    placeholder={uploading ? 'আপলোড হচ্ছে...' : 'উত্তর লিখুন...'}
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                  />
                  {adminReply.trim() ? (
                    <button
                      type="submit"
                      disabled={uploading}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md bg-[#0B3B2C] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" /> পাঠান
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startVoiceRecording}
                      disabled={uploading}
                      className="p-2 rounded-md bg-[#0B3B2C] text-white cursor-pointer shrink-0"
                      title="ভয়েস বার্তা রেকর্ড করুন"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}
                </form>
              )}
            </div>
          </>
        )}
      </div>

      {/* Message Action Menu */}
      {activeActionMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-4"
          onClick={() => setActiveActionMsg(null)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E3DAC5] rounded-xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-2">
              <span className="text-xs font-semibold text-[#5C5850]">বার্তার অ্যাকশন</span>
              <button type="button" onClick={() => setActiveActionMsg(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between bg-[#FAF6EE] rounded-lg p-2">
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
                onClick={() => {
                  setForwardSourceMsg(activeActionMsg);
                  setActiveActionMsg(null);
                }}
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
              {activeActionMsg.senderRole === 'admin' && activeActionMsg.text && (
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
              <button
                type="button"
                onClick={() => handleDeleteForEveryone(activeActionMsg.id)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-red-50 text-red-700 text-left cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> সবার জন্য মুছুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Thread Picker Modal (1-to-1 users only) */}
      {forwardSourceMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setForwardSourceMsg(null)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E3DAC5] rounded-xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bn-serif text-base font-semibold text-[#181816]">
                ব্যক্তিগত থ্রেডে ফরওয়ার্ড করুন
              </h3>
              <button
                type="button"
                onClick={() => setForwardSourceMsg(null)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#F0ECE4] border border-[#E4DED2] rounded-md">
              {threads.map((t) => (
                <button
                  key={t.threadId}
                  type="button"
                  onClick={() => handleForwardToThread(t.threadId)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAF6EE] text-sm font-medium text-[#181816] flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">{t.displayName}</span>
                  <Forward className="w-3.5 h-3.5 text-[#0B3B2C] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* View User Profile Modal */}
      {viewUserProfileOpen && effectiveProfile && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setViewUserProfileOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E3DAC5] rounded-xl p-6 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-20 h-20 rounded-full bg-[#0B3B2C] border-2 border-[#D9B663] flex items-center justify-center mx-auto overflow-hidden text-[#D9B663]">
              {effectiveProfile.avatarUrl ? (
                <img
                  src={effectiveProfile.avatarUrl}
                  alt={effectiveProfile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-9 h-9" />
              )}
            </div>
            <div className="space-y-1">
              <h2 className="font-bn-serif text-xl font-semibold text-[#161614]">
                {effectiveProfile.displayName}
              </h2>
              <p className="text-xs font-medium text-[#0B3B2C]">
                {effectiveProfile.online
                  ? '● অনলাইন'
                  : formatLastSeen(effectiveProfile.lastSeenAt)}
              </p>
            </div>
            {effectiveProfile.bio ? (
              <p className="text-sm text-[#5C5850] leading-relaxed whitespace-pre-wrap">
                {effectiveProfile.bio}
              </p>
            ) : (
              <p className="text-xs text-[#8A8478] italic">ব্যবহারকারী এখনো কোনো বায়ো যোগ করেননি।</p>
            )}
            <button
              type="button"
              onClick={() => setViewUserProfileOpen(false)}
              className="w-full py-2 rounded-md bg-[#0B3B2C] text-white text-xs font-semibold cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminCallOverlay({
  callState,
  callKind,
  peerName,
  muted,
  cameraOff,
  localVideoRef,
  remoteVideoRef,
  remoteAudioRef,
  onAccept,
  onRejectOrHangup,
  onToggleMute,
  onToggleCamera,
}: {
  callState: 'idle' | 'calling' | 'incoming' | 'active';
  callKind: 'audio' | 'video';
  peerName: string;
  muted: boolean;
  cameraOff: boolean;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  remoteVideoRef: React.RefObject<HTMLVideoElement | null>;
  remoteAudioRef: React.RefObject<HTMLAudioElement | null>;
  onAccept: () => void;
  onRejectOrHangup: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
}) {
  return (
    <>
      <audio ref={remoteAudioRef} autoPlay className="hidden" />
      {callState !== 'idle' && (
        <div className="sticky top-16 z-30 bg-[#0B3B2C] text-[#FAF6EE] px-4 md:px-8 py-3.5 border-b border-[#D9B663]/50 shadow-md">
          <div className="max-w-6xl mx-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                {callState === 'incoming' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                )}
                <span>
                  {callState === 'incoming'
                    ? `${peerName} থেকে ${callKind === 'video' ? 'ভিডিও' : 'অডিও'} কল আসছে...`
                    : callState === 'calling'
                    ? `${peerName}-কে ${callKind === 'video' ? 'ভিডিও' : 'অডিও'} কল করা হচ্ছে...`
                    : `${peerName}-এর সাথে ${callKind === 'video' ? 'ভিডিও' : 'অডিও'} কল চালু আছে`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {callState === 'incoming' && (
                  <button
                    type="button"
                    onClick={onAccept}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" /> গ্রহণ করুন
                  </button>
                )}
                {callState === 'active' && (
                  <>
                    <button
                      type="button"
                      onClick={onToggleMute}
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
                        onClick={onToggleCamera}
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
                  onClick={onRejectOrHangup}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-xs font-semibold cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  {callState === 'incoming' ? 'প্রত্যাখ্যান' : 'কল কাটুন'}
                </button>
              </div>
            </div>

            {callKind === 'video' && (
              <div className="grid grid-cols-2 gap-3 max-w-lg">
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
    </>
  );
}
