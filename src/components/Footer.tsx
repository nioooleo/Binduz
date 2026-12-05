import {
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Edit3,
  Headphones,
  Mail,
  MapPin,
  Rss,
  Shield,
  Video,
  Check,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { ActiveView, CategoryName, NavigationItem } from '../types/newspaper';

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
  return /^https?:\/\//i.test(trimmed);
}

function openExternalSafely(url: string) {
  if (!/^https?:\/\//i.test(url.trim())) return;
  const link = document.createElement('a');
  link.href = url.trim();
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function Footer() {
  const {
    setActiveView,
    goHome,
    setSelectedCategory,
    setSelectedTopic,
    setSelectedTag,
    setSearchQuery,
    openCustomPage,
    isStaffAuthenticated,
    permissions,
    visualEditMode,
    openCmsWorkspace,
    siteSettings,
    navigationItems,
    managedCategories,
    publishedPages,
    bureaus,
    setSelectedBureauId,
    setActiveBureauFilterId,
    subscribeNewsletter,
    bookmarks,
    setBookmarksDrawerOpen,
  } = useNewspaper();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [showAllDesks, setShowAllDesks] = useState(false);

  const primaryColor = siteSettings.primaryColor || '#E1262D';

  const footerLinks: NavigationItem[] = useMemo(() => {
    const explicitFooter = navigationItems
      .filter((n) => n.location === 'footer' && n.visible)
      .filter((n) => n.targetType !== 'view' || isStaffAuthenticated);
    const pageFooterExtras = publishedPages
      .filter((p) => p.showInFooter)
      .filter((p) => !explicitFooter.some((n) => n.targetType === 'page' && n.targetValue === p.slug))
      .map((p, idx) => ({
        id: `footer-page-${p.id}`,
        label: p.title,
        location: 'footer' as const,
        targetType: 'page' as const,
        targetValue: p.slug,
        orderIndex: 100 + idx,
        visible: true,
      }));
    return [...explicitFooter, ...pageFooterExtras].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [navigationItems, publishedPages, isStaffAuthenticated]);

  const visibleDesks = useMemo(
    () => managedCategories.filter((c) => c.visible !== false),
    [managedCategories]
  );
  const displayedDesks = showAllDesks ? visibleDesks : visibleDesks.slice(0, 10);

  const handleLinkClick = (item: NavigationItem) => {
    if (item.targetType === 'view' && isStaffAuthenticated) {
      setActiveView(item.targetValue as ActiveView);
    } else if (item.targetType === 'page') {
      openCustomPage(item.targetValue);
    } else if (item.targetType === 'category') {
      setSearchQuery('');
      setSelectedCategory(item.targetValue as CategoryName);
      setActiveView('frontpage');
    } else if (item.targetType === 'url' && /^https?:\/\//i.test(item.targetValue)) {
      openExternalSafely(item.targetValue);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToHomeSection = (sectionId: string) => {
    setSearchQuery('');
    setActiveBureauFilterId(null);
    setSelectedTopic('All');
    setSelectedTag('All');
    setSelectedCategory('All');
    setActiveView('frontpage');
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleQuickSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    const ok = await subscribeNewsletter(email.trim(), 'daily');
    setSubmitting(false);
    if (ok) {
      setSubscribed(true);
      setEmail('');
    }
  };

  return (
    <footer
      style={siteSettings.footerBgColor ? { backgroundColor: siteSettings.footerBgColor } : undefined}
      className="bg-[#0B0F17] text-neutral-300 border-t-2 border-neutral-800 mt-14"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-8 text-xs">
        {/* Column 1: Publication Identity & Feeds */}
        <div className="sm:col-span-2 lg:col-span-4 space-y-4">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                goHome();
              }
            }}
            aria-label={`${siteSettings.siteName || 'iconpostbd'} Home`}
            title={`Go to ${siteSettings.siteName || 'iconpostbd'} Homepage`}
            className="inline-flex items-center gap-3 group cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E1262D]"
          >
            {siteSettings.siteIconUrl && isSafeHttpOrLocalUrl(siteSettings.siteIconUrl) ? (
              <img
                src={siteSettings.siteIconUrl}
                alt={siteSettings.siteName || 'iconpostbd'}
                className="h-11 w-auto max-w-[110px] rounded-sm object-contain shrink-0 bg-black/80 p-0.5 group-hover:opacity-90 transition-opacity"
              />
            ) : (
              <span
                style={{ backgroundColor: primaryColor }}
                className="w-10 h-10 text-white font-display font-black text-lg flex items-center justify-center rounded-sm shrink-0 group-hover:opacity-90 transition-opacity"
              >
                {siteSettings.brandMarkText || 'i'}
              </span>
            )}
            <div className="min-w-0">
              <div className="font-display font-bold text-xl text-white group-hover:text-[#E1262D] transition-colors tracking-tight truncate">
                {siteSettings.siteName}
              </div>
              <div className="font-mono text-[10px] text-neutral-400 tracking-[0.14em] uppercase truncate">
                {siteSettings.tagline || 'Bangladesh & International Broadsheet'}
              </div>
            </div>
          </a>

          <p className="text-neutral-400 leading-relaxed max-w-sm">
            {siteSettings.footerBio ||
              'Independent digital newspaper delivering verified reporting across Bangladesh national affairs, politics, economy, Share Bazar, technology, sports, and world dispatches.'}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => scrollToHomeSection('section-video-news')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Video className="w-3.5 h-3.5 text-[#E1262D]" />
              <span>Video Desk</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToHomeSection('section-audio-news')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Headphones className="w-3.5 h-3.5 text-sky-400" />
              <span>Audio Briefings</span>
            </button>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono text-neutral-500">
            <a
              href="/rss.xml"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <Rss className="w-3 h-3 text-amber-400" />
              <span>RSS</span>
            </a>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
              Sitemap
            </a>
            <a href="/news-sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
              Google News
            </a>
            <a href="/llms.txt" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
              LLMs.txt
            </a>
            <a href="/ads.txt" target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
              ads.txt
            </a>
          </div>
        </div>

        {/* Column 2: Curated Editorial Desks */}
        <div className="lg:col-span-3 space-y-3.5">
          <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-white pb-2 border-b border-neutral-800">
            Editorial Desks
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {displayedDesks.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveBureauFilterId(null);
                  setSelectedTopic('All');
                  setSelectedTag('All');
                  setSelectedCategory(cat.name as CategoryName);
                  setActiveView('frontpage');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-left text-neutral-400 hover:text-white py-0.5 transition-colors cursor-pointer truncate"
              >
                {cat.name}
              </button>
            ))}
          </div>
          {visibleDesks.length > 10 && (
            <button
              type="button"
              onClick={() => setShowAllDesks((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-400 hover:text-white cursor-pointer pt-1"
            >
              {showAllDesks ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Show fewer desks</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>View all {visibleDesks.length} desks</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Column 3: Publication, Charter & Trust Pages */}
        <div className="lg:col-span-2 space-y-3.5">
          <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-white pb-2 border-b border-neutral-800">
            Publication
          </div>
          <ul className="space-y-2">
            {footerLinks.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleLinkClick(item)}
                  className="text-left text-neutral-400 hover:text-white py-0.5 font-medium transition-colors cursor-pointer block w-full truncate"
                >
                  {item.label}
                </button>
              </li>
            ))}
            {footerLinks.length === 0 && (
              <>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      openCustomPage('magazine');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-left text-neutral-400 hover:text-white py-0.5 cursor-pointer"
                  >
                    Magazine
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      openCustomPage('blog');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-left text-neutral-400 hover:text-white py-0.5 cursor-pointer"
                  >
                    Blog &amp; Essays
                  </button>
                </li>
              </>
            )}
          </ul>
        </div>

        {/* Column 4: Regional Bureaus & Morning Dispatch */}
        <div className="lg:col-span-3 space-y-4">
          <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-white pb-2 border-b border-neutral-800">
            Bureaus &amp; Dispatch
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
            {bureaus.slice(0, 6).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setSelectedBureauId(b.id);
                  setActiveBureauFilterId(b.id);
                  setSelectedCategory('All');
                  setSelectedTopic('All');
                  setSelectedTag('All');
                  setSearchQuery('');
                  setActiveView('frontpage');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex items-center justify-between gap-1.5 text-left text-neutral-400 hover:text-white py-0.5 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-[#E1262D] shrink-0" />
                  <span className="truncate">{b.city}</span>
                </span>
                <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                  {b.weatherTempC || ''}
                </span>
              </button>
            ))}
          </div>

          {siteSettings.showFooterNewsletter !== false && (
            <form onSubmit={handleQuickSubscribe} className="pt-1 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-300">
                <Mail className="w-3.5 h-3.5 text-[#E1262D]" />
                <span>Morning Briefing</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="reader@domain.com"
                  aria-label="Email address for daily briefing"
                  className="flex-1 min-w-0 px-3 py-2 rounded bg-white/5 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#E1262D]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  style={{ backgroundColor: primaryColor }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded text-white text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {subscribed ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <span>{submitting ? '...' : 'Join'}</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {visualEditMode && permissions.canCustomizeSite && (
        <div className="border-t border-amber-800/60 bg-amber-950/40 px-4 py-2 text-xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <span className="text-amber-200 font-medium">
              Visual Edit Mode · Footer Bio, Copyright, Navigation &amp; Newsletter
            </span>
            <button
              type="button"
              onClick={() => openCmsWorkspace('appearance', { area: 'footer' })}
              className="inline-flex items-center gap-1 font-bold text-[#E1262D] hover:underline cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Footer Settings</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Legal & Edition Bar */}
      <div className="border-t border-neutral-800/80 bg-[#080B12]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-neutral-500">
          <div className="text-center sm:text-left">
            {siteSettings.footerCopyright ||
              `© ${new Date().getFullYear()} ${siteSettings.siteName} · Bangladesh & International Edition`}
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => setBookmarksDrawerOpen(true)}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Saved Reading List ({bookmarks.length})
            </button>
            {isStaffAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setActiveView('newsroom');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shield className="w-3 h-3 text-[#E1262D]" />
                <span>Newsroom CMS</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Top</span>
              <ArrowUp className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
