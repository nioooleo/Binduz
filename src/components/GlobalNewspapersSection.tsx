import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Compass,
  ExternalLink,
  Eye,
  Globe2,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Tv,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  findGlobalCountryByCode,
  GLOBAL_COUNTRIES,
  GlobalContinentRegion,
  GlobalCountryEntry,
  PRIORITY_SPOTLIGHT_CODES,
} from '../data/globalCountries';
import { useNewspaper } from '../contexts/NewspaperContext';
import { Article, HomepageSection } from '../types/newspaper';

type GlobalRegionTab = 'All' | 'Underreported Spotlight' | GlobalContinentRegion;
type SourceTypeFilter = 'all' | 'newspaper' | 'tv' | 'digital' | 'x_twitter' | 'independent';
type EditorialLens = 'all' | 'breaking' | 'trending' | 'diverse' | 'overlooked';

interface GlobalNewsApiResponse {
  items: Article[];
  country: GlobalCountryEntry | null;
  totalCountriesCovered: number;
  queriedSourcesCount: number;
  verificationPolicy: string;
  fetchedAt: string;
}

const REGION_TABS: GlobalRegionTab[] = [
  'All',
  'Underreported Spotlight',
  'Africa',
  'Middle East',
  'Europe',
  'Asia & Pacific',
  'Americas',
];

const SOURCE_TYPE_TABS: Array<{
  id: SourceTypeFilter;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Sources', Icon: Globe2 },
  { id: 'newspaper', label: 'Newspapers', Icon: Newspaper },
  { id: 'tv', label: 'TV Channels', Icon: Tv },
  { id: 'digital', label: 'Digital Media', Icon: Compass },
  { id: 'x_twitter', label: 'X (Twitter)', Icon: Radio },
  { id: 'independent', label: 'Independent', Icon: Eye },
];

const LENS_TABS: Array<{ id: EditorialLens; label: string }> = [
  { id: 'all', label: 'All Verified' },
  { id: 'breaking', label: 'Breaking & Live' },
  { id: 'trending', label: 'Trending' },
  { id: 'diverse', label: 'Diverse Perspectives' },
  { id: 'overlooked', label: 'Hidden & Overlooked' },
];

const FALLBACK_GLOBAL_IMG = '/src/assets/images/world_summit_urban_1795430987551.jpg';

function formatRelativeAge(iso?: string): string {
  if (!iso) return 'Live';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Live';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function sourceTypeLabel(st?: Article['sourceType']): string {
  switch (st) {
    case 'tv':
      return 'TV Broadcast';
    case 'newspaper':
      return 'Newspaper';
    case 'x_twitter':
      return 'X (Twitter)';
    case 'independent':
      return 'Independent Desk';
    default:
      return 'Digital Media';
  }
}

function verificationLabel(tier?: Article['verificationTier']): string {
  switch (tier) {
    case 'verified_wire':
      return 'Verified Newsroom';
    case 'independent_verified':
      return 'Independent / OSINT Verified';
    case 'social_press':
      return 'Social Press Link · Verify Context';
    default:
      return 'Attributed Source';
  }
}

export function GlobalNewspapersSection({
  section,
  editBar,
}: {
  section: HomepageSection;
  editBar: React.ReactNode;
}) {
  const { openArticle, isBookmarked, toggleBookmark, siteSettings } = useNewspaper();
  const primaryColor = siteSettings.primaryColor || '#E1262D';
  const secondaryColor = siteSettings.secondaryColor || '#0D47FF';

  const [selectedRegion, setSelectedRegion] = useState<GlobalRegionTab>('All');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('ALL');
  const [countrySearch, setCountrySearch] = useState('');
  const [sourceType, setSourceType] = useState<SourceTypeFilter>('all');
  const [lens, setLens] = useState<EditorialLens>('all');
  const [showTransparencyPanel, setShowTransparencyPanel] = useState(false);

  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const filteredCountryList = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    return GLOBAL_COUNTRIES.filter((c) => {
      const regionOk =
        selectedRegion === 'All'
          ? true
          : selectedRegion === 'Underreported Spotlight'
            ? Boolean(c.underreported)
            : c.region === selectedRegion;
      if (!regionOk) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q ||
        (c.aliases || []).some((a) => a.toLowerCase().includes(q))
      );
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedRegion, countrySearch]);

  const activeCountry = useMemo(
    () => findGlobalCountryByCode(selectedCountryCode),
    [selectedCountryCode]
  );

  const loadGlobalNews = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setFetchError(null);
      try {
        const params = new URLSearchParams();
        params.set('country', selectedCountryCode);
        params.set('region', selectedRegion);
        params.set('sourceType', sourceType);
        params.set('lens', lens);
        if (forceRefresh) params.set('refresh', '1');

        const resp = await fetch(`/api/news/global?${params.toString()}`);
        if (!resp.ok) {
          throw new Error(`Feed request returned ${resp.status}`);
        }
        const json = (await resp.json()) as GlobalNewsApiResponse;
        setArticles(Array.isArray(json.items) ? json.items : []);
      } catch (err) {
        setFetchError(
          err instanceof Error
            ? err.message
            : 'Unable to reach live global press feeds right now.'
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedCountryCode, selectedRegion, sourceType, lens]
  );

  useEffect(() => {
    void loadGlobalNews(false);
  }, [loadGlobalNews]);

  const leadStory = articles[0];

  const diverseFeatures = useMemo(() => {
    const rest = articles.slice(1);
    if (rest.length === 0) return [];
    const chosen: Article[] = [];
    const usedTypes = new Set<string>(leadStory?.sourceType ? [leadStory.sourceType] : []);
    const usedDomains = new Set<string>(leadStory?.sourceDomain ? [leadStory.sourceDomain] : []);

    for (const item of rest) {
      if (chosen.length >= 2) break;
      if (
        item.sourceType &&
        !usedTypes.has(item.sourceType) &&
        (!item.sourceDomain || !usedDomains.has(item.sourceDomain))
      ) {
        chosen.push(item);
        usedTypes.add(item.sourceType);
        if (item.sourceDomain) usedDomains.add(item.sourceDomain);
      }
    }
    for (const item of rest) {
      if (chosen.length >= 2) break;
      if (!chosen.some((x) => x.id === item.id)) {
        chosen.push(item);
      }
    }
    return chosen;
  }, [articles, leadStory]);

  const timelineStories = useMemo(() => {
    const taken = new Set<string>([
      ...(leadStory ? [leadStory.id] : []),
      ...diverseFeatures.map((d) => d.id),
    ]);
    return articles.filter((a) => !taken.has(a.id)).slice(0, Math.max(10, section.itemCount || 18));
  }, [articles, leadStory, diverseFeatures, section.itemCount]);

  const isFiltered =
    selectedRegion !== 'All' ||
    selectedCountryCode !== 'ALL' ||
    sourceType !== 'all' ||
    lens !== 'all' ||
    countrySearch.trim().length > 0;

  return (
    <div>
      {editBar}
      <section
        id="section-global-newspapers"
        aria-label={section.title || 'Global Newspapers & Live News'}
        className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5"
      >
        {/* Clean Editorial Masthead */}
        <div className="pt-2 pb-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span
              style={{ backgroundColor: secondaryColor }}
              className="w-8 h-8 rounded-md text-white flex items-center justify-center shrink-0"
            >
              <Globe2 className="w-4 h-4" />
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white tracking-tight text-balance">
              {section.title || 'Global Newspapers & Live News'}
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setShowTransparencyPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showTransparencyPanel
                  ? 'border-[#0D47FF] bg-[#0D47FF]/10 text-[#0D47FF] dark:text-sky-400'
                  : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#0D47FF]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D47FF] dark:text-sky-400 shrink-0" />
              <span>Policy</span>
            </button>
            <button
              type="button"
              onClick={() => void loadGlobalNews(true)}
              aria-label="Refresh global news"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:border-[#E1262D] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-[#E1262D]' : ''}`}
              />
              <span>{loading ? 'Updating' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Source Transparency & Verification Standards */}
        {showTransparencyPanel && (
          <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xs space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center gap-2 font-bold text-sm text-neutral-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-[#0D47FF] dark:text-sky-400 shrink-0" />
                <span>Editorial Source Transparency &amp; Verification Standards</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTransparencyPanel(false)}
                aria-label="Close fact-check policy"
                className="p-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-neutral-600 dark:text-neutral-300 leading-relaxed">
              <div>
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-900 dark:text-white mb-1.5">
                  01 · Zero Fabricated Reporting
                </div>
                Every headline, excerpt, timestamp, and publisher link is parsed live from active RSS/XML wires and open press feeds. When a narrow country filter yields fewer entries, only verified reports are shown.
              </div>
              <div>
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-900 dark:text-white mb-1.5">
                  02 · Clear Verification Tiers
                </div>
                Coverage distinguishes established newsrooms &amp; broadcasters, independent/OSINT/UN desks (Bellingcat, Global Voices, Middle East Eye, AllAfrica), and X (Twitter) social press links requiring primary verification.
              </div>
              <div>
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-900 dark:text-white mb-1.5">
                  03 · Underreported Region Priority
                </div>
                Dedicated international wires maintain continuous reporting for Palestine, Ukraine, Sudan, DR Congo, Myanmar, Yemen, Somalia, Haiti, and all 54 African nations alongside world capitals.
              </div>
            </div>
          </div>
        )}

        {/* Clean Single-Line Multi-Axis Filter Console */}
        <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xs overflow-hidden">
          <div
            style={{
              backgroundImage: `linear-gradient(to right, ${primaryColor}, ${secondaryColor})`,
            }}
            className="h-[3px] w-full"
          />

          <div className="p-3.5 sm:p-4 space-y-2.5">
            {/* Filter Line 1: Regions + Country Search & Select (Single-line scrollable rails) */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pb-2.5 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center flex-nowrap gap-1 overflow-x-auto no-scrollbar">
                {REGION_TABS.map((reg) => {
                  const active = selectedRegion === reg;
                  return (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => {
                        setSelectedRegion(reg);
                        if (reg !== 'All' && selectedCountryCode !== 'ALL') {
                          const cur = findGlobalCountryByCode(selectedCountryCode);
                          if (
                            cur &&
                            ((reg === 'Underreported Spotlight' && !cur.underreported) ||
                              (reg !== 'Underreported Spotlight' && cur.region !== reg))
                          ) {
                            setSelectedCountryCode('ALL');
                          }
                        }
                      }}
                      className={`px-2.5 py-1.5 min-h-[32px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 shadow-2xs'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {reg === 'All' ? `All Regions (${GLOBAL_COUNTRIES.length})` : reg}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center flex-nowrap gap-2 shrink-0 min-w-0">
                <div className="relative flex-1 sm:flex-none sm:w-44 min-w-0">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    placeholder="Find country..."
                    aria-label="Search country or capital"
                    className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E1262D]"
                  />
                  {countrySearch && (
                    <button
                      type="button"
                      onClick={() => setCountrySearch('')}
                      aria-label="Clear country search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Select country"
                  value={selectedCountryCode}
                  onChange={(e) => setSelectedCountryCode(e.target.value)}
                  className="flex-1 sm:flex-none sm:w-56 min-w-0 h-8 px-2.5 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-white focus:outline-none focus:border-[#E1262D] cursor-pointer"
                >
                  <option value="ALL">All Countries ({GLOBAL_COUNTRIES.length})</option>
                  {filteredCountryList.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} — {c.region}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Instant Search Match Suggestions (Single scrollable row when typing) */}
            {countrySearch.trim().length > 0 && (
              <div className="flex items-center flex-nowrap gap-2 py-1.5 px-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200/80 dark:border-neutral-800 text-xs overflow-x-auto no-scrollbar">
                <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                  Matches ({filteredCountryList.length}):
                </span>
                {filteredCountryList.length === 0 ? (
                  <span className="text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    No territory matched &ldquo;{countrySearch.trim()}&rdquo;
                  </span>
                ) : (
                  filteredCountryList.slice(0, 10).map((c) => (
                    <button
                      key={`match-${c.code}`}
                      type="button"
                      onClick={() => {
                        setSelectedCountryCode(c.code);
                        setCountrySearch('');
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        selectedCountryCode === c.code
                          ? 'border-[#E1262D] bg-[#E1262D] text-white'
                          : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:border-[#E1262D]'
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-75 mr-1">{c.code}</span>
                      {c.name}
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Filter Line 2: Priority Country Quick Desks (Single horizontal line) */}
            <div className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCountryCode('ALL')}
                style={
                  selectedCountryCode === 'ALL'
                    ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                    : undefined
                }
                className={`px-2.5 py-1 min-h-[30px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedCountryCode === 'ALL'
                    ? 'shadow-2xs'
                    : 'bg-neutral-100/80 dark:bg-neutral-800/70 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
                }`}
              >
                Global
              </button>
              {PRIORITY_SPOTLIGHT_CODES.map((code) => {
                const entry = findGlobalCountryByCode(code);
                if (!entry) return null;
                const active = selectedCountryCode === entry.code;
                return (
                  <button
                    key={entry.code}
                    type="button"
                    onClick={() => setSelectedCountryCode(entry.code)}
                    style={
                      active
                        ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                        : undefined
                    }
                    className={`px-2.5 py-1 min-h-[30px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center ${
                      active
                        ? 'shadow-2xs'
                        : 'bg-neutral-100/80 dark:bg-neutral-800/70 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {entry.name}
                  </button>
                );
              })}
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRegion('All');
                    setSelectedCountryCode('ALL');
                    setCountrySearch('');
                    setSourceType('all');
                    setLens('all');
                  }}
                  className="ml-auto px-2.5 py-1 text-xs font-bold text-[#0D47FF] dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Filter Line 3: Source Channels & Editorial Lens (Two crisp single-line tracks) */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center flex-nowrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-950 overflow-x-auto no-scrollbar">
                {SOURCE_TYPE_TABS.map(({ id, label, Icon }) => {
                  const active = sourceType === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSourceType(id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-2xs'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center flex-nowrap gap-4 overflow-x-auto no-scrollbar text-xs font-semibold px-0.5 shrink-0">
                {LENS_TABS.map((item) => {
                  const active = lens === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLens(item.id)}
                      style={active ? { color: primaryColor } : undefined}
                      className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'font-bold'
                          : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                      {active && (
                        <span
                          style={{ backgroundColor: primaryColor }}
                          className="absolute inset-x-0 bottom-0 h-0.5 rounded-sm"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Error / Loading / Empty / 3-Tier Editorial Broadsheet */}
        {fetchError ? (
          <div className="p-8 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-center space-y-3">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">
              Unable to refresh global press wires: {fetchError}
            </p>
            <button
              type="button"
              onClick={() => void loadGlobalNews(true)}
              style={{ backgroundColor: primaryColor }}
              className="px-4 py-2 min-h-[40px] rounded-lg text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              Retry Live Feeds
            </button>
          </div>
        ) : loading && articles.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="h-[380px] rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="h-56 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
                <div className="h-56 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
              </div>
            </div>
            <div className="lg:col-span-5 h-[520px] rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
          </div>
        ) : articles.length === 0 ? (
          <div className="p-10 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-center space-y-3">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">
              No verified dispatches matched this exact country and source filter right now.
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-lg mx-auto">
              Zero fabricated fallback stories are shown. Widen to All Sources or return to global dispatches.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSourceType('all');
                  setLens('all');
                }}
                style={{ backgroundColor: primaryColor }}
                className="px-4 py-2 min-h-[38px] rounded-lg text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                Show All Sources for {activeCountry ? activeCountry.name : 'Global'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCountryCode('ALL');
                  setSourceType('all');
                  setLens('all');
                }}
                className="px-4 py-2 min-h-[38px] rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Return to Global Desk
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Columns: Lead Dispatch + Diverse Perspectives Split */}
            <div className="lg:col-span-7 space-y-6">
              {leadStory && (
                <article className="relative rounded-xl overflow-hidden bg-[#0B0F17] text-white border border-neutral-800 shadow-lg flex flex-col justify-between min-h-[380px] sm:min-h-[420px] group">
                  <img
                    src={leadStory.imageUrl || FALLBACK_GLOBAL_IMG}
                    alt={leadStory.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith(FALLBACK_GLOBAL_IMG)) img.src = FALLBACK_GLOBAL_IMG;
                    }}
                    className="absolute inset-0 w-full h-full object-cover opacity-65 group-hover:scale-[1.03] transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070A10] via-[#070A10]/70 to-[#070A10]/30" />

                  <div className="relative z-10 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="flex flex-wrap items-center gap-2 text-neutral-200">
                      <span className="font-bold text-white uppercase">
                        {leadStory.sourceName || leadStory.authorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-300">{sourceTypeLabel(leadStory.sourceType)}</span>
                      {leadStory.sourceDomain && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-neutral-300">{leadStory.sourceDomain}</span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-amber-300 font-bold tabular-nums">
                        {formatRelativeAge(leadStory.publishedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void toggleBookmark(leadStory)}
                        aria-label="Bookmark story"
                        className="w-8 h-8 rounded-md bg-black/50 hover:bg-black/80 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${
                            isBookmarked(leadStory.id) ? 'fill-[#E1262D] text-[#E1262D]' : 'text-white'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="relative z-10 p-5 sm:p-7 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{verificationLabel(leadStory.verificationTier)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-neutral-200">
                        {leadStory.countryName || activeCountry?.name || 'Global'}
                      </span>
                      {(leadStory.crossSourceCount || 1) >= 2 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300 tabular-nums">
                            Corroborated across {leadStory.crossSourceCount} outlets
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openArticle(leadStory)}
                      className="text-left cursor-pointer block"
                    >
                      <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight text-balance group-hover:text-amber-200 transition-colors">
                        {leadStory.title}
                      </h3>
                    </button>

                    <p className="text-xs sm:text-sm text-neutral-200/90 line-clamp-2 max-w-2xl leading-relaxed">
                      {leadStory.excerpt}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-5 text-xs">
                      <button
                        type="button"
                        onClick={() => openArticle(leadStory)}
                        className="inline-flex items-center gap-1.5 font-bold text-white hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Read Full Briefing</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                      {leadStory.sourceUrl && (
                        <a
                          href={leadStory.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-neutral-300 hover:text-white transition-colors whitespace-nowrap"
                        >
                          <span>Verify Original Source</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              )}

              {/* Diverse Perspectives Split */}
              {diverseFeatures.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {diverseFeatures.map((art, idx) => (
                    <article
                      key={`g-div-${art.id}-${idx}`}
                      className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#E1262D] transition-all overflow-hidden flex flex-col justify-between group shadow-xs"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => openArticle(art)}
                          className="relative aspect-[16/9] w-full overflow-hidden bg-neutral-100 dark:bg-neutral-800 block cursor-pointer"
                        >
                          <img
                            src={art.imageUrl || FALLBACK_GLOBAL_IMG}
                            alt={art.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.src.endsWith(FALLBACK_GLOBAL_IMG)) img.src = FALLBACK_GLOBAL_IMG;
                            }}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[10px] font-mono text-white">
                            <span className="font-bold uppercase tracking-wider truncate">
                              {sourceTypeLabel(art.sourceType)}
                            </span>
                            <span className="tabular-nums shrink-0 text-amber-200">
                              {formatRelativeAge(art.publishedAt)}
                            </span>
                          </div>
                        </button>

                        <div className="p-4 space-y-2">
                          <div className="font-mono text-[10px] text-[#0D47FF] dark:text-sky-400 font-bold truncate">
                            {art.countryName && art.countryName !== 'Global'
                              ? `${art.countryName} · `
                              : ''}
                            {verificationLabel(art.verificationTier)}
                          </div>
                          <button
                            type="button"
                            onClick={() => openArticle(art)}
                            className="text-left cursor-pointer block"
                          >
                            <h4 className="font-display text-base font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D] transition-colors">
                              {art.title}
                            </h4>
                          </button>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                            {art.excerpt}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 py-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        <span className="truncate">
                          {art.sourceName || art.authorName}
                          {art.perspective ? ` · ${art.perspective}` : ''}
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void toggleBookmark(art)}
                            aria-label="Bookmark dispatch"
                            className="hover:text-[#E1262D] cursor-pointer"
                          >
                            <Bookmark
                              className={`w-3.5 h-3.5 ${
                                isBookmarked(art.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                              }`}
                            />
                          </button>
                          {art.sourceUrl && (
                            <a
                              href={art.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open original report from ${art.sourceName}`}
                              className="hover:text-[#E1262D]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

            </div>

            {/* Right 5 Columns: Live Multi-Source Timeline & Hidden/Overlooked Reports */}
            <aside className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden flex flex-col shadow-sm">
              <div
                style={{ backgroundColor: primaryColor }}
                className="h-[3px] w-full shrink-0"
              />
              <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2.5 bg-neutral-50/80 dark:bg-neutral-950/60">
                <Radio style={{ color: primaryColor }} className="w-4 h-4 shrink-0" />
                <h3 className="font-display text-base sm:text-lg font-bold text-neutral-900 dark:text-white truncate">
                  {lens === 'overlooked'
                    ? 'Hidden & Overlooked Dispatches'
                    : activeCountry
                      ? `${activeCountry.name} Wire Dispatches`
                      : 'International Wire Feed'}
                </h3>
              </div>

              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 lg:max-h-[820px] overflow-y-auto px-5">
                {timelineStories.map((item, idx) => (
                  <div
                    key={`g-wire-${item.id}-${idx}`}
                    className="py-4 flex items-start gap-3.5 group"
                  >
                    <div className="w-12 shrink-0 pt-0.5">
                      <div
                        style={{ color: primaryColor }}
                        className="font-mono text-xs font-extrabold tabular-nums"
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                      <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums mt-0.5">
                        {formatRelativeAge(item.publishedAt)}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                        <span className="truncate">
                          <strong className="text-[#0D47FF] dark:text-sky-400">
                            {item.sourceName || item.authorName}
                          </strong>
                          {' · '}
                          {sourceTypeLabel(item.sourceType)}
                          {item.countryName && item.countryName !== 'Global'
                            ? ` · ${item.countryName}`
                            : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.isUnderreported && (
                            <Eye
                              aria-label="Underreported or independent focus"
                              className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400"
                            />
                          )}
                          {item.sourceType === 'tv' && (
                            <Tv className="w-3.5 h-3.5 text-neutral-400" />
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openArticle(item)}
                        className="text-left cursor-pointer block w-full"
                      >
                        <h4 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#E1262D] transition-colors">
                          {item.title}
                        </h4>
                      </button>

                      {item.excerpt && (
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-1">
                          {item.excerpt}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-neutral-500 dark:text-neutral-400 pt-0.5">
                        <span>
                          {verificationLabel(item.verificationTier)}
                          {(item.crossSourceCount || 1) >= 2
                            ? ` · ${item.crossSourceCount} sources`
                            : ''}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void toggleBookmark(item)}
                            aria-label="Bookmark dispatch"
                            className="hover:text-[#E1262D] cursor-pointer"
                          >
                            <Bookmark
                              className={`w-3.5 h-3.5 ${
                                isBookmarked(item.id) ? 'fill-[#E1262D] text-[#E1262D]' : ''
                              }`}
                            />
                          </button>
                          {item.sourceUrl && (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-[#0D47FF] dark:hover:text-sky-400 font-semibold"
                            >
                              <span>Source</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
