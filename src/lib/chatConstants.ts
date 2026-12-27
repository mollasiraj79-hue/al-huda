export const CHAT_REACTION_EMOJIS = ['👍', '❤️', '🙏', '🤲', '😊', '✅', '✨', '🕌'] as const;

export const CHAT_PICKER_EMOJIS = [
  '😊', '🙏', '🤲', '❤️', '👍', '👏', '🤝', '✨',
  '🌙', '🕌', '📖', '✅', '😂', '😮', '😢', '🎉',
  'السلام عليكم',
] as const;

export const CHAT_FILE_ACCEPT =
  'image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,audio/mp3,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,.pdf,.txt,.doc,.docx';

export function formatLastSeen(iso: string | null | undefined): string {
  if (!iso) return 'অফলাইন';
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    if (diffMs < 60_000) return 'সর্বশেষ দেখা: এইমাত্র';
    const timeStr = new Intl.DateTimeFormat('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    }).format(d);
    return `সর্বশেষ দেখা: ${timeStr}`;
  } catch {
    return 'অফলাইন';
  }
}

export function formatSeenClock(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}
