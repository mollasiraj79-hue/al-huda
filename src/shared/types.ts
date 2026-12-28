export type SectionKey =
  | 'niyat'
  | 'rakat'
  | 'surah'
  | 'meaning'
  | 'dua'
  | 'rules'
  | 'wudu'
  | 'contact';

export type FontFamilyOption =
  | 'Hind Siliguri'
  | 'Noto Serif Bengali'
  | 'Amiri'
  | 'Cormorant Garamond';

export type TextAlignOption = 'left' | 'center' | 'right';
export type CardStyleOption = 'flat' | 'hairline' | 'elevated' | 'framed';
export type ContentStatus = 'published' | 'draft';

export interface SectionDesign {
  titleColor: string;
  arabicColor: string;
  banglaColor: string;
  meaningColor: string;
  backgroundColor: string;
  cardColor: string;
  fontSize: number;
  arabicFontSize: number;
  fontFamily: FontFamilyOption;
  textAlign: TextAlignOption;
  cardStyle: CardStyleOption;
  borderColor: string;
}

export interface FormattedParagraph {
  id: string;
  type: 'paragraph' | 'subheading' | 'list_item';
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fontSize?: number;
  fontFamily?: FontFamilyOption;
  align?: TextAlignOption;
}

export interface ContentItem {
  id: string;
  sectionKey: SectionKey;
  order: number;
  status: ContentStatus;
  title: string;
  subtitle?: string;
  category?: string;
  arabicText?: string;
  banglaPronunciation?: string;
  banglaMeaning?: string;
  bodyParagraphs: FormattedParagraph[];
  imageUrl?: string;
  imageCaption?: string;
  styleOverrides?: {
    titleColor?: string;
    arabicColor?: string;
    banglaColor?: string;
    meaningColor?: string;
    cardColor?: string;
    fontSize?: number;
    fontFamily?: FontFamilyOption;
    textAlign?: TextAlignOption;
    titleBold?: boolean;
    titleItalic?: boolean;
  };
  updatedAt: string;
  createdAt: string;
}

export interface SectionMeta {
  key: SectionKey;
  order: number;
  numberLabel: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  coverImage?: string;
  published: boolean;
  design: SectionDesign;
}

export interface HomePageConfig {
  brandName: string;
  brandSubtitle: string;
  heroEyebrow: string;
  heroTitle: string;
  heroDescription: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroImage: string;
  aboutTitle: string;
  aboutText: string;
  footerText: string;
  announcementText?: string;
  contactHeadline: string;
  contactDescription: string;
  contactButtonLabel: string;
  globalBackgroundColor: string;
  globalAccentColor: string;
  updatedAt: string;
}

export interface PublicSitePayload {
  home: HomePageConfig;
  sections: SectionMeta[];
  items: ContentItem[];
  chatStatus: {
    enabled: boolean;
    passwordConfigured: boolean;
  };
}

export type ChatAttachmentKind = 'image' | 'video' | 'audio' | 'file';

export interface ChatAttachment {
  id: string;
  kind: ChatAttachmentKind;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  durationSec?: number;
}

export type MessageDeliveryStatus = 'sent' | 'delivered' | 'seen';

export interface ReplyRef {
  id: string;
  senderName: string;
  textPreview: string;
}

export interface ChatProfile {
  userId: string;
  displayName: string;
  bio: string;
  avatarUrl?: string;
  online: boolean;
  lastSeenAt: string | null;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderRole: 'admin' | 'user';
  senderUserId: string;
  senderName: string;
  text: string;
  attachments?: ChatAttachment[];
  replyTo?: ReplyRef;
  forwarded?: boolean;
  pinned?: boolean;
  reactions?: Record<string, string[]>; // emoji -> array of userIds
  deletedForEveryone?: boolean;
  deletedFor?: string[]; // userIds who chose "Delete for me"
  createdAt: string;
  updatedAt?: string;
  edited?: boolean;
  deliveredAt?: string;
  seenAt?: string;
  status?: MessageDeliveryStatus;
}

export interface ChatUserThreadSummary {
  threadId: string;
  displayName: string;
  bio: string;
  avatarUrl?: string;
  lastMessageText: string;
  lastMessageAt: string;
  messageCount: number;
  unreadByAdmin: number;
  activeSessionCount: number;
  online: boolean;
  lastSeenAt: string | null;
}

export interface ActiveChatSessionInfo {
  sessionId: string;
  userId: string;
  displayName: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  passwordVersion: number;
  online: boolean;
}

export interface SecurityEventLog {
  id: string;
  timestamp: string;
  type:
    | 'admin_login'
    | 'admin_claimed'
    | 'admin_login_failed'
    | 'chat_access_granted'
    | 'chat_access_denied'
    | 'chat_password_changed'
    | 'chat_disabled'
    | 'chat_enabled'
    | 'session_revoked'
    | 'all_sessions_revoked'
    | 'cms_restored';
  summary: string;
  actor: string;
}

export interface AdminChatSettingsResponse {
  passwordConfigured: boolean;
  passwordSource: 'env' | 'dashboard' | 'none';
  chatEnabled: boolean;
  passwordVersion: number;
  updatedAt: string | null;
  activeChatSessions: number;
}

export interface AuthStateResponse {
  adminClaimed: boolean;
  adminEnvConfigured: boolean;
  suggestedAdminEmail: string;
}

// --- AL-HUDA SHARED CHAT TYPES ---
export interface SharedRoomSession {
  roomId: string;
  passwordHash: string;
  members: string[]; // সর্বোচ্চ ২ জন সদস্যের User ID
  createdAt: number;
  lastActivity: number;
  isLocked: boolean;
}

export interface SharedChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'file' | 'voice';
  fileName?: string;
  fileSize?: number;
  timestamp: number;
  deliveredTo: string[];
  seenBy: string[];
  reactions?: Record<string, string[]>;
  replyToId?: string;
  isEdited?: boolean;
  isPinned?: boolean;
  deletedFor?: string[];
  isDeletedForEveryone?: boolean;
}
