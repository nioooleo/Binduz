import {
  Activity,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe,
  Heart,
  Link2,
  Mail,
  MapPin,
  Megaphone,
  Monitor,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Smartphone,
  Tablet,
  Target,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import {
  AnalyticsLiveEvent,
  SocialAccount,
  SocialPlatform,
  SocialScheduledPost,
} from '../types/newspaper';

function formatEventTypeLabel(type: string): string {
  switch (type) {
    case 'article_view':
      return 'Story Read';
    case 'page_view':
      return 'Session View';
    case 'article_like':
      return 'Story Like';
    case 'article_bookmark':
      return 'Bookmark Save';
    case 'article_share':
      return 'Social Share';
    case 'campaign_click':
      return 'Promo Click';
    case 'campaign_impression':
      return 'Promo View';
    case 'search_query':
      return 'Search Query';
    case 'newsletter_subscribe':
      return 'Subscriber Signup';
    case 'comment_post':
      return 'Reader Comment';
    default:
      return type.replace(/_/g, ' ');
  }
}

function eventAccentClass(type: string): string {
  if (type === 'article_bookmark' || type === 'newsletter_subscribe' || type === 'campaign_click') {
    return 'text-[#10B981] bg-[#10B981]/10';
  }
  if (type === 'article_share' || type === 'article_like' || type === 'comment_post') {
    return 'text-[#7C3AED] dark:text-violet-300 bg-[#F3EEFE] dark:bg-[#7C3AED]/15';
  }
  if (type === 'search_query') {
    return 'text-[#F59E0B] bg-[#F59E0B]/10';
  }
  return 'text-[#0EA5E9] bg-[#0EA5E9]/10';
}

function DeviceIcon({ device }: { device?: string }) {
  if (device === 'mobile') return <Smartphone className="w-3.5 h-3.5 text-[#10B981] shrink-0" />;
  if (device === 'tablet') return <Tablet className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />;
  return <Monitor className="w-3.5 h-3.5 text-[#7C3AED] dark:text-violet-400 shrink-0" />;
}

export function TrackingAudienceHub() {
  const {
    analytics,
    articles,
    publishedArticles,
    campaigns,
    subscribers,
    serverComments,
    webVitals,
    refreshAdminState,
    openArticle,
    pushToast,
  } = useNewspaper();

  const [eventFilter, setEventFilter] = useState<'all' | 'views' | 'conversions' | 'searches'>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'desktop' | 'mobile' | 'tablet'>('all');
  const [campaignFilter, setCampaignFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const devices = analytics.devices || { desktop: 0, mobile: 0, tablet: 0 };
  const totalDeviceHits = devices.desktop + devices.mobile + devices.tablet;

  const conversions = analytics.conversions || {
    bookmarks: 0,
    subscribers: subscribers.length,
    adClicks: analytics.totalAdClicks || 0,
    shares: 0,
    comments: serverComments.length,
  };

  const totalViews =
    analytics.totalViews +
    articles.reduce((sum, a) => sum + (a.views || 0), 0);

  const totalEngagement =
    analytics.totalLikes +
    conversions.bookmarks +
    conversions.shares +
    Math.max(conversions.comments, serverComments.length);

  const totalConversionActions =
    conversions.bookmarks +
    Math.max(conversions.subscribers, subscribers.length) +
    Math.max(conversions.adClicks, analytics.totalAdClicks) +
    conversions.shares;

  const conversionRate =
    totalViews > 0 ? ((totalConversionActions / totalViews) * 100).toFixed(2) : '0.00';

  const recentEvents: AnalyticsLiveEvent[] = useMemo(() => {
    const raw = analytics.recentEvents || [];
    return raw.filter((ev) => {
      if (deviceFilter !== 'all' && (ev.device || 'desktop') !== deviceFilter) return false;
      if (eventFilter === 'views') {
        return ev.type === 'article_view' || ev.type === 'page_view';
      }
      if (eventFilter === 'conversions') {
        return (
          ev.type === 'article_bookmark' ||
          ev.type === 'newsletter_subscribe' ||
          ev.type === 'campaign_click' ||
          ev.type === 'article_share' ||
          ev.type === 'comment_post'
        );
      }
      if (eventFilter === 'searches') {
        return ev.type === 'search_query';
      }
      return true;
    });
  }, [analytics.recentEvents, eventFilter, deviceFilter]);

  const categoryAffinity = useMemo(() => {
    const map = new globalThis.Map<string, number>();
    Object.entries(analytics.categoryViews || {}).forEach(([cat, count]) => {
      map.set(cat, (map.get(cat) || 0) + count);
    });
    publishedArticles.forEach((a) => {
      if (a.views > 0) {
        map.set(a.category, (map.get(a.category) || 0) + a.views);
      }
    });
    const list = Array.from(map.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
    const maxVal = Math.max(1, ...list.map((i) => i.count));
    return list.map((item) => ({ ...item, pct: Math.round((item.count / maxVal) * 100) }));
  }, [analytics.categoryViews, publishedArticles]);

  const subscriberFrequencyStats = useMemo(() => {
    const counts = { daily: 0, weekly: 0, breaking: 0 };
    subscribers.forEach((s) => {
      if (s.frequency === 'weekly') counts.weekly += 1;
      else if (s.frequency === 'breaking') counts.breaking += 1;
      else counts.daily += 1;
    });
    return counts;
  }, [subscribers]);

  const topSearchQueries = useMemo(
    () =>
      Object.entries(analytics.searchTerms || {})
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10),
    [analytics.searchTerms]
  );

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => (campaignFilter === 'all' ? true : c.status === campaignFilter));
  }, [campaigns, campaignFilter]);

  const locationStats = useMemo(() => {
    const loc = analytics.locations || {
      countries: {},
      regions: {},
      cities: {},
      languages: {},
      timezones: {},
    };
    const countries = Object.values(loc.countries || {})
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 8);
    const totalCountryHits = Math.max(
      1,
      countries.reduce((s, c) => s + (c.hits || 0), 0)
    );
    const regions = Object.entries(loc.regions || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const cities = Object.entries(loc.cities || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const languages = Object.entries(loc.languages || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const totalLangHits = Math.max(
      1,
      languages.reduce((s, [, h]) => s + h, 0)
    );
    return {
      countries: countries.map((c) => ({
        ...c,
        pct: Math.round((c.hits / totalCountryHits) * 100),
      })),
      regions,
      cities,
      languages: languages.map(([lang, hits]) => ({
        lang,
        hits,
        pct: Math.round((hits / totalLangHits) * 100),
      })),
      totalGeoTracked: countries.reduce((s, c) => s + (c.hits || 0), 0),
    };
  }, [analytics.locations]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await refreshAdminState();
    setRefreshing(false);
    pushToast('Telemetry Synced', 'Real-time tracking, conversions & device metrics refreshed.');
  };

  const handleExportTrackingReport = (format: 'csv' | 'json') => {
    const payload = {
      generatedAt: new Date().toISOString(),
      summary: {
        totalViews,
        totalEngagement,
        totalConversionActions,
        conversionRatePct: Number(conversionRate),
      },
      devices,
      conversions,
      channels: analytics.channels || {},
      locations: analytics.locations || {
        countries: {},
        regions: {},
        cities: {},
        languages: {},
        timezones: {},
      },
      webVitals,
      categoryAffinity,
      topSearchQueries: topSearchQueries.map(([term, count]) => ({ term, count })),
      campaigns: filteredCampaigns.map((c) => ({
        id: c.id,
        title: c.title,
        sponsor: c.sponsor,
        placement: c.placement,
        status: c.status,
        clicks: c.clicks,
      })),
    };

    const content =
      format === 'json'
        ? JSON.stringify(payload, null, 2)
        : [
            'Metric,Value',
            `Total Views,${totalViews}`,
            `Total Engagement,${totalEngagement}`,
            `Total Conversions,${totalConversionActions}`,
            `Conversion Rate %,${conversionRate}`,
            `Desktop Hits,${devices.desktop}`,
            `Mobile Hits,${devices.mobile}`,
            `Tablet Hits,${devices.tablet}`,
            `Bookmarks,${conversions.bookmarks}`,
            `Shares,${conversions.shares}`,
            `Ad Clicks,${Math.max(conversions.adClicks, analytics.totalAdClicks)}`,
            `Subscribers,${Math.max(conversions.subscribers, subscribers.length)}`,
            `Comments,${Math.max(conversions.comments, serverComments.length)}`,
            ...locationStats.countries.map((c) => `Country: ${c.name} (${c.code}),${c.hits}`),
            ...locationStats.languages.map((l) => `Language: ${l.lang},${l.hits}`),
          ].join('\n');

    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-tracking-report-${new Date().toISOString().slice(0, 10)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Report Downloaded', `Exported tracking & audience report as ${format.toUpperCase()}.`);
  };

  const deviceBreakdownRows = [
    {
      key: 'desktop',
      label: 'Desktop Workstations',
      count: devices.desktop,
      pct: totalDeviceHits > 0 ? Math.round((devices.desktop / totalDeviceHits) * 100) : 0,
      color: '#7C3AED',
      icon: Monitor,
    },
    {
      key: 'mobile',
      label: 'Mobile Devices',
      count: devices.mobile,
      pct: totalDeviceHits > 0 ? Math.round((devices.mobile / totalDeviceHits) * 100) : 0,
      color: '#10B981',
      icon: Smartphone,
    },
    {
      key: 'tablet',
      label: 'Tablets & e-Readers',
      count: devices.tablet,
      pct: totalDeviceHits > 0 ? Math.round((devices.tablet / totalDeviceHits) * 100) : 0,
      color: '#F59E0B',
      icon: Tablet,
    },
  ];

  const funnelStages = [
    {
      label: 'Story & Session Views',
      value: totalViews,
      pct: 100,
      color: '#0EA5E9',
      icon: Activity,
    },
    {
      label: 'Likes & Discussions',
      value: analytics.totalLikes + Math.max(conversions.comments, serverComments.length),
      pct:
        totalViews > 0
          ? Math.min(
              100,
              Math.round(
                ((analytics.totalLikes + Math.max(conversions.comments, serverComments.length)) /
                  totalViews) *
                  100
              )
            )
          : 0,
      color: '#7C3AED',
      icon: Heart,
    },
    {
      label: 'Saved Bookmarks',
      value: conversions.bookmarks,
      pct:
        totalViews > 0
          ? Math.min(100, Math.round((conversions.bookmarks / totalViews) * 100))
          : 0,
      color: '#F59E0B',
      icon: Bookmark,
    },
    {
      label: 'Social Shares',
      value: conversions.shares,
      pct:
        totalViews > 0 ? Math.min(100, Math.round((conversions.shares / totalViews) * 100)) : 0,
      color: '#6366F1',
      icon: Share2,
    },
    {
      label: 'Promo Clicks & Subscribers',
      value:
        Math.max(conversions.adClicks, analytics.totalAdClicks) +
        Math.max(conversions.subscribers, subscribers.length),
      pct:
        totalViews > 0
          ? Math.min(
              100,
              Math.round(
                ((Math.max(conversions.adClicks, analytics.totalAdClicks) +
                  Math.max(conversions.subscribers, subscribers.length)) /
                  totalViews) *
                  100
              )
            )
          : 0,
      color: '#10B981',
      icon: Target,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-violet-400">
            <Activity className="w-3.5 h-3.5" />
            <span>Real-Time Tracking, Conversions &amp; Audience Insights</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
            Live Reader Telemetry, Devices &amp; Campaign Attribution
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F6F7FB] dark:bg-neutral-900 text-slate-800 dark:text-white font-semibold hover:border-[#7C3AED] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#7C3AED]' : ''}`} />
            <span>Sync Telemetry</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportTrackingReport('csv')}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportTrackingReport('json')}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-neutral-400">
            <span>Tracked Events</span>
            <Activity className="w-4 h-4 text-[#0EA5E9]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totalViews.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[#10B981] font-semibold tabular-nums">
            {recentEvents.length} recent events buffered
          </div>
        </div>

        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-neutral-400">
            <span>Engagement Actions</span>
            <Heart className="w-4 h-4 text-[#FB7185]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totalEngagement.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400 tabular-nums">
            Likes, comments, shares &amp; saves
          </div>
        </div>

        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-neutral-400">
            <span>Conversion Actions</span>
            <Target className="w-4 h-4 text-[#7C3AED]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totalConversionActions.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[#7C3AED] dark:text-violet-400 font-semibold tabular-nums">
            {conversionRate}% conversion rate
          </div>
        </div>

        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-neutral-400">
            <span>Device Telemetry Hits</span>
            <Monitor className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totalDeviceHits.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400 tabular-nums">
            {devices.desktop} desktop · {devices.mobile} mobile · {devices.tablet} tablet
          </div>
        </div>
      </div>

      {/* Main Grid: Live Event Stream + Device/Conversion Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Real-Time Event Tracking Stream */}
        <div className="xl:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Real-Time Tracking Stream
              </h3>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Live reader interactions, bookmarks, searches, shares &amp; promo clicks
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex items-center bg-[#F6F7FB] dark:bg-neutral-900 p-1 rounded-xl border border-[#ECEFF5] dark:border-neutral-800">
                {(['all', 'views', 'conversions', 'searches'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEventFilter(mode)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold capitalize cursor-pointer whitespace-nowrap ${
                      eventFilter === mode
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <select
                value={deviceFilter}
                onChange={(e) => setDeviceFilter(e.target.value as 'all' | 'desktop' | 'mobile' | 'tablet')}
                aria-label="Filter stream by device"
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 text-xs font-semibold text-slate-700 dark:text-neutral-200"
              >
                <option value="all">All Devices</option>
                <option value="desktop">Desktop</option>
                <option value="mobile">Mobile</option>
                <option value="tablet">Tablet</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9] dark:divide-neutral-800 max-h-[420px] overflow-y-auto pr-1">
            {recentEvents.map((ev) => (
              <div
                key={ev.id}
                className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 p-1.5 rounded-lg bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                    <DeviceIcon device={ev.device} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${eventAccentClass(
                          ev.type
                        )}`}
                      >
                        {formatEventTypeLabel(ev.type)}
                      </span>
                      {ev.category && (
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                          {ev.category}
                        </span>
                      )}
                      {ev.channel && (
                        <span className="text-[10px] font-mono text-slate-400">
                          via {ev.channel}
                        </span>
                      )}
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-neutral-100 mt-1 truncate max-w-[440px]">
                      {ev.label || 'Editorial session action'}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                  {new Date(ev.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
              </div>
            ))}
            {recentEvents.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-neutral-400">
                No telemetry events match the active filter yet. Open a story, search, or bookmark on the public site to record live reader activity.
              </div>
            )}
          </div>
        </div>

        {/* Devices Breakdown & Conversion Funnel */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Device Distribution &amp; Web Vitals
              </h3>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {totalDeviceHits} hits
              </span>
            </div>
            <div className="space-y-3">
              {deviceBreakdownRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.key} className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-neutral-200">
                        <Icon className="w-3.5 h-3.5 text-slate-400" />
                        {row.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {row.count.toLocaleString()} ({row.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F1F4FA] dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(row.pct, row.count > 0 ? 4 : 0)}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#F1F5F9] dark:border-neutral-800 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">LCP</div>
                <div className="font-mono font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {webVitals.lcpMs !== null ? `${webVitals.lcpMs}ms` : 'Measuring'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">CLS</div>
                <div className="font-mono font-extrabold text-[#10B981] mt-0.5 tabular-nums">
                  {(webVitals.cls ?? 0).toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">INP</div>
                <div className="font-mono font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {webVitals.inpMs !== null ? `${webVitals.inpMs}ms` : 'Measuring'}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Conversion Tracking Funnel
              </h3>
              <span className="text-[11px] font-bold text-[#7C3AED] dark:text-violet-400 tabular-nums">
                {conversionRate}% overall
              </span>
            </div>
            <div className="space-y-3">
              {funnelStages.map((stage) => {
                const Icon = stage.icon;
                return (
                  <div key={stage.label} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-neutral-200">
                        <Icon className="w-3.5 h-3.5 text-slate-400" />
                        {stage.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {stage.value.toLocaleString()} ({stage.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F1F4FA] dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(stage.pct, stage.value > 0 ? 4 : 0)}%`,
                          backgroundColor: stage.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Audience Insights & Search Demand */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#7C3AED]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Audience Category Affinity
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {subscribers.length} subscribers
            </span>
          </div>
          <div className="space-y-2.5">
            {categoryAffinity.map((row) => (
              <div key={row.category} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-neutral-200 truncate">
                    {row.category}
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {row.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#F1F4FA] dark:bg-neutral-800 overflow-hidden">
                  <div className="h-full rounded-full bg-[#7C3AED]" style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
            {categoryAffinity.length === 0 && (
              <p className="text-xs text-slate-500">Category read affinity populates as readers browse dispatches.</p>
            )}
          </div>

          <div className="pt-3 border-t border-[#F1F5F9] dark:border-neutral-800 grid grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Daily Digest</div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {subscriberFrequencyStats.daily}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Weekly Edition</div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {subscriberFrequencyStats.weekly}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Breaking Alerts</div>
              <div className="text-sm font-extrabold text-[#E1262D] tabular-nums mt-0.5">
                {subscriberFrequencyStats.breaking}
              </div>
            </div>
          </div>
        </div>

        {/* Search Demand & Campaign Tracking */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#10B981]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Campaign Attribution &amp; Click Tracking
                </h3>
              </div>
              <div className="inline-flex items-center gap-1 bg-[#F6F7FB] dark:bg-neutral-900 p-1 rounded-xl border border-[#ECEFF5] dark:border-neutral-800 text-xs">
                <Filter className="w-3 h-3 text-slate-400 ml-1.5" />
                {(['all', 'active', 'paused'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCampaignFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                      campaignFilter === st
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-slate-600 dark:text-neutral-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#F1F5F9] dark:border-neutral-800 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Campaign / Sponsor</th>
                    <th className="py-2 pr-3">Placement</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Tracked Clicks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-neutral-800">
                  {filteredCampaigns.map((camp) => (
                    <tr key={camp.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900 dark:text-white">{camp.title}</div>
                        <div className="text-[11px] text-slate-500">{camp.sponsor}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">
                        {camp.placement}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`text-[11px] font-bold capitalize ${
                            camp.status === 'active' ? 'text-[#10B981]' : 'text-amber-500'
                          }`}
                        >
                          {camp.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {(camp.clicks || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {filteredCampaigns.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        No promotion campaigns match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[#F59E0B]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Live Reader Search Intent
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Top {topSearchQueries.length} queries
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {topSearchQueries.map(([term, count]) => (
                <div
                  key={term}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800"
                >
                  <span className="font-semibold text-slate-800 dark:text-neutral-200 truncate pr-2">
                    {term}
                  </span>
                  <span className="font-mono font-bold text-[#7C3AED] dark:text-violet-400 tabular-nums shrink-0">
                    {count}×
                  </span>
                </div>
              ))}
              {topSearchQueries.length === 0 && (
                <p className="text-slate-500 col-span-2">
                  Reader search queries will appear automatically as visitors search stories.
                </p>
              )}
            </div>
            {publishedArticles[0] && (
              <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 border-t border-[#F1F5F9] dark:border-neutral-800">
                <span className="truncate">Top Story: {publishedArticles[0].title}</span>
                <button
                  type="button"
                  onClick={() => openArticle(publishedArticles[0])}
                  className="inline-flex items-center gap-1 font-bold text-[#7C3AED] hover:underline shrink-0 cursor-pointer"
                >
                  <MousePointerClick className="w-3 h-3" />
                  <span>Inspect Story</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Audience Location, Region & Language Demographics */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#0EA5E9]">
              <MapPin className="w-3.5 h-3.5" />
              <span>Location Analytics &amp; Demographics</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
              Reader Countries, Regions, Cities &amp; Language Distribution
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {locationStats.totalGeoTracked.toLocaleString()} geo-attributed hits
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 text-xs">
          {/* Countries */}
          <div className="space-y-2.5 p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800">
            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>Top Countries</span>
              <span className="font-mono text-[10px] text-slate-400">{locationStats.countries.length}</span>
            </div>
            <div className="space-y-2">
              {locationStats.countries.map((c) => (
                <div key={c.code || c.name} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-neutral-200 truncate">
                      {c.name} <span className="font-mono text-[10px] text-slate-400">({c.code})</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {c.hits} ({c.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white dark:bg-neutral-800 overflow-hidden">
                    <div className="h-full rounded-full bg-[#0EA5E9]" style={{ width: `${Math.max(6, c.pct)}%` }} />
                  </div>
                </div>
              ))}
              {locationStats.countries.length === 0 && (
                <p className="text-slate-500 text-[11px]">Country distribution populates automatically from visitor sessions.</p>
              )}
            </div>
          </div>

          {/* Regions */}
          <div className="space-y-2.5 p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800">
            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>Global Regions</span>
              <span className="font-mono text-[10px] text-slate-400">{locationStats.regions.length}</span>
            </div>
            <div className="space-y-2">
              {locationStats.regions.map(([region, hits]) => (
                <div key={region} className="flex items-center justify-between py-1 border-b last:border-b-0 border-slate-200/70 dark:border-neutral-800">
                  <span className="font-semibold text-slate-700 dark:text-neutral-200 truncate">{region}</span>
                  <span className="font-mono font-bold text-[#7C3AED] dark:text-violet-400 tabular-nums">{hits}</span>
                </div>
              ))}
              {locationStats.regions.length === 0 && (
                <p className="text-slate-500 text-[11px]">Regional telemetry updates in real time on reader visits.</p>
              )}
            </div>
          </div>

          {/* Cities */}
          <div className="space-y-2.5 p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800">
            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>Active Cities / Metro</span>
              <span className="font-mono text-[10px] text-slate-400">{locationStats.cities.length}</span>
            </div>
            <div className="space-y-2">
              {locationStats.cities.map(([city, hits]) => (
                <div key={city} className="flex items-center justify-between py-1 border-b last:border-b-0 border-slate-200/70 dark:border-neutral-800">
                  <span className="font-semibold text-slate-700 dark:text-neutral-200 truncate">{city}</span>
                  <span className="font-mono font-bold text-[#10B981] tabular-nums">{hits}</span>
                </div>
              ))}
              {locationStats.cities.length === 0 && (
                <p className="text-slate-500 text-[11px]">City-level reader activity appears here automatically.</p>
              )}
            </div>
          </div>

          {/* Languages */}
          <div className="space-y-2.5 p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800">
            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>Reader Languages</span>
              <span className="font-mono text-[10px] text-slate-400">{locationStats.languages.length}</span>
            </div>
            <div className="space-y-2">
              {locationStats.languages.map((item) => (
                <div key={item.lang} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold uppercase text-slate-700 dark:text-neutral-200">
                      {item.lang}
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {item.hits} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white dark:bg-neutral-800 overflow-hidden">
                    <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${Math.max(6, item.pct)}%` }} />
                  </div>
                </div>
              ))}
              {locationStats.languages.length === 0 && (
                <p className="text-slate-500 text-[11px]">Browser &amp; edition language demographics populate on visit.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SocialMediaHub() {
  const {
    analytics,
    publishedArticles,
    siteSettings,
    socialAccounts,
    socialPosts,
    saveSocialAccount,
    deleteSocialAccount,
    saveSocialPost,
    deleteSocialPost,
    publishSocialPost,
    permissions,
    trackShareEvent,
    testEditorialWebhook,
    pushToast,
    openArticle,
  } = useNewspaper();

  const [selectedArticleId, setSelectedArticleId] = useState<string>(publishedArticles[0]?.id || '');
  const [targetChannel, setTargetChannel] = useState<
    'X (Twitter)' | 'Facebook' | 'LinkedIn' | 'Newsletter' | 'WhatsApp'
  >('X (Twitter)');
  const [customCaption, setCustomCaption] = useState('');
  const [articleSearch, setArticleSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [broadcasting, setBroadcasting] = useState(false);

  // Connected Social Accounts state
  const [acctPlatform, setAcctPlatform] = useState<SocialPlatform>('X');
  const [acctHandle, setAcctHandle] = useState('');
  const [acctUrl, setAcctUrl] = useState('');
  const [acctFollowers, setAcctFollowers] = useState('');
  const [acctAutoShare, setAcctAutoShare] = useState(true);
  const [savingAccount, setSavingAccount] = useState(false);

  // Scheduled Social Queue state
  const [queuePlatform, setQueuePlatform] = useState<SocialPlatform | 'All Connected'>('X');
  const [queueHeadline, setQueueHeadline] = useState('');
  const [queueCaption, setQueueCaption] = useState('');
  const [queueTargetUrl, setQueueTargetUrl] = useState('');
  const [queueUtmCampaign, setQueueUtmCampaign] = useState('newsroom-dispatch');
  const [queueScheduledAt, setQueueScheduledAt] = useState('');
  const [queueStatus, setQueueStatus] = useState<'draft' | 'scheduled' | 'published'>('scheduled');
  const [savingQueuePost, setSavingQueuePost] = useState(false);

  const canEditSocial = Boolean(
    permissions.canManageSocial ||
      permissions.canEditAll ||
      permissions.canManageAds ||
      permissions.canConfigureSettings
  );

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return publishedArticles
      .filter((a) => !q || a.title.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))
      .slice(0, 30);
  }, [publishedArticles, articleSearch]);

  const selectedArticle =
    publishedArticles.find((a) => a.id === selectedArticleId) || publishedArticles[0] || null;

  const channelEntries = useMemo(() => {
    const raw = analytics.channels || {};
    const defaults = ['Direct', 'Search', 'X (Twitter)', 'Facebook', 'LinkedIn', 'Newsletter', 'RSS Wire'];
    const merged = new globalThis.Map<string, number>();
    defaults.forEach((d) => merged.set(d, raw[d] || 0));
    Object.entries(raw).forEach(([k, v]) => merged.set(k, v));
    const list = Array.from(merged.entries()).map(([channel, hits]) => ({ channel, hits }));
    const maxHits = Math.max(1, ...list.map((l) => l.hits));
    return list
      .sort((a, b) => b.hits - a.hits)
      .map((item) => ({
        ...item,
        pct: Math.round((item.hits / maxHits) * 100),
      }));
  }, [analytics.channels]);

  const shareUrl = useMemo(() => {
    if (!selectedArticle) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://iconpostbd.news';
    const utmMap: Record<string, string> = {
      'X (Twitter)': 'twitter',
      Facebook: 'facebook',
      LinkedIn: 'linkedin',
      Newsletter: 'newsletter',
      WhatsApp: 'whatsapp',
    };
    return `${origin}/?article=${encodeURIComponent(selectedArticle.slug)}&utm_source=${
      utmMap[targetChannel] || 'social'
    }&utm_medium=social`;
  }, [selectedArticle, targetChannel]);

  const composedMessage = useMemo(() => {
    if (!selectedArticle) return '';
    const tags = (selectedArticle.tags || [])
      .slice(0, 3)
      .map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, '')}`)
      .filter((t) => t.length > 1)
      .join(' ');
    return (
      customCaption.trim() ||
      `${selectedArticle.title}\n\n${selectedArticle.excerpt.slice(0, 140)}...\n\nRead full dispatch: ${shareUrl}${
        tags ? `\n${tags}` : ''
      }`
    );
  }, [selectedArticle, customCaption, shareUrl]);

  const handleCopy = async (text: string, key: string, recordShare = false) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      if (recordShare && selectedArticle) {
        trackShareEvent(selectedArticle, targetChannel);
      }
      pushToast('Copied to Clipboard', recordShare ? `Tracked ${targetChannel} share link copied.` : 'Dispatch copy ready.');
    } catch {
      pushToast('Clipboard Unavailable', 'Copy the generated UTM link manually from the field.');
    }
  };

  const handleTriggerWebhookShare = async () => {
    if (!selectedArticle) return;
    trackShareEvent(selectedArticle, targetChannel);
    if (siteSettings.webhookUrl) {
      setBroadcasting(true);
      const res = await testEditorialWebhook(siteSettings.webhookUrl);
      setBroadcasting(false);
      pushToast(
        res.ok ? 'Webhook Social Trigger Sent' : 'Share Recorded Locally',
        res.ok
          ? `Dispatched ${selectedArticle.title.slice(0, 50)} to automation webhook.`
          : res.error || 'Tracked locally in channel analytics.'
      );
    } else {
      pushToast('Social Share Logged', `${targetChannel} distribution recorded in analytics.`);
    }
  };

  const externalIntentHref = useMemo(() => {
    if (!selectedArticle || !shareUrl) return '#';
    const text = encodeURIComponent(selectedArticle.title);
    const url = encodeURIComponent(shareUrl);
    if (targetChannel === 'X (Twitter)') return `https://twitter.com/intent/tweet?text=${text}&url=${url}`;
    if (targetChannel === 'Facebook') return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    if (targetChannel === 'LinkedIn') return `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
    if (targetChannel === 'WhatsApp') return `https://wa.me/?text=${text}%20${url}`;
    return `mailto:?subject=${text}&body=${encodeURIComponent(composedMessage)}`;
  }, [selectedArticle, shareUrl, targetChannel, composedMessage]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-violet-400">
            <Share2 className="w-3.5 h-3.5" />
            <span>Social Media Distribution &amp; Referral Attribution</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
            Multi-Channel Sharing, UTM Link Builder &amp; Traffic Sources
          </h2>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Total Shares Logged</div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
              {(analytics.conversions?.shares || 0).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Active Channels</div>
            <div className="text-lg font-extrabold text-[#10B981] tabular-nums">
              {channelEntries.filter((c) => c.hits > 0).length}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Channel Acquisition Breakdown */}
        <div className="xl:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0EA5E9]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Referral &amp; Social Channels
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">UTM + Referrer</span>
          </div>

          <div className="space-y-3">
            {channelEntries.map((item) => (
              <div key={item.channel} className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-neutral-200">
                    {item.channel}
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {item.hits.toLocaleString()} hits
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F1F4FA] dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#0EA5E9]"
                    style={{ width: `${Math.max(item.pct, item.hits > 0 ? 5 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#F1F5F9] dark:border-neutral-800 text-xs text-slate-500 dark:text-neutral-400 space-y-1">
            <div className="font-bold text-slate-800 dark:text-neutral-200 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Automatic Attribution Active</span>
            </div>
            <p>
              Every visitor arriving with <code className="font-mono">?utm_source=</code> or a social referrer is automatically attributed here and in the real-time tracking stream.
            </p>
          </div>
        </div>

        {/* Right: Social Post Composer & UTM Link Generator */}
        <div className="xl:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Social Dispatch Composer &amp; UTM Link Builder
              </h3>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Build tracked distribution links for any published dispatch
              </p>
            </div>
            {selectedArticle && (
              <button
                type="button"
                onClick={() => openArticle(selectedArticle)}
                className="text-xs font-bold text-[#7C3AED] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Preview Story</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Filter Published Stories
              </label>
              <input
                type="search"
                value={articleSearch}
                onChange={(e) => setArticleSearch(e.target.value)}
                placeholder="Search headline or desk..."
                className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 text-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Target Social Channel
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['X (Twitter)', 'Facebook', 'LinkedIn', 'WhatsApp', 'Newsletter'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setTargetChannel(ch)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      targetChannel === ch
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[#F6F7FB] dark:bg-neutral-900 text-slate-700 dark:text-neutral-300 border border-[#ECEFF5] dark:border-neutral-800'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="text-xs">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Select Story Dispatch
            </label>
            <select
              value={selectedArticle?.id || ''}
              onChange={(e) => {
                setSelectedArticleId(e.target.value);
                setCustomCaption('');
              }}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-semibold text-slate-900 dark:text-white"
            >
              {filteredArticles.map((art) => (
                <option key={art.id} value={art.id}>
                  [{art.category}] {art.title}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Tracked UTM Share URL
            </label>
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-mono text-[11px] text-slate-700 dark:text-neutral-300 truncate">
                <Link2 className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span className="truncate">{shareUrl}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(shareUrl, 'url', true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'url' ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Tracked URL</span>
              </button>
            </div>
          </div>

          <div className="text-xs">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Social Caption &amp; Hashtags
            </label>
            <textarea
              rows={4}
              value={customCaption || composedMessage}
              onChange={(e) => setCustomCaption(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 text-slate-800 dark:text-white leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9] dark:border-neutral-800 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(composedMessage, 'caption', true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F6F7FB] dark:bg-neutral-900 text-slate-800 dark:text-white font-semibold hover:border-[#7C3AED] cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'caption' ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Post Copy</span>
              </button>

              <a
                href={externalIntentHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (selectedArticle) trackShareEvent(selectedArticle, targetChannel);
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold whitespace-nowrap"
              >
                {targetChannel === 'Newsletter' ? (
                  <Mail className="w-3.5 h-3.5" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
                <span>Open {targetChannel} Share</span>
              </a>
            </div>

            <button
              type="button"
              disabled={broadcasting || !selectedArticle}
              onClick={() => void handleTriggerWebhookShare()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{broadcasting ? 'Sending...' : 'Log & Broadcast Webhook'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Connected Social Accounts & Scheduled Social Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Connected Accounts Manager */}
        <div className="xl:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Connected Social Accounts ({socialAccounts.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Manage official publication channels &amp; auto-share rules
              </p>
            </div>
          </div>

          {canEditSocial && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!acctHandle.trim()) return;
                setSavingAccount(true);
                const ok = await saveSocialAccount({
                  platform: acctPlatform,
                  handle: acctHandle.trim(),
                  profileUrl: acctUrl.trim() || undefined,
                  followersCount: Number(acctFollowers) || 0,
                  autoShareOnPublish: acctAutoShare,
                  status: 'connected',
                });
                setSavingAccount(false);
                if (ok) {
                  setAcctHandle('');
                  setAcctUrl('');
                  setAcctFollowers('');
                }
              }}
              className="p-3.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800 space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={acctPlatform}
                  onChange={(e) => setAcctPlatform(e.target.value as SocialPlatform)}
                  aria-label="Social account platform"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-semibold"
                >
                  {(['X', 'Facebook', 'LinkedIn', 'Instagram', 'YouTube', 'Telegram', 'WhatsApp'] as const).map(
                    (p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    )
                  )}
                </select>
                <input
                  type="text"
                  required
                  value={acctHandle}
                  onChange={(e) => setAcctHandle(e.target.value)}
                  placeholder="@handle or Page name"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="url"
                  value={acctUrl}
                  onChange={(e) => setAcctUrl(e.target.value)}
                  placeholder="https://... (optional)"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-mono text-[11px]"
                />
                <input
                  type="number"
                  min={0}
                  value={acctFollowers}
                  onChange={(e) => setAcctFollowers(e.target.value)}
                  placeholder="Followers (e.g. 12500)"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={acctAutoShare}
                    onChange={(e) => setAcctAutoShare(e.target.checked)}
                  />
                  <span>Auto-share on publish</span>
                </label>
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingAccount ? 'Connecting...' : 'Connect Account'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {socialAccounts.map((acc: SocialAccount) => (
              <div
                key={acc.id}
                className="p-3 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#7C3AED]/10 text-[#6D28D9] dark:text-violet-300 font-mono font-bold text-[10px]">
                      {acc.platform}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {acc.handle}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {(acc.followersCount || 0).toLocaleString()} followers ·{' '}
                    {acc.autoShareOnPublish ? 'Auto-share ON' : 'Manual only'}
                  </div>
                </div>
                {canEditSocial && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void saveSocialAccount({
                          ...acc,
                          status: acc.status === 'connected' ? 'paused' : 'connected',
                        })
                      }
                      className={`px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                        acc.status === 'connected'
                          ? 'bg-[#10B981]/15 text-[#059669]'
                          : 'bg-amber-500/15 text-amber-600'
                      }`}
                    >
                      {acc.status}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSocialAccount(acc.id)}
                      aria-label={`Remove ${acc.handle}`}
                      className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {socialAccounts.length === 0 && (
              <p className="text-center py-6 text-slate-500">
                No social channels connected yet. Connect X, Facebook, LinkedIn, or WhatsApp above.
              </p>
            )}
          </div>
        </div>

        {/* Scheduled Social Posts Queue */}
        <div className="xl:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Scheduled &amp; Published Social Queue ({socialPosts.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Schedule social dispatches, track UTM campaigns &amp; publish immediately
              </p>
            </div>
            {selectedArticle && canEditSocial && (
              <button
                type="button"
                onClick={() => {
                  setQueueHeadline(selectedArticle.title);
                  setQueueCaption(composedMessage);
                  setQueueTargetUrl(shareUrl);
                }}
                className="text-[11px] font-bold text-[#7C3AED] hover:underline cursor-pointer"
              >
                Fill from Selected Story
              </button>
            )}
          </div>

          {canEditSocial && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!queueHeadline.trim() || !queueCaption.trim()) return;
                setSavingQueuePost(true);
                const ok = await saveSocialPost({
                  platform: queuePlatform,
                  articleId: selectedArticle?.id,
                  headline: queueHeadline.trim(),
                  caption: queueCaption.trim(),
                  targetUrl: queueTargetUrl.trim() || shareUrl || undefined,
                  utmCampaign: queueUtmCampaign.trim() || undefined,
                  scheduledAt: queueScheduledAt || undefined,
                  status: queueStatus,
                });
                setSavingQueuePost(false);
                if (ok) {
                  setQueueHeadline('');
                  setQueueCaption('');
                  setQueueTargetUrl('');
                  setQueueScheduledAt('');
                }
              }}
              className="p-3.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={queuePlatform}
                  onChange={(e) => setQueuePlatform(e.target.value as SocialPlatform | 'All Connected')}
                  aria-label="Queue target platform"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-semibold"
                >
                  <option value="All Connected">All Connected</option>
                  <option value="X">X (Twitter)</option>
                  <option value="Facebook">Facebook</option>
                  <option value="LinkedIn">LinkedIn</option>
                  <option value="Instagram">Instagram</option>
                  <option value="YouTube">YouTube</option>
                  <option value="Telegram">Telegram</option>
                  <option value="WhatsApp">WhatsApp</option>
                </select>
                <select
                  value={queueStatus}
                  onChange={(e) => setQueueStatus(e.target.value as 'draft' | 'scheduled' | 'published')}
                  aria-label="Queue post status"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-semibold"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="draft">Draft</option>
                  <option value="published">Publish Now</option>
                </select>
                <input
                  type="datetime-local"
                  value={queueScheduledAt}
                  onChange={(e) => setQueueScheduledAt(e.target.value)}
                  aria-label="Schedule date and time"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-mono text-[11px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={queueHeadline}
                  onChange={(e) => setQueueHeadline(e.target.value)}
                  placeholder="Social campaign / story headline"
                  className="sm:col-span-2 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800"
                />
                <input
                  type="text"
                  value={queueUtmCampaign}
                  onChange={(e) => setQueueUtmCampaign(e.target.value)}
                  placeholder="utm_campaign slug"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-mono text-[11px]"
                />
              </div>

              <textarea
                rows={2}
                required
                value={queueCaption}
                onChange={(e) => setQueueCaption(e.target.value)}
                placeholder="Social post caption, hashtags, and call-to-action..."
                className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={queueTargetUrl}
                  onChange={(e) => setQueueTargetUrl(e.target.value)}
                  placeholder="Target URL (defaults to tracked UTM link)"
                  className="flex-1 min-w-[200px] min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 font-mono text-[11px]"
                />
                <button
                  type="submit"
                  disabled={savingQueuePost}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{savingQueuePost ? 'Queuing...' : 'Queue Social Post'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {socialPosts.map((post: SocialScheduledPost) => (
              <div
                key={post.id}
                className="p-3.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#0EA5E9]/10 text-[#0284C7] font-mono font-bold text-[10px]">
                      {post.platform}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] uppercase ${
                        post.status === 'published'
                          ? 'bg-[#10B981]/15 text-[#059669]'
                          : post.status === 'scheduled'
                            ? 'bg-amber-500/15 text-amber-600'
                            : 'bg-slate-200 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300'
                      }`}
                    >
                      {post.status}
                    </span>
                    {post.scheduledAt && post.status === 'scheduled' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500">
                        <Clock className="w-3 h-3" />
                        {new Date(post.scheduledAt).toLocaleString()}
                      </span>
                    )}
                    {post.utmCampaign && (
                      <span className="text-[10px] font-mono text-slate-400">
                        utm:{post.utmCampaign}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white line-clamp-1">
                    {post.headline}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-neutral-300 line-clamp-2">
                    {post.caption}
                  </p>
                </div>
                {canEditSocial && (
                  <div className="flex items-center gap-2 shrink-0">
                    {post.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => void publishSocialPost(post.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white font-bold text-[11px] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Publish Now</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteSocialPost(post.id)}
                      aria-label={`Delete scheduled post ${post.headline}`}
                      className="text-slate-400 hover:text-rose-500 p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {socialPosts.length === 0 && (
              <p className="text-center py-6 text-slate-500">
                No scheduled social dispatches in the queue yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
