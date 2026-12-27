import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Clipboard,
  ClipboardCopy,
  Eye,
  Image as ImageIcon,
  Italic,
  List,
  Plus,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  ContentItem,
  FontFamilyOption,
  FormattedParagraph,
  SectionDesign,
  SectionKey,
  TextAlignOption,
} from '../shared/types';
import { ContentItemCard, ResilientImage } from './ContentRenderer';

interface AdminContentEditorModalProps {
  adminToken: string;
  sectionKey: SectionKey;
  sectionDesign: SectionDesign;
  initialItem: ContentItem | null;
  onSave: (item: ContentItem) => void;
  onClose: () => void;
}

const FONT_OPTIONS: FontFamilyOption[] = [
  'Hind Siliguri',
  'Noto Serif Bengali',
  'Amiri',
  'Cormorant Garamond',
];

export function AdminContentEditorModal({
  adminToken,
  sectionKey,
  sectionDesign,
  initialItem,
  onSave,
  onClose,
}: AdminContentEditorModalProps) {
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [title, setTitle] = useState(initialItem?.title || '');
  const [subtitle, setSubtitle] = useState(initialItem?.subtitle || '');
  const [category, setCategory] = useState(initialItem?.category || '');
  const [status, setStatus] = useState<'published' | 'draft'>(initialItem?.status || 'draft');
  const [arabicText, setArabicText] = useState(initialItem?.arabicText || '');
  const [banglaPronunciation, setBanglaPronunciation] = useState(
    initialItem?.banglaPronunciation || ''
  );
  const [banglaMeaning, setBanglaMeaning] = useState(initialItem?.banglaMeaning || '');
  const [imageUrl, setImageUrl] = useState(initialItem?.imageUrl || '');
  const [imageCaption, setImageCaption] = useState(initialItem?.imageCaption || '');
  const [bodyParagraphs, setBodyParagraphs] = useState<FormattedParagraph[]>(
    initialItem?.bodyParagraphs || []
  );

  // Item-level style overrides
  const [titleColor, setTitleColor] = useState(initialItem?.styleOverrides?.titleColor || '');
  const [arabicColor, setArabicColor] = useState(initialItem?.styleOverrides?.arabicColor || '');
  const [banglaColor, setBanglaColor] = useState(initialItem?.styleOverrides?.banglaColor || '');
  const [meaningColor, setMeaningColor] = useState(initialItem?.styleOverrides?.meaningColor || '');
  const [cardColor, setCardColor] = useState(initialItem?.styleOverrides?.cardColor || '');
  const [fontSize, setFontSize] = useState<number | ''>(initialItem?.styleOverrides?.fontSize || '');
  const [fontFamily, setFontFamily] = useState<FontFamilyOption | ''>(
    initialItem?.styleOverrides?.fontFamily || ''
  );
  const [textAlign, setTextAlign] = useState<TextAlignOption | ''>(
    initialItem?.styleOverrides?.textAlign || ''
  );
  const [titleBold, setTitleBold] = useState<boolean>(
    initialItem?.styleOverrides?.titleBold !== false
  );
  const [titleItalic, setTitleItalic] = useState<boolean>(
    Boolean(initialItem?.styleOverrides?.titleItalic)
  );

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2200);
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash('ক্লিপবোর্ডে কপি হয়েছে।');
    } catch {
      setError('কপি করা যায়নি।');
    }
  };

  const handlePasteInto = async (setter: (val: string) => void, current: string) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setter(current ? `${current}\n${text}` : text);
        flash('পেস্ট করা হয়েছে।');
      }
    } catch {
      setError('ব্রাউজার ক্লিপবোর্ড পড়ার অনুমতি দেয়নি—Ctrl+V ব্যবহার করুন।');
    }
  };

  const addBlock = (type: FormattedParagraph['type']) => {
    setBodyParagraphs((prev) => [
      ...prev,
      {
        id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        text: '',
        bold: type === 'subheading',
        italic: false,
      },
    ]);
  };

  const updateBlock = (id: string, patch: Partial<FormattedParagraph>) => {
    setBodyParagraphs((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const removeBlock = (id: string) => {
    setBodyParagraphs((prev) => prev.filter((b) => b.id !== id));
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= bodyParagraphs.length) return;
    const copy = [...bodyParagraphs];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setBodyParagraphs(copy);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('ছবির আকার সর্বোচ্চ ২ MB হতে পারবে।');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string }>(
        '/api/admin/upload',
        {
          method: 'POST',
          body: JSON.stringify({ dataUrl }),
        },
        adminToken
      );
      setImageUrl(res.url);
      flash('ছবি আপলোড হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploading(false);
    }
  };

  const previewItem: ContentItem = {
    id: initialItem?.id || 'preview',
    sectionKey,
    order: initialItem?.order || 1,
    status,
    title: title || 'শিরোনাম প্রিভিউ',
    subtitle: subtitle || undefined,
    category: category || undefined,
    arabicText: arabicText || undefined,
    banglaPronunciation: banglaPronunciation || undefined,
    banglaMeaning: banglaMeaning || undefined,
    bodyParagraphs: bodyParagraphs.filter((b) => b.text.trim().length > 0),
    imageUrl: imageUrl || undefined,
    imageCaption: imageCaption || undefined,
    styleOverrides: {
      titleColor: titleColor || undefined,
      arabicColor: arabicColor || undefined,
      banglaColor: banglaColor || undefined,
      meaningColor: meaningColor || undefined,
      cardColor: cardColor || undefined,
      fontSize: typeof fontSize === 'number' ? fontSize : undefined,
      fontFamily: fontFamily || undefined,
      textAlign: textAlign || undefined,
      titleBold,
      titleItalic,
    },
    createdAt: initialItem?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const handleSave = async (saveStatus?: 'draft' | 'published') => {
    if (!title.trim()) {
      setError('শিরোনাম লেখা আবশ্যক।');
      return;
    }
    setSaving(true);
    setError(null);
    const finalStatus = saveStatus || status;

    const payload = {
      sectionKey,
      status: finalStatus,
      title: title.trim(),
      subtitle: subtitle.trim(),
      category: category.trim(),
      arabicText: arabicText.trim(),
      banglaPronunciation: banglaPronunciation.trim(),
      banglaMeaning: banglaMeaning.trim(),
      bodyParagraphs: bodyParagraphs.filter((b) => b.text.trim().length > 0),
      imageUrl: imageUrl.trim(),
      imageCaption: imageCaption.trim(),
      styleOverrides: {
        titleColor: titleColor || undefined,
        arabicColor: arabicColor || undefined,
        banglaColor: banglaColor || undefined,
        meaningColor: meaningColor || undefined,
        cardColor: cardColor || undefined,
        fontSize: typeof fontSize === 'number' ? fontSize : undefined,
        fontFamily: fontFamily || undefined,
        textAlign: textAlign || undefined,
        titleBold,
        titleItalic,
      },
    };

    try {
      if (initialItem) {
        const res = await apiRequest<{ item: ContentItem }>(
          `/api/admin/items/${encodeURIComponent(initialItem.id)}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          adminToken
        );
        onSave(res.item);
      } else {
        const res = await apiRequest<{ item: ContentItem }>(
          '/api/admin/items',
          { method: 'POST', body: JSON.stringify(payload) },
          adminToken
        );
        onSave(res.item);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 md:p-6">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-lg border border-[#DCD5C7] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#E4DED2] flex items-center justify-between gap-4 bg-[#F7F5F0]">
          <div className="flex items-center gap-4 min-w-0">
            <h2 className="font-bn-serif text-xl font-semibold text-[#181816] truncate">
              {initialItem ? 'বিষয়বস্তু সম্পাদনা' : 'নতুন বিষয়বস্তু যোগ করুন'}
            </h2>
            <div className="inline-flex rounded-md border border-[#DCD5C7] bg-white p-0.5 text-xs font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setTab('edit')}
                className={`px-3 py-1 rounded cursor-pointer ${
                  tab === 'edit' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                }`}
              >
                সম্পাদনা
              </button>
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`px-3 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                  tab === 'preview' ? 'bg-[#0F3D2E] text-white' : 'text-[#5C5850]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> প্রিভিউ
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#E4DED2] text-[#3E3A34] cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
              {feedback}
            </div>
          )}

          {tab === 'preview' ? (
            <div
              className="rounded-lg p-6 md:p-10 border border-[#E4DED2]"
              style={{ backgroundColor: sectionDesign.backgroundColor }}
            >
              <div className="max-w-2xl mx-auto">
                <ContentItemCard item={previewItem} design={sectionDesign} isPreview />
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Primary Meta */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold text-[#3E3A34] mb-1">
                    শিরোনাম *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="flex-1 px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      placeholder="যেমন: ফজরের ২ রাকাত ফরজ নামাজের নিয়ত"
                    />
                    <button
                      type="button"
                      onClick={() => setTitleBold((v) => !v)}
                      className={`p-2 rounded border text-xs cursor-pointer ${
                        titleBold ? 'bg-[#0F3D2E] text-white border-[#0F3D2E]' : 'border-[#DCD5C7]'
                      }`}
                      title="শিরোনাম Bold"
                    >
                      <Bold className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTitleItalic((v) => !v)}
                      className={`p-2 rounded border text-xs cursor-pointer ${
                        titleItalic ? 'bg-[#0F3D2E] text-white border-[#0F3D2E]' : 'border-[#DCD5C7]'
                      }`}
                      title="শিরোনাম Italic"
                    >
                      <Italic className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#3E3A34] mb-1">
                    উপশিরোনাম
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                    placeholder="যেমন: মক্কী · ৭ আয়াত"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#3E3A34] mb-1">
                    বিভাগ / ট্যাগ
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                    placeholder="যেমন: ফজর / সুন্নাত"
                  />
                </div>
              </div>

              {/* Arabic / Pronunciation / Meaning with Copy & Paste */}
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#3E3A34]">আরবি লেখা</label>
                    <div className="flex items-center gap-2 text-xs text-[#5C5850]">
                      <button
                        type="button"
                        onClick={() => handleCopyText(arabicText)}
                        className="inline-flex items-center gap-1 hover:text-[#0F3D2E] cursor-pointer"
                      >
                        <ClipboardCopy className="w-3.5 h-3.5" /> কপি
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePasteInto(setArabicText, arabicText)}
                        className="inline-flex items-center gap-1 hover:text-[#0F3D2E] cursor-pointer"
                      >
                        <Clipboard className="w-3.5 h-3.5" /> পেস্ট
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={arabicText}
                    onChange={(e) => setArabicText(e.target.value)}
                    rows={3}
                    dir="rtl"
                    className="w-full px-3.5 py-2.5 text-lg font-arabic border border-[#DCD5C7] rounded-md bg-[#FAF8F4]"
                    placeholder="আরবি আয়াত বা দোয়া লিখুন..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-[#3E3A34]">বাংলা উচ্চারণ</label>
                      <div className="flex items-center gap-2 text-xs text-[#5C5850]">
                        <button
                          type="button"
                          onClick={() => handleCopyText(banglaPronunciation)}
                          className="inline-flex items-center gap-1 hover:text-[#0F3D2E] cursor-pointer"
                        >
                          <ClipboardCopy className="w-3.5 h-3.5" /> কপি
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handlePasteInto(setBanglaPronunciation, banglaPronunciation)
                          }
                          className="inline-flex items-center gap-1 hover:text-[#0F3D2E] cursor-pointer"
                        >
                          <Clipboard className="w-3.5 h-3.5" /> পেস্ট
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={banglaPronunciation}
                      onChange={(e) => setBanglaPronunciation(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      placeholder="সহজ বাংলা উচ্চারণ..."
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-[#3E3A34]">বাংলা অর্থ</label>
                      <div className="flex items-center gap-2 text-xs text-[#5C5850]">
                        <button
                          type="button"
                          onClick={() => handleCopyText(banglaMeaning)}
                          className="inline-flex items-center gap-1 hover:text-[#0F3D2E] cursor-pointer"
                        >
                          <ClipboardCopy className="w-3.5 h-3.5" /> কপি
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePasteInto(setBanglaMeaning, banglaMeaning)}
                          className="inline-flex items-center gap-1 hover:text-[#0F3D2E] cursor-pointer"
                        >
                          <Clipboard className="w-3.5 h-3.5" /> পেস্ট
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={banglaMeaning}
                      onChange={(e) => setBanglaMeaning(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded-md"
                      placeholder="সরল বাংলা অর্থ..."
                    />
                  </div>
                </div>
              </div>

              {/* Structured Paragraphs / Subheadings / Lists with Formatting */}
              <div className="border-t border-[#E4DED2] pt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#181816]">
                    অনুচ্ছেদ, উপশিরোনাম ও তালিকা
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addBlock('paragraph')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#DCD5C7] rounded-md hover:bg-[#F2EFE8] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> অনুচ্ছেদ
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('subheading')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#DCD5C7] rounded-md hover:bg-[#F2EFE8] cursor-pointer"
                    >
                      <Type className="w-3.5 h-3.5" /> উপশিরোনাম
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('list_item')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#DCD5C7] rounded-md hover:bg-[#F2EFE8] cursor-pointer"
                    >
                      <List className="w-3.5 h-3.5" /> তালিকা
                    </button>
                  </div>
                </div>

                {bodyParagraphs.length === 0 ? (
                  <p className="text-xs text-[#6B665C] py-2">
                    প্রয়োজন অনুযায়ী উপরের বোতামে ক্লিক করে অনুচ্ছেদ, উপশিরোনাম বা তালিকা যোগ করুন।
                  </p>
                ) : (
                  <div className="space-y-3">
                    {bodyParagraphs.map((block, idx) => (
                      <div
                        key={block.id}
                        className="border border-[#E4DED2] rounded-md p-3 bg-[#FAF8F4] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              value={block.type}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  type: e.target.value as FormattedParagraph['type'],
                                })
                              }
                              className="px-2 py-1 border border-[#DCD5C7] rounded bg-white text-xs"
                            >
                              <option value="paragraph">অনুচ্ছেদ</option>
                              <option value="subheading">উপশিরোনাম</option>
                              <option value="list_item">তালিকা</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { bold: !block.bold })}
                              className={`p-1 rounded border cursor-pointer ${
                                block.bold
                                  ? 'bg-[#0F3D2E] text-white border-[#0F3D2E]'
                                  : 'bg-white border-[#DCD5C7]'
                              }`}
                              title="Bold"
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { italic: !block.italic })}
                              className={`p-1 rounded border cursor-pointer ${
                                block.italic
                                  ? 'bg-[#0F3D2E] text-white border-[#0F3D2E]'
                                  : 'bg-white border-[#DCD5C7]'
                              }`}
                              title="Italic"
                            >
                              <Italic className="w-3.5 h-3.5" />
                            </button>

                            <input
                              type="color"
                              value={block.color || sectionDesign.banglaColor}
                              onChange={(e) => updateBlock(block.id, { color: e.target.value })}
                              className="w-7 h-6 border border-[#DCD5C7] rounded cursor-pointer bg-white"
                              title="লেখার রং"
                            />

                            <input
                              type="number"
                              min={12}
                              max={32}
                              value={block.fontSize || ''}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  fontSize: e.target.value ? Number(e.target.value) : undefined,
                                })
                              }
                              placeholder="সাইজ"
                              className="w-16 px-2 py-1 border border-[#DCD5C7] rounded bg-white text-xs"
                            />

                            <div className="inline-flex border border-[#DCD5C7] rounded overflow-hidden bg-white">
                              {(['left', 'center', 'right'] as const).map((align) => (
                                <button
                                  key={align}
                                  type="button"
                                  onClick={() => updateBlock(block.id, { align })}
                                  className={`p-1 cursor-pointer ${
                                    block.align === align
                                      ? 'bg-[#0F3D2E] text-white'
                                      : 'text-[#5C5850]'
                                  }`}
                                >
                                  {align === 'left' ? (
                                    <AlignLeft className="w-3.5 h-3.5" />
                                  ) : align === 'center' ? (
                                    <AlignCenter className="w-3.5 h-3.5" />
                                  ) : (
                                    <AlignRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveBlock(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded border border-[#DCD5C7] bg-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBlock(idx, 1)}
                              disabled={idx === bodyParagraphs.length - 1}
                              className="p-1 rounded border border-[#DCD5C7] bg-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBlock(block.id)}
                              className="p-1 rounded border border-red-200 bg-white text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          value={block.text}
                          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                          rows={2}
                          className="w-full px-3 py-2 text-sm border border-[#DCD5C7] rounded bg-white"
                          placeholder="এখানে লেখা লিখুন বা পেস্ট করুন..."
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Image Upload / Removal */}
              <div className="border-t border-[#E4DED2] pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#181816] flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#0F3D2E]" /> ছবি সংযুক্তি
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-8 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#0F3D2E] text-white cursor-pointer hover:opacity-90">
                        <Upload className="w-3.5 h-3.5" />
                        {uploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড করুন (PNG/JPG/WEBP)'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleImageFile}
                          className="hidden"
                        />
                      </label>
                      {imageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setImageUrl('');
                            setImageCaption('');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> ছবি মুছে ফেলুন
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="অথবা ছবির URL দিন (/uploads/... বা https://...)"
                      className="w-full px-3 py-2 text-xs border border-[#DCD5C7] rounded-md"
                    />
                    <input
                      type="text"
                      value={imageCaption}
                      onChange={(e) => setImageCaption(e.target.value)}
                      placeholder="ছবির ক্যাপশন (ঐচ্ছিক)"
                      className="w-full px-3 py-2 text-xs border border-[#DCD5C7] rounded-md"
                    />
                  </div>
                  {imageUrl && (
                    <div className="md:col-span-4 overflow-hidden rounded-md border border-[#E4DED2] h-28">
                      <ResilientImage
                        src={imageUrl}
                        alt="ছবি প্রিভিউ"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Per-Item Design Overrides */}
              <div className="border-t border-[#E4DED2] pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#181816]">
                  এই কার্ডের নিজস্ব ডিজাইন (ঐচ্ছিক — খালি রাখলে বিভাগের ডিজাইন ব্যবহৃত হবে)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-[#5C5850]">শিরোনামের রং</span>
                    <input
                      type="color"
                      value={titleColor || sectionDesign.titleColor}
                      onChange={(e) => setTitleColor(e.target.value)}
                      className="block w-full h-8 rounded border border-[#DCD5C7] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#5C5850]">আরবি লেখার রং</span>
                    <input
                      type="color"
                      value={arabicColor || sectionDesign.arabicColor}
                      onChange={(e) => setArabicColor(e.target.value)}
                      className="block w-full h-8 rounded border border-[#DCD5C7] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#5C5850]">বাংলা লেখার রং</span>
                    <input
                      type="color"
                      value={banglaColor || sectionDesign.banglaColor}
                      onChange={(e) => setBanglaColor(e.target.value)}
                      className="block w-full h-8 rounded border border-[#DCD5C7] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#5C5850]">অর্থের রং</span>
                    <input
                      type="color"
                      value={meaningColor || sectionDesign.meaningColor}
                      onChange={(e) => setMeaningColor(e.target.value)}
                      className="block w-full h-8 rounded border border-[#DCD5C7] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#5C5850]">কার্ডের রং</span>
                    <input
                      type="color"
                      value={cardColor || sectionDesign.cardColor}
                      onChange={(e) => setCardColor(e.target.value)}
                      className="block w-full h-8 rounded border border-[#DCD5C7] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <label className="space-y-1">
                    <span className="text-[#5C5850]">ফন্ট স্টাইল</span>
                    <select
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value as FontFamilyOption | '')}
                      className="w-full px-2.5 py-2 border border-[#DCD5C7] rounded-md bg-white"
                    >
                      <option value="">বিভাগের ডিফল্ট</option>
                      {FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#5C5850]">লেখার আকার (px)</span>
                    <input
                      type="number"
                      min={13}
                      max={28}
                      value={fontSize}
                      onChange={(e) =>
                        setFontSize(e.target.value ? Number(e.target.value) : '')
                      }
                      placeholder={`ডিফল্ট: ${sectionDesign.fontSize}px`}
                      className="w-full px-2.5 py-2 border border-[#DCD5C7] rounded-md bg-white"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#5C5850]">লেখার অবস্থান</span>
                    <select
                      value={textAlign}
                      onChange={(e) => setTextAlign(e.target.value as TextAlignOption | '')}
                      className="w-full px-2.5 py-2 border border-[#DCD5C7] rounded-md bg-white"
                    >
                      <option value="">বিভাগের ডিফল্ট</option>
                      <option value="left">বাম (Left)</option>
                      <option value="center">মাঝে (Center)</option>
                      <option value="right">ডান (Right)</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#E4DED2] bg-[#F7F5F0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <label className="text-[#5C5850] font-medium">অবস্থা:</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
              className="px-2.5 py-1.5 border border-[#DCD5C7] rounded-md bg-white text-xs font-semibold"
            >
              <option value="draft">খসড়া (Draft — প্রকাশ নয়)</option>
              <option value="published">প্রকাশিত (Published)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-[#DCD5C7] bg-white text-[#3E3A34] cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('draft')}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-[#0F3D2E] text-[#0F3D2E] bg-white hover:bg-[#0F3D2E]/5 cursor-pointer"
            >
              খসড়া সংরক্ষণ
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('published')}
              className="px-5 py-2 text-xs font-semibold rounded-md bg-[#0F3D2E] text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও প্রকাশ করুন'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
