import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Home,
  Lock,
  Menu,
  MessageSquare,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PublicSitePayload, SectionKey } from '../shared/types';
import { ContentItemCard, ResilientImage } from './ContentRenderer';
import {toBengaliDigits, apiRequest} from '../lib/api';

interface PublicHomeViewProps {
  site: PublicSitePayload;
  selectedSection: SectionKey | null;
  onSelectSection: (key: SectionKey) => void;
  onBackHome: () => void;
  onOpenChatGate: () => void;
  onOpenAdmin: () => void;
  onChatAuthenticated: (token: string, user: { userId: string; sessionId: string; displayName: string }) => void;
}

interface TopicCardDef {
  key: SectionKey;
  title: string;
  subtitle: string;
  icon: string;
}

/**
 * Presentation mapping for the 8 homepage cards from the requested screenshot.
 * Each card maps 1:1 to an original AL-HUDA SectionKey — all existing content,
 * section designs, cover images, drafts/publish toggles and Admin CMS stay intact.
 */
export const TOPIC_CARD_DEFS: TopicCardDef[] = [
  { key: 'niyat', title: 'নামাজের বিবরণ', subtitle: 'নামাজ শিক্ষা', icon: '🕌' },
  { key: 'wudu', title: 'ওজুর বিবরণ', subtitle: 'ওজু শিক্ষা', icon: '💧' },
  { key: 'surah', title: 'সূরা', subtitle: 'সূরা ও তিলাওয়াত', icon: '📖' },
  { key: 'dua', title: 'দোয়া', subtitle: 'প্রয়োজনীয় দোয়া', icon: '🤲' },
  { key: 'rakat', title: 'রাকাত', subtitle: 'নামাজের রাকাত', icon: '🧎' },
  { key: 'meaning', title: 'অর্থ', subtitle: 'বাংলা অর্থ', icon: '📚' },
  { key: 'rules', title: 'সুন্নত ওয়াজিব', subtitle: 'মাসআলা শিক্ষা', icon: '☪️' },
  { key: 'contact', title: 'যোগাযোগ', subtitle: 'অ্যাডমিনের সঙ্গে যোগাযোগ', icon: '✉️' },
];

function jumpToTop(): void {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
}

export function PublicHomeView({
  site,
  selectedSection,
  onSelectSection,
  onBackHome,
  onOpenChatGate,
  onChatAuthenticated,
  onOpenAdmin,
}: PublicHomeViewProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [detailQuery, setDetailQuery] = useState('');

  const { home, sections, items, chatStatus } = site;

  useEffect(() => {
    setDetailQuery('');
    setMobileMenuOpen(false);
    jumpToTop();
  }, [selectedSection]);

  const publishedSectionKeys = useMemo(() => new Set(sections.map((s) => s.key)), [sections]);

  // Homepage shows the 8 screenshot cards in the exact screenshot order.
  // Sections hidden (unpublished) by admin from Admin Panel are automatically hidden here too.
  const homeCards = useMemo(
    () => TOPIC_CARD_DEFS.filter((c) => publishedSectionKeys.has(c.key)),
    [publishedSectionKeys]
  );

  const activeSection = selectedSection
    ? sections.find((s) => s.key === selectedSection) || null
    : null;
  const activeCardDef = selectedSection
    ? TOPIC_CARD_DEFS.find((c) => c.key === selectedSection) || null
    : null;

  const scrollToCards = () => {
    setMobileMenuOpen(false);
    document.getElementById('topics-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const accent = home.globalAccentColor || '#0B3B2C';

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F4F6] text-[#181816] font-bn-sans">
      {/* Compact top bar: circular menu button (screenshot hint), brand, admin shortcut */}
      <header className="sticky top-0 z-40 bg-[#F3F4F6]/92 backdrop-blur-md border-b border-[#E5E7EB]/80">
        <div className="max-w-[940px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileMenuOpen}
              className="w-10 h-10 rounded-full bg-white border border-[#E2E5E9] shadow-sm flex items-center justify-center text-[#1F2937] hover:bg-[#F8FAF9] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            {selectedSection !== null && (
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F5C43] hover:underline cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>হোম</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onBackHome}
            className="font-latin-display text-xl sm:text-2xl font-bold tracking-wider text-[#1E5C43] cursor-pointer select-none"
            aria-label="AL-HUDA হোমপেজ"
          >
            {home.brandName || 'AL-HUDA'}
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white border border-[#DDE5E0] text-xs font-semibold text-[#1F5C43] hover:border-[#2E7D5B] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="inline">অ্যাডমিন</span>
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#E5E7EB] bg-white shadow-lg">
            <div className="max-w-[940px] mx-auto px-4 sm:px-6 py-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBackHome();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EEF5F1] text-[#155A3C] text-xs font-semibold cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  হোমপেজ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenChatGate();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F4F6F8] text-[#1F2937] text-xs font-semibold cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  পাসওয়ার্ড চ্যাট
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F4F6F8] text-[#1F2937] text-xs font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  অ্যাডমিন প্যানেল
                </button>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#6B7280] mb-2">বিষয়সমূহে সরাসরি প্রবেশ</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TOPIC_CARD_DEFS.filter((c) => publishedSectionKeys.has(c.key)).map((card) => (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onSelectSection(card.key);
                      }}
                      className={`text-left flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        selectedSection === card.key
                          ? 'border-[#2E7D5B] bg-[#EEF6F1] text-[#145A3C]'
                          : 'border-[#E5E7EB] bg-[#FAFBFC] text-[#1F2937] hover:border-[#9CC9B4]'
                      }`}
                    >
                      <span aria-hidden="true" className="text-base">
                        {card.icon}
                      </span>
                      <span className="truncate">{card.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Admin announcement banner (feature preserved) */}
      {home.announcementText && (
        <div className="text-center text-xs sm:text-sm py-2.5 px-4 text-white" style={{ backgroundColor: accent }}>
          {home.announcementText}
        </div>
      )}

      {selectedSection === null ? (
        /* ======================= CARD-BASED HOMEPAGE ======================= */
        <main className="flex-1 w-full max-w-[940px] mx-auto px-4 sm:px-6 pt-3.5 sm:pt-6 pb-8">
          {/* Green gradient banner — screenshot layout */}
          <section
            className="relative overflow-hidden rounded-[20px] sm:rounded-[22px] px-4 py-7 sm:py-10 text-center shadow-sm"
            style={{
              background:
                'linear-gradient(180deg, #cfe0d7 0%, #9ec8b2 30%, #5ea582 64%, #256c4e 100%)',
            }}
          >
            <h1
              className="font-bn-sans text-[28px] sm:text-[36px] font-bold tracking-[0.07em] text-white"
              style={{ textShadow: '0 1px 6px rgba(18, 68, 48, 0.22)' }}
            >
              {home.brandName || 'AL-HUDA'}
            </h1>
            <p className="mt-2 sm:mt-2.5 text-[15px] sm:text-[18px] font-medium text-white/95">ইসলামিক জ্ঞান ও শিক্ষা</p>
            <p className="mt-1.5 sm:mt-2 font-bn-serif text-[22px] sm:text-[27px] font-semibold text-white leading-snug">
              সঠিকভাবে দ্বীন শিখুন
            </p>
          </section>

          {/* 8 Topic Cards — 2 columns on mobile like screenshot, 4 on desktop */}
          <section id="topics-grid" aria-label="বিষয়সমূহ" className="scroll-mt-20 mt-4 sm:mt-6">
            {homeCards.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
                {homeCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => onSelectSection(card.key)}
                    aria-label={`${card.title} — বিস্তারিত দেখুন`}
                    className="group flex flex-col items-start text-left bg-white rounded-[18px] border border-[#E2E5E9] p-3.5 sm:p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04)] hover:border-[#7FB89C] hover:shadow-[0_10px_26px_rgba(30,92,67,0.10)] active:scale-[0.985] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B]"
                  >
                    <span className="text-[30px] sm:text-[40px] leading-none select-none" aria-hidden="true">
                      {card.icon}
                    </span>
                    <h2 className="mt-3 sm:mt-4 text-[16px] sm:text-[21px] font-bold leading-[1.3] text-[#14181D] group-hover:text-[#145A3C] transition-colors">
                      {card.title}
                    </h2>
                    <p className="mt-2 sm:mt-2.5 text-[12px] sm:text-[14.5px] leading-[1.4] text-[#4B5563]">
                      {card.subtitle}
                    </p>
                    <span className="mt-auto pt-3.5 sm:pt-4 inline-flex items-center gap-1.5 text-[13px] sm:text-[15px] font-medium text-[#176643]">
                      <span>বিস্তারিত দেখুন</span>
                      <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1">
                        →
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-8 text-center text-sm text-[#5C5850]">
                বর্তমানে কোনো বিষয় প্রকাশিত নেই। অ্যাডমিন প্যানেল থেকে বিষয় প্রকাশ করলে এখানে কার্ড দেখাবে।
              </div>
            )}
          </section>

          {/* Compact About / original hero content card — keeps all original CMS texts & hero image */}
          <section id="about" className="mt-5 sm:mt-7 bg-white rounded-2xl border border-[#E5E7EB] p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-4 items-start">
              {home.heroImage && (
                <div className="overflow-hidden rounded-xl border border-[#E5E7EB] h-32 sm:h-[120px]">
                  <ResilientImage
                    src={home.heroImage}
                    alt={home.brandName}
                    fallbackTitle={home.brandName}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className={home.heroImage ? '' : 'sm:col-span-2'}>
                {home.heroEyebrow && (
                  <p className="text-[11px] sm:text-xs font-semibold text-[#2B6E50]">{home.heroEyebrow}</p>
                )}
                <h2 className="mt-1 font-bn-serif text-base sm:text-xl font-semibold text-[#1F2937] leading-snug">
                  {home.heroTitle}
                </h2>
                {home.heroDescription && (
                  <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#5B6270]">{home.heroDescription}</p>
                )}
                {home.aboutText && (
                  <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[#6B7280]">{home.aboutText}</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={scrollToCards}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: accent }}
                  >
                    {home.heroPrimaryCta || 'বিষয়সমূহ পড়ুন'}
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenChatGate}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#F3F5F4] text-[#1F5C43] border border-[#DCE8E1] hover:bg-[#E9F2EC] transition-colors cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {home.heroSecondaryCta || 'অ্যাডমিন যোগাযোগ'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Quiet footer */}
          <footer className="mt-6 pt-5 border-t border-[#E2E5E9] text-center space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium">
              <button
                type="button"
                onClick={onOpenChatGate}
                className="text-[#1F5C43] hover:underline cursor-pointer"
              >
                অ্যাডমিন যোগাযোগ (পাসওয়ার্ড চ্যাট)
              </button>
              <button type="button" onClick={onOpenAdmin} className="text-[#5C5850] hover:text-[#181816] cursor-pointer">
                অ্যাডমিন ড্যাশবোর্ডে প্রবেশ
              </button>
            </div>
            <p className="text-[11px] sm:text-xs text-[#6B7280]">{home.footerText}</p>
          </footer>
        </main>
      ) : (
        /* ======================= DEDICATED DETAIL PAGE ======================= */
        /* Only the selected topic's section & items are rendered here. */
        <main className="flex-1 w-full max-w-[960px] mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-12">
          {/* Back / Home navigation bar */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#DCE2E8] text-[#1F2937] text-sm font-semibold shadow-xs hover:border-[#2E7D5B] hover:text-[#145A3C] hover:bg-[#F6FBF8] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#1F6B4C]" />
              হোমপেজে ফিরে যান
            </button>

            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <button type="button" onClick={onBackHome} className="hover:text-[#145A3C] hover:underline cursor-pointer">
                হোম
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#374151]">{activeCardDef?.title || 'বিষয়'}</span>
            </div>
          </div>

          {!activeSection || !activeCardDef ? (
            <div className="mt-5 bg-white rounded-2xl border border-[#E5E7EB] p-8 sm:p-12 text-center space-y-4">
              <p className="text-3xl" aria-hidden="true">
                🔒
              </p>
              <h1 className="font-bn-serif text-xl font-semibold text-[#1F2937]">এই বিষয়টি বর্তমানে প্রকাশিত নেই</h1>
              <p className="text-sm text-[#5C5850]">বিষয়টি অ্যাডমিন সাময়িকভাবে লুকিয়ে রেখেছেন অথবা সরিয়ে দিয়েছেন।</p>
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1E5C43] text-white text-sm font-semibold cursor-pointer"
              >
                <Home className="w-4 h-4" />
                হোমপেজে ফিরে যান
              </button>
            </div>
          ) : (
            <DetailSectionContent
              section={activeSection}
              cardDef={activeCardDef}
              items={items.filter((i) => i.sectionKey === activeSection.key)}
              detailQuery={detailQuery}
              setDetailQuery={setDetailQuery}
              home={home}
              chatStatus={chatStatus}
              onOpenChatGate={onOpenChatGate}
              onBackHome={onBackHome}
          onChatAuthenticated={onChatAuthenticated}
        />
          )}
        </main>
      )}
    </div>
  );
}

function DetailSectionContent({
  section,
  cardDef,
  items,
  detailQuery,
  setDetailQuery,
  home,
  chatStatus,
  onOpenChatGate,
  onChatAuthenticated,
  onBackHome,
}: {
  section: PublicSitePayload['sections'][number];
  cardDef: TopicCardDef;
  items: PublicSitePayload['items'];
  detailQuery: string;
  setDetailQuery: (v: string) => void;
  home: PublicSitePayload['home'];
  chatStatus: PublicSitePayload['chatStatus'];
  onOpenChatGate: () => void;
  onChatAuthenticated: (token: string, user: { userId: string; sessionId: string; displayName: string }) => void;
  onBackHome: () => void;
}) {
  const [chatDisplayName, setChatDisplayName] = useState('');
  const [chatPassword, setChatPassword] = useState('');
  const [chatSubmitting, setChatSubmitting] = useState(false);
  const [chatError, setChatError] = useState('');

  const submitContactChat = async (event: any) => {
    event.preventDefault();
    setChatError('');
    if (!chatDisplayName.trim() || !chatPassword) {
      setChatError('আপনার নাম ও চ্যাট পাসওয়ার্ড লিখুন।');
      return;
    }
    if (!chatStatus.enabled || !chatStatus.passwordConfigured) {
      setChatError('বর্তমানে চ্যাটে প্রবেশ করা যাচ্ছে না।');
      return;
    }
    setChatSubmitting(true);
    try {
      const result = await apiRequest<{
        token: string;
        user: { userId: string; sessionId: string; displayName: string };
      }>('/api/chat/enter', {
        method: 'POST',
        body: JSON.stringify({
          displayName: chatDisplayName.trim(),
          password: chatPassword
        })
      });
      onChatAuthenticated(result.token, result.user);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'প্রবেশ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setChatSubmitting(false);
    }
  };


  const d = section.design;
  const isContact = section.key === 'contact';
  const isDark = section.key === 'contact';

  const query = detailQuery.trim().toLowerCase();
  const sectionItems = items.filter((item) => {
    if (!query) return true;
    const haystack = [
      item.title,
      item.subtitle,
      item.category,
      item.arabicText,
      item.banglaPronunciation,
      item.banglaMeaning,
      ...item.bodyParagraphs.map((p) => p.text),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const wideGrid = section.key === 'surah' || section.key === 'dua' || section.key === 'niyat';

  return (
    <>
      <section
        className="mt-4 sm:mt-5 rounded-[20px] border px-4 py-6 sm:px-8 sm:py-9 shadow-xs transition-colors duration-200"
        style={{ backgroundColor: d.backgroundColor, borderColor: d.borderColor }}
      >
        {/* Section header */}
        <div className={`space-y-3 ${section.coverImage ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-center space-y-0' : ''}`}>
          <div className={section.coverImage ? 'lg:col-span-7 space-y-3' : 'max-w-3xl space-y-3'}>
            <div className="flex items-center gap-3 flex-wrap">
              <span
                className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border text-[32px] sm:text-[36px] shadow-xs select-none"
                style={{ borderColor: d.borderColor }}
                aria-hidden="true"
              >
                {cardDef.icon}
              </span>
              <div>
                <p className="text-xs font-semibold" style={{ color: isDark ? '#E8CFA0' : d.meaningColor }}>
                  {cardDef.subtitle}
                </p>
                <p className="text-xs mt-0.5" style={{ color: isDark ? '#D6CCB6' : d.meaningColor }}>
                  বিস্তারিত পাঠসমূহ
                </p>
              </div>
            </div>

            <h1
              className="font-bn-serif text-[26px] sm:text-[34px] font-bold leading-tight pt-1"
              style={{ color: d.titleColor }}
            >
              {cardDef.title}
            </h1>

            {section.title && section.title !== cardDef.title && (
              <p className="text-base sm:text-lg font-semibold" style={{ color: d.titleColor }}>
                {section.title}
              </p>
            )}
            {section.subtitle && (
              <p className="text-sm sm:text-base" style={{ color: isDark ? '#D6CCB6' : d.meaningColor }}>
                {section.subtitle}
              </p>
            )}
            {section.description && (
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: d.banglaColor }}>
                {section.description}
              </p>
            )}
          </div>

          {section.coverImage && (
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-xl border" style={{ borderColor: d.borderColor }}>
                <ResilientImage
                  src={section.coverImage}
                  alt={section.title}
                  fallbackTitle={section.title}
                  className="w-full h-52 sm:h-60 object-cover"
                />
              </div>
            </div>
          )}
        </div>

        {/* Only THIS section's items — never any other topic's lessons */}
        {!isContact && (
          <div className="mt-7 pt-5 border-t space-y-5" style={{ borderColor: d.borderColor }}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-semibold" style={{ color: d.titleColor }}>
                মোট {toBengaliDigits(sectionItems.length)}টি পাঠ
                {query ? ` (${toBengaliDigits(items.length)}টির মধ্যে)` : ''}
              </p>

              {items.length >= 4 && (
                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-60"
                    style={{ color: d.meaningColor }}
                  />
                  <input
                    type="text"
                    value={detailQuery}
                    onChange={(e) => setDetailQuery(e.target.value)}
                    placeholder="এই বিষয়ের মধ্যে খুঁজুন..."
                    aria-label={`${cardDef.title} বিষয়ে খুঁজুন`}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-[#2E7D5B]/30"
                    style={{
                      backgroundColor: d.cardColor,
                      color: d.banglaColor,
                      borderColor: d.borderColor,
                    }}
                  />
                </div>
              )}
            </div>

            {sectionItems.length > 0 ? (
              <div className={`grid grid-cols-1 gap-5 ${wideGrid ? 'lg:grid-cols-2' : 'md:grid-cols-2'}`}>
                {sectionItems.map((item) => (
                  <ContentItemCard key={item.id} item={item} design={d} />
                ))}
              </div>
            ) : (
              <div
                className="rounded-xl border p-8 text-center text-sm"
                style={{ borderColor: d.borderColor, backgroundColor: d.cardColor, color: d.meaningColor }}
              >
                {query
                  ? 'এই বিষয়ের মধ্যে খোঁজা তথ্য পাওয়া যায়নি।'
                  : 'এই বিভাগে এখনো কোনো প্রকাশিত বিষয়বস্তু যোগ করা হয়নি।'}
              </div>
            )}
          </div>
        )}

        {isContact && (
          <div className="mt-7 pt-6 border-t space-y-6" style={{ borderColor: d.borderColor }}>
            {/* Original Section 08 Password-Protected Chat CTA */}
            <div
              className="max-w-3xl mx-auto rounded-xl border p-6 sm:p-10 text-center space-y-4"
              style={{ backgroundColor: d.cardColor, borderColor: d.borderColor }}
            >
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-[#E8CFA0]/40 text-[#E8CFA0] mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h2 className="font-bn-serif text-xl sm:text-2xl font-semibold" style={{ color: d.titleColor }}>
                ব্যক্তিগত পরামর্শ ও অ্যাডমিন যোগাযোগ
              </h2>
              <p className="text-sm sm:text-base leading-relaxed max-w-xl mx-auto" style={{ color: d.banglaColor }}>
                {home.contactDescription}
              </p>
              <form onSubmit={submitContactChat} className="max-w-xl mx-auto space-y-3 text-left">
          <input
            type="text"
            value={chatDisplayName}
            onChange={(e) => setChatDisplayName(e.target.value)}
            placeholder="আপনার নাম"
            autoComplete="name"
            className="w-full rounded-lg border px-4 py-3 outline-none"
            style={{ backgroundColor: d.cardColor, borderColor: d.borderColor, color: d.titleColor }}
            disabled={chatSubmitting}
          />
          <input
            type="password"
            value={chatPassword}
            onChange={(e) => setChatPassword(e.target.value)}
            placeholder="শেয়ার করা চ্যাট পাসওয়ার্ড"
            autoComplete="current-password"
            className="w-full rounded-lg border px-4 py-3 outline-none"
            style={{ backgroundColor: d.cardColor, borderColor: d.borderColor, color: d.titleColor }}
            disabled={chatSubmitting}
          />
          {chatError && <p role="alert" className="text-sm text-red-500">{chatError}</p>}
          <button
            type="submit"
            disabled={chatSubmitting || !chatStatus.enabled || !chatStatus.passwordConfigured}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg font-semibold bg-[#E8CFA0] text-[#0F3D2E] disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {chatSubmitting ? 'প্রবেশ করা হচ্ছে...' : 'পাসওয়ার্ড দিয়ে চ্যাটে প্রবেশ করুন'}
          </button>
        </form>
              <p className="text-xs opacity-80" style={{ color: d.meaningColor }}>
                {!chatStatus.enabled
                  ? 'বর্তমানে অ্যাডমিন চ্যাট প্রবেশ সাময়িকভাবে বন্ধ রেখেছেন।'
                  : !chatStatus.passwordConfigured
                  ? 'অ্যাডমিন প্যানেল থেকে চ্যাট প্রবেশ পাসওয়ার্ড এখনো নির্ধারণ করা হয়নি।'
                  : 'সঠিক শেয়ার্ড পাসওয়ার্ড দিয়ে প্রবেশ করলে আপনার জন্য একটি আলাদা ব্যক্তিগত চ্যাট সেশন তৈরি হবে।'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Bottom Back/Home bar */}
      <div className="mt-5 bg-white rounded-2xl border border-[#E5E7EB] px-4 py-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <p className="text-xs sm:text-sm text-[#5B6270]">অন্য বিষয় পড়তে হোমপেজের কার্ড তালিকায় ফিরে যান।</p>
        <button
          type="button"
          onClick={onBackHome}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E5C43] text-white text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          হোমপেজে ফিরে যান
        </button>
      </div>
    </>
  );
}
