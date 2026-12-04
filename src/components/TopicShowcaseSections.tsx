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
  iconColorClass: string;
  newsCategory?: CategoryName;
  newsSearch?: string;
}

const MARKET_CATEGORIES: MarketCategoryMeta[] = [
  { id: 'Gold', shortLabel: 'Gold & Bullion', Icon: Crown, iconColorClass: 'text-amber-600 dark:text-amber-400', newsCategory: 'Gold' },
  { id: 'Stock', shortLabel: 'Equities & DSE', Icon: BarChart3, iconColorClass: 'text-blue-600 dark:text-blue-400', newsCategory: 'Share Bazar' },
  { id: 'Forex', shortLabel: 'FX & Taka', Icon: ArrowLeftRight, iconColorClass: 'text-emerald-600 dark:text-emerald-400', newsCategory: 'Economy' },
  { id: 'Cryptocurrency', shortLabel: 'Crypto Spot', Icon: Coins, iconColorClass: 'text-indigo-600 dark:text-indigo-400', newsCategory: 'Coin' },
  { id: 'Silver', shortLabel: 'Silver', Icon: Gem, iconColorClass: 'text-slate-600 dark:text-slate-300', newsCategory: 'Gold' },
  { id: 'Crude Oil', shortLabel: 'Crude Oil', Icon: Droplet, iconColorClass: 'text-neutral-700 dark:text-neutral-300', newsCategory: 'Economy' },
  { id: 'Natural Gas', shortLabel: 'Natural Gas', Icon: Flame, iconColorClass: 'text-orange-600 dark:text-orange-400', newsCategory: 'Economy' },
  { id: 'Copper', shortLabel: 'Copper', Icon: Layers, iconColorClass: 'text-rose-700 dark:text-rose-400', newsCategory: 'Business' },
  { id: 'Agricultural Commodities', shortLabel: 'Agri & Grain', Icon: Wheat, iconColorClass: 'text-lime-700 dark:text-lime-400', newsCategory: 'Food' },
  { id: 'Bonds', shortLabel: 'Sovereign Bonds', Icon: Landmark, iconColorClass: 'text-sky-700 dark:text-sky-400', newsCategory: 'Economy' },
  { id: 'ETFs', shortLabel: 'Global ETFs', Icon: PieChart, iconColorClass: 'text-violet-600 dark:text-violet-400', newsCategory: 'Share Bazar' },
  { id: 'Futures', shortLabel: 'Index Futures', Icon: CalendarClock, iconColorClass: 'text-cyan-700 dark:text-cyan-400', newsCategory: 'Share Bazar' },
  { id: 'Options', shortLabel: 'Volatility & Opt.', Icon: SlidersHorizontal, iconColorClass: 'text-fuchsia-700 dark:text-fuchsia-400', newsCategory: 'Share Bazar' },
  { id: 'Real Estate', shortLabel: 'REITs & Property', Icon: Building2, iconColorClass: 'text-teal-700 dark:text-teal-400', newsCategory: 'Business' },
  { id: 'Carbon Credits', shortLabel: 'Carbon Markets', Icon: Leaf, iconColorClass: 'text-green-700 dark:text-green-400', newsCategory: 'Business' },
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
 * Markets & Commodities: Classic Financial Broadsheet Desk
 */
export function MarketsCommoditiesSection({ section, editBar }: SectionProps) {
  const { setSelectedCategory, setSelectedTag, setSearchQuery, setActiveView, siteSettings } =
    useNewspaper();

  const [marketData, setMarketData] = useState<LiveMarketPayload | null>(null);
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<MarketAssetCategory>('Gold');

  const primaryColor = siteSettings.primaryColor || '#E1262D';

  const loadMarkets = useCallback(async (force = false) => {
    setLoadingMarkets(true);
    try {
      const resp = await fetch(`/api/markets/live${force ? '?refresh=1' : ''}`);
      if (resp.ok) {
        const json = (await resp.json()) as LiveMarketPayload;
        setMarketData(json);
      }
    } catch {
      // Keep prior market data cleanly on transient fetch error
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

    if (marketData?.goldBdtEstimate) {
      const goldList = map.get('Gold');
      if (goldList) {
        goldList.push(
          {
            id: 'BDT-24K',
            label: 'Dhaka 24K Bullion (BAJUS Est.)',
            ticker: '24K / Bhori',
            formattedPrice: `৳${marketData.goldBdtEstimate.spot24kPerBhoriBdt.toLocaleString('en-US')}`,
            changePct: null,
            unitLabel: 'BDT Spot',
          },
          {
            id: 'BDT-22K',
            label: 'Dhaka 22K Jewelry Grade',
            ticker: '22K / Bhori',
            formattedPrice: `৳${marketData.goldBdtEstimate.spot22kPerBhoriBdt.toLocaleString('en-US')}`,
            changePct: null,
            unitLabel: 'BDT Spot',
          }
        );
      }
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

    return map;
  }, [marketData]);

  const headlineBenchmarks = useMemo(() => {
    const rows: Array<{ label: string; value: string; delta: number | null; asset: MarketAssetCategory }> = [];
    const fxPrimary = (quotesByCategory.get('Forex') || [])[0];
    const goldPrimary = (quotesByCategory.get('Gold') || [])[0];
    const stockPrimary = (quotesByCategory.get('Stock') || [])[0];
    const cryptoPrimary = (quotesByCategory.get('Cryptocurrency') || [])[0];
    const oilPrimary = (quotesByCategory.get('Crude Oil') || [])[0];

    if (goldPrimary) rows.push({ label: goldPrimary.ticker, value: goldPrimary.formattedPrice, delta: goldPrimary.changePct, asset: 'Gold' });
    if (fxPrimary) rows.push({ label: fxPrimary.label, value: fxPrimary.formattedPrice, delta: fxPrimary.changePct, asset: 'Forex' });
    if (stockPrimary) rows.push({ label: stockPrimary.label, value: stockPrimary.formattedPrice, delta: stockPrimary.changePct, asset: 'Stock' });
    if (cryptoPrimary) rows.push({ label: cryptoPrimary.ticker, value: cryptoPrimary.formattedPrice, delta: cryptoPrimary.changePct, asset: 'Cryptocurrency' });
    if (oilPrimary) rows.push({ label: oilPrimary.label, value: oilPrimary.formattedPrice, delta: oilPrimary.changePct, asset: 'Crude Oil' });

    return rows;
  }, [quotesByCategory]);

  const renderDelta = (pct: number | null) => {
    if (pct === null || Number.isNaN(pct)) {
      return <span className="font-mono text-[11px] text-neutral-400 tabular-nums">Spot</span>;
    }
    const positive = pct >= 0;
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold tabular-nums ${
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

  const activeCategoryMeta = MARKET_CATEGORIES.find((c) => c.id === selectedAsset) || MARKET_CATEGORIES[0];
  const activeQuotes = quotesByCategory.get(activeCategoryMeta.id) || [];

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
          className="bg-[#FAF8F4] dark:bg-[#0E131E] text-neutral-900 dark:text-white border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden"
        >
          {/* Classic Broadsheet Double Masthead Rule */}
          <div className="border-b border-neutral-900/15 dark:border-neutral-800 px-4 py-4 sm:px-6 bg-white dark:bg-[#111726]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  style={{ backgroundColor: primaryColor }}
                  className="w-8 h-8 rounded-sm text-white flex items-center justify-center shrink-0"
                >
                  <LineChart className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                    Financial Broadsheet Desk · Equities, Bullion &amp; FX
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-neutral-950 dark:text-white tracking-tight truncate">
                    {sectionHeading}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {marketData?.fetchedAt && (
                  <span className="hidden md:inline font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    Updated{' '}
                    {new Date(marketData.fetchedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void loadMarkets(true)}
                  aria-label="Refresh market quotes"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#E1262D] text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 shrink-0 ${loadingMarkets ? 'animate-spin text-[#E1262D]' : ''}`}
                  />
                  <span>{loadingMarkets ? 'Syncing' : 'Refresh'}</span>
                </button>
              </div>
            </div>

            {/* Key Benchmarks Ribbon */}
            {headlineBenchmarks.length > 0 && (
              <div className="mt-3 pt-3 border-t border-neutral-200/80 dark:border-neutral-800 flex items-center gap-6 overflow-x-auto no-scrollbar text-xs">
                {headlineBenchmarks.map((bm) => (
                  <button
                    key={bm.label}
                    type="button"
                    onClick={() => setSelectedAsset(bm.asset)}
                    className="inline-flex items-center gap-2 shrink-0 cursor-pointer hover:text-[#E1262D] transition-colors"
                  >
                    <span className="font-mono text-[11px] uppercase text-neutral-500 dark:text-neutral-400">
                      {bm.label}
                    </span>
                    <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                      {bm.value}
                    </span>
                    {renderDelta(bm.delta)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            {/* 15-Category Editorial Instrument Selector Grid */}
            {loadingMarkets && !marketData ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {MARKET_CATEGORIES.map((cat) => (
                  <div
                    key={cat.id}
                    className="h-[88px] rounded-sm bg-neutral-200/60 dark:bg-neutral-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {MARKET_CATEGORIES.map((cat) => {
                  const list = quotesByCategory.get(cat.id) || [];
                  const primary = list[0];
                  const isSelected = selectedAsset === cat.id;
                  const Icon = cat.Icon;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedAsset(cat.id)}
                      aria-pressed={isSelected}
                      style={isSelected ? { borderTopColor: primaryColor } : undefined}
                      className={`group text-left p-3 rounded-sm border transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[88px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E1262D] ${
                        isSelected
                          ? 'bg-white dark:bg-[#141C2E] border-neutral-900 dark:border-neutral-200 border-t-2 shadow-xs'
                          : 'bg-white/75 dark:bg-[#111726]/80 border-neutral-200 dark:border-neutral-800 hover:bg-white dark:hover:bg-[#141C2E] hover:border-neutral-400 dark:hover:border-neutral-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${isSelected ? 'text-neutral-950 dark:text-white' : 'text-neutral-700 dark:text-neutral-200'} truncate`}>
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${cat.iconColorClass}`} />
                          <span className="truncate">{cat.shortLabel}</span>
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-baseline justify-between gap-2">
                        <span className="font-mono text-sm sm:text-[15px] font-extrabold text-neutral-950 dark:text-white tabular-nums truncate">
                          {primary ? primary.formattedPrice : '—'}
                        </span>
                        {renderDelta(primary?.changePct ?? null)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Classic Financial Broadsheet Detail Ledger */}
            <div className="bg-white dark:bg-[#111726] border border-neutral-200 dark:border-neutral-800 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 bg-neutral-50/80 dark:bg-neutral-950/60">
                <div className="flex items-center gap-2 min-w-0">
                  <activeCategoryMeta.Icon className={`w-4 h-4 shrink-0 ${activeCategoryMeta.iconColorClass}`} />
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white truncate">
                    {activeCategoryMeta.id} — Spot &amp; Benchmark Ledger
                  </h3>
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
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#E1262D] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Open {activeCategoryMeta.newsCategory || 'Markets'} Desk Reports</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeQuotes.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-500">
                  Live market feeds for {activeCategoryMeta.id} are currently syncing. Click Refresh above or explore the desk reports.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-800 font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        <th className="py-2.5 px-4">Instrument</th>
                        <th className="py-2.5 px-4">Symbol / Grade</th>
                        <th className="py-2.5 px-4">Basis</th>
                        <th className="py-2.5 px-4 text-right">Last Quote</th>
                        <th className="py-2.5 px-4 text-right">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                      {activeQuotes.map((q) => (
                        <tr
                          key={q.id}
                          className="hover:bg-neutral-50/70 dark:hover:bg-white/[0.02] transition-colors"
                        >
                          <td className="py-2.5 px-4 font-semibold text-neutral-900 dark:text-white">
                            {q.label}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                            {q.ticker}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                            {q.unitLabel}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                            {q.formattedPrice}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="flex justify-end">{renderDelta(q.changePct)}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
