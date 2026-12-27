import { useEffect, useState } from 'react';
import { Download, Eye, FileText, Loader2, X, ZoomIn } from 'lucide-react';
import type { ChatAttachment } from '../shared/types';

export function ChatAttachmentView({
  attachment,
  bearerToken,
  isDarkBubble,
}: {
  attachment: ChatAttachment;
  bearerToken: string;
  isDarkBubble: boolean;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [docPreviewOpen, setDocPreviewOpen] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setFailed(false);

    fetch(attachment.url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('unauthorized');
        const blob = await res.blob();
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        if (
          attachment.kind === 'file' &&
          (attachment.mimeType === 'text/plain' || attachment.originalName.toLowerCase().endsWith('.txt'))
        ) {
          const text = await blob.text();
          if (active) setTextPreview(text.slice(0, 20000));
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [attachment.url, attachment.kind, attachment.mimeType, attachment.originalName, bearerToken]);

  const sizeLabel =
    attachment.size >= 1024 * 1024
      ? `${(attachment.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(attachment.size / 1024))} KB`;

  const isPdf =
    attachment.mimeType === 'application/pdf' ||
    attachment.originalName.toLowerCase().endsWith('.pdf');
  const isText =
    attachment.mimeType === 'text/plain' ||
    attachment.originalName.toLowerCase().endsWith('.txt');
  const canOpenInline = isPdf || isText;

  if (loading) {
    return (
      <div className="mt-2 inline-flex items-center gap-2 text-xs opacity-75">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>ফাইল লোড হচ্ছে...</span>
      </div>
    );
  }

  if (failed || !blobUrl) {
    return (
      <div className="mt-2 text-xs opacity-75 italic">
        ফাইলটি লোড করা যায়নি ({attachment.originalName})
      </div>
    );
  }

  if (attachment.kind === 'image') {
    return (
      <>
        <div className="mt-2 space-y-1">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="group relative block overflow-hidden rounded-md border border-black/10 cursor-pointer w-full"
            title="বড় করে দেখুন"
          >
            <img
              src={blobUrl}
              alt={attachment.originalName}
              className="max-h-60 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            />
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/60 px-2 py-1 text-[10px] font-medium text-white opacity-90">
              <ZoomIn className="w-3 h-3" /> বড় করুন
            </span>
          </button>
          <div className="flex items-center justify-between text-[10px] opacity-75 px-0.5">
            <span className="truncate max-w-[180px]">{attachment.originalName}</span>
            <a
              href={blobUrl}
              download={attachment.originalName}
              className="inline-flex items-center gap-1 hover:underline shrink-0"
            >
              <Download className="w-3 h-3" /> ডাউনলোড
            </a>
          </div>
        </div>

        {lightboxOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
            onClick={() => setLightboxOpen(false)}
          >
            <div
              className="max-w-4xl w-full flex flex-col items-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full flex items-center justify-between text-white text-xs">
                <span className="truncate max-w-[70%]">{attachment.originalName} ({sizeLabel})</span>
                <div className="flex items-center gap-2">
                  <a
                    href={blobUrl}
                    download={attachment.originalName}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/15 hover:bg-white/25 text-white font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> ডাউনলোড
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(false)}
                    className="p-1.5 rounded bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                    aria-label="বন্ধ করুন"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <img
                src={blobUrl}
                alt={attachment.originalName}
                className="max-h-[80vh] w-auto max-w-full rounded-md object-contain bg-black"
              />
            </div>
          </div>
        )}
      </>
    );
  }

  if (attachment.kind === 'video') {
    return (
      <div className="mt-2 space-y-1">
        <video
          controls
          playsInline
          src={blobUrl}
          className="max-h-64 w-full max-w-[320px] rounded-md bg-black border border-black/15"
        />
        <div className="flex items-center justify-between gap-2 text-[10px] opacity-75">
          <span className="truncate">{attachment.originalName} · {sizeLabel}</span>
          <a
            href={blobUrl}
            download={attachment.originalName}
            className="inline-flex items-center gap-1 hover:underline shrink-0"
          >
            <Download className="w-3 h-3" /> ডাউনলোড
          </a>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'audio') {
    return (
      <div className="mt-2 space-y-1">
        <audio controls src={blobUrl} className="w-full max-w-[260px] h-9" />
        <div className="flex items-center justify-between gap-2 text-[10px] opacity-75 tabular-nums">
          <span className="truncate">
            {attachment.originalName.startsWith('voice_') ? 'ভয়েস বার্তা' : attachment.originalName}
            {attachment.durationSec ? ` · ${attachment.durationSec} সে.` : ''} · {sizeLabel}
          </span>
          <a
            href={blobUrl}
            download={attachment.originalName}
            className="inline-flex items-center gap-1 hover:underline shrink-0"
          >
            <Download className="w-3 h-3" /> ডাউনলোড
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`mt-2 rounded-md border px-3 py-2.5 text-xs space-y-2 ${
          isDarkBubble
            ? 'border-white/25 bg-white/10 text-[#FAF6EE]'
            : 'border-[#E3DAC5] bg-[#FAF6EE] text-[#161614]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 shrink-0" />
          <span className="truncate font-medium flex-1">{attachment.originalName}</span>
          <span className="tabular-nums opacity-75 shrink-0">{sizeLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          {canOpenInline && (
            <button
              type="button"
              onClick={() => setDocPreviewOpen(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                isDarkBubble
                  ? 'bg-white/20 hover:bg-white/30 text-white'
                  : 'bg-white border border-[#DCD5C7] text-[#0B3B2C] hover:bg-[#F3EDE0]'
              }`}
            >
              <Eye className="w-3 h-3" /> খুলুন
            </button>
          )}
          <a
            href={blobUrl}
            download={attachment.originalName}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold ${
              isDarkBubble
                ? 'bg-[#D9B663] text-[#0B3B2C] hover:opacity-90'
                : 'bg-[#0B3B2C] text-[#FAF6EE] hover:opacity-90'
            }`}
          >
            <Download className="w-3 h-3" /> ডাউনলোড
          </a>
        </div>
      </div>

      {docPreviewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setDocPreviewOpen(false)}
        >
          <div
            className="bg-white text-[#161614] rounded-lg w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E3DAC5] bg-[#FAF6EE] flex items-center justify-between gap-3">
              <span className="text-sm font-semibold truncate">{attachment.originalName}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={blobUrl}
                  download={attachment.originalName}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0B3B2C] text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> ডাউনলোড
                </a>
                <button
                  type="button"
                  onClick={() => setDocPreviewOpen(false)}
                  className="p-1.5 rounded border border-[#DCD5C7] hover:bg-black/5 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[#F4F1EA]">
              {isPdf ? (
                <iframe
                  src={blobUrl}
                  title={attachment.originalName}
                  className="w-full h-full border-0"
                />
              ) : (
                <pre className="p-5 text-sm whitespace-pre-wrap font-sans leading-relaxed">
                  {textPreview ?? ''}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
