import {
  Activity,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  FilePlus2,
  Flame,
  Globe,
  Image as ImageIcon,
  Layout,
  Lock,
  Megaphone,
  MessageSquare,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Rss,
  Send,
  Server,
  Share2,
  Sliders,
  Target,
  TrendingDown,
  TrendingUp,
  Upload,
  UserPlus,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { ArticleStatus, CategoryName, RolePermissionSet } from '../types/newspaper';

export type DashboardOverviewTabId =
  | 'overview'
  | 'analytics'
  | 'tracking'
  | 'social'
  | 'desk'
  | 'wires'
  | 'pages'
  | 'sections'
  | 'appearance'
  | 'media'
  | 'ads'
  | 'moderation'
  | 'subscribers'
  | 'automation'
  | 'seo'
  | 'system'
  | 'governance'
  | 'profile';

interface DashboardOverviewProps {
  availableTabIds: DashboardOverviewTabId[];
  onSelectTab: (tab: DashboardOverviewTabId) => void;
  onOpenNewComposer: () => void;
  onOpenProofreadQueue: () => void;
  onExportBackup: () => void;
  workflowCounts: Record<ArticleStatus, number>;
  categoryCounts: Array<[string, number]>;
  categoryOptions: string[];
  overviewSevenDaySeries: Array<{
    key: string;
    label: string;
    views: number;
    published: number;
    engagement: number;
  }>;
  totalAdClicks: number;
}

interface LiveMarketMini {
  btcPriceUsd: number | null;
  btcChangePct: number | null;
  goldUsdPerOz: number | null;
  goldChangePct: number | null;
}

const PERMISSION_LABELS: Array<{ key: keyof RolePermissionSet; label: string }> = [
  { key: 'canAccessNewsroom', label: 'CMS Desk' },
  { key: 'canWriteDraft', label: 'Write' },
  { key: 'canEditAll', label: 'Edit All' },
  { key: 'canProofread', label: 'Proofread' },
  { key: 'canPublish', label: 'Publish' },
  { key: 'canManagePages', label: 'Pages' },
  { key: 'canCustomizeSite', label: 'Theme' },
  { key: 'canManageSeo', label: 'SEO' },
  { key: 'canManageMedia', label: 'Media' },
  { key: 'canManageAds', label: 'Ads' },
  { key: 'canModerateComments', label: 'Moderate' },
  { key: 'canViewAnalytics', label: 'Analytics' },
  { key: 'canManageSubscribers', label: 'Subscribers' },
  { key: 'canManageAutomation', label: 'Automation' },
  { key: 'canManageSocial', label: 'Social' },
  { key: 'canViewAuditLogs', label: 'Audits' },
  { key: 'canManageRoles', label: 'Roles' },
  { key: 'canConfigureSettings', label: 'Settings' },
];

const DONUT_COLORS = ['#7C3AED', '#F59E0B', '#FB7185', '#10B981', '#0EA5E9'];

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

function MiniSmoothSparkline({
  values,
  color,
  width = 88,
  height = 36,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const safe = values.length >= 2 ? values : [0, ...values, 1];
  const max = Math.max(1, ...safe);
  const min = Math.min(0, ...safe);
  const span = Math.max(1, max - min);
  const pts = safe.map((v, idx) => ({
    x: (idx / Math.max(1, safe.length - 1)) * width,
    y: height - 4 - ((v - min) / span) * (height - 8),
  }));
  const d = buildSmoothPath(pts);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-20 sm:w-24 h-9 overflow-visible shrink-0" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatUptimeShort(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${sec}s`;
}

export function DashboardOverview({
  availableTabIds,
  onSelectTab,
  onOpenNewComposer,
  onOpenProofreadQueue,
  onExportBackup,
  workflowCounts,
  categoryCounts,
  categoryOptions,
  overviewSevenDaySeries,
  totalAdClicks,
}: DashboardOverviewProps) {
  const {
    user,
    articles,
    publishedArticles,
    analytics,
    rssFeeds,
    campaigns,
    mediaAssets,
    serverComments,
    pages,
    staffAccounts,
    staffProfile,
    adminUsername,
    adminToken,
    staffToken,
    effectiveRole,
    permissions,
    siteSettings,
    saveSiteSettings,
    systemDiagnostics,
    fetchSystemDiagnostics,
    runSystemAction,
    auditLogs,
    openArticle,
    changeStaffPassword,
    saveArticle,
    refreshLiveNews,
    managedTopics,
    managedCategories,
    managedTags,
    automationRules,
  } = useNewspaper();

  const [telemetryRange, setTelemetryRange] = useState<'7d' | '14d'>('7d');
  const [hoveredCurveIdx, setHoveredCurveIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);
  const [selectedQuickAction, setSelectedQuickAction] = useState<string>('');
  const [marketMini, setMarketMini] = useState<LiveMarketMini | null>(null);
  const [togglingMaintenance, setTogglingMaintenance] = useState(false);

  // Quick Draft State
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCat, setQuickCat] = useState<CategoryName>('Bangladesh National');
  const [quickNotes, setQuickNotes] = useState('');
  const [savingQuickDraft, setSavingQuickDraft] = useState(false);

  // Staff Self Password Change State
  const [showSelfPwPanel, setShowSelfPwPanel] = useState(false);
  const [selfCurPw, setSelfCurPw] = useState('');
  const [selfNewPw, setSelfNewPw] = useState('');
  const [selfPwError, setSelfPwError] = useState<string | null>(null);
  const [selfPwSaving, setSelfPwSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/markets/live')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const btc = Array.isArray(data.coins)
          ? data.coins.find((c: { symbol?: string }) => c.symbol === 'BTC')
          : null;
        const gold = Array.isArray(data.commoditiesAndIndices)
          ? data.commoditiesAndIndices.find((c: { symbol?: string }) => c.symbol === 'GC=F')
          : null;
        setMarketMini({
          btcPriceUsd: typeof btc?.priceUsd === 'number' ? btc.priceUsd : null,
          btcChangePct: typeof btc?.change24hPct === 'number' ? btc.change24hPct : null,
          goldUsdPerOz: typeof gold?.price === 'number' ? gold.price : null,
          goldChangePct: typeof gold?.changePct === 'number' ? gold.changePct : null,
        });
      })
      .catch(() => {});
    if (permissions.canConfigureSettings || permissions.canViewAuditLogs) {
      void fetchSystemDiagnostics();
    }
    return () => {
      active = false;
    };
  }, [fetchSystemDiagnostics, permissions.canConfigureSettings, permissions.canViewAuditLogs]);

  const cmsOwnCount = useMemo(
    () => articles.filter((a) => !a.id.startsWith('live-') && !a.id.startsWith('newsapi-')).length,
    [articles]
  );
  const wireCount = useMemo(
    () => articles.filter((a) => a.id.startsWith('live-') || a.id.startsWith('newsapi-')).length,
    [articles]
  );

  // 14-day series for the wide smooth dual-curve chart
  const telemetrySeries = useMemo(() => {
    if (telemetryRange === '7d') return overviewSevenDaySeries;
    const pubByDay = new globalThis.Map<string, number>();
    publishedArticles.forEach((a) => {
      if (!a.publishedAt) return;
      const dt = new Date(a.publishedAt);
      if (Number.isNaN(dt.getTime())) return;
      const key = dt.toISOString().slice(0, 10);
      pubByDay.set(key, (pubByDay.get(key) || 0) + 1);
    });
    const out: Array<{ key: string; label: string; views: number; published: number; engagement: number }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setUTCDate(now.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const bucket = analytics.daily[key];
      out.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        views: bucket?.views || 0,
        published: pubByDay.get(key) || 0,
        engagement: (bucket?.likes || 0) + (bucket?.comments || 0) + (bucket?.adClicks || 0),
      });
    }
    return out;
  }, [telemetryRange, overviewSevenDaySeries, publishedArticles, analytics.daily]);

  // Smooth Dual-Curve SVG Coordinates
  const curveW = 640;
  const curveH = 190;
  const padL = 32;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const plotW = curveW - padL - padR;
  const plotH = curveH - padT - padB;
  const maxCurveVal = Math.max(
    4,
    ...telemetrySeries.map((d) => Math.max(d.views, d.published, d.engagement))
  );

  const viewsPts = telemetrySeries.map((d, idx) => ({
    x: padL + (idx / Math.max(1, telemetrySeries.length - 1)) * plotW,
    y: padT + plotH - (d.views / maxCurveVal) * plotH,
  }));
  const pubPts = telemetrySeries.map((d, idx) => ({
    x: padL + (idx / Math.max(1, telemetrySeries.length - 1)) * plotW,
    y: padT + plotH - (d.published / maxCurveVal) * plotH,
  }));

  const viewsCurvePath = buildSmoothPath(viewsPts);
  const pubCurvePath = buildSmoothPath(pubPts);
  const viewsAreaPath =
    viewsPts.length > 0
      ? `${viewsCurvePath} L${viewsPts[viewsPts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${viewsPts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  const activeCurveIdx =
    hoveredCurveIdx !== null ? hoveredCurveIdx : Math.max(0, telemetrySeries.length - 1);
  const activeCurvePoint = telemetrySeries[activeCurveIdx];

  // Weekly Bar Chart Highlight Index
  const maxBarMetric = Math.max(
    1,
    ...overviewSevenDaySeries.map((d) => Math.max(d.views, d.published))
  );
  const defaultActiveBarIdx = useMemo(() => {
    let bestIdx = Math.max(0, overviewSevenDaySeries.length - 1);
    let bestVal = -1;
    overviewSevenDaySeries.forEach((d, idx) => {
      const score = d.views + d.published;
      if (score >= bestVal) {
        bestVal = score;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, [overviewSevenDaySeries]);
  const highlightedBarIdx = hoveredBarIdx !== null ? hoveredBarIdx : defaultActiveBarIdx;

  // Donut Chart Segments
  const donutItems = useMemo(() => {
    const top = categoryCounts.slice(0, 4).filter(([, count]) => count > 0);
    const total = top.reduce((s, [, count]) => s + count, 0);
    const radius = 48;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return {
      total,
      radius,
      segments: top.map(([name, count], idx) => {
        const frac = total > 0 ? count / total : 0;
        const dash = frac * circumference;
        const seg = {
          name,
          count,
          pct: total > 0 ? Math.round(frac * 100) : 0,
          color: DONUT_COLORS[idx % DONUT_COLORS.length],
          dashArray: `${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}`,
          dashOffset: -offset,
        };
        offset += dash;
        return seg;
      }),
    };
  }, [categoryCounts]);

  const activeDonutSeg =
    hoveredDonutIdx !== null ? donutItems.segments[hoveredDonutIdx] : donutItems.segments[0] || null;

  // Role-Tailored Quick Action Options (all 100% wired!)
  const roleQuickActions = useMemo(() => {
    const list: Array<{
      id: string;
      label: string;
      sub: string;
      icon: React.ComponentType<{ className?: string }>;
      run: () => void;
    }> = [];
    if (permissions.canWriteDraft) {
      list.push({
        id: 'new_post',
        label: 'Write New Dispatch',
        sub: 'Block composer',
        icon: FilePlus2,
        run: onOpenNewComposer,
      });
    }
    if (permissions.canProofread && !permissions.canEditAll) {
      list.push({
        id: 'proof_queue',
        label: 'Open Proofread Queue',
        sub: `${workflowCounts.in_review} waiting`,
        icon: CheckCircle2,
        run: onOpenProofreadQueue,
      });
    }
    if (permissions.canManageSeo) {
      list.push({
        id: 'seo_studio',
        label: 'Run AI SEO & GEO Audit',
        sub: 'Discover schema',
        icon: Bot,
        run: () => onSelectTab('seo'),
      });
    }
    if (permissions.canManageMedia) {
      list.push({
        id: 'media_lib',
        label: 'Upload to Media Library',
        sub: `${mediaAssets.length} assets`,
        icon: ImageIcon,
        run: () => onSelectTab('media'),
      });
    }
    if (permissions.canManageAds) {
      list.push({
        id: 'ads_mgr',
        label: 'Manage Company Ads & Promos',
        sub: `${campaigns.filter((c) => c.status === 'active').length} live`,
        icon: Megaphone,
        run: () => onSelectTab('ads'),
      });
    }
    if (permissions.canModerateComments) {
      list.push({
        id: 'mod_comments',
        label: 'Moderate Reader Comments',
        sub: `${serverComments.length} total`,
        icon: MessageSquare,
        run: () => onSelectTab('moderation'),
      });
    }
    if (permissions.canManagePages) {
      list.push({
        id: 'page_builder',
        label: 'Edit Drag-and-Drop Pages',
        sub: `${pages.length} pages`,
        icon: Layout,
        run: () => onSelectTab('pages'),
      });
    }
    if (permissions.canManageRoles) {
      list.push({
        id: 'staff_roles',
        label: 'Manage Staff & Permissions',
        sub: `${staffAccounts.length} staff`,
        icon: UserPlus,
        run: () => onSelectTab('governance'),
      });
    }
    if (permissions.canConfigureSettings) {
      list.push({
        id: 'flush_cache',
        label: 'Flush Wire & Market Caches',
        sub: 'Server action',
        icon: RefreshCw,
        run: () => void runSystemAction('flush_cache'),
      });
      list.push({
        id: 'publish_due',
        label: 'Promote Scheduled Dispatches',
        sub: `${workflowCounts.scheduled} queued`,
        icon: Zap,
        run: () => void runSystemAction('publish_due'),
      });
    }
    if (permissions.canManageRoles) {
      list.push({
        id: 'backup_json',
        label: 'Download Full JSON Backup',
        sub: 'Snapshot',
        icon: Download,
        run: onExportBackup,
      });
    }
    return list;
  }, [
    permissions,
    onOpenNewComposer,
    onOpenProofreadQueue,
    workflowCounts.in_review,
    workflowCounts.scheduled,
    onSelectTab,
    mediaAssets.length,
    campaigns,
    serverComments.length,
    pages.length,
    staffAccounts.length,
    runSystemAction,
    onExportBackup,
  ]);

  const activeSelectedQuickAction =
    roleQuickActions.find((a) => a.id === selectedQuickAction) || roleQuickActions[0] || null;

  const handleQuickDraftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSavingQuickDraft(true);
    const saved = await saveArticle(
      {
        title: quickTitle.trim(),
        category: quickCat,
        excerpt: (quickNotes.trim() || quickTitle.trim()).slice(0, 420),
        content: quickNotes.trim() || `${quickTitle.trim()}\n\nDraft notes captured from Quick Draft.`,
        status: 'draft',
        authorName: staffProfile?.name || adminUsername || 'Editorial Desk',
      },
      true,
      'Quick Draft created'
    );
    setSavingQuickDraft(false);
    if (saved) {
      setQuickTitle('');
      setQuickNotes('');
    }
  };

  const handleSelfPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSelfPwError(null);
    if (selfNewPw.length < 8) {
      setSelfPwError('New password must be at least 8 characters.');
      return;
    }
    setSelfPwSaving(true);
    const res = await changeStaffPassword(selfCurPw, selfNewPw);
    setSelfPwSaving(false);
    if (!res.ok) {
      setSelfPwError(res.error || 'Unable to update password.');
      return;
    }
    setSelfCurPw('');
    setSelfNewPw('');
    setShowSelfPwPanel(false);
  };

  const handleToggleMaintenance = async () => {
    if (!permissions.canConfigureSettings || togglingMaintenance) return;
    setTogglingMaintenance(true);
    await saveSiteSettings({
      ...siteSettings,
      maintenanceMode: !siteSettings.maintenanceMode,
    });
    setTogglingMaintenance(false);
  };

  // System Pulse Bar Heights (6 real counts)
  const systemBars = [
    { label: 'Posts', count: cmsOwnCount, color: '#10B981' },
    { label: 'Wires', count: rssFeeds.filter((f) => f.enabled).length, color: '#F59E0B' },
    { label: 'Pages', count: pages.length, color: '#7C3AED' },
    { label: 'Media', count: mediaAssets.length, color: '#0EA5E9' },
    { label: 'Ads', count: campaigns.filter((c) => c.status === 'active').length, color: '#FB7185' },
    { label: 'Staff', count: staffAccounts.length, color: '#14B8A6' },
  ];
  const maxSystemBar = Math.max(1, ...systemBars.map((b) => b.count));

  // Team Avatars Row
  const teamCircles = useMemo(() => {
    const entries: Array<{ id: string; name: string; role: string; bg: string }> = [];
    const palette = ['#7C3AED', '#10B981', '#F59E0B', '#FB7185'];
    if (staffProfile) {
      entries.push({
        id: staffProfile.id,
        name: staffProfile.name,
        role: staffProfile.role,
        bg: palette[0],
      });
    } else if (adminUsername) {
      entries.push({
        id: 'super-admin',
        name: adminUsername,
        role: 'Super Admin',
        bg: palette[0],
      });
    }
    staffAccounts.slice(0, 4).forEach((acc, idx) => {
      if (entries.some((e) => e.id === acc.id)) return;
      entries.push({
        id: acc.id,
        name: acc.name,
        role: acc.role,
        bg: palette[(idx + 1) % palette.length],
      });
    });
    return entries.slice(0, 4);
  }, [staffProfile, adminUsername, staffAccounts]);

  const seoAndTaxonomyPulse = useMemo(() => {
    const sample = articles.slice(0, 20);
    const enriched = sample.filter(
      (a) => Boolean(a.seoTitle || a.seoDescription || (a.focusKeywords && a.focusKeywords.length > 0))
    ).length;
    const seoPct = sample.length > 0 ? Math.round((enriched / sample.length) * 100) : 100;
    const pdfCount = articles.filter((a) => Boolean(a.pdfUrl)).length + mediaAssets.filter((m) => m.mediaType === 'pdf').length;
    const trendingTopicsCount = managedTopics.filter((t) => t.isTrending).length;
    return {
      seoPct,
      pdfCount,
      trendingTopicsCount,
      categoriesCount: managedCategories.length,
      tagsCount: managedTags.length,
    };
  }, [articles, mediaAssets, managedTopics, managedCategories.length, managedTags.length]);

  const studioShortcuts = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      meta: string;
      icon: React.ComponentType<{ className?: string }>;
      bg: string;
      fg: string;
      run: () => void;
    }> = [];
    if (permissions.canWriteDraft) {
      items.push({
        id: 'studio-new-post',
        label: 'New Post Composer',
        meta: 'Media, PDF & SEO',
        icon: FilePlus2,
        bg: '#F3EEFE',
        fg: '#6D28D9',
        run: onOpenNewComposer,
      });
    }
    if ((permissions.canManageMedia || permissions.canWriteDraft) && availableTabIds.includes('media')) {
      items.push({
        id: 'studio-upload-media',
        label: 'Upload Image/Video/PDF',
        meta: `${mediaAssets.length} library assets`,
        icon: Upload,
        bg: '#ECFDF5',
        fg: '#059669',
        run: () => onSelectTab('media'),
      });
    }
    if (permissions.canManagePages && availableTabIds.includes('pages')) {
      items.push({
        id: 'studio-page-builder',
        label: 'Page Builder Studio',
        meta: `${pages.length} custom pages`,
        icon: Layout,
        bg: '#EFF6FF',
        fg: '#1D4ED8',
        run: () => onSelectTab('pages'),
      });
    }
    if (availableTabIds.includes('wires')) {
      items.push({
        id: 'studio-topics-tax',
        label: 'Topics, Trends & Tags',
        meta: `${managedTopics.length} topics · ${managedTags.length} tags`,
        icon: Flame,
        bg: '#FFFBEB',
        fg: '#D97706',
        run: () => onSelectTab('wires'),
      });
    }
    if (permissions.canManageSeo && availableTabIds.includes('seo')) {
      items.push({
        id: 'studio-seo-rank',
        label: 'SEO, LLM & Ranking',
        meta: `${seoAndTaxonomyPulse.seoPct}% metadata fit`,
        icon: Globe,
        bg: '#FFF1F2',
        fg: '#E11D48',
        run: () => onSelectTab('seo'),
      });
    }
    if (availableTabIds.includes('tracking')) {
      items.push({
        id: 'studio-tracking-hub',
        label: 'Live Tracking & Devices',
        meta: `${(analytics.recentEvents || []).length} events · conversions`,
        icon: Activity,
        bg: '#EFF6FF',
        fg: '#0284C7',
        run: () => onSelectTab('tracking'),
      });
    }
    if (availableTabIds.includes('social')) {
      items.push({
        id: 'studio-social-hub',
        label: 'Social Media & UTM Hub',
        meta: `${analytics.conversions?.shares || 0} tracked shares`,
        icon: Share2,
        bg: '#F3EEFE',
        fg: '#6D28D9',
        run: () => onSelectTab('social'),
      });
    }
    if (availableTabIds.includes('automation')) {
      items.push({
        id: 'studio-automation',
        label: 'Automation Studio',
        meta: `${automationRules.filter((r) => r.enabled).length} active rules`,
        icon: Zap,
        bg: '#FEF3C7',
        fg: '#D97706',
        run: () => onSelectTab('automation'),
      });
    }
    return items.slice(0, 6);
  }, [
    permissions.canWriteDraft,
    permissions.canManageMedia,
    permissions.canManagePages,
    permissions.canManageSeo,
    availableTabIds,
    onOpenNewComposer,
    onSelectTab,
    mediaAssets.length,
    pages.length,
    managedTopics.length,
    managedTags.length,
    seoAndTaxonomyPulse.seoPct,
    analytics.recentEvents,
    analytics.conversions,
    automationRules,
  ]);

  const isRestrictedStaff = !permissions.canConfigureSettings && !permissions.canManageRoles;
  const staffOwnArticles = useMemo(() => {
    const uid = staffProfile?.id || user?.uid;
    const uname = staffProfile?.name?.toLowerCase();
    return articles.filter((a) => {
      if (a.id.startsWith('live-') || a.id.startsWith('newsapi-')) return false;
      if (uid && a.authorId === uid) return true;
      if (uname && (a.authorName || '').toLowerCase() === uname) return true;
      return false;
    });
  }, [articles, staffProfile, user]);

  return (
    <div className="space-y-6 text-xs">
      {/* Personalized Staff Personal Workspace Banner (shown for non-admin staff accounts) */}
      {isRestrictedStaff && (
        <div className="bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-white rounded-2xl p-5 sm:p-6 shadow-[0_10px_30px_rgba(49,46,129,0.22)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-violet-200">
              <span>{effectiveRole}</span>
              {staffProfile?.department && <span>· {staffProfile.department}</span>}
              <span>· {availableTabIds.length} Assigned Modules</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Welcome back, {staffProfile?.name || user?.displayName || effectiveRole}
            </h2>
            <p className="text-xs text-violet-100/90 max-w-2xl">
              Your personalized workspace exposes only the tools, queues, and publishing controls granted to your role.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-xl bg-white/10 backdrop-blur-xs text-center">
              <div className="text-[10px] uppercase tracking-wider text-violet-200">My Drafts</div>
              <div className="text-lg font-extrabold tabular-nums">
                {staffOwnArticles.filter((a) => a.status === 'draft').length}
              </div>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-white/10 backdrop-blur-xs text-center">
              <div className="text-[10px] uppercase tracking-wider text-violet-200">In Review</div>
              <div className="text-lg font-extrabold tabular-nums">
                {staffOwnArticles.filter((a) => a.status === 'in_review').length}
              </div>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-white/10 backdrop-blur-xs text-center">
              <div className="text-[10px] uppercase tracking-wider text-violet-200">Published</div>
              <div className="text-lg font-extrabold tabular-nums">
                {staffOwnArticles.filter((a) => a.status === 'published').length}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Eye-Catching Quick WordPress Studio Strip */}
      {studioShortcuts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {studioShortcuts.map((sc) => {
            const Icon = sc.icon;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={sc.run}
                className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 hover:border-[#7C3AED] rounded-2xl p-4 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex items-center gap-3 text-left transition-all hover:-translate-y-0.5 cursor-pointer group"
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: sc.bg, color: sc.fg }}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 dark:text-white group-hover:text-[#6D28D9] dark:group-hover:text-violet-400 truncate">
                    {sc.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                    {sc.meta}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Geex 2-Region Grid: Left Analytics Canvas (8 cols) + Right Telemetry & Control Rail (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT / MAIN CANVAS */}
        <div className="xl:col-span-8 space-y-6">
          {/* Row 1: Top 4 Compact Sparkline Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                label: 'Live Dispatches',
                value: publishedArticles.length.toLocaleString(),
                delta: `${cmsOwnCount} CMS · ${wireCount} wires`,
                color: '#10B981',
                series: overviewSevenDaySeries.map((d) => d.published),
              },
              {
                label: 'Reader Views',
                value: analytics.totalViews.toLocaleString(),
                delta: `${Object.keys(analytics.articleViews).length} stories opened`,
                color: '#F43F5E',
                series: overviewSevenDaySeries.map((d) => d.views),
              },
              {
                label: 'Engagement & Saves',
                value: (
                  analytics.totalLikes +
                  (analytics.conversions?.bookmarks || 0) +
                  (analytics.conversions?.shares || 0)
                ).toLocaleString(),
                delta: `${analytics.conversions?.bookmarks || 0} saves · ${
                  analytics.conversions?.shares || 0
                } shares`,
                color: '#0EA5E9',
                series: overviewSevenDaySeries.map((d) => d.engagement),
              },
              {
                label: 'Promos & Signups',
                value: (
                  totalAdClicks + (analytics.conversions?.subscribers || 0)
                ).toLocaleString(),
                delta: `${campaigns.filter((c) => c.status === 'active').length} promos · ${
                  analytics.conversions?.subscribers || 0
                } signups`,
                color: '#8B5CF6',
                series: overviewSevenDaySeries.map((d) => d.engagement),
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-neutral-400 truncate">
                    {card.label}
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight">
                    {card.value}
                  </div>
                  <div className="text-[10px] font-semibold tabular-nums truncate" style={{ color: card.color }}>
                    {card.delta}
                  </div>
                </div>
                <MiniSmoothSparkline values={card.series} color={card.color} width={74} height={32} />
              </div>
            ))}
          </div>

          {/* Row 2: Wide Smooth Dual-Curve Chart ("Publishing & Traffic Telemetry") */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Publishing &amp; Traffic Telemetry
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
                  Interactive reader views and published story cadence
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                    <span>Reader Views</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                    <span>Published</span>
                  </span>
                </div>
                <div className="inline-flex p-0.5 rounded-xl bg-[#F4F5FB] dark:bg-neutral-800 border border-[#E8ECF4] dark:border-neutral-700">
                  {(['7d', '14d'] as const).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => {
                        setTelemetryRange(tf);
                        setHoveredCurveIdx(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                        telemetryRange === tf
                          ? 'bg-white dark:bg-neutral-900 text-[#6D28D9] dark:text-violet-300 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="relative w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${curveW} ${curveH}`}
                className="w-full min-w-[460px] h-48 select-none"
                role="img"
                aria-label="Smooth telemetry curve of reader views and published stories"
              >
                <defs>
                  <linearGradient id="geexTealArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = padT + plotH - frac * plotH;
                  const val = Math.round(frac * maxCurveVal);
                  return (
                    <g key={frac}>
                      <line
                        x1={padL}
                        x2={curveW - padR}
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        className="text-slate-100 dark:text-neutral-800"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono tabular-nums"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {viewsAreaPath && <path d={viewsAreaPath} fill="url(#geexTealArea)" />}
                {viewsCurvePath && (
                  <path
                    d={viewsCurvePath}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                )}
                {pubCurvePath && (
                  <path
                    d={pubCurvePath}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}

                {telemetrySeries.map((d, idx) => {
                  const pt = viewsPts[idx];
                  const colW = plotW / Math.max(1, telemetrySeries.length);
                  const isActive = idx === activeCurveIdx;
                  const showLabel =
                    telemetrySeries.length <= 7 || idx % 2 === 0 || idx === telemetrySeries.length - 1;
                  return (
                    <g key={d.key}>
                      {isActive && pt && (
                        <>
                          <line
                            x1={pt.x}
                            x2={pt.x}
                            y1={padT}
                            y2={padT + plotH}
                            stroke="#7C3AED"
                            strokeOpacity={0.3}
                            strokeDasharray="3 3"
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="5"
                            fill="#FFFFFF"
                            stroke="#10B981"
                            strokeWidth="2.5"
                          />
                          <circle
                            cx={pubPts[idx]?.x || pt.x}
                            cy={pubPts[idx]?.y || pt.y}
                            r="4"
                            fill="#FFFFFF"
                            stroke="#F59E0B"
                            strokeWidth="2"
                          />
                        </>
                      )}
                      {showLabel && pt && (
                        <text
                          x={pt.x}
                          y={curveH - 6}
                          textAnchor="middle"
                          className="fill-slate-400 text-[10px] font-mono"
                        >
                          {d.label}
                        </text>
                      )}
                      {pt && (
                        <rect
                          x={pt.x - colW / 2}
                          y={padT}
                          width={colW}
                          height={plotH}
                          fill="transparent"
                          className="cursor-crosshair"
                          onMouseEnter={() => setHoveredCurveIdx(idx)}
                          onMouseLeave={() => setHoveredCurveIdx(null)}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {activeCurvePoint && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 text-[11px] font-mono tabular-nums">
                  <span className="font-bold text-slate-800 dark:text-white">
                    {activeCurvePoint.label} ({activeCurvePoint.key})
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-[#059669] dark:text-emerald-400 font-bold">
                      Views: {activeCurvePoint.views}
                    </span>
                    <span className="text-[#D97706] dark:text-amber-400 font-bold">
                      Published: {activeCurvePoint.published}
                    </span>
                    <span className="text-[#6D28D9] dark:text-violet-400 font-bold">
                      Engagement: {activeCurvePoint.engagement}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Row 3: Weekly Activity Bar Chart + Desk Summary Donut */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Weekly Reader Bar Card */}
            <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Weekly Reader Activity
                  </div>
                  <div className="text-2xl font-extrabold text-[#10B981] mt-1 tabular-nums">
                    {analytics.totalViews.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {analytics.totalLikes} reactions tracked
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab('analytics')}
                  className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                >
                  View More &rarr;
                </button>
              </div>

              <div className="grid grid-cols-7 gap-2 h-36 items-end pt-6">
                {overviewSevenDaySeries.map((day, idx) => {
                  const combined = day.views + day.published;
                  const pct = Math.max(16, Math.round((Math.max(day.views, day.published) / maxBarMetric) * 100));
                  const isHighlighted = idx === highlightedBarIdx;
                  return (
                    <div
                      key={day.key}
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      className="relative flex flex-col items-center justify-end h-full gap-2 cursor-pointer"
                    >
                      {isHighlighted && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-mono text-[10px] font-bold whitespace-nowrap shadow-md z-10 tabular-nums">
                          {combined}
                        </div>
                      )}
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          className={`w-4 sm:w-5 rounded-t-lg transition-colors ${
                            isHighlighted
                              ? 'bg-gradient-to-t from-[#6D28D9] to-[#8B5CF6]'
                              : 'bg-[#EDE9FE] dark:bg-violet-950/60 hover:bg-[#DDD6FE]'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono text-[10px] ${
                          isHighlighted
                            ? 'font-bold text-[#6D28D9] dark:text-violet-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Desk Summary Donut Card */}
            <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Desk Summary
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab('analytics')}
                  className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                >
                  View Report &rarr;
                </button>
              </div>

              <div className="grid grid-cols-12 gap-3 items-center">
                <div className="col-span-6 flex justify-center">
                  <svg viewBox="0 0 132 132" className="w-32 h-32">
                    <circle
                      cx="66"
                      cy="66"
                      r={donutItems.radius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="18"
                      className="text-[#F1F5F9] dark:text-neutral-800"
                    />
                    {donutItems.segments.map((seg, idx) => (
                      <circle
                        key={seg.name}
                        cx="66"
                        cy="66"
                        r={donutItems.radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={hoveredDonutIdx === idx ? 22 : 18}
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        transform="rotate(-90 66 66)"
                        className="transition-all duration-150 cursor-pointer"
                        onMouseEnter={() => setHoveredDonutIdx(idx)}
                        onMouseLeave={() => setHoveredDonutIdx(null)}
                      />
                    ))}
                    <text
                      x="66"
                      y="64"
                      textAnchor="middle"
                      className="fill-slate-900 dark:fill-white font-extrabold text-base tabular-nums"
                    >
                      {activeDonutSeg ? `${activeDonutSeg.pct}%` : '0%'}
                    </text>
                    <text
                      x="66"
                      y="79"
                      textAnchor="middle"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      {activeDonutSeg ? activeDonutSeg.name.slice(0, 12) : 'Desks'}
                    </text>
                  </svg>
                </div>

                <div className="col-span-6 space-y-1.5">
                  {donutItems.segments.map((seg, idx) => (
                    <button
                      key={seg.name}
                      type="button"
                      onMouseEnter={() => setHoveredDonutIdx(idx)}
                      onMouseLeave={() => setHoveredDonutIdx(null)}
                      className="w-full flex items-center justify-between gap-2 text-left py-1 px-1.5 rounded-lg hover:bg-[#F5F6FA] dark:hover:bg-white/5 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-neutral-300 truncate">
                          {seg.name}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
                        {seg.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#F1F5F9] dark:border-neutral-800 text-center">
                <div>
                  <div className="text-[10px] text-slate-400">Published</div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {workflowCounts.published}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">In Review</div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {workflowCounts.in_review + workflowCounts.draft}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Total Stories</div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {articles.length}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 4: Reader Reviews / Latest Dispatches Strip (mirroring Geex bottom User Review row) */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {serverComments.length > 0 ? 'Recent Reader Commentary' : 'Latest Published Dispatches'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {serverComments.length > 0
                    ? 'Direct community feedback across active stories'
                    : 'Most recent stories live on the frontpage'}
                </p>
              </div>
              {permissions.canModerateComments && serverComments.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onSelectTab('moderation')}
                  className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                >
                  Open Moderation &rarr;
                </button>
              ) : (
                availableTabIds.includes('desk') && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('desk')}
                    className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    Manage All Posts &rarr;
                  </button>
                )
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {serverComments.length > 0
                ? serverComments.slice(0, 3).map((cmt) => (
                    <div
                      key={cmt.id}
                      className="p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-[#EDE9FE] dark:bg-violet-950 text-[#6D28D9] dark:text-violet-300 font-bold flex items-center justify-center shrink-0">
                          {(cmt.authorName || 'R').slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {cmt.authorName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {cmt.status} ·{' '}
                            {typeof cmt.createdAt === 'string' || typeof cmt.createdAt === 'number'
                              ? new Date(cmt.createdAt).toLocaleDateString()
                              : 'Today'}
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-neutral-300 line-clamp-2 leading-relaxed">
                        {cmt.content}
                      </p>
                      {permissions.canModerateComments && (
                        <button
                          type="button"
                          onClick={() => onSelectTab('moderation')}
                          className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline text-left cursor-pointer"
                        >
                          Review comment &rarr;
                        </button>
                      )}
                    </div>
                  ))
                : publishedArticles.slice(0, 3).map((art) => (
                    <div
                      key={art.id}
                      className="p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900/70 border border-[#ECEFF5] dark:border-neutral-800 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-[#EDE9FE] dark:bg-violet-950 text-[#6D28D9] dark:text-violet-300 font-bold flex items-center justify-center shrink-0">
                          {(art.authorName || 'B').slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {art.authorName}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {art.category}
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] font-semibold text-slate-700 dark:text-neutral-200 line-clamp-2 leading-relaxed">
                        {art.title}
                      </p>
                      <button
                        type="button"
                        onClick={() => openArticle(art)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                      >
                        <span>Read dispatch</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
            </div>
          </div>

          {/* Row 5: Quick Draft & Active Session Identity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {permissions.canWriteDraft && (
              <form
                onSubmit={handleQuickDraftSubmit}
                className="lg:col-span-6 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <FilePlus2 className="w-4 h-4 text-[#7C3AED]" />
                    <span>Quick Draft</span>
                  </div>
                  <span className="font-mono text-[10px] uppercase text-slate-400">
                    Scratchpad
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="Headline idea..."
                    className="sm:col-span-2 min-h-[40px] px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 focus:outline-none focus:border-[#7C3AED]"
                  />
                  <select
                    value={quickCat}
                    onChange={(e) => setQuickCat(e.target.value as CategoryName)}
                    className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={quickNotes}
                  onChange={(e) => setQuickNotes(e.target.value)}
                  placeholder="Capture reporting notes or breaking updates..."
                  className="w-full p-3 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 focus:outline-none focus:border-[#7C3AED]"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={savingQuickDraft}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white font-bold hover:opacity-95 cursor-pointer disabled:opacity-60"
                  >
                    {savingQuickDraft ? 'Saving...' : 'Save Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNewComposer}
                    className="text-[#6D28D9] dark:text-violet-400 font-semibold hover:underline cursor-pointer"
                  >
                    Full Block Composer &rarr;
                  </button>
                </div>
              </form>
            )}

            <div
              className={`${
                permissions.canWriteDraft ? 'lg:col-span-6' : 'lg:col-span-12'
              } bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4 flex flex-col justify-between`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#6D28D9] dark:text-violet-400 font-bold">
                    Role Access Profile
                  </span>
                  <span className="font-mono text-[10px] text-[#10B981] font-bold tabular-nums">
                    {availableTabIds.length} Modules Active
                  </span>
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white">
                  {staffProfile
                    ? staffProfile.name
                    : adminUsername
                      ? `${adminUsername} · Super Admin`
                      : effectiveRole}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                  Role: <strong className="text-slate-900 dark:text-white">{effectiveRole}</strong>
                  {staffProfile?.department ? ` · ${staffProfile.department}` : ''}
                  {adminToken ? ' · Server Admin Credential' : staffToken ? ` · ${staffProfile?.email}` : ''}
                </div>
                <div className="pt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-neutral-300">
                  {PERMISSION_LABELS.filter((p) => Boolean(permissions[p.key])).map((p) => (
                    <span key={p.key} className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-[#10B981] shrink-0" />
                      <span>{p.label}</span>
                    </span>
                  ))}
                </div>
              </div>

              {staffToken && (
                <div className="pt-3 border-t border-[#F1F5F9] dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setShowSelfPwPanel((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>{showSelfPwPanel ? 'Hide Password Form' : 'Update My Staff Password'}</span>
                  </button>
                  {showSelfPwPanel && (
                    <form onSubmit={handleSelfPasswordSubmit} className="mt-2.5 space-y-2 pt-2 border-t border-[#F1F5F9] dark:border-neutral-800">
                      <input
                        type="password"
                        required
                        value={selfCurPw}
                        onChange={(e) => setSelfCurPw(e.target.value)}
                        placeholder="Current staff password"
                        className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700"
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={selfNewPw}
                        onChange={(e) => setSelfNewPw(e.target.value)}
                        placeholder="New password (min 8 chars)"
                        className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700"
                      />
                      {selfPwError && (
                        <div className="text-[11px] text-rose-600 font-semibold">{selfPwError}</div>
                      )}
                      <button
                        type="submit"
                        disabled={selfPwSaving}
                        className="px-4 py-2 rounded-xl bg-[#6D28D9] text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {selfPwSaving ? 'Updating...' : 'Save New Password'}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT TELEMETRY & CONTROL RAIL */}
        <div className="xl:col-span-4 space-y-6">
          {/* Card 1: System Status & Live Market Pulse (mirroring Geex Server Status + Bitcoin widget) */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <Server className="w-4 h-4 text-[#6D28D9]" />
                <span>System &amp; Wire Status</span>
              </div>
              <span className="font-mono text-[10px] text-[#10B981] font-bold">
                {systemDiagnostics ? `Up ${formatUptimeShort(systemDiagnostics.uptimeSec)}` : 'Online'}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2 h-24 items-end px-1">
              {systemBars.map((bar) => {
                const h = Math.max(18, Math.round((bar.count / maxSystemBar) * 100));
                return (
                  <div key={bar.label} className="flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-neutral-300 tabular-nums">
                      {bar.count}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className="w-2.5 rounded-full"
                        style={{ height: `${h}%`, backgroundColor: bar.color }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-400">{bar.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Live Market Spot Mini Card */}
            <div className="p-3.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                  <Coins className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate">
                    {marketMini?.btcPriceUsd
                      ? `BTC $${Math.round(marketMini.btcPriceUsd).toLocaleString()}`
                      : 'Live Wire Pulse'}
                  </div>
                  <div className="text-[11px] font-mono flex items-center gap-1">
                    {marketMini?.btcChangePct != null ? (
                      <span
                        className={`inline-flex items-center gap-0.5 font-bold ${
                          marketMini.btcChangePct >= 0 ? 'text-[#10B981]' : 'text-rose-500'
                        }`}
                      >
                        {marketMini.btcChangePct >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {marketMini.btcChangePct >= 0 ? '+' : ''}
                        {marketMini.btcChangePct.toFixed(2)}%
                      </span>
                    ) : (
                      <span className="text-slate-400">{rssFeeds.filter((f) => f.enabled).length} feeds synced</span>
                    )}
                    {marketMini?.goldUsdPerOz != null && (
                      <span className="text-slate-400">
                        · Gold ${Math.round(marketMini.goldUsdPerOz)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <MiniSmoothSparkline
                values={overviewSevenDaySeries.map((d) => d.engagement + d.views)}
                color="#10B981"
                width={68}
                height={28}
              />
            </div>

            {/* Live SEO, Ranking & Device Telemetry Snapshot */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                <div className="text-[10px] text-slate-400">SEO Coverage</div>
                <div className="font-mono font-extrabold text-sm text-[#6D28D9] dark:text-violet-400 tabular-nums mt-0.5">
                  {seoAndTaxonomyPulse.seoPct}%
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                <div className="text-[10px] text-slate-400">Desktop / Mobile</div>
                <div className="font-mono font-extrabold text-xs text-[#0EA5E9] tabular-nums mt-1">
                  {analytics.devices?.desktop || 0} / {analytics.devices?.mobile || 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                <div className="text-[10px] text-slate-400">PDF Dossiers</div>
                <div className="font-mono font-extrabold text-sm text-[#059669] tabular-nums mt-0.5">
                  {seoAndTaxonomyPulse.pdfCount}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Team & Role Quick Control Widget (mirroring Geex floating Team / Action card) */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-900 dark:text-white">
                Role Quick Controls
              </div>
              <span className="font-mono text-[10px] text-[#6D28D9] dark:text-violet-400 font-bold">
                {effectiveRole}
              </span>
            </div>

            {/* Staff Team Avatar Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center -space-x-2">
                {teamCircles.map((m) => (
                  <div
                    key={m.id}
                    title={`${m.name} (${m.role})`}
                    className="w-9 h-9 rounded-full border-2 border-white dark:border-[#111622] text-white font-bold text-xs flex items-center justify-center shadow-xs"
                    style={{ backgroundColor: m.bg }}
                  >
                    {m.name.slice(0, 1).toUpperCase()}
                  </div>
                ))}
              </div>
              {permissions.canManageRoles && (
                <button
                  type="button"
                  onClick={() => onSelectTab('governance')}
                  className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                >
                  Manage Team &rarr;
                </button>
              )}
            </div>

            {/* Role Action Selector + Primary Violet Execute CTA */}
            {roleQuickActions.length > 0 && (
              <div className="space-y-2.5">
                <label htmlFor="overview-quick-action-select" className="block text-[11px] font-semibold text-slate-500">
                  Choose Action for {effectiveRole}
                </label>
                <select
                  id="overview-quick-action-select"
                  value={activeSelectedQuickAction?.id || ''}
                  onChange={(e) => setSelectedQuickAction(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-semibold text-slate-800 dark:text-white"
                >
                  {roleQuickActions.map((act) => (
                    <option key={act.id} value={act.id}>
                      {act.label} ({act.sub})
                    </option>
                  ))}
                </select>
                {activeSelectedQuickAction && (
                  <button
                    type="button"
                    onClick={activeSelectedQuickAction.run}
                    className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-opacity"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{activeSelectedQuickAction.label}</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick List of Secondary Shortcuts + Live Site Mode Toggle */}
            <div className="space-y-1.5 pt-2 border-t border-[#F1F5F9] dark:border-neutral-800">
              {roleQuickActions.slice(0, 4).map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={act.run}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl hover:bg-[#F5F6FA] dark:hover:bg-white/5 flex items-center justify-between text-left transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-neutral-200">
                      <Icon className="w-3.5 h-3.5 text-[#6D28D9] dark:text-violet-400" />
                      <span>{act.label}</span>
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                );
              })}

              {permissions.canConfigureSettings && (
                <div className="pt-2 mt-1 border-t border-[#F1F5F9] dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-neutral-200">
                      Public Site Mode
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {siteSettings.maintenanceMode ? 'Maintenance lock active' : 'Live broadsheet online'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={togglingMaintenance}
                    onClick={() => void handleToggleMaintenance()}
                    className={`px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                      siteSettings.maintenanceMode
                        ? 'bg-amber-500/15 text-amber-600 hover:bg-amber-500 hover:text-white'
                        : 'bg-[#10B981]/15 text-[#059669] hover:bg-[#10B981] hover:text-white'
                    }`}
                  >
                    {siteSettings.maintenanceMode ? 'Maintenance' : 'Live Public'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Active Channels & Latest Activity Timeline (mirroring Geex Recent Problems + Latest Activity) */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-900 dark:text-white">
                  Active Channels
                </div>
                <button
                  type="button"
                  onClick={() => void refreshLiveNews(true)}
                  className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                >
                  Sync All
                </button>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    label: 'Live Tracking & Devices',
                    meta: `${(analytics.recentEvents || []).length} events · ${
                      (analytics.devices?.desktop || 0) +
                      (analytics.devices?.mobile || 0) +
                      (analytics.devices?.tablet || 0)
                    } devices`,
                    icon: Target,
                    bg: '#EFF6FF',
                    fg: '#0284C7',
                    tab: 'tracking' as DashboardOverviewTabId,
                  },
                  {
                    label: 'Social Media & UTM Hub',
                    meta: `${Object.keys(analytics.channels || {}).length} referral channels`,
                    icon: Share2,
                    bg: '#F3EEFE',
                    fg: '#6D28D9',
                    tab: 'social' as DashboardOverviewTabId,
                  },
                  {
                    label: 'Live News Wires',
                    meta: `${rssFeeds.filter((f) => f.enabled).length} active RSS sources`,
                    icon: Rss,
                    bg: '#EEF2FF',
                    fg: '#4F46E5',
                    tab: 'wires' as DashboardOverviewTabId,
                  },
                  {
                    label: 'SEO & AI GEO Studio',
                    meta: `${publishedArticles.length} indexed stories`,
                    icon: Globe,
                    bg: '#ECFDF5',
                    fg: '#059669',
                    tab: 'seo' as DashboardOverviewTabId,
                  },
                  {
                    label: 'Company Ads & Promos',
                    meta: `${campaigns.filter((c) => c.status === 'active').length} active campaigns`,
                    icon: MousePointerClick,
                    bg: '#FFF1F2',
                    fg: '#E11D48',
                    tab: 'ads' as DashboardOverviewTabId,
                  },
                  {
                    label: 'Homepage Builder',
                    meta: 'Live blocks & layout',
                    icon: Sliders,
                    bg: '#F3EEFE',
                    fg: '#7C3AED',
                    tab: 'sections' as DashboardOverviewTabId,
                  },
                ]
                  .filter((ch) => availableTabIds.includes(ch.tab))
                  .map((ch) => {
                    const Icon = ch.icon;
                    return (
                      <button
                        key={ch.label}
                        type="button"
                        onClick={() => onSelectTab(ch.tab)}
                        className="w-full flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-[#F5F6FA] dark:hover:bg-white/5 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: ch.bg, color: ch.fg }}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {ch.label}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">{ch.meta}</div>
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#F1F5F9] dark:border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                  <Activity className="w-4 h-4 text-[#10B981]" />
                  <span>Latest Activity</span>
                </div>
                {permissions.canViewAuditLogs && availableTabIds.includes('governance') && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('governance')}
                    className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    Audit Log &rarr;
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {permissions.canViewAuditLogs && auditLogs.length > 0 ? (
                  auditLogs.slice(0, 4).map((log) => (
                    <div key={log.id} className="flex items-start gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#7C3AED] mt-1.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-neutral-200 line-clamp-1">
                          {log.details || log.action}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {log.actorRole} ·{' '}
                          {typeof log.createdAt === 'string' || typeof log.createdAt === 'number'
                            ? new Date(log.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Recent'}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  publishedArticles.slice(0, 4).map((art) => (
                    <div key={art.id} className="flex items-start gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#10B981] mt-1.5 shrink-0" />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openArticle(art)}
                          className="font-semibold text-slate-800 dark:text-neutral-200 hover:text-[#6D28D9] text-left line-clamp-1 cursor-pointer"
                        >
                          {art.title}
                        </button>
                        <div className="font-mono text-[10px] text-slate-400">
                          {art.category} · {art.authorName}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
