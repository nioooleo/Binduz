import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Headphones,
  Image as ImageIcon,
  Mail,
  Play,
  Quote,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { ActiveView, Article, CategoryName, CmsPage, PageBlock } from '../types/newspaper';
import { AdSlotUnit } from './AdSlotUnit';
import {
  claimAudioFocus,
  fetchServerTtsAudioUrl,
  onOtherAudioClaimed,
  playMediaElementSafely,
  SpeechController,
  startChunkedSpeech,
  unlockMobileAudio,
} from '../utils/audioPlayer';

function isSafeHttpOrLocalUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/favicon') ||
    trimmed.startsWith('/pwa-')
  ) {
    return true;
  }
  try {
    const u = new URL(trimmed);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password;
  } catch {
    return false;
  }
}

function isSafeHttpsEmbedUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host === '0.0.0.0' ||
      host === '[::1]'
    ) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

function openExternalSafely(url?: string) {
  if (!isSafeHttpOrLocalUrl(url)) return;
  const a = document.createElement('a');
  a.href = url!.trim();
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function extractYouTubeEmbedUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) {
      return null;
    }
    const host = u.hostname.toLowerCase();
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' || host === 'www.youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,32}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
      if (u.pathname.startsWith('/embed/')) {
        const embedId = u.pathname.slice(7).split('/')[0];
        if (embedId && /^[a-zA-Z0-9_-]{6,32}$/.test(embedId)) {
          return `https://www.youtube.com/embed/${embedId}`;
        }
      }
    }
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,32}$/.test(id)) {
        return `https://www.youtube.com/embed/${id}`;
      }
    }
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
      const id = u.pathname.split('/').filter(Boolean).pop();
      if (id && /^\d{5,16}$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

const PADDING_MAP: Record<NonNullable<PageBlock['paddingY']>, string> = {
  compact: 'py-4 sm:py-5',
  normal: 'py-7 sm:py-9',
  spacious: 'py-12 sm:py-16',
};

const MAX_WIDTH_MAP: Record<NonNullable<PageBlock['maxWidth']>, string> = {
  narrow: 'max-w-3xl mx-auto',
  standard: 'max-w-5xl mx-auto',
  wide: 'max-w-6xl mx-auto',
  full: 'w-full',
};

const RADIUS_MAP: Record<NonNullable<PageBlock['borderRadius']>, string> = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-lg',
  xl: 'rounded-2xl',
};

const SHADOW_MAP: Record<NonNullable<PageBlock['shadow']>, string> = {
  none: 'shadow-none',
  soft: 'shadow-sm',
  elevated: 'shadow-md',
};

export interface PageBlocksRendererProps {
  blocks: PageBlock[];
  publishedArticles: Article[];
  brandPrimary: string;
  onOpenArticle: (article: Article) => void;
  onActionUrl?: (url?: string) => void;
  onSubscribeNewsletter?: (email: string, frequency?: 'daily' | 'weekly' | 'breaking') => Promise<boolean>;
  previewMode?: boolean;
  selectedBlockId?: string | null;
  onSelectBlock?: (blockId: string) => void;
}

export function PageBlocksRenderer({
  blocks,
  publishedArticles,
  brandPrimary,
  onOpenArticle,
  onActionUrl,
  onSubscribeNewsletter,
  previewMode = false,
  selectedBlockId,
  onSelectBlock,
}: PageBlocksRendererProps) {
  const { managedTopics } = useNewspaper();
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterBusy, setNewsletterBusy] = useState(false);
  const [newsletterDone, setNewsletterDone] = useState(false);

  const triggerAction = (url?: string) => {
    if (previewMode) return;
    if (onActionUrl) {
      onActionUrl(url);
      return;
    }
    openExternalSafely(url);
  };

  const renderInnerBlock = (block: PageBlock) => {
    const accent = block.accentColor || brandPrimary;
    const isCenter = block.align === 'center';
    const paddingCls = PADDING_MAP[block.paddingY || 'normal'];
    const radiusCls = RADIUS_MAP[block.borderRadius || 'md'];
    const shadowCls = SHADOW_MAP[block.shadow || 'none'];
    const borderCls =
      block.borderStyle === 'none'
        ? 'border-0'
        : block.borderStyle === 'accent'
          ? 'border'
          : 'border border-neutral-200 dark:border-neutral-800';
    const fontScaleCls =
      block.fontScale === 'sm' ? 'text-sm' : block.fontScale === 'lg' ? 'text-base sm:text-lg' : 'text-sm sm:text-base';

    const surfaceStyle: React.CSSProperties = {
      ...(block.backgroundColor ? { backgroundColor: block.backgroundColor } : {}),
      ...(block.textColor ? { color: block.textColor } : {}),
      ...(block.borderStyle === 'accent' ? { borderColor: accent } : {}),
    };

    switch (block.type) {
      case 'hero_banner':
        return (
          <section
            style={{
              backgroundColor: block.backgroundColor || '#0D1117',
              color: block.textColor || '#FFFFFF',
            }}
            className={`relative overflow-hidden px-6 sm:px-10 ${paddingCls} ${radiusCls} ${shadowCls} border border-neutral-800`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className={`${block.imageUrl ? 'lg:col-span-7' : 'lg:col-span-12'} ${isCenter && !block.imageUrl ? 'text-center mx-auto max-w-3xl' : ''}`}>
                {block.subheading && (
                  <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-3">
                    {block.subheading}
                  </p>
                )}
                {block.heading && (
                  <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-balance">
                    {block.heading}
                  </h2>
                )}
                {block.body && (
                  <p className={`mt-4 leading-relaxed opacity-85 ${fontScaleCls} ${isCenter && !block.imageUrl ? 'mx-auto max-w-2xl' : 'max-w-2xl'}`}>
                    {block.body}
                  </p>
                )}
                {block.buttonText && (
                  <div className={`mt-6 ${isCenter && !block.imageUrl ? 'flex justify-center' : ''}`}>
                    <button
                      type="button"
                      onClick={() => triggerAction(block.buttonUrl)}
                      style={{ backgroundColor: accent }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white rounded-md cursor-pointer hover:opacity-90 transition-opacity"
                    >
                      <span>{block.buttonText}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              {block.imageUrl && isSafeHttpOrLocalUrl(block.imageUrl) && (
                <div className="lg:col-span-5">
                  <img
                    src={block.imageUrl}
                    alt={block.heading || 'Editorial feature'}
                    referrerPolicy="no-referrer"
                    className={`w-full h-56 sm:h-72 object-cover ${radiusCls} border border-white/10`}
                  />
                </div>
              )}
            </div>
          </section>
        );

      case 'rich_text':
        return (
          <section
            style={surfaceStyle}
            className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} px-6 sm:px-10 ${paddingCls} ${isCenter ? 'text-center' : ''}`}
          >
            {block.subheading && (
              <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest mb-2">
                {block.subheading}
              </p>
            )}
            {block.heading && (
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white mb-4 text-balance">
                {block.heading}
              </h2>
            )}
            {block.body && (
              <div className={`space-y-4 leading-relaxed text-neutral-700 dark:text-neutral-300 whitespace-pre-line max-w-prose ${fontScaleCls} ${isCenter ? 'mx-auto' : ''}`}>
                {block.body}
              </div>
            )}
          </section>
        );

      case 'two_column_split':
        return (
          <section
            style={surfaceStyle}
            className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} p-6 sm:p-8 ${paddingCls}`}
          >
            {block.subheading && (
              <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest mb-2">
                {block.subheading}
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
              <div className="space-y-3">
                {block.heading && (
                  <h3 className="font-display text-2xl font-bold text-neutral-900 dark:text-white text-balance">
                    {block.heading}
                  </h3>
                )}
                {block.body && (
                  <p className={`text-neutral-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line ${fontScaleCls}`}>
                    {block.body}
                  </p>
                )}
                {block.buttonText && (
                  <button
                    type="button"
                    onClick={() => triggerAction(block.buttonUrl)}
                    style={{ backgroundColor: accent }}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold text-white cursor-pointer hover:opacity-90"
                  >
                    <span>{block.buttonText}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-3">
                {block.imageUrl && isSafeHttpOrLocalUrl(block.imageUrl) ? (
                  <img
                    src={block.imageUrl}
                    alt={block.secondaryHeading || block.heading || 'Column visual'}
                    referrerPolicy="no-referrer"
                    className={`w-full h-60 object-cover ${radiusCls} border border-neutral-200 dark:border-neutral-800`}
                  />
                ) : null}
                {block.secondaryHeading && (
                  <div className="p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/60">
                    <h4 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
                      {block.secondaryHeading}
                    </h4>
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case 'feature_cards_grid': {
        const items =
          block.items && block.items.length > 0
            ? block.items
            : [
                { id: 'fc-1', title: 'Verified Bureau Reporting', description: 'On-the-ground coverage curated across national desks.' },
                { id: 'fc-2', title: 'Live Market Telemetry', description: 'Continuous indices, currency rates, and commodity tracking.' },
                { id: 'fc-3', title: 'Editorial Standards', description: 'Fact-checked multi-stage copy approval before release.' },
              ];
        return (
          <section className={paddingCls}>
            {(block.heading || block.subheading) && (
              <div className={`mb-6 ${isCenter ? 'text-center max-w-2xl mx-auto' : ''}`}>
                {block.subheading && (
                  <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest mb-1">
                    {block.subheading}
                  </p>
                )}
                {block.heading && (
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
                    {block.heading}
                  </h2>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {items.map((item, idx) => (
                <div
                  key={item.id || idx}
                  style={surfaceStyle}
                  className={`p-5 bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} flex flex-col justify-between`}
                >
                  <div>
                    <div className="text-[11px] font-mono text-neutral-400 tabular-nums mb-2">
                      {String(idx + 1).padStart(2, '0')}
                    </div>
                    <h3 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
                      {item.title}
                    </h3>
                    {item.subtitle && (
                      <div className="text-xs font-medium mt-1" style={{ color: accent }}>
                        {item.subtitle}
                      </div>
                    )}
                    {item.description && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'stats_counter_row': {
        const items =
          block.items && block.items.length > 0
            ? block.items
            : [
                { id: 'st-1', value: '16', title: 'Editorial Desks', subtitle: 'National & Global' },
                { id: 'st-2', value: '24/7', title: 'Live Wire Updates', subtitle: 'Continuous Polling' },
                { id: 'st-3', value: '14', title: 'Granular Staff Roles', subtitle: 'RBAC Enforced' },
                { id: 'st-4', value: '100%', title: 'Citation Ready', subtitle: 'GEO Structured' },
              ];
        return (
          <section
            style={surfaceStyle}
            className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} px-6 py-7`}
          >
            {block.heading && (
              <h3 className={`font-display text-xl font-bold text-neutral-900 dark:text-white mb-5 ${isCenter ? 'text-center' : ''}`}>
                {block.heading}
              </h3>
            )}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
              {items.map((item, idx) => (
                <div key={item.id || idx} className="pt-3 lg:pt-0 lg:pl-6 first:pl-0 first:pt-0">
                  <div style={{ color: accent }} className="font-mono text-2xl sm:text-3xl font-bold tabular-nums">
                    {item.value || '0'}
                  </div>
                  <div className="text-sm font-semibold text-neutral-900 dark:text-white mt-1">
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="text-xs text-neutral-500 mt-0.5">{item.subtitle}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'accordion_faq': {
        const items =
          block.items && block.items.length > 0
            ? block.items
            : [
                {
                  id: 'faq-1',
                  title: 'How are iconpostbd editorial stories verified?',
                  description:
                    'Every dispatch undergoes desk-level fact checking, copy proofreading, and editorial sign-off prior to publication.',
                },
                {
                  id: 'faq-2',
                  title: 'Can contributors submit drafts under scoped roles?',
                  description:
                    'Yes. Reporters and writers prepare drafts that route automatically into editorial review.',
                },
              ];
        return (
          <section
            style={surfaceStyle}
            className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} p-6 sm:p-8 ${paddingCls}`}
          >
            {block.subheading && (
              <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest mb-1">
                {block.subheading}
              </p>
            )}
            {block.heading && (
              <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white mb-5">
                {block.heading}
              </h2>
            )}
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-b border-neutral-200 dark:border-neutral-800">
              {items.map((item, idx) => {
                const key = item.id || `faq-${idx}`;
                const isOpen = Boolean(openFaqIds[key] ?? idx === 0);
                return (
                  <div key={key} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIds((prev) => ({ ...prev, [key]: !isOpen }))}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-neutral-900 dark:text-white cursor-pointer py-1"
                    >
                      <span>{item.title}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && item.description && (
                      <p className="mt-2 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed pr-6">
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      case 'testimonial_quote':
        return (
          <section
            style={surfaceStyle}
            className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} px-6 sm:px-10 ${paddingCls} ${isCenter ? 'text-center' : ''}`}
          >
            <div className={`max-w-3xl ${isCenter ? 'mx-auto' : ''}`}>
              <Quote style={{ color: accent }} className={`w-7 h-7 mb-3 opacity-80 ${isCenter ? 'mx-auto' : ''}`} />
              <blockquote className="font-display text-xl sm:text-2xl italic leading-relaxed text-neutral-900 dark:text-white">
                {block.body || '“Independent journalism thrives when verification, clarity, and reader trust remain uncompromising.”'}
              </blockquote>
              {(block.heading || block.subheading) && (
                <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                  <span className="font-semibold text-neutral-900 dark:text-white">{block.heading}</span>
                  {block.subheading && <span> · {block.subheading}</span>}
                </div>
              )}
            </div>
          </section>
        );

      case 'newsletter_embed':
        return (
          <section
            style={surfaceStyle}
            className={`bg-neutral-950 text-white ${radiusCls} ${shadowCls} p-6 sm:p-10 border border-neutral-800`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-2">
                <div style={{ color: accent }} className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{block.subheading || 'Morning Briefing'}</span>
                </div>
                <h3 className="font-display text-2xl font-bold">
                  {block.heading || 'Subscribe to the Daily Broadsheet Dispatch'}
                </h3>
                {block.body && <p className="text-xs sm:text-sm text-neutral-400">{block.body}</p>}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (previewMode || !newsletterEmail.trim() || newsletterBusy || !onSubscribeNewsletter) return;
                  setNewsletterBusy(true);
                  const ok = await onSubscribeNewsletter(newsletterEmail.trim(), 'daily');
                  setNewsletterBusy(false);
                  if (ok) {
                    setNewsletterDone(true);
                    setNewsletterEmail('');
                  }
                }}
                className="lg:col-span-5 flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="reader@domain.com"
                  className="flex-1 h-11 px-3.5 rounded-md bg-white/10 border border-white/15 text-sm text-white placeholder:text-neutral-400 focus:outline-none focus:border-white/40"
                />
                <button
                  type="submit"
                  disabled={newsletterBusy}
                  style={{ backgroundColor: accent }}
                  className="h-11 px-5 rounded-md text-xs font-bold uppercase tracking-wider text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {newsletterDone ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Subscribed</span>
                    </>
                  ) : (
                    <span>{block.buttonText || (newsletterBusy ? 'Saving...' : 'Subscribe')}</span>
                  )}
                </button>
              </form>
            </div>
          </section>
        );

      case 'media_spotlight':
        return (
          <section
            style={surfaceStyle}
            className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-center bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} p-6 sm:p-8`}
          >
            <div className="lg:col-span-7">
              {block.imageUrl && isSafeHttpOrLocalUrl(block.imageUrl) ? (
                <img
                  src={block.imageUrl}
                  alt={block.heading || 'Editorial photo'}
                  referrerPolicy="no-referrer"
                  className={`w-full h-64 sm:h-80 object-cover ${radiusCls} border border-neutral-200 dark:border-neutral-800`}
                />
              ) : (
                <div className={`w-full h-64 bg-neutral-100 dark:bg-neutral-800 ${radiusCls} flex items-center justify-center text-xs text-neutral-400`}>
                  Select an image in the block inspector
                </div>
              )}
            </div>
            <div className="lg:col-span-5 space-y-3">
              {block.subheading && (
                <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest">
                  {block.subheading}
                </p>
              )}
              {block.heading && (
                <h3 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                  {block.heading}
                </h3>
              )}
              {block.body && (
                <p className={`text-neutral-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line ${fontScaleCls}`}>
                  {block.body}
                </p>
              )}
              {block.buttonText && (
                <button
                  type="button"
                  onClick={() => triggerAction(block.buttonUrl)}
                  style={{ backgroundColor: accent }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white rounded-md cursor-pointer"
                >
                  <span>{block.buttonText}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </section>
        );

      case 'video_embed': {
        const embedUrl = block.videoUrl ? extractYouTubeEmbedUrl(block.videoUrl) : null;
        return (
          <section
            style={surfaceStyle}
            className={`bg-neutral-950 text-white ${radiusCls} ${shadowCls} overflow-hidden border border-neutral-800 p-6 sm:p-8 space-y-4`}
          >
            <div className="flex items-center gap-2">
              <Play style={{ color: accent }} className="w-4 h-4 shrink-0" />
              <h3 className="font-display text-xl font-bold">{block.heading || 'Featured Video Report'}</h3>
            </div>
            {embedUrl ? (
              <div className={`relative w-full aspect-video ${radiusCls} overflow-hidden bg-black`}>
                <iframe
                  src={embedUrl}
                  title={block.heading || 'Video report'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            ) : block.videoUrl && isSafeHttpOrLocalUrl(block.videoUrl) ? (
              <video controls src={block.videoUrl} className={`w-full aspect-video ${radiusCls} bg-black`} />
            ) : (
              <div className={`aspect-video ${radiusCls} bg-neutral-900 flex items-center justify-center text-xs text-neutral-400`}>
                Add a YouTube, Vimeo, or MP4 video URL
              </div>
            )}
            {block.body && <p className="text-xs text-neutral-300 leading-relaxed">{block.body}</p>}
          </section>
        );
      }

      case 'news_feed_grid': {
        const filterCat = block.categoryFilter || 'All';
        const limit = block.itemLimit || 6;
        const matched = publishedArticles
          .filter((a) => filterCat === 'All' || a.category === filterCat)
          .slice(0, limit);
        return (
          <section className="space-y-5">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                  {block.heading || `${filterCat === 'All' ? 'Latest' : filterCat} Coverage`}
                </h2>
                {block.subheading && <p className="text-xs text-neutral-500 mt-0.5">{block.subheading}</p>}
              </div>
              <span className="text-xs font-mono text-neutral-500 tabular-nums">{matched.length} dispatches</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {matched.map((art) => (
                <article
                  key={art.id}
                  onClick={() => !previewMode && onOpenArticle(art)}
                  className={`bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 ${radiusCls} overflow-hidden hover:border-[#E1262D] transition-colors cursor-pointer flex flex-col`}
                >
                  <img
                    src={art.imageUrl}
                    alt={art.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover"
                  />
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="text-[11px] font-mono text-neutral-500">
                      <span style={{ color: accent }} className="font-semibold uppercase">
                        {art.category}
                      </span>{' '}
                      · {art.displayDate}
                    </div>
                    <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white mt-1.5 leading-snug">
                      {art.title}
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2 line-clamp-2 flex-1">
                      {art.excerpt}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      }

      case 'cta_promotion':
        return (
          <section
            style={{
              backgroundColor: block.backgroundColor || accent,
              color: block.textColor || '#FFFFFF',
            }}
            className={`${radiusCls} ${shadowCls} p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6`}
          >
            <div className="space-y-1.5 max-w-2xl">
              {block.subheading && (
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest opacity-85">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{block.subheading}</span>
                </div>
              )}
              <h3 className="font-display text-2xl sm:text-3xl font-bold">{block.heading || 'Subscribe or Partner With Us'}</h3>
              {block.body && <p className="text-sm opacity-90">{block.body}</p>}
            </div>
            {block.buttonText && (
              <button
                type="button"
                onClick={() => triggerAction(block.buttonUrl)}
                className="px-6 py-3 rounded-md bg-white text-neutral-900 text-xs font-bold uppercase tracking-wider hover:bg-neutral-100 shrink-0 cursor-pointer"
              >
                {block.buttonText}
              </button>
            )}
          </section>
        );

      case 'pdf_document': {
        const hasPdf = isSafeHttpOrLocalUrl(block.pdfUrl);
        return (
          <section
            style={surfaceStyle}
            className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} p-6 sm:p-8 space-y-4`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                {block.subheading && (
                  <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest">
                    {block.subheading}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <FileText style={{ color: accent }} className="w-5 h-5 shrink-0" />
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white">
                    {block.heading || 'Editorial PDF Dossier'}
                  </h3>
                </div>
                {block.body && (
                  <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
                    {block.body}
                  </p>
                )}
              </div>
              {hasPdf && !previewMode && (
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={block.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#E1262D] whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open PDF</span>
                  </a>
                  <a
                    href={block.pdfUrl}
                    download
                    style={{ backgroundColor: accent }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              )}
            </div>
            {hasPdf ? (
              <div className={`w-full h-[460px] border border-neutral-200 dark:border-neutral-800 ${radiusCls} overflow-hidden bg-neutral-50 dark:bg-neutral-950`}>
                <iframe
                  src={block.pdfUrl}
                  title={block.heading || 'PDF Document Viewer'}
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <div className={`py-12 border border-dashed border-neutral-300 dark:border-neutral-700 ${radiusCls} text-center text-xs text-neutral-500`}>
                Upload or attach a PDF document in the block inspector to render an inline dossier viewer.
              </div>
            )}
          </section>
        );
      }

      case 'audio_briefing': {
        return (
          <AudioBriefingBlock
            key={block.id}
            block={block}
            accent={accent}
            surfaceStyle={surfaceStyle}
            radiusCls={radiusCls}
            shadowCls={shadowCls}
          />
        );
      }

      case 'topic_trend_grid': {
        const topicQ = (block.topicFilter || '').trim().toLowerCase();
        const tagQ = (block.tagFilter || '').trim().toLowerCase();
        const catQ = block.categoryFilter || 'All';
        const limit = block.itemLimit || 6;
        const matched = publishedArticles
          .filter((a) => {
            if (catQ !== 'All' && a.category !== catQ) return false;
            if (topicQ && (a.topic || '').toLowerCase() !== topicQ) return false;
            if (tagQ && !(a.tags || []).some((t) => t.toLowerCase().includes(tagQ))) return false;
            if (block.trendOnly && !a.isTrending && !a.isBreaking) return false;
            return true;
          })
          .slice(0, limit);
        const trendingTopics = managedTopics.filter((t) => t.visible !== false && t.isTrending).slice(0, 6);

        return (
          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <div style={{ color: accent }} className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest mb-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{block.subheading || (block.trendOnly ? 'Trending Coverage' : 'Curated Topic Desk')}</span>
                </div>
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                  {block.heading || (block.topicFilter ? `${block.topicFilter} Coverage` : 'Topics & Trending Desk')}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {trendingTopics.map((tp) => (
                  <span
                    key={tp.id}
                    className="px-2 py-1 rounded text-[11px] font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700"
                  >
                    #{tp.name}
                  </span>
                ))}
              </div>
            </div>
            {matched.length === 0 ? (
              <div className="p-8 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-center text-xs text-neutral-500">
                No published dispatches matched the selected Topic / Tag / Trend filter yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {matched.map((art) => (
                  <article
                    key={art.id}
                    onClick={() => !previewMode && onOpenArticle(art)}
                    className={`bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 ${radiusCls} overflow-hidden hover:border-[#E1262D] transition-colors cursor-pointer flex flex-col`}
                  >
                    <img
                      src={art.imageUrl}
                      alt={art.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 gap-2">
                        <span style={{ color: accent }} className="font-semibold uppercase truncate">
                          {art.topic || art.category}
                        </span>
                        <span className="tabular-nums shrink-0">{art.displayDate}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white mt-1.5 leading-snug">
                        {art.title}
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2 line-clamp-2 flex-1">
                        {art.excerpt}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        );
      }

      case 'media_gallery': {
        const items =
          block.items && block.items.length > 0
            ? block.items
            : [
                {
                  id: 'mg-1',
                  title: 'Parliamentary Quarter Briefing',
                  subtitle: 'Dhaka Bureau',
                  imageUrl: '/src/assets/images/hero_climate_desk_1795430987467.jpg',
                },
                {
                  id: 'mg-2',
                  title: 'Port Infrastructure Expansion',
                  subtitle: 'Trade Desk',
                  imageUrl: '/src/assets/images/world_summit_urban_1795430987551.jpg',
                },
              ];
        return (
          <section className={`space-y-4 ${paddingCls}`}>
            {(block.heading || block.subheading) && (
              <div className={isCenter ? 'text-center max-w-2xl mx-auto' : ''}>
                {block.subheading && (
                  <p style={{ color: accent }} className="text-xs font-semibold uppercase tracking-widest mb-1">
                    {block.subheading}
                  </p>
                )}
                {block.heading && (
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
                    {block.heading}
                  </h2>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((item, idx) => (
                <figure
                  key={item.id || idx}
                  style={surfaceStyle}
                  className={`bg-white dark:bg-neutral-900 ${borderCls} ${radiusCls} ${shadowCls} overflow-hidden flex flex-col`}
                >
                  {item.videoUrl && isSafeHttpOrLocalUrl(item.videoUrl) ? (
                    <video controls playsInline src={item.videoUrl} className="w-full h-48 object-cover bg-black" />
                  ) : item.imageUrl && isSafeHttpOrLocalUrl(item.imageUrl) ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-48 object-cover"
                    />
                  ) : (
                    <div className="w-full h-48 bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  <figcaption className="p-3.5 space-y-1">
                    <div className="font-display text-sm font-bold text-neutral-900 dark:text-white">
                      {item.title}
                    </div>
                    {item.subtitle && (
                      <div className="text-[11px] font-semibold uppercase" style={{ color: accent }}>
                        {item.subtitle}
                      </div>
                    )}
                    {item.description && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">{item.description}</p>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      }

      case 'embed_notice': {
        const safeEmbed = isSafeHttpsEmbedUrl(block.embedUrl);
        return (
          <section
            style={surfaceStyle}
            className={`bg-neutral-50 dark:bg-neutral-900/90 ${borderCls} ${radiusCls} ${shadowCls} p-6 sm:p-8 space-y-4`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div style={{ color: accent }} className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest">
                  <Globe className="w-3.5 h-3.5" />
                  <span>{block.subheading || 'Official Notice & Resource'}</span>
                </div>
                <h3 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                  {block.heading || 'Editorial Dossier Briefing'}
                </h3>
                {block.body && (
                  <p className={`text-neutral-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line ${fontScaleCls}`}>
                    {block.body}
                  </p>
                )}
              </div>
              {block.buttonText && (
                <button
                  type="button"
                  onClick={() => triggerAction(block.buttonUrl)}
                  style={{ backgroundColor: accent }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider text-white shrink-0 cursor-pointer hover:opacity-90"
                >
                  <span>{block.buttonText}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {safeEmbed && (
              <div className={`w-full h-96 border border-neutral-200 dark:border-neutral-800 ${radiusCls} overflow-hidden bg-white dark:bg-neutral-950`}>
                <iframe
                  src={safeEmbed}
                  title={block.heading || 'Embedded Brief'}
                  sandbox="allow-scripts allow-same-origin allow-popups"
                  className="w-full h-full border-0"
                />
              </div>
            )}
          </section>
        );
      }

      case 'spacer_divider':
        return (
          <div className="py-4 flex items-center gap-4">
            <span className="flex-1 h-px bg-neutral-200 dark:bg-neutral-800" />
            {block.heading && (
              <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-400">
                {block.heading}
              </span>
            )}
            <span className="flex-1 h-px bg-neutral-200 dark:bg-neutral-800" />
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {blocks.map((block) => {
        const maxWidthCls = MAX_WIDTH_MAP[block.maxWidth || 'full'];
        const responsiveCls = [
          block.hideOnMobile ? 'hidden sm:block' : '',
          block.hideOnDesktop ? 'sm:hidden' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const isSelected = previewMode && selectedBlockId === block.id;

        if (previewMode && onSelectBlock) {
          return (
            <div
              key={block.id}
              onClick={() => onSelectBlock(block.id)}
              className={`${maxWidthCls} ${responsiveCls} relative group cursor-pointer rounded-xl transition-all ${
                isSelected ? 'ring-2 ring-[#E1262D] ring-offset-2 dark:ring-offset-neutral-950' : 'hover:ring-1 hover:ring-neutral-400'
              }`}
            >
              {renderInnerBlock(block)}
            </div>
          );
        }

        return (
          <div key={block.id} className={`${maxWidthCls} ${responsiveCls}`}>
            {renderInnerBlock(block)}
          </div>
        );
      })}
    </div>
  );
}

function AudioBriefingBlock({
  block,
  accent,
  surfaceStyle,
  radiusCls,
  shadowCls,
}: {
  block: PageBlock;
  accent: string;
  surfaceStyle: React.CSSProperties;
  radiusCls: string;
  shadowCls: string;
}) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsControllerRef = useRef<SpeechController | null>(null);
  const reqIdRef = useRef(0);

  const stopPlayback = () => {
    reqIdRef.current += 1;
    if (ttsControllerRef.current) {
      ttsControllerRef.current.stop();
      ttsControllerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaying(false);
    setLoading(false);
  };

  useEffect(() => {
    const unsubscribe = onOtherAudioClaimed('page-briefing', () => {
      stopPlayback();
    });
    return () => {
      unsubscribe();
      reqIdRef.current += 1;
      if (ttsControllerRef.current) {
        ttsControllerRef.current.stop();
        ttsControllerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const handleToggle = async () => {
    if (playing || loading) {
      stopPlayback();
      return;
    }

    const reqId = ++reqIdRef.current;
    setStatusError(null);
    claimAudioFocus('page-briefing');
    unlockMobileAudio();

    const el = audioRef.current;
    const directAudioUrl = block.audioUrl && isSafeHttpOrLocalUrl(block.audioUrl) ? block.audioUrl.trim() : '';

    if (directAudioUrl && el) {
      setLoading(true);
      const ok = await playMediaElementSafely(el, directAudioUrl);
      if (reqId !== reqIdRef.current) return;
      setLoading(false);
      if (ok) {
        setPlaying(true);
        return;
      }
    }

    const spokenText = (block.body || block.heading || '').trim();
    if (!spokenText) {
      setStatusError('No audio file or spoken script configured for this briefing.');
      return;
    }

    const runServerTtsFallback = async () => {
      if (!el || reqId !== reqIdRef.current) {
        setPlaying(false);
        return;
      }
      setLoading(true);
      const ttsUrl = await fetchServerTtsAudioUrl(spokenText);
      if (reqId !== reqIdRef.current) return;
      if (ttsUrl) {
        const ok = await playMediaElementSafely(el, ttsUrl);
        if (reqId !== reqIdRef.current) return;
        setLoading(false);
        if (ok) {
          setPlaying(true);
          return;
        }
      }
      setLoading(false);
      setPlaying(false);
      setStatusError('Voice playback requires device speech synthesis or a configured Gemini TTS key.');
    };

    const ctrl = startChunkedSpeech({
      playerId: 'page-briefing',
      text: spokenText,
      rate: 1,
      onProgress: () => {
        if (reqId !== reqIdRef.current) return;
        setPlaying(true);
      },
      onComplete: () => {
        if (reqId !== reqIdRef.current) return;
        setPlaying(false);
        ttsControllerRef.current = null;
      },
      onFallbackAudioNeeded: () => {
        ttsControllerRef.current = null;
        void runServerTtsFallback();
      },
      onError: (reason) => {
        if (reqId !== reqIdRef.current) return;
        setPlaying(false);
        ttsControllerRef.current = null;
        setStatusError(reason);
      },
    });

    if (ctrl) {
      ttsControllerRef.current = ctrl;
      setPlaying(true);
      return;
    }

    await runServerTtsFallback();
  };

  return (
    <section
      style={surfaceStyle}
      className={`bg-[#0B0F17] text-white border border-neutral-800 ${radiusCls} ${shadowCls} p-6 sm:p-8 space-y-4`}
    >
      <audio
        ref={audioRef}
        playsInline
        preload="none"
        onEnded={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setLoading(false);
        }}
        className="hidden"
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div style={{ color: accent }} className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest">
            <Headphones className="w-3.5 h-3.5" />
            <span>{block.subheading || 'Audio Edition Briefing'}</span>
          </div>
          <h3 className="font-display text-2xl font-bold text-white">
            {block.heading || 'Listen to This Editorial Briefing'}
          </h3>
          {block.body && (
            <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl leading-relaxed">
              {block.body}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleToggle()}
          style={{ backgroundColor: accent }}
          className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] rounded-md text-xs font-bold uppercase tracking-wider text-white cursor-pointer hover:opacity-90 shrink-0"
        >
          {playing ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{loading ? 'Loading Audio...' : playing ? 'Stop Audio' : 'Play Briefing'}</span>
        </button>
      </div>

      {block.audioUrl && isSafeHttpOrLocalUrl(block.audioUrl) && (
        <audio
          controls
          playsInline
          preload="metadata"
          src={block.audioUrl.trim()}
          className="w-full h-10"
        />
      )}

      {statusError && (
        <p className="text-xs text-amber-300">{statusError}</p>
      )}
    </section>
  );
}

export function CustomPageView() {
  const {
    pages,
    activePageSlug,
    setActiveView,
    openCustomPage,
    openCmsWorkspace,
    publishedArticles,
    openArticle,
    isBookmarked,
    toggleBookmark,
    managedCategories,
    setSelectedCategory,
    setSelectedTopic,
    setSelectedTag,
    setSearchQuery,
    isStaffAuthenticated,
    siteSettings,
    visualEditMode,
    permissions,
    subscribeNewsletter,
  } = useNewspaper();

  const page: CmsPage | undefined = pages.find((p) => p.slug === activePageSlug);
  const [editorialDeskFilter, setEditorialDeskFilter] = useState<'All' | CategoryName>('All');
  const [editorialSearch, setEditorialSearch] = useState('');

  useEffect(() => {
    setEditorialDeskFilter('All');
    setEditorialSearch('');
  }, [activePageSlug]);

  const isMagazineOrBlog = page?.slug === 'magazine' || page?.slug === 'blog';

  const curatedCategories = useMemo(() => {
    const priorityOrder =
      page?.slug === 'magazine'
        ? [
            'Health',
            'Beauty',
            'Cook',
            'Food',
            'Travel',
            'Education',
            'Motivation',
            'Honorm',
            'Lifestyle',
            'Entertainment',
            'Adventure',
            'Scholarship',
          ]
        : [
            'Education',
            'Motivation',
            'Honorm',
            'Health',
            'Food',
            'Travel',
            'Politics',
            'Economy',
            'Technology',
            'International',
          ];
    const visibleNames = managedCategories
      .filter((c) => c.visible !== false)
      .map((c) => c.name);
    const ordered: string[] = [];
    priorityOrder.forEach((p) => {
      if (visibleNames.includes(p as CategoryName)) ordered.push(p);
    });
    visibleNames.forEach((v) => {
      if (!ordered.includes(v)) ordered.push(v);
    });
    return ordered;
  }, [managedCategories, page?.slug]);

  const hubArticles = useMemo(() => {
    if (!isMagazineOrBlog) return [];
    const q = editorialSearch.trim().toLowerCase();
    const filtered = publishedArticles.filter((a) => {
      const catOk = editorialDeskFilter === 'All' || a.category === editorialDeskFilter;
      const qOk =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.sourceName || a.authorName).toLowerCase().includes(q);
      return catOk && qOk;
    });
    if (editorialDeskFilter === 'All' && page?.slug === 'magazine' && !q) {
      const magSet = new Set([
        'Health',
        'Beauty',
        'Cook',
        'Food',
        'Travel',
        'Education',
        'Motivation',
        'Honorm',
        'Lifestyle',
        'Adventure',
        'Entertainment',
      ]);
      const preferred = filtered.filter((a) => magSet.has(a.category));
      const rest = filtered.filter((a) => !magSet.has(a.category));
      return [...preferred, ...rest].slice(0, 15);
    }
    return filtered.slice(0, 15);
  }, [isMagazineOrBlog, publishedArticles, editorialDeskFilter, editorialSearch, page?.slug]);

  useEffect(() => {
    if (!page) return;
    const prevTitle = document.title;
    const pageTitle = page.seoTitle?.trim() || `${page.title} · ${siteSettings.siteName}`;
    const pageDesc = (page.seoDescription || page.description || '').trim();
    const pageCanonical = (page.canonicalUrl || window.location.href).trim();
    document.title = pageTitle;

    const descMeta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    const prevDesc = descMeta?.content ?? null;
    if (descMeta && pageDesc) descMeta.content = pageDesc;

    const ogTitleMeta = document.querySelector('meta[property="og:title"]') as HTMLMetaElement | null;
    const prevOgTitle = ogTitleMeta?.content ?? null;
    if (ogTitleMeta) ogTitleMeta.content = pageTitle;

    const ogDescMeta = document.querySelector('meta[property="og:description"]') as HTMLMetaElement | null;
    const prevOgDesc = ogDescMeta?.content ?? null;
    if (ogDescMeta && pageDesc) ogDescMeta.content = pageDesc;

    const canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    const prevCanonical = canonicalLink?.href ?? null;
    if (canonicalLink && pageCanonical) canonicalLink.href = pageCanonical;

    let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const prevRobots = robotsMeta?.content ?? null;
    if (page.noIndex) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.content = 'noindex, nofollow';
    }

    const ldScript = document.createElement('script');
    ldScript.type = 'application/ld+json';
    ldScript.id = 'iconpostbd-custom-page-jsonld';
    ldScript.text = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: pageTitle,
      description: pageDesc,
      url: pageCanonical,
      keywords: (page.focusKeywords || []).join(', '),
      primaryImageOfPage: page.ogImageUrl || siteSettings.seoSettings?.socialDefaultOgImage || '',
    });
    document.head.appendChild(ldScript);

    return () => {
      document.title = prevTitle;
      if (descMeta && prevDesc !== null) descMeta.content = prevDesc;
      if (ogTitleMeta && prevOgTitle !== null) ogTitleMeta.content = prevOgTitle;
      if (ogDescMeta && prevOgDesc !== null) ogDescMeta.content = prevOgDesc;
      if (canonicalLink && prevCanonical !== null) canonicalLink.href = prevCanonical;
      const existingLd = document.getElementById('iconpostbd-custom-page-jsonld');
      if (existingLd) existingLd.remove();
      if (page.noIndex && robotsMeta) {
        if (prevRobots === null) robotsMeta.remove();
        else robotsMeta.content = prevRobots;
      }
    };
  }, [page, siteSettings.siteName, siteSettings.seoSettings?.socialDefaultOgImage]);

  const handleBlockActionUrl = (rawUrl?: string) => {
    if (!rawUrl) return;
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('view:')) {
      const targetView = trimmed.slice(5) as ActiveView;
      if (targetView === 'frontpage' || targetView === 'page' || isStaffAuthenticated) {
        setActiveView(targetView);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (trimmed.startsWith('page:')) {
      openCustomPage(trimmed.slice(5));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (trimmed.startsWith('category:')) {
      setSearchQuery('');
      setSelectedTopic('All');
      setSelectedTag('All');
      setSelectedCategory(trimmed.slice(9) as CategoryName);
      setActiveView('frontpage');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (trimmed.startsWith('topic:')) {
      setSearchQuery('');
      setSelectedCategory('All');
      setSelectedTag('All');
      setSelectedTopic(trimmed.slice(6));
      setActiveView('frontpage');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (trimmed.startsWith('tag:')) {
      setSearchQuery('');
      setSelectedCategory('All');
      setSelectedTopic('All');
      setSelectedTag(trimmed.slice(4));
      setActiveView('frontpage');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (trimmed.startsWith('section:') || trimmed.startsWith('scroll:')) {
      const slug = trimmed.split(':')[1]?.replace(/_/g, '-') || 'latest-news';
      setActiveView('frontpage');
      setTimeout(() => {
        const el = document.getElementById(`section-${slug}`) || document.getElementById(slug);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      openExternalSafely(trimmed);
    }
  };

  if (!page || (page.status !== 'published' && !permissions.canManagePages)) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-neutral-900 dark:text-white">
          Page Not Available
        </h1>
        <p className="text-sm text-neutral-500">
          This publication page could not be found or has not been published yet.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('frontpage')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#E1262D] text-white text-xs font-bold uppercase tracking-wider rounded cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Front Page</span>
        </button>
      </div>
    );
  }

  const brandPrimary = siteSettings.primaryColor || '#E1262D';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <button
              type="button"
              onClick={() => setActiveView('frontpage')}
              className="hover:text-[#E1262D] inline-flex items-center gap-1 cursor-pointer font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Front Page</span>
            </button>
            <span>/</span>
            <span className="font-mono text-neutral-700 dark:text-neutral-300">{page.slug}</span>
            {page.status !== 'published' && (
              <>
                <span>·</span>
                <span className="font-mono text-amber-600 uppercase">{page.status}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
            {page.title}
          </h1>
          {page.description && (
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
              {page.description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-neutral-500">
          <span className="inline-flex items-center gap-1 font-mono">
            <Calendar className="w-3.5 h-3.5" />
            <span>{page.authorName}</span>
          </span>
          {(visualEditMode || permissions.canManagePages) && (
            <button
              type="button"
              onClick={() => openCmsWorkspace('pages', { pageId: page.id })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E1262D] text-white text-xs font-bold rounded cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit in Page Builder</span>
            </button>
          )}
        </div>
      </div>

      {page.blocks && page.blocks.length > 0 ? (
        <PageBlocksRenderer
          blocks={page.blocks}
          publishedArticles={publishedArticles}
          brandPrimary={brandPrimary}
          onOpenArticle={openArticle}
          onActionUrl={handleBlockActionUrl}
          onSubscribeNewsletter={subscribeNewsletter}
        />
      ) : (
        <div className="p-12 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl text-sm text-neutral-500">
          This page has no blocks yet. Open Page Builder to compose sections.
        </div>
      )}

      {/* Interactive Magazine & Blog Section Browser */}
      {isMagazineOrBlog && (
        <section
          aria-label={page.slug === 'magazine' ? 'Magazine Desks & Issues' : 'Blog Essays & Posts'}
          className="pt-8 border-t border-neutral-200 dark:border-neutral-800 space-y-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <BookOpen style={{ color: brandPrimary }} className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                {page.slug === 'magazine' ? 'Magazine Sections & Features' : 'Blog Posts & Notebooks'}
              </h2>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={editorialSearch}
                onChange={(e) => setEditorialSearch(e.target.value)}
                placeholder={
                  page.slug === 'magazine'
                    ? 'Search Health, Food, Travel, Honorm...'
                    : 'Search blog essays and topics...'
                }
                aria-label="Filter posts by keyword"
                className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E1262D]"
              />
            </div>
          </div>

          <div className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setEditorialDeskFilter('All')}
              style={
                editorialDeskFilter === 'All'
                  ? { backgroundColor: brandPrimary, color: '#FFFFFF' }
                  : undefined
              }
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                editorialDeskFilter === 'All'
                  ? 'shadow-2xs'
                  : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-[#E1262D]'
              }`}
            >
              All Desks
            </button>
            {curatedCategories.map((catName) => {
              const active = editorialDeskFilter === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setEditorialDeskFilter(catName as CategoryName)}
                  style={
                    active
                      ? { backgroundColor: brandPrimary, color: '#FFFFFF' }
                      : undefined
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'shadow-2xs'
                      : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-[#E1262D]'
                  }`}
                >
                  {catName}
                </button>
              );
            })}
          </div>

          {hubArticles.length === 0 ? (
            <div className="p-10 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2.5">
              <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                No {page.slug === 'magazine' ? 'magazine stories' : 'blog posts'} matched this filter yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditorialDeskFilter('All');
                  setEditorialSearch('');
                }}
                style={{ backgroundColor: brandPrimary }}
                className="px-4 py-2 rounded-md text-xs font-bold text-white cursor-pointer"
              >
                Show All Editions
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {hubArticles[0] && (
                <article className="rounded-xl overflow-hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 lg:grid-cols-12 group">
                  <button
                    type="button"
                    onClick={() => openArticle(hubArticles[0])}
                    className="lg:col-span-6 relative min-h-[260px] overflow-hidden bg-neutral-100 dark:bg-neutral-800 cursor-pointer"
                  >
                    <img
                      src={hubArticles[0].imageUrl || '/src/assets/images/urban_culture_cycling_1795430986750.jpg'}
                      alt={hubArticles[0].title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                  </button>
                  <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500">
                        <span style={{ color: brandPrimary }} className="font-bold uppercase">
                          {page.slug === 'magazine' ? 'Cover Feature' : 'Lead Essay'} · {hubArticles[0].category}
                        </span>
                        <span className="tabular-nums">{hubArticles[0].displayDate}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openArticle(hubArticles[0])}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white leading-tight group-hover:text-[#E1262D] transition-colors">
                          {hubArticles[0].title}
                        </h3>
                      </button>
                      <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-3">
                        {hubArticles[0].excerpt}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3 text-xs">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        {hubArticles[0].sourceName || hubArticles[0].authorName} · {hubArticles[0].readMinutes || 4} min read
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => void toggleBookmark(hubArticles[0])}
                          aria-label="Save story"
                          className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                        >
                          <Bookmark
                            className={`w-4 h-4 ${
                              isBookmarked(hubArticles[0].id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openArticle(hubArticles[0])}
                          style={{ backgroundColor: brandPrimary }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold text-white cursor-pointer"
                        >
                          <span>Read Full Story</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {hubArticles.length > 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {hubArticles.slice(1).map((item, idx) => (
                    <article
                      key={`hub-${item.id}-${idx}`}
                      className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col justify-between group hover:border-[#E1262D] transition-colors"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => openArticle(item)}
                          className="block w-full aspect-[16/10] overflow-hidden bg-neutral-100 dark:bg-neutral-800 cursor-pointer"
                        >
                          <img
                            src={item.imageUrl || '/src/assets/images/food_health_editorial_1795430987279.jpg'}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </button>
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500">
                            <span style={{ color: brandPrimary }} className="font-bold uppercase">
                              {item.category}
                            </span>
                            <span className="tabular-nums">{item.displayDate}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openArticle(item)}
                            className="text-left cursor-pointer block"
                          >
                            <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D] transition-colors">
                              {item.title}
                            </h3>
                          </button>
                          <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-2 leading-relaxed">
                            {item.excerpt}
                          </p>
                        </div>
                      </div>
                      <div className="px-4 py-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="truncate">
                          {item.sourceName || item.authorName} · {item.readMinutes || 3} min
                        </span>
                        <button
                          type="button"
                          onClick={() => void toggleBookmark(item)}
                          aria-label="Save bookmark"
                          className="hover:text-[#E1262D] cursor-pointer shrink-0"
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              isBookmarked(item.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {page.slug !== 'privacy-policy' && page.slug !== 'terms' && (
        <AdSlotUnit placement="in_feed" className="pt-2" />
      )}
    </div>
  );
}
