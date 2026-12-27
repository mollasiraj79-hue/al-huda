import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { ContentItem, FontFamilyOption, SectionDesign } from '../shared/types';

function fontCss(font: FontFamilyOption | undefined): string {
  switch (font) {
    case 'Noto Serif Bengali':
      return "'Noto Serif Bengali', Georgia, serif";
    case 'Amiri':
      return "'Amiri', serif";
    case 'Cormorant Garamond':
      return "'Cormorant Garamond', Georgia, serif";
    default:
      return "'Hind Siliguri', system-ui, sans-serif";
  }
}

function cardStyleClasses(style: SectionDesign['cardStyle']): string {
  switch (style) {
    case 'flat':
      return 'border-0 shadow-none';
    case 'elevated':
      return 'shadow-md border border-transparent';
    case 'framed':
      return 'border-2 shadow-none';
    case 'hairline':
    default:
      return 'border shadow-none';
  }
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EBE6DC] text-[#5C5850] p-6 text-center ${className}`}
      >
        <BookOpen className="w-7 h-7 mb-2 opacity-60" strokeWidth={1.5} />
        {fallbackTitle && <span className="text-sm font-medium">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ContentItemCard({
  item,
  design,
  isPreview = false,
}: {
  item: ContentItem;
  design: SectionDesign;
  isPreview?: boolean;
}) {
  const s = item.styleOverrides;
  const titleColor = s?.titleColor || design.titleColor;
  const arabicColor = s?.arabicColor || design.arabicColor;
  const banglaColor = s?.banglaColor || design.banglaColor;
  const meaningColor = s?.meaningColor || design.meaningColor;
  const cardColor = s?.cardColor || design.cardColor;
  const fontSize = s?.fontSize || design.fontSize;
  const fontFamily = fontCss(s?.fontFamily || design.fontFamily);
  const textAlign = s?.textAlign || design.textAlign;

  return (
    <article
      className={`rounded-lg p-6 md:p-8 transition-colors duration-200 ${cardStyleClasses(design.cardStyle)}`}
      style={{
        backgroundColor: cardColor,
        borderColor: design.borderColor,
        textAlign,
        fontFamily,
      }}
    >
      <div className="space-y-3">
        {(item.category || (isPreview && item.status === 'draft')) && (
          <div
            className="text-xs font-medium tracking-wide opacity-75 flex flex-wrap gap-2 items-center"
            style={{
              color: meaningColor,
              justifyContent:
                textAlign === 'center'
                  ? 'center'
                  : textAlign === 'right'
                  ? 'flex-end'
                  : 'flex-start',
            }}
          >
            {item.category && <span>{item.category}</span>}
            {item.category && item.subtitle && <span aria-hidden="true">·</span>}
            {item.subtitle && <span>{item.subtitle}</span>}
            {isPreview && item.status === 'draft' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">খসড়া (Draft)</span>
              </>
            )}
          </div>
        )}

        <h3
          className="text-xl md:text-2xl leading-snug font-bn-serif"
          style={{
            color: titleColor,
            fontWeight: s?.titleBold === false ? 400 : 600,
            fontStyle: s?.titleItalic ? 'italic' : 'normal',
          }}
        >
          {item.title}
        </h3>

        {!item.category && item.subtitle && (
          <p className="text-sm opacity-80" style={{ color: meaningColor }}>
            {item.subtitle}
          </p>
        )}
      </div>

      {item.imageUrl && (
        <figure className="mt-5">
          <div className="overflow-hidden rounded-md border border-black/5">
            <ResilientImage
              src={item.imageUrl}
              alt={item.title}
              fallbackTitle={item.title}
              className="w-full h-56 md:h-64 object-cover"
            />
          </div>
          {item.imageCaption && (
            <figcaption className="mt-2 text-xs italic opacity-80" style={{ color: meaningColor }}>
              {item.imageCaption}
            </figcaption>
          )}
        </figure>
      )}

      {item.arabicText && (
        <div
          className="mt-6 py-5 px-5 rounded-md border"
          style={{
            borderColor: design.borderColor,
            backgroundColor: 'rgba(0,0,0,0.02)',
          }}
        >
          <p
            className="font-arabic whitespace-pre-wrap text-right"
            style={{
              color: arabicColor,
              fontSize: `${design.arabicFontSize}px`,
            }}
          >
            {item.arabicText}
          </p>
        </div>
      )}

      {item.banglaPronunciation && (
        <div className="mt-5 space-y-1">
          <p className="text-xs font-semibold tracking-wide opacity-70" style={{ color: meaningColor }}>
            উচ্চারণ
          </p>
          <p
            className="leading-relaxed whitespace-pre-wrap"
            style={{
              color: banglaColor,
              fontSize: `${fontSize}px`,
            }}
          >
            {item.banglaPronunciation}
          </p>
        </div>
      )}

      {item.banglaMeaning && (
        <div className="mt-4 pt-4 border-t space-y-1" style={{ borderColor: design.borderColor }}>
          <p className="text-xs font-semibold tracking-wide opacity-70" style={{ color: meaningColor }}>
            অর্থ
          </p>
          <p
            className="leading-relaxed whitespace-pre-wrap"
            style={{
              color: meaningColor,
              fontSize: `${Math.max(14, fontSize - 1)}px`,
            }}
          >
            {item.banglaMeaning}
          </p>
        </div>
      )}

      {item.bodyParagraphs && item.bodyParagraphs.length > 0 && (
        <div
          className="mt-5 pt-4 border-t space-y-3"
          style={{ borderColor: design.borderColor }}
        >
          {item.bodyParagraphs.map((block) => {
            const blockStyle = {
              color: block.color || banglaColor,
              fontSize: block.fontSize ? `${block.fontSize}px` : `${fontSize}px`,
              fontFamily: block.fontFamily ? fontCss(block.fontFamily) : fontFamily,
              textAlign: block.align || textAlign,
              fontWeight: block.bold ? 700 : block.type === 'subheading' ? 600 : 400,
              fontStyle: block.italic ? 'italic' : 'normal',
            } as const;

            if (block.type === 'subheading') {
              return (
                <h4
                  key={block.id}
                  className="pt-2 text-base font-semibold leading-snug"
                  style={{ ...blockStyle, color: block.color || titleColor }}
                >
                  {block.text}
                </h4>
              );
            }

            if (block.type === 'list_item') {
              return (
                <div
                  key={block.id}
                  className="flex items-start gap-2.5 leading-relaxed"
                  style={{
                    justifyContent:
                      (block.align || textAlign) === 'center'
                        ? 'center'
                        : (block.align || textAlign) === 'right'
                        ? 'flex-end'
                        : 'flex-start',
                  }}
                >
                  <span
                    className="mt-2 w-1.5 h-1.5 rounded-full shrink-0 opacity-60"
                    style={{ backgroundColor: block.color || titleColor }}
                    aria-hidden="true"
                  />
                  <span className="whitespace-pre-wrap" style={blockStyle}>
                    {block.text}
                  </span>
                </div>
              );
            }

            return (
              <p key={block.id} className="leading-relaxed whitespace-pre-wrap" style={blockStyle}>
                {block.text}
              </p>
            );
          })}
        </div>
      )}
    </article>
  );
}
