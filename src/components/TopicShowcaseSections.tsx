import {
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  Coins,
  Crown,
  Droplet,
  Flame,
  Gem,
  Landmark,
  Layers,
  Leaf,
  LineChart,
  PieChart,
  RefreshCw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Wheat,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { CategoryName, HomepageSection } from '../types/newspaper';

interface SectionProps {
  section: HomepageSection;
  editBar: React.ReactNode;
}

export type MarketAssetCategory =
  | 'Stock'
  | 'Forex'
  | 'Cryptocurrency'
  | 'Gold'
  | 'Silver'
  | 'Crude Oil'
  | 'Natural Gas'
  | 'Copper'
  | 'Agricultural Commodities'
  | 'Bonds'
  | 'ETFs'
  | 'Futures'
  | 'Options'
  | 'Real Estate'
  | 'Carbon Credits';

interface CoinQuote {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  change24hPct: number | null;
}

interface MarketIndexQuote {
  symbol: string;
  label: string;
  shortTicker?: string;
  assetCategory?: MarketAssetCategory;
  category: 'Gold' | 'Share Bazar' | 'FX';
  price: number;
  currency: string;
  changePct: number | null;
  unitLabel: string;
}

interface LiveMarketPayload {
  fetchedAt: string;
  coins: CoinQuote[];
  commoditiesAndIndices: MarketIndexQuote[];
  goldBdtEstimate: {
    spot24kPerBhoriBdt: number;
    spot22kPerBhoriBdt: number;
    usdToBdtRate: number;
    goldUsdPerOz: number;
  } | null;
}

interface MarketCategoryMeta {
  id: MarketAssetCategory;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
  iconBgClass: string;
  iconTextClass: string;
  accentBarClass: string;
  newsCategory?: CategoryName;
  newsSearch?: string;
}

const MARKET_CATEGORIES: MarketCategoryMeta[] = [
  {
    id: 'Stock',
    shortLabel: 'Stock',
    Icon: BarChart3,
    iconBgClass: 'bg-blue-500/10 dark:bg-blue-400/15',
    iconTextClass: 'text-blue-600 dark:text-blue-400',
    accentBarClass: 'bg-blue-600 dark:bg-blue-400',
    newsCategory: 'Share Bazar',
  },
  {
    id: 'Forex',
    shortLabel: 'Forex',
    Icon: ArrowLeftRight,
    iconBgClass: 'bg-emerald-500/10 dark:bg-emerald-400/15',
    iconTextClass: 'text-emerald-600 dark:text-emerald-400',
    accentBarClass: 'bg-emerald-600 dark:bg-emerald-400',
    newsCategory: 'Economy',
  },
  {
    id: 'Cryptocurrency',
    shortLabel: 'Cryptocurrency',
    Icon: Coins,
    iconBgClass: 'bg-indigo-500/10 dark:bg-indigo-400/15',
    iconTextClass: 'text-indigo-600 dark:text-indigo-400',
    accentBarClass: 'bg-indigo-600 dark:bg-indigo-400',
    newsCategory: 'Coin',
  },
  {
    id: 'Gold',
    shortLabel: 'Gold',
    Icon: Crown,
    iconBgClass: 'bg-amber-500/12 dark:bg-amber-400/15',
    iconTextClass: 'text-amber-600 dark:text-amber-400',
    accentBarClass: 'bg-amber-500 dark:bg-amber-400',
    newsCategory: 'Gold',
  },
  {
    id: 'Silver',
    shortLabel: 'Silver',
    Icon: Gem,
    iconBgClass: 'bg-slate-500/10 dark:bg-slate-400/15',
    iconTextClass: 'text-slate-600 dark:text-slate-300',
    accentBarClass: 'bg-slate-500 dark:bg-slate-400',
    newsCategory: 'Gold',
  },
  {
    id: 'Crude Oil',
    shortLabel: 'Crude Oil',
    Icon: Droplet,
    iconBgClass: 'bg-neutral-900/10 dark:bg-neutral-300/15',
    iconTextClass: 'text-neutral-800 dark:text-neutral-200',
    accentBarClass: 'bg-neutral-700 dark:bg-neutral-300',
    newsCategory: 'Economy',
  },
  {
    id: 'Natural Gas',
    shortLabel: 'Natural Gas',
    Icon: Flame,
    iconBgClass: 'bg-orange-500/10 dark:bg-orange-400/15',
    iconTextClass: 'text-orange-600 dark:text-orange-400',
    accentBarClass: 'bg-orange-500 dark:bg-orange-400',
    newsCategory: 'Economy',
  },
  {
    id: 'Copper',
    shortLabel: 'Copper',
    Icon: Layers,
    iconBgClass: 'bg-rose-500/10 dark:bg-rose-400/15',
    iconTextClass: 'text-rose-700 dark:text-rose-400',
    accentBarClass: 'bg-rose-600 dark:bg-rose-400',
    newsCategory: 'Business',
  },
  {
    id: 'Agricultural Commodities',
    shortLabel: 'Agricultural Commodities',
    Icon: Wheat,
    iconBgClass: 'bg-lime-600/10 dark:bg-lime-400/15',
    iconTextClass: 'text-lime-700 dark:text-lime-400',
    accentBarClass: 'bg-lime-600 dark:bg-lime-400',
    newsCategory: 'Food',
  },
  {
    id: 'Bonds',
    shortLabel: 'Bonds',
    Icon: Landmark,
    iconBgClass: 'bg-sky-500/10 dark:bg-sky-400/15',
    iconTextClass: 'text-sky-700 dark:text-sky-400',
    accentBarClass: 'bg-sky-600 dark:bg-sky-400',
    newsCategory: 'Economy',
  },
  {
    id: 'ETFs',
    shortLabel: 'ETFs',
    Icon: PieChart,
    iconBgClass: 'bg-violet-500/10 dark:bg-violet-400/15',
    iconTextClass: 'text-violet-600 dark:text-violet-400',
    accentBarClass: 'bg-violet-600 dark:bg-violet-400',
    newsCategory: 'Share Bazar',
  },
  {
    id: 'Futures',
    shortLabel: 'Futures',
    Icon: CalendarClock,
    iconBgClass: 'bg-cyan-500/10 dark:bg-cyan-400/15',
    iconTextClass: 'text-cyan-700 dark:text-cyan-400',
    accentBarClass: 'bg-cyan-600 dark:bg-cyan-400',
    newsCategory: 'Share Bazar',
  },
  {
    id: 'Options',
    shortLabel: 'Options',
    Icon: SlidersHorizontal,
    iconBgClass: 'bg-fuchsia-500/10 dark:bg-fuchsia-400/15',
    iconTextClass: 'text-fuchsia-700 dark:text-fuchsia-400',
    accentBarClass: 'bg-fuchsia-600 dark:bg-fuchsia-400',
    newsCategory: 'Share Bazar',
  },
  {
    id: 'Real Estate',
    shortLabel: 'Real Estate',
    Icon: Building2,
    iconBgClass: 'bg-teal-500/10 dark:bg-teal-400/15',
    iconTextClass: 'text-teal-700 dark:text-teal-400',
    accentBarClass: 'bg-teal-600 dark:bg-teal-400',
    newsCategory: 'Business',
  },
  {
    id: 'Carbon Credits',
    shortLabel: 'Carbon Credits',
    Icon: Leaf,
    iconBgClass: 'bg-green-500/10 dark:bg-green-400/15',
    iconTextClass: 'text-green-700 dark:text-green-400',
    accentBarClass: 'bg-green-600 dark:bg-green-400',
    newsCategory: 'Business',
  },
];

function inferAssetCategory(item: MarketIndexQuote): MarketAssetCategory {
  if (item.assetCategory) return item.assetCategory;
  if (item.symbol === 'GC=F') return 'Gold';
  if (item.symbol === 'SI=F') return 'Silver';
  if (item.category === 'FX' || item.symbol.includes('=X')) return 'Forex';
  return 'Stock';
}

function formatInstrumentPrice(
  price: number,
  category: MarketAssetCategory,
  symbol: string,
  currency?: string
): string {
  if (category === 'Forex') {
    if (symbol === 'BDT=X') return `৳${price.toFixed(2)}`;
    return price.toFixed(4);
  }
  if (category === 'Bonds' && symbol === '^TNX') {
    return `${price.toFixed(2)}%`;
  }
  if (category === 'Agricultural Commodities') {
    return `${price.toLocaleString('en-US', { maximumFractionDigits: 1 })}¢`;
  }
  if (category === 'Carbon Credits' && currency === 'EUR') {
    return `€${price.toFixed(2)}`;
  }
  if (category === 'Stock' || category === 'Futures' || category === 'Options') {
    return price.toLocaleString('en-US', { maximumFractionDigits: price < 100 ? 2 : 0 });
  }
  return `$${price.toLocaleString('en-US', {
    minimumFractionDigits: price < 100 ? 2 : 0,
    maximumFractionDigits: price < 100 ? 2 : 1,
  })}`;
}

/**
 * Markets & Commodities: Clean 15-Category Responsive Live Desk
 */
export function MarketsCommoditiesSection({ section, editBar }: SectionProps) {
  const { setSelectedCategory, setSelectedTag, setSearchQuery, setActiveView, siteSettings } =
    useNewspaper();

  const [marketData, setMarketData] = useState<LiveMarketPayload | null>(null);
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<MarketAssetCategory | null>(null);

  const primaryColor = siteSettings.primaryColor || '#E1262D';
  const secondaryColor = siteSettings.secondaryColor || '#0D47FF';

  const loadMarkets = useCallback(async (force = false) => {
    setLoadingMarkets(true);
    try {
      const resp = await fetch(`/api/markets/live${force ? '?refresh=1' : ''}`);
      if (resp.ok) {
        const json = (await resp.json()) as LiveMarketPayload;
        setMarketData(json);
      }
    } catch {
      // Retain existing state if network request fails
    } finally {
      setLoadingMarkets(false);
    }
  }, []);

  useEffect(() => {
    void loadMarkets(false);
    const id = setInterval(() => void loadMarkets(false), 2 * 60_000);
    return () => clearInterval(id);
  }, [loadMarkets]);

  const quotesByCategory = useMemo(() => {
    const map = new globalThis.Map<
      MarketAssetCategory,
      Array<{
        id: string;
        label: string;
        ticker: string;
        formattedPrice: string;
        changePct: number | null;
        unitLabel: string;
      }>
    >();

    for (const meta of MARKET_CATEGORIES) {
      map.set(meta.id, []);
    }

    if (marketData?.coins) {
      const cryptoRows = map.get('Cryptocurrency') || [];
      for (const c of marketData.coins) {
        cryptoRows.push({
          id: c.id,
          label: c.name,
          ticker: c.symbol,
          formattedPrice: `$${c.priceUsd.toLocaleString('en-US', {
            minimumFractionDigits: c.priceUsd < 10 ? 2 : 0,
            maximumFractionDigits: c.priceUsd < 10 ? 2 : 0,
          })}`,
          changePct: c.change24hPct,
          unitLabel: 'Spot USD',
        });
      }
    }

    if (marketData?.commoditiesAndIndices) {
      for (const item of marketData.commoditiesAndIndices) {
        const cat = inferAssetCategory(item);
        const list = map.get(cat);
        if (!list) continue;
        list.push({
          id: item.symbol,
          label: item.label,
          ticker: item.shortTicker || item.symbol,
          formattedPrice: formatInstrumentPrice(item.price, cat, item.symbol, item.currency),
          changePct: item.changePct,
          unitLabel: item.unitLabel,
        });
      }
    }

    if (marketData?.goldBdtEstimate) {
      const goldList = map.get('Gold');
      if (goldList) {
        goldList.push(
          {
            id: 'BDT-24K',
            label: 'Dhaka 24K Bullion',
            ticker: '24K/Bhori',
            formattedPrice: `৳${marketData.goldBdtEstimate.spot24kPerBhoriBdt.toLocaleString('en-US')}`,
            changePct: null,
            unitLabel: 'BDT Spot',
          },
          {
            id: 'BDT-22K',
            label: 'Dhaka 22K Bullion',
            ticker: '22K/Bhori',
            formattedPrice: `৳${marketData.goldBdtEstimate.spot22kPerBhoriBdt.toLocaleString('en-US')}`,
            changePct: null,
            unitLabel: 'BDT Spot',
          }
        );
      }
    }

    return map;
  }, [marketData]);

  const renderDelta = (pct: number | null) => {
    if (pct === null || Number.isNaN(pct)) {
      return <span className="font-mono text-[11px] text-neutral-400 tabular-nums">—</span>;
    }
    const positive = pct >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${
          positive ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        {positive ? <TrendingUp className="w-3 h-3 shrink-0" /> : <TrendingDown className="w-3 h-3 shrink-0" />}
        <span>
          {positive ? '+' : ''}
          {pct.toFixed(2)}%
        </span>
      </span>
    );
  };

  const sectionHeading =
    section.title && !/Live Financial Desk/i.test(section.title)
      ? section.title
      : 'Markets & Commodities';

  const activeCategoryMeta = selectedAsset
    ? MARKET_CATEGORIES.find((c) => c.id === selectedAsset) || null
    : null;
  const activeQuotes = selectedAsset ? quotesByCategory.get(selectedAsset) || [] : [];

  return (
    <div>
      {editBar}
      <section
        id="section-markets-commodities"
        aria-label={sectionHeading}
        className="max-w-7xl mx-auto px-4 sm:px-6"
      >
        <div
          id="section-famous-topics"
          className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-sm overflow-hidden"
        >
          {/* Editorial Spectrum Top Rule */}
          <div
            style={{
              backgroundImage: `linear-gradient(to right, ${primaryColor}, ${secondaryColor}, #D97706)`,
            }}
            className="h-[3px] w-full"
          />

          {/* Compact Header */}
          <div className="px-4 py-3.5 sm:px-6 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/50 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                style={{ backgroundColor: primaryColor }}
                className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0"
              >
                <LineChart className="w-4 h-4" />
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold text-neutral-900 dark:text-white tracking-tight truncate">
                {sectionHeading}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedAsset && (
                <button
                  type="button"
                  onClick={() => setSelectedAsset(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-neutral-400 text-xs font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>All</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadMarkets(true)}
                aria-label="Refresh markets"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#E1262D] text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${loadingMarkets ? 'animate-spin text-[#E1262D]' : ''}`}
                />
                <span>{loadingMarkets ? 'Updating' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* 15-Category Responsive Grid */}
          <div className="p-4 sm:p-5">
            {loadingMarkets && !marketData ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {MARKET_CATEGORIES.map((cat) => (
                  <div
                    key={cat.id}
                    className="h-[104px] rounded-xl bg-neutral-100 dark:bg-neutral-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {MARKET_CATEGORIES.map((cat) => {
                  const list = quotesByCategory.get(cat.id) || [];
                  const primary = list[0];
                  const isSelected = selectedAsset === cat.id;
                  const Icon = cat.Icon;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedAsset(isSelected ? null : cat.id)}
                      aria-pressed={isSelected}
                      className={`group relative text-left p-3.5 rounded-xl border transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[104px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E1262D] ${
                        isSelected
                          ? 'bg-white dark:bg-neutral-950 border-neutral-900 dark:border-white shadow-sm ring-1 ring-neutral-900/10 dark:ring-white/20'
                          : 'bg-neutral-50/75 dark:bg-neutral-950/60 border-neutral-200/85 dark:border-neutral-800 hover:bg-white dark:hover:bg-neutral-950 hover:border-neutral-300 dark:hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${cat.iconBgClass} ${cat.iconTextClass}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        {renderDelta(primary?.changePct ?? null)}
                      </div>

                      <div className="mt-2.5 min-w-0">
                        <div className="text-xs font-bold text-neutral-900 dark:text-white leading-snug">
                          {cat.shortLabel}
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="font-mono text-sm font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums truncate">
                            {primary ? primary.formattedPrice : '—'}
                          </span>
                          <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 uppercase shrink-0">
                            {primary ? primary.ticker : cat.shortLabel.slice(0, 4)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-0.5 w-full rounded-full bg-neutral-200/75 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            primary && primary.changePct !== null && primary.changePct < 0
                              ? 'bg-rose-500'
                              : cat.accentBarClass
                          }`}
                          style={{
                            width: isSelected
                              ? '100%'
                              : primary && primary.changePct !== null
                                ? `${Math.max(18, Math.min(100, Math.round(Math.abs(primary.changePct) * 20)))}%`
                                : '28%',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Asset Quote Strip */}
            {activeCategoryMeta && activeQuotes.length > 0 && (
              <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${activeCategoryMeta.iconBgClass} ${activeCategoryMeta.iconTextClass}`}
                    >
                      <activeCategoryMeta.Icon className="w-4 h-4" />
                    </span>
                    <span className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                      {activeCategoryMeta.id}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery(activeCategoryMeta.newsSearch || '');
                      setSelectedTag('All');
                      if (activeCategoryMeta.newsCategory) {
                        setSelectedCategory(activeCategoryMeta.newsCategory);
                      }
                      setActiveView('frontpage');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:text-[#E1262D] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Reports</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {activeQuotes.map((q) => (
                    <div
                      key={q.id}
                      className="px-3.5 py-2.5 rounded-lg bg-neutral-50/90 dark:bg-neutral-950/75 border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-100 truncate">
                          {q.label}
                        </div>
                        <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                          {q.ticker} · {q.unitLabel}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-bold text-neutral-900 dark:text-white tabular-nums">
                          {q.formattedPrice}
                        </div>
                        <div className="flex justify-end">{renderDelta(q.changePct)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
