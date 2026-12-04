import { ArrowUpRight, Edit3, Headphones, LogOut, ShieldCheck } from 'lucide-react';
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

export function Header() {
  const {
    activeView,
    setActiveView,
    goHome,
    activePageSlug,
    openCustomPage,
    selectedCategory,
    setSelectedCategory,
    setSelectedTag,
    setSearchQuery,
    user,
    adminToken,
    staffProfile,
    effectiveRole,
    isStaffAuthenticated,
    permissions,
    visualEditMode,
    setVisualEditMode,
    openCmsWorkspace,
    signOut,
    siteSettings,
    navigationItems,
    publishedPages,
  } = useNewspaper();

  const headerNavItems: NavigationItem[] = [
    ...navigationItems
      .filter((n) => n.location === 'header' && n.visible)
      .filter((n) => n.targetType !== 'view' || isStaffAuthenticated),
    ...publishedPages
      .filter((p) => p.showInHeader)
      .filter((p) => !navigationItems.some((n) => n.targetType === 'page' && n.targetValue === p.slug))
      .map((p, idx) => ({
        id: `page-nav-${p.id}`,
        label: p.title,
        location: 'header' as const,
        targetType: 'page' as const,
        targetValue: p.slug,
        orderIndex: 100 + idx,
        visible: true,
      })),
  ];

  const scrollToDomSection = (slug: string) => {
    setActiveView('frontpage');
    setSelectedCategory('All');
    setSelectedTag('All');
    setSearchQuery('');
    const normalized = slug.replace(/_/g, '-');
    setTimeout(() => {
      const el =
        document.getElementById(`section-${normalized}`) ||
        document.getElementById(normalized);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleNavClick = (item: NavigationItem) => {
    if (item.targetType === 'view' && isStaffAuthenticated) {
      setActiveView(item.targetValue as ActiveView);
    } else if (item.targetType === 'page') {
      openCustomPage(item.targetValue);
    } else if (item.targetType === 'category') {
      setSearchQuery('');
      setSelectedTag('All');
      setSelectedCategory(item.targetValue as CategoryName);
      setActiveView('frontpage');
      if (item.targetValue === 'All') {
        setTimeout(() => {
          const el =
            document.getElementById('section-live-news') ||
            document.getElementById('section-latest-news');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          else window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (item.targetType === 'url' && /^https?:\/\//i.test(item.targetValue)) {
      openExternalSafely(item.targetValue);
    }
  };

  const isNavItemActive = (item: NavigationItem) => {
    if (item.targetType === 'view') return activeView === item.targetValue;
    if (item.targetType === 'page') return activeView === 'page' && activePageSlug === item.targetValue;
    if (item.targetType === 'category') {
      return activeView === 'frontpage' && selectedCategory === item.targetValue;
    }
    return false;
  };

  const handleHeaderCta = () => {
    const rawTarget = siteSettings.headerCtaUrl || 'section:audio_news';
    if (rawTarget.startsWith('section:')) {
      scrollToDomSection(rawTarget.slice(8));
    } else if (rawTarget.startsWith('scroll:')) {
      scrollToDomSection(rawTarget.slice(7));
    } else if (rawTarget.startsWith('page:')) {
      openCustomPage(rawTarget.slice(5));
    } else if (rawTarget.startsWith('category:')) {
      setSearchQuery('');
      setSelectedTag('All');
      setSelectedCategory(rawTarget.slice(9) as CategoryName);
      setActiveView('frontpage');
    } else if (/^https?:\/\//i.test(rawTarget)) {
      openExternalSafely(rawTarget);
    } else if (rawTarget.startsWith('view:')) {
      const targetView = rawTarget.slice(5) as ActiveView;
      if (targetView === 'frontpage' || targetView === 'page' || isStaffAuthenticated) {
        setActiveView(targetView);
      } else {
        scrollToDomSection('audio-news');
      }
    } else {
      scrollToDomSection('audio-news');
    }
  };

  const brandColor = siteSettings.primaryColor || '#E1262D';
  const headerVariant = siteSettings.headerVariant || 'classic';
  const ctaTarget = siteSettings.headerCtaUrl || 'section:audio_news';
  const isAudioCta = ctaTarget === 'section:audio_news' || /listen/i.test(siteSettings.headerCtaLabel || '');

  return (
    <header
      style={siteSettings.headerBgColor ? { backgroundColor: siteSettings.headerBgColor } : undefined}
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-xl border-b border-neutral-200/80 dark:border-neutral-800/80 shadow-xs"
    >
      {visualEditMode && permissions.canCustomizeSite && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 px-4 py-1 text-[11px] flex items-center justify-between max-w-full">
          <span className="font-medium text-amber-900 dark:text-amber-200">
            Visual Edit Mode Active · Header &amp; Navigation ({headerVariant})
          </span>
          <button
            type="button"
            onClick={() => openCmsWorkspace('appearance', { area: 'header' })}
            className="font-bold text-[#E1262D] hover:underline cursor-pointer"
          >
            Edit Header &amp; Menus
          </button>
        </div>
      )}
      <div
        className={`max-w-7xl mx-auto px-3 sm:px-6 ${
          headerVariant === 'compact' ? 'h-14' : 'h-14 sm:h-16'
        } flex items-center justify-between gap-3 sm:gap-5`}
      >
        {/* Zone 1: Single-line Brand Wordmark (Home Redirect) */}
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
          className="flex items-center gap-2 shrink-0 cursor-pointer text-left group rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E1262D]"
        >
          {siteSettings.siteIconUrl && isSafeHttpOrLocalUrl(siteSettings.siteIconUrl) ? (
            <img
              src={siteSettings.siteIconUrl}
              alt={siteSettings.siteName || 'Site Icon'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-sm object-cover shrink-0 bg-neutral-100 dark:bg-neutral-800 group-hover:opacity-90 transition-opacity"
            />
          ) : (
            <span
              style={{ backgroundColor: brandColor }}
              className="w-7 h-7 sm:w-8 sm:h-8 text-white font-display font-black text-base sm:text-lg flex items-center justify-center rounded-sm shrink-0 group-hover:opacity-90 transition-opacity"
            >
              {siteSettings.brandMarkText || 'i'}
            </span>
          )}
          <span className="font-display font-extrabold text-base sm:text-xl tracking-tight text-neutral-900 dark:text-white group-hover:text-[#E1262D] transition-colors whitespace-nowrap shrink-0">
            {siteSettings.siteName || 'iconpostbd'}
          </span>
        </a>

        {/* Zone 2: Single-Line Horizontal Editorial Navigation Across All Devices */}
        <nav
          aria-label="Primary Editorial Navigation"
          className="flex items-center gap-3.5 sm:gap-5 lg:gap-6 flex-1 min-w-0 overflow-x-auto no-scrollbar"
        >
          {headerNavItems.map((item) => {
            const active = isNavItemActive(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item)}
                style={active ? { color: brandColor } : undefined}
                className={`relative py-4 sm:py-5 text-xs sm:text-[13px] tracking-[0.01em] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#E1262D]'
                    : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    style={{ backgroundColor: brandColor }}
                    className="absolute inset-x-0 bottom-0 h-0.5"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single-Line Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isStaffAuthenticated || user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              {permissions.canCustomizeSite && (
                <button
                  type="button"
                  onClick={() => setVisualEditMode(!visualEditMode)}
                  className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    visualEditMode
                      ? 'bg-[#E1262D] border-[#E1262D] text-white'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-[#E1262D]'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{visualEditMode ? 'Editing' : 'Edit Site'}</span>
                </button>
              )}

              {permissions.canAccessNewsroom && (
                <button
                  type="button"
                  onClick={() => setActiveView('newsroom')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:border-[#E1262D] hover:text-[#E1262D] cursor-pointer whitespace-nowrap shrink-0"
                  title={`Active role: ${effectiveRole}`}
                >
                  <ShieldCheck className="w-4 h-4 text-[#E1262D]" />
                  <span className="hidden sm:inline">
                    {adminToken
                      ? 'Admin Desk'
                      : staffProfile?.name?.split(' ')[0] ||
                        user?.displayName?.split(' ')[0] ||
                        'Account'}
                  </span>
                  <span className="hidden xl:inline text-neutral-400">·</span>
                  <span className="hidden xl:inline text-neutral-500 dark:text-neutral-400">
                    {effectiveRole}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 rounded hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleHeaderCta}
              style={{ backgroundColor: siteSettings.secondaryColor || '#0D47FF' }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white rounded transition-all hover:opacity-95 hover:shadow-md cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              {isAudioCta ? (
                <Headphones className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{siteSettings.headerCtaLabel || 'Listen Live'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
