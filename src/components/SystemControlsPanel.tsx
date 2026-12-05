import {
  Activity,
  AlertTriangle,
  Bookmark,
  Bot,
  CalendarClock,
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  Headphones,
  KeyRound,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Server,
  ShieldAlert,
  Sliders,
  TrendingUp,
  Unlock,
  Webhook,
  Zap,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { SiteSettings } from '../types/newspaper';

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function SystemControlsPanel() {
  const {
    siteSettings,
    saveSiteSettings,
    systemDiagnostics,
    fetchSystemDiagnostics,
    apiConfigSummary,
    fetchApiConfig,
    saveApiConfig,
    testServerApiKey,
    runSystemAction,
    testEditorialWebhook,
    effectiveRole,
    adminToken,
    staffToken,
    user,
    pushToast,
  } = useNewspaper();

  const [localOpts, setLocalOpts] = useState<SiteSettings>(siteSettings);
  const [savingOpts, setSavingOpts] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [confirmResetAnalytics, setConfirmResetAnalytics] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState<string | null>(null);

  // Domain & API Vault Management State
  const [domainInput, setDomainInput] = useState(siteSettings.primaryDomain || '');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [newsKeyInput, setNewsKeyInput] = useState('');
  const [showNewsKey, setShowNewsKey] = useState(false);
  const [publicApiEnabled, setPublicApiEnabled] = useState(
    siteSettings.publicApiEnabled !== false
  );
  const [corsOriginsInput, setCorsOriginsInput] = useState(
    siteSettings.publicApiCorsOrigins || ''
  );
  const [savingApiVault, setSavingApiVault] = useState(false);
  const [testingApiTarget, setTestingApiTarget] = useState<'gemini' | 'newsapi' | null>(null);
  const [apiTestResult, setApiTestResult] = useState<{
    target: 'gemini' | 'newsapi';
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  const [seoPreview, setSeoPreview] = useState<{
    baseUrl: string;
    robotsTxt: string;
    llmsTxt: string;
    llmsFullTxt?: string;
    sitemapXml: string;
    newsSitemapXml: string;
    rssXml?: string;
  } | null>(null);
  const [activeEndpointTab, setActiveEndpointTab] = useState<
    'robots' | 'llms' | 'llms_full' | 'sitemap' | 'news' | 'rss'
  >('robots');

  useEffect(() => {
    setLocalOpts(siteSettings);
    setDomainInput(siteSettings.primaryDomain || siteSettings.seoSettings?.canonicalBaseUrl || '');
    setPublicApiEnabled(siteSettings.publicApiEnabled !== false);
    if (typeof siteSettings.publicApiCorsOrigins === 'string') {
      setCorsOriginsInput(siteSettings.publicApiCorsOrigins);
    }
  }, [siteSettings]);

  useEffect(() => {
    if (!apiConfigSummary) return;
    if (apiConfigSummary.primaryDomain) setDomainInput(apiConfigSummary.primaryDomain);
    setPublicApiEnabled(apiConfigSummary.publicApiEnabled);
    setCorsOriginsInput(apiConfigSummary.publicApiCorsOrigins || '');
  }, [apiConfigSummary]);

  const refreshSeoPreview = () => {
    fetch('/api/public/seo-preview')
      .then((r) => r.json())
      .then((d) => setSeoPreview(d))
      .catch(() => {});
  };

  useEffect(() => {
    void fetchSystemDiagnostics();
    void fetchApiConfig();
    refreshSeoPreview();
  }, [fetchSystemDiagnostics, fetchApiConfig]);

  const handleSaveApiAndDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingApiVault(true);
    const payload: Record<string, unknown> = {
      primaryDomain: domainInput.trim(),
      publicApiEnabled,
      publicApiCorsOrigins: corsOriginsInput.trim(),
    };
    if (geminiKeyInput.trim()) payload.geminiApiKey = geminiKeyInput.trim();
    if (newsKeyInput.trim()) payload.newsApiKey = newsKeyInput.trim();

    const res = await saveApiConfig(payload);
    setSavingApiVault(false);
    if (res.ok) {
      setGeminiKeyInput('');
      setNewsKeyInput('');
      refreshSeoPreview();
    }
  };

  const handleClearKey = async (target: 'gemini' | 'newsapi') => {
    setSavingApiVault(true);
    const res = await saveApiConfig(
      target === 'gemini' ? { clearGeminiApiKey: true } : { clearNewsApiKey: true }
    );
    setSavingApiVault(false);
    if (res.ok) {
      if (target === 'gemini') setGeminiKeyInput('');
      else setNewsKeyInput('');
    }
  };

  const handleTestKey = async (target: 'gemini' | 'newsapi') => {
    setTestingApiTarget(target);
    const res = await testServerApiKey(target);
    setTestingApiTarget(null);
    setApiTestResult({ target, ...res });
  };

  const handleSaveOptions = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOpts(true);
    await saveSiteSettings(localOpts);
    setSavingOpts(false);
  };

  const triggerAction = async (
    action: 'flush_cache' | 'publish_due' | 'clear_lockouts' | 'reset_analytics'
  ) => {
    setRunningAction(action);
    await runSystemAction(action);
    setRunningAction(null);
    if (action === 'reset_analytics') setConfirmResetAnalytics(false);
  };

  const handleCopyPath = async (path: string) => {
    const full = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedEndpoint(path);
      pushToast('Copied Endpoint URL', full);
      setTimeout(() => setCopiedEndpoint(null), 2000);
    } catch {
      pushToast('Endpoint URL', full);
    }
  };

  const featureToggles: Array<{
    key: keyof SiteSettings;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    defaultOn: boolean;
  }> = [
    {
      key: 'showBreakingBar',
      label: 'Breaking News Ticker',
      description: 'Top ribbon cycling breaking dispatches and live update controls.',
      icon: Zap,
      defaultOn: true,
    },
    {
      key: 'enableLiveMarkets',
      label: 'Live Financial & Gold Desk',
      description: 'CoinGecko crypto spot, Share Bazar indices, and Gold bullion converter.',
      icon: TrendingUp,
      defaultOn: true,
    },
    {
      key: 'enableAudioBriefings',
      label: 'Audio News & TTS Player',
      description: 'Listen-to-news voice playlist and spoken dispatch synthesis.',
      icon: Headphones,
      defaultOn: true,
    },
    {
      key: 'enableBookmarks',
      label: 'Reader Bookmarks Drawer',
      description: 'Allow visitors and staff to save dispatches to their reading drawer.',
      icon: Bookmark,
      defaultOn: true,
    },
    {
      key: 'enableReaderSearch',
      label: 'Public Dispatch Search',
      description: 'Enable live keyword search and query demand tracking in utility ribbon.',
      icon: Search,
      defaultOn: true,
    },
    {
      key: 'enableComments',
      label: 'Article Commentary',
      description: 'Allow authenticated readers and staff to submit article commentary.',
      icon: MessageSquare,
      defaultOn: true,
    },
    {
      key: 'enableAiGeo',
      label: 'AI Citations & GEO Schema',
      description: 'Expose structured NewsArticle JSON-LD, llms.txt & AI summary tools.',
      icon: Bot,
      defaultOn: true,
    },
  ];

  const diag = systemDiagnostics;
  const maxFeedCount = Math.max(1, ...(diag?.feedBreakdown || []).map((f) => f.count));

  return (
    <div className="space-y-6 text-xs">
      {/* Live Runtime Diagnostics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase text-slate-400">Server Runtime</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
              {diag ? formatUptime(diag.uptimeSec) : 'Loading...'}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono">
              Node {diag?.nodeVersion || 'Active'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 flex items-center justify-center shrink-0">
            <Server className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase text-slate-400">CMS Store Volume</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
              {diag ? `${(diag.storeBytes / 1024).toFixed(1)} KB` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {diag?.revisionCount ?? 0} revisions · {diag?.auditLogCount ?? 0} audits
            </div>
            {diag && (
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                {diag.isServerless
                  ? diag.kvConfigured
                    ? 'KV Sync Active'
                    : 'Temp Storage (Set KV_REST_API_URL)'
                  : 'Disk Store'}
                {diag.blobConfigured ? ' · Blob CDN' : ''}
              </div>
            )}
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/12 text-[#6D28D9] dark:text-violet-400 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase text-slate-400">Live Wire Cache</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
              {diag ? diag.liveNewsCount : '—'} items
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono">
              {diag?.liveNewsCachedAt
                ? `Synced ${new Date(diag.liveNewsCachedAt).toLocaleTimeString()}`
                : 'Awaiting sync'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase text-slate-400">Security Rate Buckets</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
              {diag ? diag.activeRateLimitIps : 0} IPs
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {diag?.activeLoginLockouts ?? 0} active login lockout windows
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main 2-Column Controls Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Feature Switches, Maintenance Mode & Polling Config */}
        <form
          onSubmit={handleSaveOptions}
          className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9] dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#7C3AED]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Advanced Platform Feature Switches
              </h2>
            </div>
            <button
              type="submit"
              disabled={savingOpts}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingOpts ? 'Applying...' : 'Save System Options'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featureToggles.map((item) => {
              const Icon = item.icon;
              const val =
                typeof localOpts[item.key] === 'boolean'
                  ? Boolean(localOpts[item.key])
                  : item.defaultOn;
              return (
                <label
                  key={String(item.key)}
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                    val
                      ? 'bg-[#F8F9FD] dark:bg-neutral-950/60 border-[#E8ECF4] dark:border-neutral-700'
                      : 'bg-white dark:bg-neutral-900 border-[#ECEFF5] dark:border-neutral-800 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[#6D28D9] dark:text-violet-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white">{item.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) =>
                      setLocalOpts({ ...localOpts, [item.key]: e.target.checked })
                    }
                    className="mt-1 w-4 h-4 accent-[#7C3AED] cursor-pointer shrink-0"
                  />
                </label>
              );
            })}
          </div>

          {/* Polling & Maintenance Mode */}
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1.5">
                Live RSS &amp; Wire Auto-Poll Cadence
              </label>
              <select
                value={localOpts.livePollingIntervalSec ?? 90}
                onChange={(e) =>
                  setLocalOpts({
                    ...localOpts,
                    livePollingIntervalSec: Number(e.target.value),
                  })
                }
                className="w-full min-h-[40px] px-3 py-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
              >
                <option value={30}>Every 30 seconds (High-Frequency)</option>
                <option value={60}>Every 60 seconds (Fast Wire)</option>
                <option value={90}>Every 90 seconds (Recommended)</option>
                <option value={180}>Every 3 minutes (Balanced)</option>
                <option value={300}>Every 5 minutes (Low Bandwidth)</option>
                <option value={0}>Manual Refresh Only</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5">
                Editorial Webhook Endpoint (HTTPS)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={localOpts.webhookUrl || ''}
                  onChange={(e) => {
                    setWebhookStatus(null);
                    setLocalOpts({ ...localOpts, webhookUrl: e.target.value });
                  }}
                  placeholder="https://webhooks.iconpostbd.news/editorial-events"
                  className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
                <button
                  type="button"
                  disabled={testingWebhook || !(localOpts.webhookUrl || '').trim()}
                  onClick={async () => {
                    setTestingWebhook(true);
                    const res = await testEditorialWebhook(localOpts.webhookUrl || '');
                    setTestingWebhook(false);
                    setWebhookStatus({
                      ok: res.ok,
                      msg: res.ok
                        ? `Verified delivery (HTTP ${res.status || 200})`
                        : res.error || 'Delivery failed',
                    });
                  }}
                  className="min-h-[40px] px-3 rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#0D47FF] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3.5 h-3.5 text-[#0D47FF]" />
                  <span>{testingWebhook ? 'Testing...' : 'Test'}</span>
                </button>
              </div>
              {webhookStatus && (
                <p
                  className={`mt-1 text-[11px] font-medium ${
                    webhookStatus.ok ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {webhookStatus.msg}
                </p>
              )}
            </div>
          </div>

          {/* Workflow Automation Rules */}
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white">
              <Webhook className="w-4 h-4 text-[#0D47FF]" />
              <span>Automation &amp; Publishing Rules</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="p-3 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={localOpts.automationSettings?.autoPublishScheduled ?? true}
                  onChange={(e) =>
                    setLocalOpts({
                      ...localOpts,
                      automationSettings: {
                        autoPublishScheduled: e.target.checked,
                        autoEnrichSeoOnPublish:
                          localOpts.automationSettings?.autoEnrichSeoOnPublish ?? false,
                        webhookOnPublish:
                          localOpts.automationSettings?.webhookOnPublish ?? false,
                      },
                    })
                  }
                  className="mt-0.5 accent-[#E1262D]"
                />
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-white">
                    Auto-Publish Scheduled
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    Promote due stories &amp; pages every 60s
                  </div>
                </div>
              </label>

              <label className="p-3 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={localOpts.automationSettings?.autoEnrichSeoOnPublish ?? false}
                  onChange={(e) =>
                    setLocalOpts({
                      ...localOpts,
                      automationSettings: {
                        autoPublishScheduled:
                          localOpts.automationSettings?.autoPublishScheduled ?? true,
                        autoEnrichSeoOnPublish: e.target.checked,
                        webhookOnPublish:
                          localOpts.automationSettings?.webhookOnPublish ?? false,
                      },
                    })
                  }
                  className="mt-0.5 accent-[#E1262D]"
                />
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-white">
                    Prompt AI SEO Check
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    Remind editors when SEO fields are empty
                  </div>
                </div>
              </label>

              <label className="p-3 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={localOpts.automationSettings?.webhookOnPublish ?? false}
                  onChange={(e) =>
                    setLocalOpts({
                      ...localOpts,
                      automationSettings: {
                        autoPublishScheduled:
                          localOpts.automationSettings?.autoPublishScheduled ?? true,
                        autoEnrichSeoOnPublish:
                          localOpts.automationSettings?.autoEnrichSeoOnPublish ?? false,
                        webhookOnPublish: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 accent-[#E1262D]"
                />
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-white">
                    Trigger Webhook on Publish
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    Notify external URL on story release
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Public Maintenance Mode Control */}
          <div
            className={`p-4 rounded-md border space-y-3 ${
              localOpts.maintenanceMode
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    localOpts.maintenanceMode ? 'text-amber-600' : 'text-neutral-400'
                  }`}
                />
                <div>
                  <div className="font-bold text-neutral-900 dark:text-white">
                    Public Maintenance Mode
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    Replaces the public frontpage with a broadsheet maintenance notice while Staff &amp; Admin CMS access stays active.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(localOpts.maintenanceMode)}
                onChange={(e) =>
                  setLocalOpts({ ...localOpts, maintenanceMode: e.target.checked })
                }
                aria-label="Enable Public Maintenance Mode"
                className="w-4 h-4 accent-[#E1262D] cursor-pointer shrink-0"
              />
            </div>
            <input
              type="text"
              value={localOpts.maintenanceMessage || ''}
              onChange={(e) =>
                setLocalOpts({ ...localOpts, maintenanceMessage: e.target.value })
              }
              placeholder="Notice displayed to public visitors during maintenance..."
              className="w-full min-h-[38px] px-3 py-2 rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[11px]"
            />
          </div>
        </form>

        {/* Right: Immediate Server Operations & Wire Health */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Server Operations */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#7C3AED]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Server &amp; Cache Operations
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void fetchSystemDiagnostics()}
                className="text-[#6D28D9] dark:text-violet-400 font-semibold hover:underline cursor-pointer"
              >
                Refresh Stats
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={runningAction !== null}
                onClick={() => void triggerAction('flush_cache')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#0D47FF] flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <RefreshCw
                    className={`w-4 h-4 text-[#0D47FF] ${
                      runningAction === 'flush_cache' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    <strong className="block text-neutral-900 dark:text-white">
                      Flush RSS, Market &amp; Weather Caches
                    </strong>
                    <span className="text-[11px] text-neutral-500">
                      Forces immediate re-fetch across all verified feeds
                    </span>
                  </span>
                </span>
                <span className="font-mono text-[10px] uppercase text-[#0D47FF] font-bold">
                  Execute
                </span>
              </button>

              <button
                type="button"
                disabled={runningAction !== null}
                onClick={() => void triggerAction('publish_due')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-emerald-600 flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <CalendarClock className="w-4 h-4 text-emerald-600" />
                  <span>
                    <strong className="block text-neutral-900 dark:text-white">
                      Promote Due Scheduled Posts
                    </strong>
                    <span className="text-[11px] text-neutral-500">
                      Immediately publishes scheduled articles past release time
                    </span>
                  </span>
                </span>
                <span className="font-mono text-[10px] uppercase text-emerald-600 font-bold">
                  Run Now
                </span>
              </button>

              <button
                type="button"
                disabled={runningAction !== null}
                onClick={() => void triggerAction('clear_lockouts')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-amber-600 flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <Unlock className="w-4 h-4 text-amber-600" />
                  <span>
                    <strong className="block text-neutral-900 dark:text-white">
                      Clear IP Login Lockout Buckets
                    </strong>
                    <span className="text-[11px] text-neutral-500">
                      Resets temporary brute-force throttle windows ({diag?.activeLoginLockouts ?? 0} active)
                    </span>
                  </span>
                </span>
                <span className="font-mono text-[10px] uppercase text-amber-600 font-bold">
                  Reset
                </span>
              </button>

              {effectiveRole === 'Super Admin' && (
                <div className="pt-1">
                  {!confirmResetAnalytics ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResetAnalytics(true)}
                      className="w-full min-h-[40px] px-4 py-2 rounded border border-red-200 dark:border-red-900/50 text-[#E1262D] hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-between gap-2 font-semibold cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Server Analytics History</span>
                      </span>
                      <span className="font-mono text-[10px] uppercase">Super Admin</span>
                    </button>
                  ) : (
                    <div className="p-3 rounded border border-[#E1262D] bg-red-50 dark:bg-red-950/30 flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#E1262D]">
                        Confirm zeroing daily counters?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmResetAnalytics(false)}
                          className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void triggerAction('reset_analytics')}
                          className="px-2.5 py-1 rounded bg-[#E1262D] text-white font-bold cursor-pointer"
                        >
                          Confirm Reset
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Live Wire Health Breakdown */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#10B981]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Live Wire Source Breakdown
                </h3>
              </div>
              <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                {diag?.feedBreakdown.length || 0} active outlets
              </span>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {(diag?.feedBreakdown || []).length === 0 ? (
                <p className="text-slate-500">Syncing live RSS outlet distribution...</p>
              ) : (
                diag?.feedBreakdown.map((item) => (
                  <div key={item.source} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold truncate">{item.source}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {item.count} items
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#F1F5F9] dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full bg-[#7C3AED] rounded-full"
                        style={{
                          width: `${Math.max(8, Math.round((item.count / maxFeedCount) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Admin Domain, Syndication & Server API Key Vault */}
      <form
        onSubmit={handleSaveApiAndDomain}
        className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9] dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#7C3AED]" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Domain, Public REST API &amp; Server Secret Vault
              </h2>
              <p className="text-[11px] text-slate-500">
                Secrets are encrypted/stored strictly on the server and never exposed to browsers.
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingApiVault}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingApiVault ? 'Saving...' : 'Save Domain & API Config'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Primary Canonical Domain & Syndication API */}
          <div className="space-y-4 p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-950/60 border border-[#ECEFF5] dark:border-neutral-800">
            <div>
              <label className="block font-semibold text-slate-900 dark:text-white mb-1">
                Primary Canonical Domain (HTTPS)
              </label>
              <input
                type="url"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="https://yourdomain.com"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Controls <code className="font-mono">sitemap.xml</code>,{' '}
                <code className="font-mono">news-sitemap.xml</code>,{' '}
                <code className="font-mono">rss.xml</code>,{' '}
                <code className="font-mono">llms.txt</code> &amp; canonical tags.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#ECEFF5] dark:border-neutral-800">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  Public JSON Syndication API
                </div>
                <div className="text-[11px] text-slate-500">
                  Serve live dispatches via <code className="font-mono">/api/public/feeds.json</code>
                </div>
              </div>
              <input
                type="checkbox"
                checked={publicApiEnabled}
                onChange={(e) => setPublicApiEnabled(e.target.checked)}
                aria-label="Enable Public JSON Syndication API"
                className="w-4 h-4 accent-[#7C3AED] cursor-pointer"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-900 dark:text-white mb-1">
                Allowed Public Syndication CORS Origins
              </label>
              <input
                type="text"
                value={corsOriginsInput}
                onChange={(e) => setCorsOriginsInput(e.target.value)}
                placeholder="https://syndication.iconpostbd.news, https://reader.iconpostbd.news"
                className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Gemini & NewsAPI Server Keys */}
          <div className="space-y-4 p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-950/60 border border-[#ECEFF5] dark:border-neutral-800">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-slate-900 dark:text-white">
                  Gemini AI API Key (SEO, TTS &amp; Compose)
                </label>
                <span className="font-mono text-[10px] font-bold text-[#6D28D9] dark:text-violet-400">
                  {apiConfigSummary?.geminiKeyConfigured
                    ? `${apiConfigSummary.geminiKeySource === 'admin' ? 'Admin Vault' : 'Env Secret'} · ${apiConfigSummary.geminiKeyMask}`
                    : 'Not Configured'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <input
                    type={showGeminiKey ? 'text' : 'password'}
                    value={geminiKeyInput}
                    onChange={(e) => setGeminiKeyInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Enter new Gemini key to set or rotate..."
                    className="w-full min-h-[40px] pl-3 pr-9 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    aria-label="Toggle Gemini key visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={testingApiTarget !== null}
                  onClick={() => void handleTestKey('gemini')}
                  className="min-h-[40px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#7C3AED] font-semibold cursor-pointer shrink-0"
                >
                  {testingApiTarget === 'gemini' ? 'Testing...' : 'Verify'}
                </button>
                {apiConfigSummary?.geminiKeySource === 'admin' && (
                  <button
                    type="button"
                    disabled={savingApiVault}
                    onClick={() => void handleClearKey('gemini')}
                    className="min-h-[40px] px-2.5 rounded-lg text-rose-600 hover:underline font-semibold cursor-pointer shrink-0"
                  >
                    Revert
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#ECEFF5] dark:border-neutral-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-slate-900 dark:text-white">
                  NewsAPI.org Wire Key (Global Wire Feed)
                </label>
                <span className="font-mono text-[10px] font-bold text-[#10B981]">
                  {apiConfigSummary?.newsApiKeyConfigured
                    ? `${apiConfigSummary.newsApiKeySource === 'admin' ? 'Admin Vault' : 'Env Secret'} · ${apiConfigSummary.newsApiKeyMask}`
                    : 'Not Configured'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <input
                    type={showNewsKey ? 'text' : 'password'}
                    value={newsKeyInput}
                    onChange={(e) => setNewsKeyInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Enter NewsAPI.org key to set or rotate..."
                    className="w-full min-h-[40px] pl-3 pr-9 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewsKey((v) => !v)}
                    aria-label="Toggle NewsAPI key visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewsKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={testingApiTarget !== null}
                  onClick={() => void handleTestKey('newsapi')}
                  className="min-h-[40px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#7C3AED] font-semibold cursor-pointer shrink-0"
                >
                  {testingApiTarget === 'newsapi' ? 'Testing...' : 'Verify'}
                </button>
                {apiConfigSummary?.newsApiKeySource === 'admin' && (
                  <button
                    type="button"
                    disabled={savingApiVault}
                    onClick={() => void handleClearKey('newsapi')}
                    className="min-h-[40px] px-2.5 rounded-lg text-rose-600 hover:underline font-semibold cursor-pointer shrink-0"
                  >
                    Revert
                  </button>
                )}
              </div>
            </div>

            {apiTestResult && (
              <div
                className={`px-3 py-2 rounded-lg text-[11px] font-medium border ${
                  apiTestResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                }`}
              >
                {apiTestResult.message}
                {typeof apiTestResult.latencyMs === 'number' && apiTestResult.latencyMs > 0
                  ? ` (${apiTestResult.latencyMs}ms)`
                  : ''}
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Crawl & AI Discovery Endpoints Inspector */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#7C3AED]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Crawl, Sitemap &amp; AI Indexing Endpoints
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'robots', label: 'robots.txt', path: '/robots.txt' },
                { id: 'llms', label: 'llms.txt', path: '/llms.txt' },
                { id: 'llms_full', label: 'llms-full.txt', path: '/llms-full.txt' },
                { id: 'sitemap', label: 'sitemap.xml', path: '/sitemap.xml' },
                { id: 'news', label: 'news-sitemap.xml', path: '/news-sitemap.xml' },
                { id: 'rss', label: 'rss.xml', path: '/rss.xml' },
              ] as const
            ).map((ep) => (
              <div key={ep.id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveEndpointTab(ep.id)}
                  className={`px-2.5 py-1.5 rounded font-mono text-[11px] font-bold cursor-pointer ${
                    activeEndpointTab === ep.id
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {ep.label}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPath(ep.path)}
                  aria-label={`Copy ${ep.label} URL`}
                  className="p-1.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#0D47FF] cursor-pointer"
                >
                  {copiedEndpoint === ep.path ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 text-neutral-500" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        <pre className="p-4 rounded bg-neutral-950 text-neutral-200 font-mono text-[11px] overflow-x-auto max-h-56 leading-relaxed">
          {seoPreview
            ? activeEndpointTab === 'robots'
              ? seoPreview.robotsTxt
              : activeEndpointTab === 'llms'
                ? seoPreview.llmsTxt
                : activeEndpointTab === 'llms_full'
                  ? seoPreview.llmsFullTxt || 'Loading /llms-full.txt...'
                  : activeEndpointTab === 'sitemap'
                    ? seoPreview.sitemapXml
                    : activeEndpointTab === 'rss'
                      ? seoPreview.rssXml || 'Loading /rss.xml...'
                      : seoPreview.newsSitemapXml
            : 'Loading live endpoint preview...'}
        </pre>

        {/* Public & Editorial REST API Directory */}
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#7C3AED]" />
              <span>Publication REST, Tracking &amp; Syndication API Directory</span>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#10B981]">
              Session Auth:{' '}
              {adminToken
                ? 'Admin Bearer Token'
                : staffToken
                  ? 'Staff Session Token'
                  : user
                    ? 'Firebase Auth ID Token'
                    : 'Public Read Only'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {[
              { path: '/api/cms/state', method: 'GET', scope: 'Public CMS State, Topics & Taxonomy' },
              { path: '/api/cms/admin-state', method: 'GET', scope: 'Authenticated Full Store, Audits & Telemetry' },
              { path: '/api/analytics/event', method: 'POST', scope: 'Real-Time View, Device, Channel & Conversion Events' },
              { path: '/api/news/live', method: 'GET', scope: 'Live Verified News Wire Dispatches' },
              { path: '/api/news/global', method: 'GET', scope: 'Global Newspapers & Country-Level Editions' },
              { path: '/api/markets/live', method: 'GET', scope: 'Spot Financial, Crypto & Gold Telemetry' },
              { path: '/api/cms/upload', method: 'POST', scope: 'Binary Image, Video, PDF & Audio Upload' },
              { path: '/api/audio/tts', method: 'POST', scope: 'Cross-Device Studio WAV Speech Synthesis' },
              { path: '/api/ai/compose-assist', method: 'POST', scope: 'Staff AI Copy, SEO & Headline Engine' },
            ].map((api) => (
              <div
                key={api.path}
                className="p-3 rounded-xl border border-[#ECEFF5] dark:border-neutral-800 bg-[#F8F9FD] dark:bg-neutral-950/60 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-bold text-neutral-900 dark:text-white truncate">
                    {api.method} {api.path}
                  </div>
                  <div className="text-[11px] text-neutral-500 truncate">{api.scope}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPath(api.path)}
                  aria-label={`Copy ${api.path}`}
                  className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-[#7C3AED] shrink-0 cursor-pointer"
                >
                  {copiedEndpoint === api.path ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 text-neutral-500" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
