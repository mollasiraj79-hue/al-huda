import { useState } from 'react';
import { ArrowRight, Lock, Menu, Search, X } from 'lucide-react';
import type { PublicSitePayload, SectionKey } from '../shared/types';
import { ContentItemCard, ResilientImage } from './ContentRenderer';
import { AlHudaLogo } from './AlHudaLogo';

interface PublicHomeViewProps {
  site: PublicSitePayload;
  onOpenChatGate: () => void;
  onOpenAdmin: () => void;
}

export function PublicHomeView({ site, onOpenChatGate, onOpenAdmin }: PublicHomeViewProps) {
  const [selectedSection, setSelectedSection] = useState<SectionKey | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { home, sections, items, chatStatus } = site;

  const query = searchQuery.trim().toLowerCase();
  const visibleSections =
    selectedSection === 'all'
      ? sections
      : sections.filter((s) => s.key === selectedSection);

  const scrollToSection = (key: SectionKey) => {
    setSelectedSection('all');
    setMobileMenuOpen(false);
    setTimeout(() => {
      document.getElementById(`section-${key}`)?.scrollIntoView({ behavior: 'smooth' });
    }, 30);
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: home.globalBackgroundColor || '#F7F5F0' }}
    >
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF6EE]/95 backdrop-blur-sm border-b border-[#E3DAC5]">
        <div className="max-w-7xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark + Arabic Logo */}
          <button
            type="button"
            onClick={() => {
              setSelectedSection('all');
              setSearchQuery('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2C] rounded"
          >
            <AlHudaLogo variant="dark" compact />
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3E3A34]">
            <button
              type="button"
              onClick={() => {
                setSelectedSection('all');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              হোম
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedSection('all');
                document.getElementById('directory')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              বিষয়সমূহ
            </button>
            <button
              type="button"
              onClick={onOpenChatGate}
              className="hover:text-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              অ্যাডমিন যোগাযোগ
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="hover:text-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              পরিচিতি
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md text-[#F7F5F0] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3D2E]"
              style={{ backgroundColor: home.globalAccentColor || '#0F3D2E' }}
            >
              <Lock className="w-3.5 h-3.5" strokeWidth={2} />
              অ্যাডমিন প্যানেল
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-md border border-[#E4DED2] text-[#181816] cursor-pointer"
              aria-label="মেনু"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E4DED2] bg-[#F7F5F0] px-5 py-4 space-y-3">
            <button
              type="button"
              onClick={() => {
                setSelectedSection('all');
                setMobileMenuOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[#181816]"
            >
              হোম
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedSection('all');
                setMobileMenuOpen(false);
                document.getElementById('directory')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[#181816]"
            >
              বিষয়সমূহ
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenChatGate();
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[#0F3D2E]"
            >
              অ্যাডমিন যোগাযোগ
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[#181816]"
            >
              পরিচিতি
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdmin();
              }}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-md text-[#F7F5F0]"
              style={{ backgroundColor: home.globalAccentColor || '#0F3D2E' }}
            >
              <Lock className="w-4 h-4" />
              অ্যাডমিন প্যানেল
            </button>
          </div>
        )}
      </header>

      {/* Optional Admin Announcement Banner */}
      {home.announcementText && (
        <div
          className="text-center text-sm py-2.5 px-4 text-[#F7F5F0]"
          style={{ backgroundColor: home.globalAccentColor || '#0F3D2E' }}
        >
          {home.announcementText}
        </div>
      )}

      {/* Editorial Hero Split */}
      <section className="border-b border-[#E4DED2]">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-12 md:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              {home.heroEyebrow && (
                <p className="text-sm font-medium tracking-wide text-[#8C6A2E]">
                  {home.heroEyebrow}
                </p>
              )}
              <h1 className="font-bn-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-[1.22] text-[#181816] text-balance">
                {home.heroTitle}
              </h1>
              <p className="text-base md:text-lg leading-relaxed text-[#4E4A42] max-w-xl">
                {home.heroDescription}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('directory')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md text-sm font-semibold text-[#F7F5F0] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: home.globalAccentColor || '#0F3D2E' }}
                >
                  {home.heroPrimaryCta}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenChatGate}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md text-sm font-semibold border border-[#CFC7B7] text-[#181816] hover:bg-[#EBE6DC]/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4 text-[#0F3D2E]" />
                  {home.heroSecondaryCta}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-lg border border-[#E4DED2] h-full min-h-[280px] lg:min-h-[420px]">
                <ResilientImage
                  src={home.heroImage}
                  alt={home.brandSubtitle}
                  fallbackTitle={home.brandName}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8-Section Editorial Directory */}
      <section id="directory" className="border-b border-[#E4DED2] bg-[#F2EFE8]/70">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-12 md:py-16 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-1.5">
              <p className="text-xs font-medium tracking-wide text-[#8C6A2E]">
                সম্পূর্ণ সূচিপত্র · ৮টি বিভাগ
              </p>
              <h2 className="font-bn-serif text-2xl md:text-3xl font-semibold text-[#181816]">
                বিষয়ভিত্তিক নির্দেশিকা
              </h2>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#6B665C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="সূরা, দোয়া, নিয়ত বা ওজু খুঁজুন..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#DCD5C7] rounded-md text-[#181816] placeholder:text-[#8A8478] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/30 focus:border-[#0F3D2E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sections.map((section) => {
              const sectionCount = items.filter((i) => i.sectionKey === section.key).length;
              const isContact = section.key === 'contact';
              return (
                <button
                  key={section.key}
                  type="button"
                  onClick={() => (isContact ? onOpenChatGate() : scrollToSection(section.key))}
                  className="group text-left bg-white border border-[#E4DED2] rounded-lg p-5 hover:border-[#0F3D2E] transition-colors cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#8C6A2E] font-medium tabular-nums">
                      <span>{section.numberLabel}.</span>
                      <span className="text-[#6B665C]">
                        {isContact ? 'পাসওয়ার্ড সুরক্ষিত' : `${sectionCount}টি পাঠ`}
                      </span>
                    </div>
                    <h3 className="font-bn-serif text-lg font-semibold text-[#181816] group-hover:text-[#0F3D2E] transition-colors">
                      {section.title}
                    </h3>
                    <p className="text-sm text-[#5C5850] leading-relaxed line-clamp-2">
                      {section.subtitle}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3D2E]">
                    <span>{isContact ? 'প্রবেশ করুন' : 'বিস্তারিত পড়ুন'}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSelectedSection('all')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                selectedSection === 'all'
                  ? 'bg-[#0F3D2E] text-[#F7F5F0]'
                  : 'bg-white border border-[#E4DED2] text-[#3E3A34] hover:border-[#0F3D2E]'
              }`}
            >
              সব বিভাগ
            </button>
            {sections.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSelectedSection(s.key)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedSection === s.key
                    ? 'bg-[#0F3D2E] text-[#F7F5F0]'
                    : 'bg-white border border-[#E4DED2] text-[#3E3A34] hover:border-[#0F3D2E]'
                }`}
              >
                {s.shortTitle}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main 8 CMS-Controlled Sections */}
      <main className="flex-1">
        {visibleSections.map((section) => {
          const sectionItems = items
            .filter((i) => i.sectionKey === section.key)
            .filter((i) => {
              if (!query) return true;
              const haystack = [
                i.title,
                i.subtitle,
                i.category,
                i.arabicText,
                i.banglaPronunciation,
                i.banglaMeaning,
                ...i.bodyParagraphs.map((p) => p.text),
              ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
              return haystack.includes(query);
            });

          if (query && sectionItems.length === 0 && section.key !== 'contact') {
            return null;
          }

          const d = section.design;
          const isContact = section.key === 'contact';

          return (
            <section
              key={section.key}
              id={`section-${section.key}`}
              className="border-b transition-colors duration-200"
              style={{
                backgroundColor: d.backgroundColor,
                borderColor: d.borderColor,
              }}
            >
              <div className="max-w-7xl mx-auto px-5 md:px-8 py-14 md:py-20 space-y-10">
                {/* Section Header */}
                <div
                  className={`grid grid-cols-1 gap-8 items-center ${
                    section.coverImage ? 'lg:grid-cols-12' : ''
                  }`}
                >
                  <div
                    className={`space-y-3 ${section.coverImage ? 'lg:col-span-7' : 'max-w-3xl'} ${
                      d.textAlign === 'center' && !section.coverImage ? 'mx-auto text-center' : ''
                    }`}
                    style={{
                      textAlign: section.coverImage ? 'left' : d.textAlign,
                    }}
                  >
                    <p
                      className="text-xs font-semibold tracking-wider opacity-80"
                      style={{ color: isContact ? '#E8CFA0' : '#8C6A2E' }}
                    >
                      {section.numberLabel}. {section.shortTitle}
                    </p>
                    <h2
                      className="font-bn-serif text-3xl md:text-4xl font-semibold leading-tight"
                      style={{ color: d.titleColor }}
                    >
                      {section.title}
                    </h2>
                    <p
                      className="text-base md:text-lg leading-relaxed opacity-90"
                      style={{ color: d.banglaColor }}
                    >
                      {section.description}
                    </p>
                  </div>

                  {section.coverImage && (
                    <div className="lg:col-span-5">
                      <div
                        className="overflow-hidden rounded-lg border"
                        style={{ borderColor: d.borderColor }}
                      >
                        <ResilientImage
                          src={section.coverImage}
                          alt={section.title}
                          fallbackTitle={section.title}
                          className="w-full h-56 md:h-64 object-cover"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Section Items */}
                {sectionItems.length > 0 ? (
                  <div
                    className={`grid grid-cols-1 gap-6 ${
                      section.key === 'surah' || section.key === 'dua' || section.key === 'niyat'
                        ? 'lg:grid-cols-2'
                        : 'lg:grid-cols-3'
                    } ${isContact ? 'lg:grid-cols-1 max-w-3xl mx-auto' : ''}`}
                  >
                    {sectionItems.map((item) => (
                      <ContentItemCard key={item.id} item={item} design={d} />
                    ))}
                  </div>
                ) : !isContact ? (
                  <div
                    className="rounded-lg border p-8 text-center text-sm opacity-80"
                    style={{
                      borderColor: d.borderColor,
                      backgroundColor: d.cardColor,
                      color: d.meaningColor,
                    }}
                  >
                    এই বিভাগে এখনো কোনো প্রকাশিত বিষয়বস্তু যোগ করা হয়নি।
                  </div>
                ) : null}

                {/* Special Action Callout for Section 08: Admin Contact / Password Entry */}
                {isContact && (
                  <div
                    className="max-w-3xl mx-auto rounded-lg border p-8 md:p-10 text-center space-y-5"
                    style={{
                      backgroundColor: d.cardColor,
                      borderColor: d.borderColor,
                    }}
                  >
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-[#E8CFA0]/40 text-[#E8CFA0] mx-auto">
                      <Lock className="w-5 h-5" />
                    </div>
                    <h3
                      className="font-bn-serif text-2xl font-semibold"
                      style={{ color: d.titleColor }}
                    >
                      {home.contactHeadline}
                    </h3>
                    <p
                      className="text-sm md:text-base leading-relaxed max-w-xl mx-auto"
                      style={{ color: d.banglaColor }}
                    >
                      {home.contactDescription}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={onOpenChatGate}
                        className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md text-sm font-semibold bg-[#E8CFA0] text-[#0F3D2E] hover:bg-[#f0dcba] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Lock className="w-4 h-4" />
                        {home.contactButtonLabel}
                      </button>
                    </div>
                    <p className="text-xs opacity-75" style={{ color: d.meaningColor }}>
                      {!chatStatus.enabled
                        ? 'বর্তমানে অ্যাডমিন চ্যাট প্রবেশ সাময়িকভাবে বন্ধ রেখেছেন।'
                        : !chatStatus.passwordConfigured
                        ? 'অ্যাডমিন প্যানেল থেকে চ্যাট প্রবেশ পাসওয়ার্ড এখনো নির্ধারণ করা হয়নি।'
                        : 'সঠিক শেয়ার্ড পাসওয়ার্ড দিয়ে প্রবেশ করলে আপনার জন্য একটি আলাদা ব্যক্তিগত চ্যাট সেশন তৈরি হবে।'}
                    </p>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </main>

      {/* About & Quiet Footer */}
      <footer id="about" className="bg-[#F2EFE8] border-t border-[#E4DED2]">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-12 md:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-[#DCD5C7]">
            <div className="md:col-span-7 space-y-3">
              <AlHudaLogo variant="dark" />
              <h3 className="font-bn-serif text-lg font-semibold text-[#181816]">
                {home.aboutTitle}
              </h3>
              <p className="text-sm leading-relaxed text-[#4E4A42] max-w-2xl">
                {home.aboutText}
              </p>
            </div>
            <div className="md:col-span-5 md:text-right flex flex-col md:items-end justify-end gap-3">
              <button
                type="button"
                onClick={onOpenChatGate}
                className="text-sm font-medium text-[#0F3D2E] hover:underline cursor-pointer"
              >
                অ্যাডমিন যোগাযোগ (পাসওয়ার্ড চ্যাট)
              </button>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-sm font-medium text-[#5C5850] hover:text-[#181816] hover:underline cursor-pointer"
              >
                অ্যাডমিন ড্যাশবোর্ডে প্রবেশ
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B665C]">
            <span>{home.footerText}</span>
            <span>{home.brandSubtitle}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
