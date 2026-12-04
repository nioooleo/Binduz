import {
  Activity,
  BarChart3,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Gauge,
  Heart,
  Layers,
  Mail,
  MousePointerClick,
  PieChart,
  RefreshCw,
  Search,
  TrendingUp,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { Article } from '../types/newspaper';

type TimeRange = '24h' | '7d' | '14d' | '30d';
type DonutMetric = 'stories' | 'views';

interface DailyChartPoint {
  dateKey: string;
  label: string;
  views: number;
  published: number;
  interactions: number;
  growth: number;
}

const CHART_PALETTE = [
  '#7C3AED',
  '#10B981',
  '#F59E0B',
  '#FB7185',
  '#0EA5E9',
  '#6366F1',
  '#EC4899',
  '#64748B',
];

function SparklineSvg({ values, color }: { values: number[]; color: string }) {
  const safe = values.length >= 2 ? values : [0, ...values, 0];
  const max = Math.max(1, ...safe);
  const w = 112;
  const h = 32;
  const pts = safe.map((v, idx) => {
    const x = (idx / Math.max(1, safe.length - 1)) * w;
    const y = h - 3 - ((v / max) * (h - 6));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `0,${h} ${pts.join(' ')} ${w},${h}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-28 h-8 overflow-visible" aria-hidden="true">
      <polygon points={areaPts} fill={color} fillOpacity={0.12} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

export function AnalyticsChartsDashboard() {
  const {
    articles,
    publishedArticles,
    analytics,
    campaigns,
    subscribers,
    serverComments,
    auditLogs,
    webVitals,
    openArticle,
    refreshAdminState,
    refreshLiveNews,
    liveNewsLoading,
    pushToast,
  } = useNewspaper();

  const [range, setRange] = useState<TimeRange>('14d');
  const [donutMetric, setDonutMetric] = useState<DonutMetric>('stories');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState<number | null>(null);
  const [hoveredSourceIdx, setHoveredSourceIdx] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState({
    views: true,
    published: true,
    interactions: true,
    growth: true,
  });
  const [reportDesk, setReportDesk] = useState<string>('All Desks');

  const daysCount = range === '24h' ? 7 : range === '7d' ? 7 : range === '14d' ? 14 : 30;

  // Build authentic daily time series combining server analytics buckets + real published timestamps
  const dailySeries = useMemo<DailyChartPoint[]>(() => {
    const publishedByDay = new globalThis.Map<string, number>();
    publishedArticles.forEach((art) => {
      if (!art.publishedAt) return;
      const dt = new Date(art.publishedAt);
      if (Number.isNaN(dt.getTime())) return;
      const key = dt.toISOString().slice(0, 10);
      publishedByDay.set(key, (publishedByDay.get(key) || 0) + 1);
    });

    const subscribersByDay = new globalThis.Map<string, number>();
    subscribers.forEach((sub) => {
      const dt = new Date(sub.subscribedAt);
      if (Number.isNaN(dt.getTime())) return;
      const key = dt.toISOString().slice(0, 10);
      subscribersByDay.set(key, (subscribersByDay.get(key) || 0) + 1);
    });

    const commentsByDay = new globalThis.Map<string, number>();
    serverComments.forEach((cmt) => {
      if (!cmt.createdAt) return;
      const dt = new Date(String(cmt.createdAt));
      if (Number.isNaN(dt.getTime())) return;
      const key = dt.toISOString().slice(0, 10);
      commentsByDay.set(key, (commentsByDay.get(key) || 0) + 1);
    });

    const out: DailyChartPoint[] = [];
    const now = new Date();
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setUTCDate(now.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const bucket = analytics.daily[key];
      const pubCount = publishedByDay.get(key) || 0;
      const subCount = Math.max(bucket?.subscribers || 0, subscribersByDay.get(key) || 0);
      const cmtCount = Math.max(bucket?.comments || 0, commentsByDay.get(key) || 0);
      out.push({
        dateKey: key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        views: bucket?.views || 0,
        published: pubCount,
        interactions: (bucket?.likes || 0) + cmtCount,
        growth: (bucket?.adClicks || 0) + subCount,
      });
    }
    return out;
  }, [analytics.daily, publishedArticles, subscribers, serverComments, daysCount]);

  const totals = useMemo(() => {
    const trackedViews = Math.max(
      analytics.totalViews,
      articles.reduce((s, a) => s + (a.views || 0) + (analytics.articleViews[a.id] || 0), 0)
    );
    const trackedLikes = Math.max(
      analytics.totalLikes,
      articles.reduce((s, a) => s + (a.likesCount || 0), 0)
    );
    const totalAdClicks = Math.max(
      analytics.totalAdClicks,
      campaigns.reduce((s, c) => s + (c.clicks || 0), 0)
    );
    const totalAdImpressions = campaigns.reduce((s, c) => s + (c.impressions || 0), 0);
    const ctrPct =
      totalAdImpressions > 0 ? ((totalAdClicks / totalAdImpressions) * 100).toFixed(2) : '0.00';

    return {
      trackedViews,
      trackedLikes,
      totalAdClicks,
      totalAdImpressions,
      ctrPct,
      totalInteractions: trackedLikes + serverComments.length,
    };
  }, [analytics, articles, campaigns, serverComments.length]);

  // Category Donut Breakdown
  const categoryBreakdown = useMemo(() => {
    const map = new globalThis.Map<string, { stories: number; views: number }>();
    publishedArticles.forEach((a) => {
      const cur = map.get(a.category) || { stories: 0, views: 0 };
      const artViews = Math.max(a.views || 0, analytics.articleViews[a.id] || 0);
      map.set(a.category, {
        stories: cur.stories + 1,
        views: cur.views + artViews,
      });
    });
    Object.entries(analytics.categoryViews).forEach(([cat, v]) => {
      const cur = map.get(cat) || { stories: 0, views: 0 };
      if (v > cur.views) map.set(cat, { ...cur, views: v });
    });

    const sorted = Array.from(map.entries())
      .map(([name, val]) => ({
        name,
        stories: val.stories,
        views: val.views,
        metric: donutMetric === 'views' ? val.views : val.stories,
      }))
      .filter((x) => x.metric > 0)
      .sort((a, b) => b.metric - a.metric);

    const top = sorted.slice(0, 7);
    const rest = sorted.slice(7);
    if (rest.length > 0) {
      top.push({
        name: 'Other Desks',
        stories: rest.reduce((s, r) => s + r.stories, 0),
        views: rest.reduce((s, r) => s + r.views, 0),
        metric: rest.reduce((s, r) => s + r.metric, 0),
      });
    }
    const sum = top.reduce((s, item) => s + item.metric, 0);
    return {
      items: top.map((item, idx) => ({
        ...item,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
        pct: sum > 0 ? Math.round((item.metric / sum) * 100) : 0,
      })),
      total: sum,
    };
  }, [publishedArticles, analytics.articleViews, analytics.categoryViews, donutMetric]);

  // Source Distribution Bar Chart Data
  const sourceChartData = useMemo(() => {
    const counts = new globalThis.Map<string, number>();
    let cmsTotal = 0;
    articles.forEach((a) => {
      const isWire = a.id.startsWith('live-') || a.id.startsWith('newsapi-');
      if (!isWire) {
        cmsTotal += 1;
      } else {
        const src = (a.sourceName || a.authorName || 'Wire Desk').trim();
        counts.set(src, (counts.get(src) || 0) + 1);
      }
    });
    const list = Array.from(counts.entries())
      .map(([label, value]) => ({ label, value, isCms: false }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 9);
    return [{ label: 'CMS Original', value: cmsTotal, isCms: true }, ...list];
  }, [articles]);

  // Top Performing Dispatches Leaderboard
  const topDispatches = useMemo(() => {
    return [...publishedArticles]
      .map((a) => ({
        article: a,
        views: Math.max(a.views || 0, analytics.articleViews[a.id] || 0),
        likes: a.likesCount || 0,
        comments: a.commentsCount || 0,
      }))
      .sort((a, b) => b.views + b.likes * 3 - (a.views + a.likes * 3))
      .slice(0, 8);
  }, [publishedArticles, analytics.articleViews]);

  // Tracked Search Terms
  const topSearches = useMemo(() => {
    return Object.entries(analytics.searchTerms)
      .map(([term, count]) => ({ term, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [analytics.searchTerms]);

  const handleExportCsv = () => {
    const rows = [
      ['Date', 'Reader Views', 'Published Dispatches', 'Likes & Comments', 'Ad Clicks & Signups'],
      ...dailySeries.map((d) => [d.dateKey, d.views, d.published, d.interactions, d.growth]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-analytics-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Analytics CSV Exported', `Downloaded ${dailySeries.length}-day telemetry dataset.`);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      range,
      totals,
      dailySeries,
      categoryBreakdown: categoryBreakdown.items,
      sourceChartData,
      topSearches,
      webVitals,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-analytics-${range}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Analytics JSON Exported', 'Full analytics breakdown downloaded.');
  };

  // SVG Main Area Chart Math
  const svgW = 760;
  const svgH = 250;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxChartVal = useMemo(() => {
    let m = 4;
    dailySeries.forEach((d) => {
      if (visibleSeries.views) m = Math.max(m, d.views);
      if (visibleSeries.published) m = Math.max(m, d.published);
      if (visibleSeries.interactions) m = Math.max(m, d.interactions);
      if (visibleSeries.growth) m = Math.max(m, d.growth);
    });
    return Math.ceil(m * 1.15);
  }, [dailySeries, visibleSeries]);

  const buildLinePath = (getter: (d: DailyChartPoint) => number) => {
    return dailySeries
      .map((d, idx) => {
        const x = padL + (idx / Math.max(1, dailySeries.length - 1)) * plotW;
        const y = padT + plotH - (getter(d) / maxChartVal) * plotH;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const buildAreaPath = (getter: (d: DailyChartPoint) => number) => {
    const line = buildLinePath(getter);
    const lastX = padL + plotW;
    const baseY = padT + plotH;
    return `${line} L${lastX.toFixed(1)},${baseY.toFixed(1)} L${padL},${baseY.toFixed(1)} Z`;
  };

  const activeDay = hoveredDayIdx !== null ? dailySeries[hoveredDayIdx] : dailySeries[dailySeries.length - 1];
  const maxSourceVal = Math.max(1, ...sourceChartData.map((s) => s.value));

  // Donut Ring Math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = useMemo(() => {
    let offsetAcc = 0;
    return categoryBreakdown.items.map((item) => {
      const fraction = categoryBreakdown.total > 0 ? item.metric / categoryBreakdown.total : 0;
      const dashLen = fraction * circumference;
      const seg = {
        ...item,
        dashArray: `${dashLen.toFixed(2)} ${(circumference - dashLen).toFixed(2)}`,
        dashOffset: -offsetAcc,
      };
      offsetAcc += dashLen;
      return seg;
    });
  }, [categoryBreakdown, circumference]);

  const activeSlice =
    hoveredSliceIdx !== null ? donutSegments[hoveredSliceIdx] : donutSegments[0] || null;

  return (
    <div className="space-y-6 text-xs">
      {/* Control Header */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F3EEFE] dark:bg-[#7C3AED]/20 text-[#6D28D9] dark:text-violet-300 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Traffic, Engagement &amp; Publishing Analytics
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-neutral-400">
              Server-persisted reader views, reactions, campaign clicks, search demand &amp; wire output
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#F6F7FB] dark:bg-neutral-800 border border-[#E8ECF4] dark:border-neutral-700"
            role="group"
            aria-label="Analytics Timeframe"
          >
            {(['24h', '7d', '14d', '30d'] as TimeRange[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setRange(tf)}
                className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                  range === tf
                    ? 'bg-white dark:bg-neutral-900 text-[#6D28D9] dark:text-violet-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              void refreshAdminState();
              void refreshLiveNews(false);
            }}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 hover:border-[#7C3AED] font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${liveNewsLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 hover:border-emerald-500 font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* 5 Icon KPI Cards with Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {[
          {
            label: 'Reader Views',
            value: totals.trackedViews.toLocaleString(),
            sub: `${Object.keys(analytics.articleViews).length} tracked stories`,
            icon: Eye,
            color: '#E1262D',
            series: dailySeries.map((d) => d.views),
          },
          {
            label: 'Reactions & Comments',
            value: totals.totalInteractions.toLocaleString(),
            sub: `${totals.trackedLikes} likes · ${serverComments.length} comments`,
            icon: Heart,
            color: '#16A34A',
            series: dailySeries.map((d) => d.interactions),
          },
          {
            label: 'Promotion Clicks',
            value: totals.totalAdClicks.toLocaleString(),
            sub: `CTR ${totals.ctrPct}% · ${campaigns.filter((c) => c.status === 'active').length} live`,
            icon: MousePointerClick,
            color: '#0D47FF',
            series: dailySeries.map((d) => d.growth),
          },
          {
            label: 'Briefing Subscribers',
            value: subscribers.length.toLocaleString(),
            sub: `${subscribers.filter((s) => s.frequency === 'daily').length} daily · ${subscribers.filter((s) => s.frequency === 'breaking').length} alerts`,
            icon: Mail,
            color: '#D97706',
            series: dailySeries.map((d) => d.growth),
          },
          {
            label: 'Published Dispatches',
            value: publishedArticles.length.toLocaleString(),
            sub: `${auditLogs.length} audit events logged`,
            icon: Layers,
            color: '#7C3AED',
            series: dailySeries.map((d) => d.published),
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    {card.label}
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {card.value}
                  </div>
                </div>
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${card.color}18`, color: card.color }}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                  {card.sub}
                </span>
                <SparklineSvg values={card.series} color={card.color} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Primary Multi-Series Interactive Area & Line Graph */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#7C3AED]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Multi-Series Telemetry &amp; Publishing Curve ({daysCount} Days)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'views', label: 'Reader Views', color: '#E1262D' },
                { key: 'published', label: 'Published', color: '#0D47FF' },
                { key: 'interactions', label: 'Engagement', color: '#16A34A' },
                { key: 'growth', label: 'Clicks & Signups', color: '#D97706' },
              ] as const
            ).map((s) => {
              const active = visibleSeries[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() =>
                    setVisibleSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-neutral-50 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-600 text-neutral-900 dark:text-white'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-400 opacity-60'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Day Readout Bar */}
        {activeDay && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px] tabular-nums">
            <span className="font-bold text-neutral-900 dark:text-white">
              {activeDay.label} ({activeDay.dateKey})
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-[#E1262D] font-bold">Views: {activeDay.views}</span>
              <span className="text-[#0D47FF] dark:text-sky-400 font-bold">
                Published: {activeDay.published}
              </span>
              <span className="text-emerald-600 font-bold">
                Engagement: {activeDay.interactions}
              </span>
              <span className="text-amber-600 font-bold">Clicks/Signups: {activeDay.growth}</span>
            </div>
          </div>
        )}

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[540px] h-60 select-none"
            role="img"
            aria-label="Multi-series reader views, published stories, and engagement chart"
          >
            {/* Horizontal Gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH - frac * plotH;
              const val = Math.round(frac * maxChartVal);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-neutral-200 dark:text-neutral-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-neutral-400 text-[10px] font-mono tabular-nums"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Series Areas & Lines */}
            {visibleSeries.views && (
              <>
                <path d={buildAreaPath((d) => d.views)} fill="#E1262D" fillOpacity={0.1} />
                <path
                  d={buildLinePath((d) => d.views)}
                  fill="none"
                  stroke="#E1262D"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
              </>
            )}
            {visibleSeries.published && (
              <path
                d={buildLinePath((d) => d.published)}
                fill="none"
                stroke="#0D47FF"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            )}
            {visibleSeries.interactions && (
              <path
                d={buildLinePath((d) => d.interactions)}
                fill="none"
                stroke="#16A34A"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            )}
            {visibleSeries.growth && (
              <path
                d={buildLinePath((d) => d.growth)}
                fill="none"
                stroke="#D97706"
                strokeWidth="2"
                strokeDasharray="4 3"
                strokeLinejoin="round"
              />
            )}

            {/* Hover Vertical Guide & Interactive Hit Columns */}
            {dailySeries.map((d, idx) => {
              const x = padL + (idx / Math.max(1, dailySeries.length - 1)) * plotW;
              const colW = plotW / Math.max(1, dailySeries.length);
              const isHovered = hoveredDayIdx === idx;
              const showLabel =
                dailySeries.length <= 14 || idx % 4 === 0 || idx === dailySeries.length - 1;
              return (
                <g key={d.dateKey}>
                  {isHovered && (
                    <line
                      x1={x}
                      x2={x}
                      y1={padT}
                      y2={padT + plotH}
                      stroke="#E1262D"
                      strokeOpacity={0.45}
                      strokeWidth="1.5"
                    />
                  )}
                  {visibleSeries.views && (
                    <circle
                      cx={x}
                      cy={padT + plotH - (d.views / maxChartVal) * plotH}
                      r={isHovered ? 4.5 : 2.5}
                      fill="#E1262D"
                    />
                  )}
                  {visibleSeries.published && (
                    <circle
                      cx={x}
                      cy={padT + plotH - (d.published / maxChartVal) * plotH}
                      r={isHovered ? 4 : 2.2}
                      fill="#0D47FF"
                    />
                  )}
                  {showLabel && (
                    <text
                      x={x}
                      y={svgH - 8}
                      textAnchor="middle"
                      className="fill-neutral-400 text-[9px] font-mono"
                    >
                      {d.label}
                    </text>
                  )}
                  <rect
                    x={x - colW / 2}
                    y={padT}
                    width={colW}
                    height={plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* 2-Column Graph Split: Category Donut + Source Output Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Donut Chart */}
        <div className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Desk Distribution
              </h3>
            </div>
            <div className="inline-flex p-0.5 rounded bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700">
              {(['stories', 'views'] as DonutMetric[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDonutMetric(mode)}
                  className={`px-2 py-1 rounded text-[10px] font-mono uppercase font-bold cursor-pointer ${
                    donutMetric === mode
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {donutSegments.length === 0 ? (
            <div className="py-12 text-center text-neutral-500">
              No {donutMetric === 'views' ? 'tracked views' : 'published stories'} recorded yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex justify-center">
                <svg viewBox="0 0 160 160" className="w-40 h-40">
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="22"
                    className="text-neutral-100 dark:text-neutral-800"
                  />
                  {donutSegments.map((seg, idx) => (
                    <circle
                      key={seg.name}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={hoveredSliceIdx === idx ? 26 : 22}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      transform="rotate(-90 80 80)"
                      className="transition-all duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredSliceIdx(idx)}
                      onMouseLeave={() => setHoveredSliceIdx(null)}
                    />
                  ))}
                  <text
                    x="80"
                    y="75"
                    textAnchor="middle"
                    className="fill-neutral-900 dark:fill-white font-display font-bold text-xl tabular-nums"
                  >
                    {activeSlice ? `${activeSlice.pct}%` : categoryBreakdown.total}
                  </text>
                  <text
                    x="80"
                    y="93"
                    textAnchor="middle"
                    className="fill-neutral-500 text-[9px] font-mono uppercase"
                  >
                    {activeSlice ? activeSlice.name.slice(0, 14) : 'Total'}
                  </text>
                </svg>
              </div>

              <div className="sm:col-span-7 space-y-2">
                {donutSegments.map((seg, idx) => (
                  <button
                    key={seg.name}
                    type="button"
                    onMouseEnter={() => setHoveredSliceIdx(idx)}
                    onMouseLeave={() => setHoveredSliceIdx(null)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left transition-colors cursor-pointer ${
                      hoveredSliceIdx === idx
                        ? 'bg-neutral-100 dark:bg-neutral-800'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-semibold truncate">{seg.name}</span>
                    </span>
                    <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
                      {seg.metric} ({seg.pct}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Source Output Vertical Bar Graph */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                CMS Original vs. Live Wire Source Volume
              </h3>
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {hoveredSourceIdx !== null && sourceChartData[hoveredSourceIdx]
                ? `${sourceChartData[hoveredSourceIdx].label}: ${sourceChartData[hoveredSourceIdx].value} stories`
                : `${articles.length} total dispatches`}
            </span>
          </div>

          <div className="h-52 flex items-end gap-2 sm:gap-3 pt-4 border-b border-neutral-200 dark:border-neutral-800 pb-2">
            {sourceChartData.map((item, idx) => {
              const pct = Math.max(8, Math.round((item.value / maxSourceVal) * 100));
              const isHov = hoveredSourceIdx === idx;
              return (
                <div
                  key={item.label}
                  onMouseEnter={() => setHoveredSourceIdx(idx)}
                  onMouseLeave={() => setHoveredSourceIdx(null)}
                  className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
                >
                  <span className="font-mono text-[10px] font-bold text-neutral-600 dark:text-neutral-300 tabular-nums">
                    {item.value}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-full max-w-[38px] rounded-t transition-opacity ${
                        item.isCms ? 'bg-[#E1262D]' : 'bg-[#0D47FF]'
                      } ${isHov ? 'opacity-100' : 'opacity-85'}`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span
                    className="w-full text-center text-[10px] text-neutral-500 truncate"
                    title={item.label}
                  >
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-neutral-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#E1262D]" />
              <span>CMS Newsroom Dispatches</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0D47FF]" />
              <span>Verified Live RSS Wires</span>
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Analytical Grid: Top Dispatches + Campaigns + Search Terms + Web Vitals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Dispatches Leaderboard */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#F1F5F9] dark:border-neutral-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Top Performing Dispatches
              </h3>
            </div>
            <span className="font-mono text-[10px] uppercase text-slate-400">
              Views · Likes · Read Time
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-neutral-50 dark:bg-neutral-950 font-mono text-[10px] uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="p-3">Dispatch Headline</th>
                  <th className="p-3">Desk</th>
                  <th className="p-3 text-right">Views</th>
                  <th className="p-3 text-right">Likes</th>
                  <th className="p-3 text-right">Read</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {topDispatches.map((row) => (
                  <tr
                    key={row.article.id}
                    className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                  >
                    <td className="p-3 max-w-xs">
                      <button
                        type="button"
                        onClick={() => openArticle(row.article)}
                        className="font-semibold text-neutral-900 dark:text-white hover:text-[#E1262D] text-left line-clamp-1 cursor-pointer inline-flex items-center gap-1"
                      >
                        <span className="truncate">{row.article.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-50" />
                      </button>
                    </td>
                    <td className="p-3 text-neutral-500 whitespace-nowrap">
                      {row.article.category}
                    </td>
                    <td className="p-3 text-right font-mono font-bold tabular-nums">
                      {row.views}
                    </td>
                    <td className="p-3 text-right font-mono text-emerald-600 font-bold tabular-nums">
                      {row.likes}
                    </td>
                    <td className="p-3 text-right font-mono text-neutral-500 tabular-nums whitespace-nowrap">
                      {row.article.readMinutes || 2}m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Stack: Search Queries + Campaigns + Web Vitals */}
        <div className="lg:col-span-5 space-y-6">
          {/* Core Web Vitals */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-emerald-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Core Web Vitals Telemetry
              </h3>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  name: 'LCP',
                  value: webVitals.lcpMs !== null ? `${webVitals.lcpMs}ms` : 'Measured',
                  state:
                    webVitals.lcpMs === null || webVitals.lcpMs <= 2500 ? 'Good' : 'Needs Work',
                  ok: webVitals.lcpMs === null || webVitals.lcpMs <= 2500,
                },
                {
                  name: 'CLS',
                  value: String(webVitals.cls ?? 0),
                  state: (webVitals.cls ?? 0) <= 0.1 ? 'Good' : 'Needs Work',
                  ok: (webVitals.cls ?? 0) <= 0.1,
                },
                {
                  name: 'INP',
                  value: webVitals.inpMs !== null ? `${webVitals.inpMs}ms` : 'Optimal',
                  state:
                    webVitals.inpMs === null || webVitals.inpMs <= 200 ? 'Good' : 'Needs Work',
                  ok: webVitals.inpMs === null || webVitals.inpMs <= 200,
                },
              ].map((m) => (
                <div
                  key={m.name}
                  className="p-3 rounded-xl bg-[#F8F9FD] dark:bg-neutral-950 border border-[#ECEFF5] dark:border-neutral-800"
                >
                  <div className="font-mono text-[10px] text-slate-400">{m.name}</div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {m.value}
                  </div>
                  <div
                    className={`font-mono text-[10px] font-bold mt-0.5 ${
                      m.ok ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {m.state}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Search Demand Tracker */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[#7C3AED]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Reader Search Demand
                </h3>
              </div>
              <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                {topSearches.length} terms
              </span>
            </div>
            {topSearches.length === 0 ? (
              <p className="text-neutral-500 py-2">
                Search terms entered by readers in the utility ribbon will appear here automatically.
              </p>
            ) : (
              <div className="space-y-2">
                {topSearches.map((item) => {
                  const maxTerm = topSearches[0]?.count || 1;
                  return (
                    <div key={item.term} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                          {item.term}
                        </span>
                        <span className="font-mono text-neutral-500 tabular-nums">
                          {item.count} searches
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className="h-full bg-[#0D47FF] rounded-full"
                          style={{
                            width: `${Math.max(8, Math.round((item.count / maxTerm) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Executive Reports Builder & Channel/Device Summary */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Executive Reports Builder &amp; Conversion Summary
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Filter editorial output and reader conversions by desk before exporting
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={reportDesk}
              onChange={(e) => setReportDesk(e.target.value)}
              aria-label="Filter executive report by category desk"
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-semibold text-slate-800 dark:text-white"
            >
              <option value="All Desks">All Desks ({publishedArticles.length})</option>
              {Array.from(new Set(publishedArticles.map((a) => a.category))).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const deskArticles =
                  reportDesk === 'All Desks'
                    ? publishedArticles
                    : publishedArticles.filter((a) => a.category === reportDesk);
                const rows = [
                  ['Headline', 'Category', 'Author', 'Status', 'Views', 'Likes', 'PublishedAt'],
                  ...deskArticles.map((a) => [
                    `"${a.title.replace(/"/g, '""')}"`,
                    a.category,
                    `"${(a.authorName || 'Desk').replace(/"/g, '""')}"`,
                    a.status,
                    Math.max(a.views || 0, analytics.articleViews[a.id] || 0),
                    a.likesCount || 0,
                    a.publishedAt || '',
                  ]),
                ];
                const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], {
                  type: 'text/csv;charset=utf-8;',
                });
                const url = URL.createObjectURL(blob);
                const el = document.createElement('a');
                el.href = url;
                el.download = `iconpostbd-desk-report-${reportDesk.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
                el.click();
                URL.revokeObjectURL(url);
                pushToast('Desk Report Exported', `Downloaded CSV report for ${reportDesk}.`);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Desk CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-[#F1F5F9] dark:border-neutral-800">
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Desk Dispatches</div>
            <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {(reportDesk === 'All Desks'
                ? publishedArticles
                : publishedArticles.filter((a) => a.category === reportDesk)
              ).length}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Bookmarks &amp; Shares</div>
            <div className="text-base font-extrabold text-[#7C3AED] dark:text-violet-400 tabular-nums mt-0.5">
              {((analytics.conversions?.bookmarks || 0) + (analytics.conversions?.shares || 0)).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Device Telemetry</div>
            <div className="text-base font-extrabold text-[#0EA5E9] tabular-nums mt-0.5">
              {(analytics.devices?.desktop || 0)}D · {(analytics.devices?.mobile || 0)}M · {(analytics.devices?.tablet || 0)}T
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Audit Events Logged</div>
            <div className="text-base font-extrabold text-[#10B981] tabular-nums mt-0.5">
              {auditLogs.length}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
