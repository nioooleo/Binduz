import {
  ArrowRight,
  Award,
  Bookmark,
  Bot,
  Building2,
  Check,
  Edit3,
  ExternalLink,
  EyeOff,
  FileText,
  Flame,
  Globe,
  Mail,
  MapPin,
  Megaphone,
  Pause,
  Play,
  Rss,
  Sparkles,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { ActiveView, Article, CategoryName, HomepageSection } from '../types/newspaper';
import { AdSlotUnit } from './AdSlotUnit';
import { HeroEditorial } from './HeroEditorial';
import { GlobalNewspapersSection } from './GlobalNewspapersSection';
import { LiveNewsSection } from './LiveNewsSection';
import { AudioNewsSection, VideoNewsSection } from './MediaShowcaseSections';
import { MarketsCommoditiesSection } from './TopicShowcaseSections';

const FALLBACK_CARD_IMG = '/src/assets/images/hero_climate_desk_1795430987467.jpg';

function handleCardImgError(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (!img.src.endsWith(FALLBACK_CARD_IMG)) {
    img.src = FALLBACK_CARD_IMG;
  }
}

function openExternalSafely(url: string) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function NewsGridSections() {
  const {
    publishedArticles,
    liveNewsLoading,
    homepageSections,
    saveHomepageSections,
    openArticle,
    selectedCategory,
    setSelectedCategory,
    selectedTopic,
    setSelectedTopic,
    selectedTag,
    setSelectedTag,
    searchQuery,
    setSearchQuery,
    followedTopics,
    toggleFollowedTopic,
    isBookmarked,
    toggleBookmark,
    campaigns,
    trackCampaignClick,
    trackCampaignImpression,
    subscribeNewsletter,
    setActiveView,
    openCmsWorkspace,
    openCustomPage,
    isStaffAuthenticated,
    bureaus,
    activeBureauFilterId,
    setActiveBureauFilterId,
    managedCategories,
    managedTopics,
    visualEditMode,
    permissions,
    siteSettings,
    t,
  } = useNewspaper();

  const [latestTab, setLatestTab] = useState<'All' | CategoryName>('All');
  const [trendingTab, setTrendingTab] = useState<'All' | CategoryName>('All');
  const [marqueePaused, setMarqueePaused] = useState(false);
  const [bentoTab, setBentoTab] = useState<'All' | CategoryName>('All');
  const [promoIdx, setPromoIdx] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterFreq, setNewsletterFreq] = useState<'daily' | 'weekly' | 'breaking'>('daily');
  const [subscribedOk, setSubscribedOk] = useState(false);
  const trackedImpressionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const active = campaigns.filter((c) => c.status === 'active');
    const hasPromoSection = homepageSections.some(
      (s) => s.visible && (s.sectionType === 'brand_promotions' || s.sectionType === 'custom_banner')
    );
    if (!hasPromoSection || active.length === 0) return;
    active.forEach((camp) => {
      if (!trackedImpressionsRef.current.has(camp.id)) {
        trackedImpressionsRef.current.add(camp.id);
        trackCampaignImpression(camp);
      }
    });
  }, [campaigns, homepageSections, trackCampaignImpression]);

  const primaryColor = siteSettings.primaryColor || '#E1262D';

  const visibleCategories = useMemo(
    () => managedCategories.filter((c) => c.visible !== false),
    [managedCategories]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    visibleCategories.forEach((c) => {
      counts[c.name] = 0;
    });
    publishedArticles.forEach((a) => {
      counts[a.category] = (counts[a.category] || 0) + 1;
    });
    return counts;
  }, [publishedArticles, visibleCategories]);

  const activeBureau = useMemo(
    () => (activeBureauFilterId ? bureaus.find((b) => b.id === activeBureauFilterId) || null : null),
    [activeBureauFilterId, bureaus]
  );

  // Search / Selected Category / Selected Topic / Selected Tag / Active Bureau Mode
  const searchFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tagLower = selectedTag === 'All' ? '' : selectedTag.trim().toLowerCase();
    const topicLower = selectedTopic === 'All' ? '' : selectedTopic.trim().toLowerCase();
    const bureauTerms = activeBureau
      ? [
          activeBureau.city.toLowerCase(),
          activeBureau.country.toLowerCase(),
          ...activeBureau.deskFocus
            .toLowerCase()
            .split(/[\s,&/]+/)
            .filter((w) => w.length >= 4),
        ]
      : [];
    return publishedArticles.filter((art) => {
      const catOk = selectedCategory === 'All' || art.category === selectedCategory;
      const topicTokens = topicLower
        .split(/[\s&]+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 4);
      const topicOk =
        !topicLower ||
        (art.topic || '').toLowerCase() === topicLower ||
        topicTokens.some(
          (tok) =>
            art.title.toLowerCase().includes(tok) ||
            art.category.toLowerCase().includes(tok) ||
            (art.tags || []).some((tg) => tg.toLowerCase().includes(tok))
        );
      const tagOk =
        !tagLower ||
        (art.tags || []).some((tg) => tg.toLowerCase() === tagLower) ||
        art.category.toLowerCase() === tagLower ||
        (tagLower === 'top' && (art.isFeatured || art.isEditorsPick)) ||
        (tagLower === 'trend' && art.isTrending) ||
        (tagLower === 'live' && (art.isBreaking || art.id.startsWith('live-'))) ||
        tagLower === 'news';
      const bureauOk =
        !activeBureau ||
        bureauTerms.some(
          (term) =>
            (art.locationName || '').toLowerCase().includes(term) ||
            art.title.toLowerCase().includes(term) ||
            art.excerpt.toLowerCase().includes(term) ||
            (art.sourceName || '').toLowerCase().includes(term) ||
            art.category.toLowerCase().includes(term)
        );
      const qOk =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.excerpt.toLowerCase().includes(q) ||
        art.authorName.toLowerCase().includes(q) ||
        (art.sourceName || '').toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        (art.topic || '').toLowerCase().includes(q) ||
        (art.tags || []).some((tg) => tg.toLowerCase().includes(q));
      return catOk && topicOk && tagOk && bureauOk && qOk;
    });
  }, [publishedArticles, selectedCategory, selectedTopic, selectedTag, activeBureau, searchQuery]);

  const scrollToDomTarget = (slug: string) => {
    const normalized = slug.replace(/_/g, '-');
    const el =
      document.getElementById(`section-${normalized}`) ||
      document.getElementById(normalized);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePromoAction = (rawUrl?: string) => {
    if (!rawUrl || rawUrl.startsWith('scroll:') || rawUrl.startsWith('section:')) {
      const slug = rawUrl?.includes(':') ? rawUrl.split(':')[1] : 'newsletter';
      scrollToDomTarget(slug);
      return;
    }
    if (rawUrl.startsWith('view:')) {
      const targetView = rawUrl.slice(5) as ActiveView;
      if (targetView === 'frontpage' || targetView === 'page' || isStaffAuthenticated) {
        setActiveView(targetView);
      }
    } else if (rawUrl.startsWith('page:')) {
      openCustomPage(rawUrl.slice(5));
    } else if (rawUrl.startsWith('category:')) {
      setSearchQuery('');
      setSelectedCategory(rawUrl.slice(9) as CategoryName);
    } else if (/^https?:\/\//i.test(rawUrl)) {
      openExternalSafely(rawUrl);
    } else {
      scrollToDomTarget('newsletter');
    }
  };

  const handleHideSection = async (secId: string) => {
    const next = homepageSections.map((s) => (s.id === secId ? { ...s, visible: false } : s));
    await saveHomepageSections(next);
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await subscribeNewsletter(newsletterEmail, newsletterFreq);
    if (ok) {
      setSubscribedOk(true);
      setNewsletterEmail('');
    }
  };

  const renderSectionEditBar = (sec: HomepageSection) => {
    if (!visualEditMode || !permissions.canCustomizeSite) return null;
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-2 flex items-center justify-between gap-2 text-xs">
        <div className="w-full px-3 py-1.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2.5">
          <span className="font-semibold text-amber-900 dark:text-amber-200">
            Editable Section: <strong>{sec.title}</strong> ({sec.sectionType})
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleHideSection(sec.id)}
              className="inline-flex items-center gap-1 text-neutral-700 dark:text-neutral-200 hover:text-[#E1262D] font-semibold cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Hide</span>
            </button>
            <button
              type="button"
              onClick={() => openCmsWorkspace('sections', { sectionId: sec.id })}
              className="inline-flex items-center gap-1 font-bold text-[#E1262D] hover:underline cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Section in CMS</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const sectionPaddingClass = (sec: HomepageSection) =>
    sec.paddingY === 'compact'
      ? 'py-2'
      : sec.paddingY === 'spacious'
        ? 'py-8'
        : '';

  const sectionGridColsClass = (sec: HomepageSection, fallbackCols = 3) => {
    const cols = sec.columns || fallbackCols;
    if (cols === 2) return 'grid-cols-1 md:grid-cols-2';
    if (cols === 4) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
    return 'grid-cols-1 md:grid-cols-3';
  };

  // Search / Category / Topic / Tag / Bureau Filter View
  if (
    searchQuery.trim() ||
    selectedCategory !== 'All' ||
    selectedTopic !== 'All' ||
    selectedTag !== 'All' ||
    activeBureau !== null
  ) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800 mb-8">
          <div>
            <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              {activeBureau ? (
                <>
                  <MapPin className="w-5 h-5 text-[#E1262D] shrink-0" />
                  <span>{activeBureau.city} Bureau Dispatches</span>
                </>
              ) : selectedCategory !== 'All' ? (
                `${selectedCategory} Desk`
              ) : selectedTopic !== 'All' ? (
                `${selectedTopic} Topic`
              ) : selectedTag !== 'All' ? (
                `${selectedTag} Collection`
              ) : (
                'Search Dispatches'
              )}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              {searchFiltered.length} verified dispatches
              {activeBureau
                ? ` · ${activeBureau.country}${activeBureau.weatherTempC ? ` (${activeBureau.weatherTempC})` : ''} · ${activeBureau.deskFocus}`
                : ''}
              {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSelectedTopic('All');
              setSelectedTag('All');
              setActiveBureauFilterId(null);
              setSearchQuery('');
            }}
            className="text-xs font-semibold text-[#E1262D] hover:underline cursor-pointer min-h-[36px] px-2"
          >
            Reset Filter
          </button>
        </div>

        {searchFiltered.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              No dispatches matched your current criteria.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {searchFiltered.map((article, idx) => (
              <article
                key={`search-${article.id}-${idx}`}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden flex flex-col group"
              >
                <button
                  type="button"
                  onClick={() => openArticle(article)}
                  className="text-left cursor-pointer"
                >
                  <img
                    src={article.imageUrl || FALLBACK_CARD_IMG}
                    alt={article.title}
                    referrerPolicy="no-referrer"
                    onError={handleCardImgError}
                    className="w-full h-48 object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </button>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    <span style={{ color: primaryColor }} className="font-bold uppercase">
                      {article.category}
                    </span>{' '}
                    {article.pdfUrl ? '· PDF ' : ''}
                    · {article.displayDate}
                  </div>
                  <button
                    type="button"
                    onClick={() => openArticle(article)}
                    className="text-left mt-2 cursor-pointer"
                  >
                    <h3 className="font-display text-lg font-bold text-neutral-900 dark:text-white group-hover:text-[#E1262D] transition-colors leading-snug">
                      {article.title}
                    </h3>
                  </button>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-2 line-clamp-2 flex-1">
                    {article.excerpt}
                  </p>
                  <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs text-neutral-500">
                    <span>{article.sourceName || article.authorName}</span>
                    <button
                      type="button"
                      onClick={() => void toggleBookmark(article)}
                      aria-label="Bookmark article"
                      className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                    >
                      <Bookmark
                        className={`w-4 h-4 ${isBookmarked(article.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''}`}
                      />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  const filterForSection = (sec: HomepageSection, predicate?: (a: Article) => boolean) => {
    let pool = publishedArticles;
    if (sec.categoryFilter && sec.categoryFilter !== 'All') {
      const catPool = pool.filter((a) => a.category === sec.categoryFilter);
      if (catPool.length > 0) pool = catPool;
    }
    if (predicate) {
      const matching = pool.filter(predicate);
      if (matching.length > 0) pool = matching;
    }
    return pool.slice(0, sec.itemCount || 6);
  };

  const renderSection = (sec: HomepageSection) => {
    if (!sec.visible) return null;

    switch (sec.sectionType) {
      case 'hero_slider_trending':
        return <HeroEditorial key={sec.id} sectionConfig={sec} />;

      case 'markets_commodities_pulse':
        if (siteSettings.enableLiveMarkets === false) return null;
        return (
          <MarketsCommoditiesSection
            key={sec.id}
            section={sec}
            editBar={renderSectionEditBar(sec)}
          />
        );

      case 'breaking_news': {
        const items = filterForSection(sec, (a) => Boolean(a.isBreaking));
        if (items.length === 0) return null;
        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex items-center gap-3 mb-5">
                <Zap style={{ color: primaryColor }} className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                  {sec.title}
                </h2>
                <span className="h-[2px] flex-1 bg-gradient-to-r from-[#E1262D] via-[#E1262D]/30 to-transparent" />
              </div>
              <div className={`grid ${sectionGridColsClass(sec, 3)} gap-5`}>
                {items.map((art, idx) => (
                  <button
                    key={`brk-${art.id}-${idx}`}
                    type="button"
                    onClick={() => openArticle(art)}
                    className="text-left p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md hover:border-[#E1262D] transition-colors group cursor-pointer"
                  >
                    <div className="text-[11px] font-mono text-neutral-500">
                      <span style={{ color: primaryColor }} className="font-bold uppercase">
                        {art.category}
                      </span>{' '}
                      {sec.showDate !== false ? `· ${art.displayDate}` : ''}
                    </div>
                    <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white mt-1.5 group-hover:text-[#E1262D] leading-snug">
                      {art.title}
                    </h3>
                    {sec.showExcerpt !== false && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 line-clamp-2">
                        {art.excerpt}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </section>
          </div>
        );
      }

      case 'latest_news': {
        const filteredLatest = publishedArticles
          .filter((a) => latestTab === 'All' || a.category === latestTab)
          .slice(0, Math.max(6, sec.itemCount || 10));
        const marqueeItems =
          filteredLatest.length >= 2 ? [...filteredLatest, ...filteredLatest] : filteredLatest;
        const personalized = publishedArticles
          .filter((a) => followedTopics.length === 0 || followedTopics.includes(a.category))
          .slice(0, 3);
        return (
          <div key={sec.id}>
            {renderSectionEditBar(sec)}
            <section id="section-latest-news" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: primaryColor }}
                    className="inline-block w-1 h-5 shrink-0"
                  />
                  <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                    {sec.title}
                  </h2>
                  <span className="h-[2px] flex-1 bg-gradient-to-r from-[#E1262D] via-[#E1262D]/30 to-transparent" />
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto overflow-x-auto no-scrollbar">
                  <div className="flex items-center gap-3.5 text-xs font-semibold overflow-x-auto no-scrollbar pb-0.5">
                    {(['All', ...managedCategories.filter((c) => c.visible !== false).map((c) => c.name)] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setLatestTab(tab as 'All' | CategoryName)}
                        className={`whitespace-nowrap cursor-pointer transition-colors ${
                          latestTab === tab
                            ? 'text-[#E1262D] underline underline-offset-4'
                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMarqueePaused((p) => !p)}
                    aria-label={marqueePaused ? 'Resume horizontal scroll' : 'Pause horizontal scroll'}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[11px] font-semibold hover:border-[#E1262D] cursor-pointer shrink-0"
                  >
                    {marqueePaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    <span>{marqueePaused ? 'Scroll' : 'Pause'}</span>
                  </button>
                </div>
              </div>

              {filteredLatest.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md text-xs text-neutral-500">
                  {liveNewsLoading ? 'Synchronizing live news dispatches...' : 'No dispatches in this desk yet.'}
                </div>
              ) : (
                <div className="iconpostbd-marquee-container relative overflow-hidden rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/75 backdrop-blur-md py-4 px-2 shadow-sm">
                  <div className={`iconpostbd-marquee-track gap-4 ${marqueePaused ? 'is-paused' : ''}`}>
                    {marqueeItems.map((item, idx) => (
                      <article
                        key={`latest-mq-${item.id}-${idx}`}
                        className="w-[300px] sm:w-[340px] shrink-0 bg-white dark:bg-neutral-950/90 border border-neutral-200/90 dark:border-neutral-800 rounded-lg overflow-hidden flex items-center gap-3.5 p-3 hover:-translate-y-0.5 hover:border-[#E1262D] hover:shadow-lg transition-all duration-300 group"
                      >
                        <button
                          type="button"
                          onClick={() => openArticle(item)}
                          className="relative w-24 h-20 rounded-md overflow-hidden shrink-0 cursor-pointer"
                        >
                          <img
                            src={item.imageUrl || FALLBACK_CARD_IMG}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            onError={handleCardImgError}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>
                        <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
                          <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                            <span style={{ color: primaryColor }} className="font-bold uppercase">
                              {item.category}
                            </span>{' '}
                            · {item.displayDate}
                          </div>
                          <button
                            type="button"
                            onClick={() => openArticle(item)}
                            className="text-left mt-1 cursor-pointer"
                          >
                            <h3 className="font-display text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D] transition-colors">
                              {item.title}
                            </h3>
                          </button>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-neutral-500">
                            <span className="truncate max-w-[130px]">{item.sourceName || item.authorName}</span>
                            <button
                              type="button"
                              onClick={() => void toggleBookmark(item)}
                              aria-label="Save bookmark"
                              className="hover:text-[#E1262D] cursor-pointer"
                            >
                              <Bookmark
                                className={`w-3 h-3 ${
                                  isBookmarked(item.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* Topic Following Personalized Strip */}
              <div className="pt-3 border-t border-neutral-200/80 dark:border-neutral-800">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D47FF] dark:text-sky-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Follow Topics for Your Personal Desk</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleCategories.map((cat) => {
                      const catName = cat.name as CategoryName;
                      const followed = followedTopics.includes(catName);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleFollowedTopic(catName)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                            followed
                              ? 'border-[#0D47FF] bg-[#0D47FF]/10 text-[#0D47FF] dark:text-sky-300'
                              : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {followed && <Check className="w-3 h-3" />}
                          <span>{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {personalized.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {personalized.map((p, idx) => (
                      <button
                        key={`pers-${p.id}-${idx}`}
                        type="button"
                        onClick={() => openArticle(p)}
                        className="text-left p-3.5 rounded-lg bg-white/85 dark:bg-neutral-900/85 backdrop-blur-md border border-neutral-200 dark:border-neutral-800 hover:border-[#0D47FF] hover:shadow-md transition-all cursor-pointer"
                      >
                        <div className="text-[10px] font-mono text-[#0D47FF] dark:text-sky-400 font-bold uppercase">
                          {p.category} · {p.readMinutes || 3} min read
                        </div>
                        <div className="font-display text-sm font-bold mt-1 line-clamp-2">{p.title}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      }

      case 'live_news':
        return (
          <LiveNewsSection
            key={sec.id}
            section={sec}
            editBar={renderSectionEditBar(sec)}
          />
        );

      case 'global_newspapers':
        return (
          <GlobalNewspapersSection
            key={sec.id}
            section={sec}
            editBar={renderSectionEditBar(sec)}
          />
        );

      case 'trending_now': {
        const flagged = publishedArticles.filter((a) => a.isTrending);
        const basePool = flagged.length >= 4 ? flagged : publishedArticles;
        const trendingCards = basePool
          .filter((a) => trendingTab === 'All' || a.category === trendingTab)
          .slice(0, sec.itemCount || 6);
        const list =
          trendingTab === 'All'
            ? trendingCards.length > 0
              ? trendingCards
              : basePool.slice(0, sec.itemCount || 6)
            : trendingCards;
        if (publishedArticles.length === 0) return null;

        const trendingTabs: Array<{ label: string; value: 'All' | CategoryName }> = [
          { label: 'All', value: 'All' },
          ...visibleCategories.map((c) => ({
            label: c.name === 'Bangladesh National' ? 'National' : c.name,
            value: c.name as CategoryName,
          })),
        ];

        return (
          <div key={sec.id}>
            {renderSectionEditBar(sec)}
            <section id="section-trending-now" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <Flame style={{ color: primaryColor }} className="w-5 h-5 shrink-0" />
                  <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                    {sec.title}
                  </h2>
                  <span className="h-[2px] flex-1 bg-gradient-to-r from-[#E1262D] via-[#0D47FF]/30 to-transparent" />
                </div>

                <div className="flex items-center gap-3.5 text-xs font-semibold w-full sm:w-auto overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                  {trendingTabs.map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => setTrendingTab(tab.value)}
                      className={`whitespace-nowrap cursor-pointer transition-colors ${
                        trendingTab === tab.value
                          ? 'text-[#E1262D] underline underline-offset-4'
                          : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {list.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    No trending dispatches matched {trendingTab} yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTrendingTab('All')}
                    className="inline-flex items-center px-3.5 py-1.5 rounded bg-[#E1262D] text-white text-xs font-bold cursor-pointer hover:opacity-90"
                  >
                    Show All Trending
                  </button>
                </div>
              ) : (() => {
                const leadTrend = list[0];
                const rankedStack = list.slice(1, 5);
                const extraRow = list.slice(5);
                return (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                      {/* Lead #01 Feature Stage */}
                      {leadTrend && (
                        <article
                          className={`${
                            rankedStack.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                          } relative rounded-xl overflow-hidden bg-neutral-950 text-white min-h-[340px] sm:min-h-[420px] flex flex-col justify-between group border border-neutral-800 shadow-lg`}
                        >
                          {leadTrend.videoUrl ? (
                            <video
                              src={leadTrend.videoUrl}
                              poster={leadTrend.imageUrl || FALLBACK_CARD_IMG}
                              autoPlay
                              muted
                              loop
                              playsInline
                              className="absolute inset-0 w-full h-full object-cover opacity-80"
                            />
                          ) : (
                            <img
                              src={leadTrend.imageUrl || FALLBACK_CARD_IMG}
                              alt={leadTrend.title}
                              referrerPolicy="no-referrer"
                              onError={handleCardImgError}
                              className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-[1.02] transition-transform duration-300"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/25" />

                          <div className="relative z-10 p-5 flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold tracking-widest text-amber-300 uppercase tabular-nums">
                              01 · TOP TRENDING
                            </span>
                            <div className="flex items-center gap-2">
                              <span
                                style={{ backgroundColor: primaryColor }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-white text-[10px] font-bold uppercase tracking-wider"
                              >
                                {leadTrend.videoUrl ? (
                                  <>
                                    <Play className="w-2.5 h-2.5 fill-white" />
                                    <span>Video Reel</span>
                                  </>
                                ) : (
                                  <>
                                    <TrendingUp className="w-2.5 h-2.5" />
                                    <span>Lead Trend</span>
                                  </>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => void toggleBookmark(leadTrend)}
                                aria-label="Save top trending story"
                                className="w-9 h-9 rounded-md bg-black/60 hover:bg-black flex items-center justify-center text-white cursor-pointer"
                              >
                                <Bookmark
                                  className={`w-3.5 h-3.5 ${
                                    isBookmarked(leadTrend.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openArticle(leadTrend)}
                            className="relative z-10 p-5 sm:p-7 text-left space-y-2 cursor-pointer"
                          >
                            <div className="font-mono text-[11px] text-sky-300 font-bold uppercase">
                              {leadTrend.category} · {leadTrend.sourceName || leadTrend.authorName} ·{' '}
                              <span className="tabular-nums">{leadTrend.displayDate}</span>
                            </div>
                            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight group-hover:text-amber-200 transition-colors">
                              {leadTrend.title}
                            </h3>
                            <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2 max-w-2xl">
                              {leadTrend.excerpt}
                            </p>
                          </button>

                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: primaryColor }}
                            className="absolute bottom-0 left-0 right-0 h-[3px]"
                          />
                        </article>
                      )}

                      {/* Ranked #02 - #05 Horizontal Stack */}
                      {rankedStack.length > 0 && (
                        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
                          {rankedStack.map((item, sIdx) => (
                            <article
                              key={`trend-stack-${item.id}-${sIdx}`}
                              className="flex-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#E1262D] rounded-lg p-3 flex items-center gap-3.5 transition-colors group"
                            >
                              <span className="font-mono text-xl font-black text-neutral-300 dark:text-neutral-700 group-hover:text-[#E1262D] tabular-nums w-7 shrink-0 text-center transition-colors">
                                {String(sIdx + 2).padStart(2, '0')}
                              </span>

                              <button
                                type="button"
                                onClick={() => openArticle(item)}
                                className="relative w-24 h-20 rounded-md overflow-hidden shrink-0 bg-neutral-950 cursor-pointer"
                              >
                                {item.videoUrl ? (
                                  <video
                                    src={item.videoUrl}
                                    poster={item.imageUrl || FALLBACK_CARD_IMG}
                                    autoPlay
                                    muted
                                    loop
                                    playsInline
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <img
                                    src={item.imageUrl || FALLBACK_CARD_IMG}
                                    alt={item.title}
                                    referrerPolicy="no-referrer"
                                    onError={handleCardImgError}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  />
                                )}
                              </button>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500">
                                <span style={{ color: primaryColor }} className="font-bold uppercase truncate">
                                  {item.category} · {item.displayDate}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void toggleBookmark(item)}
                                  aria-label="Save trending story"
                                  className="hover:text-[#E1262D] cursor-pointer shrink-0"
                                >
                                  <Bookmark
                                    className={`w-3.5 h-3.5 ${
                                      isBookmarked(item.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => openArticle(item)}
                                className="text-left cursor-pointer block"
                              >
                                <h4 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D] transition-colors">
                                  {item.title}
                                </h4>
                              </button>
                              <div className="text-[10px] font-mono text-neutral-400 truncate">
                                {item.sourceName || item.authorName}
                              </div>
                            </div>
                          </article>
                        ))}
                        </div>
                      )}
                    </div>

                    {extraRow.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {extraRow.map((item, eIdx) => (
                          <button
                            key={`trend-extra-${item.id}-${eIdx}`}
                            type="button"
                            onClick={() => openArticle(item)}
                            className="text-left p-3.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#E1262D] flex items-center gap-3 group cursor-pointer"
                          >
                            <span className="font-mono text-sm font-black text-[#E1262D] tabular-nums shrink-0">
                              {String(eIdx + 6).padStart(2, '0')}
                            </span>
                            <img
                              src={item.imageUrl || FALLBACK_CARD_IMG}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={handleCardImgError}
                              className="w-16 h-12 rounded object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[10px] font-mono text-neutral-500 uppercase truncate">
                                {item.category} · {item.displayDate}
                              </div>
                              <div className="font-display text-xs font-bold text-neutral-900 dark:text-white line-clamp-2 group-hover:text-[#E1262D] mt-0.5">
                                {item.title}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>
          </div>
        );
      }

      case 'video_news':
        return (
          <VideoNewsSection
            key={sec.id}
            section={sec}
            editBar={renderSectionEditBar(sec)}
          />
        );

      case 'audio_news':
        if (siteSettings.enableAudioBriefings === false) return null;
        return (
          <AudioNewsSection
            key={sec.id}
            section={sec}
            editBar={renderSectionEditBar(sec)}
          />
        );

      case 'brand_promotions': {
        const activeCampaigns = campaigns.filter((c) => c.status === 'active');
        return (
          <div key={sec.id}>
            {renderSectionEditBar(sec)}
            <section className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Company Advertisement & Brand Promotion Spotlight */}
                <div
                  style={sec.accentColor ? { borderColor: sec.accentColor } : undefined}
                  className="lg:col-span-7 relative rounded-lg overflow-hidden bg-[#0E1522] text-white p-6 sm:p-8 flex flex-col justify-between min-h-[260px] border border-neutral-800"
                >
                  {sec.promoImageUrl && (
                    <img
                      src={sec.promoImageUrl}
                      alt={sec.title}
                      referrerPolicy="no-referrer"
                      onError={handleCardImgError}
                      className="absolute inset-0 w-full h-full object-cover opacity-25"
                    />
                  )}
                  <div className="relative z-10 max-w-xl">
                    <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-amber-300 font-bold">
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>{sec.subtitle || 'Company Advertisement · Brand Promotion'}</span>
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold mt-2 leading-tight">
                      {sec.promoHeadline || sec.title}
                    </h2>
                    {sec.promoBody && (
                      <p className="text-xs sm:text-sm text-neutral-300 mt-3 leading-relaxed">
                        {sec.promoBody}
                      </p>
                    )}
                  </div>

                  {activeCampaigns.length > 0 && (
                    <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
                      {activeCampaigns.slice(0, 2).map((camp) => (
                        <button
                          key={camp.id}
                          type="button"
                          onClick={() => {
                            void trackCampaignClick(camp);
                            handlePromoAction(camp.targetUrl);
                          }}
                          className="p-3 rounded-md bg-white/10 hover:bg-white/15 border border-white/15 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="inline-flex items-center gap-1 text-[10px] font-mono uppercase text-amber-300 font-bold">
                              <Building2 className="w-3 h-3 shrink-0" />
                              <span className="truncate">{camp.sponsor}</span>
                            </div>
                            <div className="text-xs font-bold text-white truncate mt-0.5">{camp.title}</div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="relative z-10 mt-5 flex flex-wrap items-center gap-3">
                    {sec.promoButtonText && (
                      <button
                        type="button"
                        onClick={() => handlePromoAction(sec.promoButtonUrl)}
                        style={{ backgroundColor: sec.accentColor || primaryColor }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] text-white text-xs font-bold rounded hover:opacity-90 cursor-pointer"
                      >
                        <span>{sec.promoButtonText}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                      Partner Spotlight · Editorial Edition
                    </span>
                  </div>
                </div>

                {/* Working Newsletter Subscription */}
                <div className="lg:col-span-5 flex flex-col">
                  <form
                    id="section-newsletter"
                    onSubmit={handleNewsletterSubmit}
                    className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 sm:p-7 flex-1 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E1262D]">
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>{t.newsletterTitle}</span>
                      </div>
                      <h3 className="font-display text-xl font-bold text-neutral-900 dark:text-white leading-snug">
                        Morning Editorial Briefing
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        Receive curated national dispatches, market highlights, and special investigations delivered directly to your inbox.
                      </p>
                    </div>
                    <div className="space-y-3 mt-6">
                      <input
                        type="email"
                        required
                        value={newsletterEmail}
                        onChange={(e) => setNewsletterEmail(e.target.value)}
                        placeholder="reader@domain.com"
                        className="w-full min-h-[40px] px-3 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-md text-neutral-900 dark:text-white focus:outline-none focus:border-[#E1262D]"
                      />
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <select
                          aria-label="Newsletter frequency"
                          value={newsletterFreq}
                          onChange={(e) =>
                            setNewsletterFreq(e.target.value as 'daily' | 'weekly' | 'breaking')
                          }
                          className="min-h-[40px] px-3 py-2 text-xs font-medium bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-md cursor-pointer shrink-0"
                        >
                          <option value="daily">Daily</option>
                          <option value="breaking">Breaking</option>
                          <option value="weekly">Weekly</option>
                        </select>
                        <button
                          type="submit"
                          style={{ backgroundColor: primaryColor }}
                          className="flex-1 min-w-0 min-h-[40px] py-2 px-4 text-white text-xs font-bold rounded-md hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          {subscribedOk ? 'Subscribed' : t.newsletterCta}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </div>
            </section>
          </div>
        );
      }

      case 'editors_picks': {
        const picks = filterForSection(sec, (a) => Boolean(a.isEditorsPick));
        if (picks.length === 0) return null;
        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex items-center gap-3 mb-5">
                <Award style={{ color: primaryColor }} className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                  {sec.title}
                </h2>
                <span className="h-[2px] flex-1 bg-gradient-to-r from-[#0D47FF] via-[#0D47FF]/30 to-transparent" />
              </div>
              <div className={`grid ${sectionGridColsClass(sec, 4)} gap-5`}>
                {picks.map((pick, idx) => (
                  <article
                    key={`pick-${pick.id}-${idx}`}
                    className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden flex flex-col group"
                  >
                    {sec.showImages !== false && (
                      <button
                        type="button"
                        onClick={() => openArticle(pick)}
                        className="cursor-pointer overflow-hidden"
                      >
                        <img
                          src={pick.imageUrl || FALLBACK_CARD_IMG}
                          alt={pick.title}
                          referrerPolicy="no-referrer"
                          onError={handleCardImgError}
                          className="w-full h-36 object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </button>
                    )}
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="text-[10px] font-mono uppercase text-[#0D47FF] dark:text-sky-400 font-bold">
                        {pick.category}
                      </div>
                      <button
                        type="button"
                        onClick={() => openArticle(pick)}
                        className="text-left mt-1 cursor-pointer"
                      >
                        <h3 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D]">
                          {pick.title}
                        </h3>
                      </button>
                      {sec.showExcerpt && (
                        <p className="text-xs text-neutral-500 mt-1.5 line-clamp-2">{pick.excerpt}</p>
                      )}
                      {sec.showAuthor !== false && (
                        <p className="text-[11px] text-neutral-500 mt-auto pt-2">
                          {pick.sourceName || pick.authorName}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        );
      }

      case 'most_read': {
        const sorted = [...publishedArticles]
          .sort((a, b) => (b.views + b.likesCount * 5) - (a.views + a.likesCount * 5))
          .slice(0, sec.itemCount || 5);
        if (sorted.length === 0) return null;
        return (
          <div key={sec.id}>
            {renderSectionEditBar(sec)}
            <section className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                  <div className="flex items-center gap-2">
                    <Flame className="w-5 h-5 text-[#E1262D]" />
                    <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                      {sec.title}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-neutral-400">{sec.subtitle}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {sorted.map((story, idx) => (
                    <button
                      key={`read-${story.id}-${idx}`}
                      type="button"
                      onClick={() => openArticle(story)}
                      className="text-left p-3 rounded hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer group flex flex-col justify-between border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700"
                    >
                      <div>
                        <div className="font-mono text-2xl font-black text-[#E1262D]/80 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-neutral-500 mt-1">
                          {story.category}
                        </div>
                        <h3 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug mt-1 group-hover:text-[#E1262D] line-clamp-3">
                          {story.title}
                        </h3>
                      </div>
                      <div className="mt-3 text-[10px] font-mono text-neutral-400 tabular-nums">
                        {story.views > 0 ? `${story.views} views` : story.readMinutes ? `${story.readMinutes} min read` : 'Live'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        );
      }

      case 'categories_bento': {
        const pool = publishedArticles.filter((a) => bentoTab === 'All' || a.category === bentoTab);
        const bentoStories = (bentoTab === 'All' ? publishedArticles : pool).slice(0, 5);
        return (
          <div key={sec.id}>
            {renderSectionEditBar(sec)}
            <section id="section-categories-bento" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: primaryColor }}
                    className="inline-block w-1 h-5 shrink-0"
                  />
                  <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                    {sec.title}
                  </h2>
                  <span className="h-[2px] flex-1 bg-gradient-to-r from-[#E1262D] via-[#E1262D]/30 to-transparent" />
                </div>
                {bentoTab !== 'All' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTag('All');
                      setSelectedTopic('All');
                      setSelectedCategory(bentoTab);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#E1262D] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Open {bentoTab} Desk</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Single-Line Editorial Sections Strip with Integrated Tabular Counts */}
              <div className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setBentoTab('All')}
                  style={
                    bentoTab === 'All'
                      ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    bentoTab === 'All'
                      ? 'shadow-2xs'
                      : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-[#E1262D]'
                  }`}
                >
                  <span>All</span>
                  <span className="font-mono text-[10px] opacity-75 tabular-nums">
                    {publishedArticles.length}
                  </span>
                </button>
                {visibleCategories.map((cat) => {
                  const active = bentoTab === cat.name;
                  const count = categoryCounts[cat.name] || 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setBentoTab(cat.name as CategoryName)}
                      style={
                        active
                          ? { backgroundColor: cat.accentColor || primaryColor, color: '#FFFFFF' }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'shadow-2xs'
                          : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-[#E1262D]'
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span className="font-mono text-[10px] opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>

              {bentoStories.length === 0 ? (
                <div className="p-6 text-center rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2.5">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    No published stories in {bentoTab} yet.
                  </p>
                  {bentoTab !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setBentoTab('All')}
                      className="inline-flex items-center px-3.5 py-1.5 rounded bg-[#E1262D] text-white text-xs font-bold cursor-pointer hover:opacity-90"
                    >
                      Show All Sections
                    </button>
                  )}
                </div>
              ) : bentoStories.length < 3 ? (
                <div className={`grid grid-cols-1 ${bentoStories.length === 2 ? 'md:grid-cols-2' : ''} gap-4 sm:gap-5`}>
                  {bentoStories.map((item, idx) => (
                    <div
                      key={`bento-sm-${item.id}-${idx}`}
                      className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col sm:flex-row group"
                    >
                      <button
                        type="button"
                        onClick={() => openArticle(item)}
                        className="sm:w-44 shrink-0 cursor-pointer overflow-hidden"
                      >
                        <img
                          src={item.imageUrl || FALLBACK_CARD_IMG}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={handleCardImgError}
                          className="w-full h-40 sm:h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </button>
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] font-mono text-neutral-500">
                            <span className="text-[#E1262D] font-bold">{item.category}</span> · {item.displayDate}
                          </div>
                          <button
                            type="button"
                            onClick={() => openArticle(item)}
                            className="text-left mt-1.5 cursor-pointer"
                          >
                            <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white leading-snug group-hover:text-[#E1262D]">
                              {item.title}
                            </h3>
                          </button>
                          <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1.5 line-clamp-2">
                            {item.excerpt}
                          </p>
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-2.5">{item.sourceName || item.authorName}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                  <div className="lg:col-span-3 flex flex-col gap-4">
                    {bentoStories.slice(0, 2).map((item, idx) => (
                      <div
                        key={`bento-l-${item.id}-${idx}`}
                        className="flex-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col group"
                      >
                        <button
                          type="button"
                          onClick={() => openArticle(item)}
                          className="cursor-pointer overflow-hidden"
                        >
                          <img
                            src={item.imageUrl || FALLBACK_CARD_IMG}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            onError={handleCardImgError}
                            className="w-full h-32 object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>
                        <div className="p-3.5">
                          <div className="text-[10px] font-mono text-neutral-500">
                            <span className="text-[#E1262D] font-bold">{item.category}</span> ·{' '}
                            {item.displayDate}
                          </div>
                          <button
                            type="button"
                            onClick={() => openArticle(item)}
                            className="text-left mt-1 cursor-pointer"
                          >
                            <h3 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D]">
                              {item.title}
                            </h3>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {bentoStories[2] && (
                    <div
                      className={`${
                        bentoStories.length > 3 ? 'lg:col-span-6' : 'lg:col-span-9'
                      } relative min-h-[280px] sm:min-h-[340px] rounded-lg overflow-hidden flex flex-col justify-end p-5 sm:p-6 bg-neutral-900 group`}
                    >
                      <img
                        src={bentoStories[2].imageUrl || FALLBACK_CARD_IMG}
                        alt={bentoStories[2].title}
                        referrerPolicy="no-referrer"
                        onError={handleCardImgError}
                        className="absolute inset-0 w-full h-full object-cover opacity-85 group-hover:scale-[1.03] transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                      <div className="relative z-10">
                        <div className="flex items-center gap-2 text-xs text-neutral-300 mb-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider font-bold text-[#ff6b70]">
                            {bentoStories[2].category}
                          </span>
                          <span className="text-neutral-500">·</span>
                          <span className="font-mono tabular-nums">{bentoStories[2].displayDate}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openArticle(bentoStories[2])}
                          className="text-left cursor-pointer"
                        >
                          <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug group-hover:text-neutral-200">
                            {bentoStories[2].title}
                          </h3>
                        </button>
                        <p className="text-xs text-neutral-200/90 mt-1.5 line-clamp-2 max-w-lg">
                          {bentoStories[2].excerpt}
                        </p>
                      </div>
                    </div>
                  )}

                  {bentoStories.length > 3 && (
                    <div className="lg:col-span-3 flex flex-col gap-4">
                      {bentoStories.slice(3, 5).map((item, idx) => (
                        <div
                          key={`bento-r-${item.id}-${idx}`}
                          className="flex-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col group"
                        >
                          <button
                            type="button"
                            onClick={() => openArticle(item)}
                            className="cursor-pointer overflow-hidden"
                          >
                            <img
                              src={item.imageUrl || FALLBACK_CARD_IMG}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={handleCardImgError}
                              className="w-full h-32 object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>
                          <div className="p-3.5">
                            <div className="text-[10px] font-mono text-neutral-500">
                              <span className="text-[#E1262D] font-bold">{item.category}</span> ·{' '}
                              {item.displayDate}
                            </div>
                            <button
                              type="button"
                              onClick={() => openArticle(item)}
                              className="text-left mt-1 cursor-pointer"
                            >
                              <h3 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D]">
                                {item.title}
                              </h3>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        );
      }

      case 'special_reports': {
        const reports = filterForSection(sec, (a) => Boolean(a.isSpecialReport));
        if (reports.length === 0) return null;
        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-6">
              <div className="flex items-center gap-3 mb-6">
                <FileText className="w-5 h-5 text-[#0D47FF] shrink-0" />
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                  {sec.title}
                </h2>
                <span className="h-[2px] flex-1 bg-gradient-to-r from-[#0D47FF] via-[#0D47FF]/30 to-transparent" />
              </div>

              <div className={`grid ${sectionGridColsClass(sec, 3)} gap-6`}>
                {reports.map((rep, idx) => (
                  <div
                    key={`rep-${rep.id}-${idx}`}
                    className="relative min-h-[270px] rounded-md overflow-hidden flex flex-col justify-end p-6 bg-neutral-950 text-white group"
                  >
                    {sec.showImages !== false && (
                      <img
                        src={rep.imageUrl || FALLBACK_CARD_IMG}
                        alt={rep.title}
                        referrerPolicy="no-referrer"
                        onError={handleCardImgError}
                        className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-transparent" />
                    <div className="relative z-10">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-amber-300 mb-2">
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>Special Report · {rep.category}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openArticle(rep)}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="font-display text-lg font-bold leading-snug group-hover:text-neutral-200">
                          {rep.title}
                        </h3>
                      </button>
                      {sec.showExcerpt !== false && (
                        <p className="text-xs text-neutral-300 mt-2 line-clamp-2">{rep.excerpt}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        );
      }

      case 'custom_banner': {
        const activeCampaigns = campaigns.filter((c) => c.status === 'active');
        const activeCamp =
          activeCampaigns.length > 0 ? activeCampaigns[promoIdx % activeCampaigns.length] : null;
        const rawSubtitle =
          sec.subtitle && !/promo banner/i.test(sec.subtitle)
            ? sec.subtitle
            : 'Featured Partner · Editorial Edition & Brand Spotlight';
        const rawBody =
          sec.promoBody && !/promo banner/i.test(sec.promoBody)
            ? sec.promoBody
            : 'Connect with decision-makers across South Asia and international desks through curated broadsheet sponsorships and verified reader placements.';
        const bannerTitle = activeCamp?.title || sec.promoHeadline || sec.title;
        const bannerKicker = activeCamp
          ? `Partner Placement · ${activeCamp.sponsor}`
          : rawSubtitle;
        const bannerImage =
          activeCamp?.imageUrl ||
          sec.promoImageUrl ||
          '/src/assets/images/world_summit_urban_1795430987551.jpg';
        const bannerCtaUrl = activeCamp?.targetUrl || sec.promoButtonUrl || 'scroll:newsletter';
        const bannerCtaText = activeCamp
          ? 'Visit Partner'
          : sec.promoButtonText || 'Explore Partner Placement';
        const showArtwork = sec.showImages !== false;

        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section id="section-promo-banner" aria-label={sec.title} className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="relative rounded-xl overflow-hidden bg-[#090E19] text-white border border-neutral-800 shadow-lg grid grid-cols-1 lg:grid-cols-12">
                <div
                  style={{ backgroundColor: sec.accentColor || primaryColor }}
                  className="lg:col-span-12 h-[3px]"
                />

                {/* Left Content Zone */}
                <div
                  className={`${
                    showArtwork ? 'lg:col-span-7' : 'lg:col-span-12'
                  } p-6 sm:p-8 flex flex-col justify-between gap-5 relative z-10`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-amber-400 font-bold">
                        <Megaphone className="w-3.5 h-3.5 shrink-0" />
                        <span>{bannerKicker}</span>
                      </span>
                      {activeCampaigns.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          {activeCampaigns.map((c, idx) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setPromoIdx(idx)}
                              aria-label={`Show partner spotlight ${idx + 1}`}
                              className={`h-1.5 rounded-sm transition-all cursor-pointer ${
                                promoIdx % activeCampaigns.length === idx
                                  ? 'w-5 bg-amber-400'
                                  : 'w-2 bg-white/25 hover:bg-white/50'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                      {bannerTitle}
                    </h2>

                    {sec.showExcerpt !== false && (
                      <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-2xl">
                        {rawBody}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeCamp) void trackCampaignClick(activeCamp);
                        handlePromoAction(bannerCtaUrl);
                      }}
                      style={{ backgroundColor: sec.accentColor || primaryColor }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] text-white text-xs font-bold rounded hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                    >
                      <span>{bannerCtaText}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    {activeCamp ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-neutral-300">
                        <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          {activeCamp.sponsor} · {activeCamp.placement.replace(/_/g, ' ')}
                        </span>
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-neutral-400 uppercase tracking-wider">
                        Special Edition · Partner Spotlight
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Editorial Artwork Panel */}
                {showArtwork && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeCamp) void trackCampaignClick(activeCamp);
                      handlePromoAction(bannerCtaUrl);
                    }}
                    aria-label={bannerTitle}
                    className="lg:col-span-5 relative min-h-[190px] sm:min-h-[220px] bg-black overflow-hidden group cursor-pointer text-left"
                  >
                    <img
                      src={bannerImage}
                      alt={bannerTitle}
                      referrerPolicy="no-referrer"
                      onError={handleCardImgError}
                      className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#090E19] via-[#090E19]/40 to-transparent lg:block hidden" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#090E19] via-transparent to-transparent lg:hidden" />
                  </button>
                )}
              </div>
            </section>
          </div>
        );
      }

      case 'sports_arena': {
        const sportsItems = filterForSection(
          sec,
          (a) =>
            a.category === 'Sports' ||
            /cricket|tigers|football|icc|fifa|bpl|match|tournament|olympic/i.test(
              `${a.title} ${a.topic || ''} ${(a.tags || []).join(' ')}`
            )
        );
        if (sportsItems.length === 0) return null;
        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section id="section-sports-arena" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <Trophy style={{ color: primaryColor }} className="w-5 h-5 shrink-0" />
                  <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                    {sec.title || 'Sports & Cricket Arena'}
                  </h2>
                  <span className="h-[2px] flex-1 bg-gradient-to-r from-[#0D47FF] via-[#0D47FF]/30 to-transparent" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTopic('All');
                    setSelectedTag('All');
                    setSelectedCategory('Sports');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#E1262D] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>All Sports Dispatches</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className={`grid ${sectionGridColsClass(sec, 3)} gap-5`}>
                {sportsItems.map((item, idx) => (
                  <article
                    key={`sp-${item.id}-${idx}`}
                    className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden flex flex-col group"
                  >
                    {sec.showImages !== false && (
                      <button
                        type="button"
                        onClick={() => openArticle(item)}
                        className="cursor-pointer overflow-hidden"
                      >
                        <img
                          src={item.imageUrl || FALLBACK_CARD_IMG}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={handleCardImgError}
                          className="w-full h-40 object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </button>
                    )}
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="text-[10px] font-mono uppercase text-[#0D47FF] dark:text-sky-400 font-bold">
                        {item.category}
                        {sec.showDate !== false ? ` · ${item.displayDate}` : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => openArticle(item)}
                        className="text-left mt-1.5 cursor-pointer"
                      >
                        <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D]">
                          {item.title}
                        </h3>
                      </button>
                      {sec.showExcerpt !== false && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 line-clamp-2 flex-1">
                          {item.excerpt}
                        </p>
                      )}
                      <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-[11px] text-neutral-500">
                        <span>{item.sourceName || item.authorName}</span>
                        <button
                          type="button"
                          onClick={() => void toggleBookmark(item)}
                          aria-label="Bookmark sports story"
                          className="hover:text-[#E1262D] cursor-pointer"
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              isBookmarked(item.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        );
      }

      case 'famous_topics_hub': {
        const visibleTopics = managedTopics.filter((tp) => tp.visible !== false);
        if (visibleTopics.length === 0) return null;
        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section id="section-famous-topics" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
              <div className="flex items-center gap-3">
                <Flame style={{ color: primaryColor }} className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                  {sec.title || 'Featured Coverage Dossiers'}
                </h2>
                <span className="h-[2px] flex-1 bg-gradient-to-r from-[#E1262D] via-[#E1262D]/30 to-transparent" />
              </div>
              <div className={`grid ${sectionGridColsClass(sec, 4)} gap-4`}>
                {visibleTopics.slice(0, sec.itemCount || 8).map((tp) => {
                  const matchCount = publishedArticles.filter(
                    (a) =>
                      (a.topic || '').toLowerCase() === tp.name.toLowerCase() ||
                      a.title.toLowerCase().includes(tp.name.toLowerCase()) ||
                      (a.tags || []).some((tg) => tg.toLowerCase() === tp.name.toLowerCase())
                  ).length;
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory('All');
                        setSelectedTag('All');
                        setSelectedTopic(tp.name);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-left p-4 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#E1262D] transition-colors cursor-pointer group flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                          <span style={{ color: primaryColor }} className="font-bold">
                            {tp.isTrending ? 'Trending Dossier' : 'Special Desk'}
                          </span>
                          <span className="text-neutral-400 tabular-nums">{matchCount} stories</span>
                        </div>
                        <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white mt-1.5 group-hover:text-[#E1262D]">
                          {tp.name}
                        </h3>
                        {tp.description && (
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 line-clamp-2">
                            {tp.description}
                          </p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D47FF] dark:text-sky-400">
                        <span>Explore Desk</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        );
      }

      case 'crawler_endpoints': {
        const endpoints = [
          { href: '/rss.xml', title: 'RSS 2.0 News Wire', desc: 'Standard syndication feed for readers and aggregators', icon: Rss },
          { href: '/news-sitemap.xml', title: 'Google News Sitemap', desc: '48-hour breaking index with NewsArticle metadata', icon: Globe },
          { href: '/sitemap.xml', title: 'Complete XML Sitemap', desc: 'All published dispatches and broadsheet pages', icon: FileText },
          { href: '/llms.txt', title: 'LLM Citation Index', desc: 'Structured newsroom guide for AI answer engines', icon: Bot },
          { href: '/llms-full.txt', title: 'Full Markdown Corpus', desc: 'Complete machine-readable story summaries and links', icon: Sparkles },
          { href: '/ads.txt', title: 'Authorized Sellers', desc: 'IAB verified AdSense & partner publisher records', icon: Building2 },
        ];
        return (
          <div key={sec.id} className={sectionPaddingClass(sec)}>
            {renderSectionEditBar(sec)}
            <section id="section-crawler-endpoints" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
              <div className="flex items-center gap-3">
                <Bot style={{ color: primaryColor }} className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white whitespace-nowrap">
                  {sec.title || 'Open Syndication & Search Endpoints'}
                </h2>
                <span className="h-[2px] flex-1 bg-gradient-to-r from-[#0D47FF] via-[#0D47FF]/30 to-transparent" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {endpoints.map((ep) => {
                  const Icon = ep.icon;
                  return (
                    <a
                      key={ep.href}
                      href={ep.href}
                      target="_blank"
                      rel="noreferrer"
                      className="p-4 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#E1262D] transition-colors flex items-start justify-between gap-3 group"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#0D47FF] dark:text-sky-400">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{ep.href}</span>
                        </div>
                        <div className="font-display text-sm font-bold text-neutral-900 dark:text-white group-hover:text-[#E1262D]">
                          {ep.title}
                        </div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">{ep.desc}</p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-1" />
                    </a>
                  );
                })}
              </div>
            </section>
          </div>
        );
      }

      default:
        return null;
    }
  };

  const orderedSections = useMemo(
    () => [...homepageSections].sort((a, b) => a.orderIndex - b.orderIndex),
    [homepageSections]
  );

  const firstVisibleIdx = orderedSections.findIndex((s) => s.visible);
  const leaderboardAnchorId =
    orderedSections[Math.min(firstVisibleIdx + 1, Math.max(0, orderedSections.length - 1))]?.id ||
    orderedSections[0]?.id;
  const visibleOrdered = orderedSections.filter((s) => s.visible);
  const inFeedAnchorId =
    visibleOrdered[Math.min(4, Math.max(0, visibleOrdered.length - 1))]?.id || null;

  return (
    <div className="space-y-12 pb-8">
      {orderedSections.map((sec) => {
        const rendered = renderSection(sec);
        if (!rendered) return null;
        return (
          <React.Fragment key={sec.id}>
            {rendered}
            {sec.id === leaderboardAnchorId && (
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <AdSlotUnit placement="leaderboard" />
              </div>
            )}
            {sec.id === inFeedAnchorId && sec.id !== leaderboardAnchorId && (
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <AdSlotUnit placement="in_feed" />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
