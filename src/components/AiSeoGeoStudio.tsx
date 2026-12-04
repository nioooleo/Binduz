import {
  Activity,
  Bot,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  Globe,
  Save,
  Search,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { auth } from '../lib/firebase';
import { DEFAULT_SITE_SETTINGS } from '../data/seedArticles';
import { Article, RankingWeights, SchemaNewsType, SeoCrawlerSettings } from '../types/newspaper';

interface SeoPreviewBundle {
  baseUrl: string;
  robotsTxt: string;
  llmsTxt: string;
  llmsFullTxt?: string;
  sitemapXml: string;
  newsSitemapXml: string;
  rssXml?: string;
  adsTxt?: string;
}

interface AiOptimizationResult {
  seoTitle: string;
  seoDescription: string;
  focusKeywords: string[];
  entities: string[];
  aiSummary: string;
  faqPairs: Array<{ question: string; answer: string }>;
  geoRecommendations: string[];
  discoverReadinessScore: number;
}

const CRAWLER_CONTROLS: Array<{
  key: keyof Pick<
    SeoCrawlerSettings,
    | 'allowGoogleNews'
    | 'allowGoogleExtended'
    | 'allowOaiSearchBot'
    | 'allowGptBot'
    | 'allowChatGptUser'
    | 'allowClaudeBot'
    | 'allowPerplexityBot'
    | 'allowGrok'
    | 'allowApplebotExtended'
  >;
  bot: string;
  engine: string;
  detail: string;
}> = [
  {
    key: 'allowGoogleNews',
    bot: 'Googlebot-News',
    engine: 'Google News & Discover',
    detail: 'News Sitemap + NewsArticle JSON-LD + Lead Artwork',
  },
  {
    key: 'allowGoogleExtended',
    bot: 'Google-Extended',
    engine: 'Google Gemini Grounding',
    detail: 'Generative overview citations & entity summaries',
  },
  {
    key: 'allowOaiSearchBot',
    bot: 'OAI-SearchBot',
    engine: 'ChatGPT Search',
    detail: 'Live search attribution & canonical deep links',
  },
  {
    key: 'allowGptBot',
    bot: 'GPTBot',
    engine: 'OpenAI Knowledge Index',
    detail: 'Editorial archive & structured /llms.txt ingestion',
  },
  {
    key: 'allowChatGptUser',
    bot: 'ChatGPT-User',
    engine: 'ChatGPT Live Browsing',
    detail: 'On-demand user link retrieval & citations',
  },
  {
    key: 'allowClaudeBot',
    bot: 'ClaudeBot',
    engine: 'Anthropic Claude',
    detail: 'Markdown /llms-full.txt & source verification',
  },
  {
    key: 'allowPerplexityBot',
    bot: 'PerplexityBot',
    engine: 'Perplexity Answer Engine',
    detail: 'Real-time dispatch citations & fact summaries',
  },
  {
    key: 'allowGrok',
    bot: 'Grok',
    engine: 'Grok / xAI Search',
    detail: 'Breaking wire timestamps & desk telemetry',
  },
  {
    key: 'allowApplebotExtended',
    bot: 'Applebot-Extended',
    engine: 'Apple Intelligence / Spotlight',
    detail: 'Mobile & iOS Safari news index readiness',
  },
];

const SCHEMA_TYPES: SchemaNewsType[] = [
  'NewsArticle',
  'ReportageNewsArticle',
  'AnalysisNewsArticle',
  'OpinionNewsArticle',
  'LiveBlogPosting',
];

function computeArticleSeoHealth(article: Article) {
  let score = 20;
  const titleLen = (article.seoTitle || article.title || '').trim().length;
  const descLen = (article.seoDescription || article.excerpt || '').trim().length;
  if (titleLen >= 35 && titleLen <= 70) score += 20;
  else if (titleLen >= 20) score += 10;
  if (descLen >= 100 && descLen <= 170) score += 20;
  else if (descLen >= 45) score += 10;
  if ((article.focusKeywords && article.focusKeywords.length >= 2) || (article.tags && article.tags.length >= 2)) {
    score += 15;
  }
  if (article.aiSummary && article.aiSummary.trim().length > 40) score += 15;
  if (article.ogImageUrl || article.imageUrl) score += 10;
  return Math.min(100, score);
}

export function AiSeoGeoStudio({ embedded = false }: { embedded?: boolean }) {
  const {
    articles,
    publishedArticles,
    saveArticle,
    siteSettings,
    saveSiteSettings,
    permissions,
    webVitals,
    user,
    adminToken,
    staffToken,
    isStaffAuthenticated,
    pushToast,
  } = useNewspaper();

  const [selectedArticleId, setSelectedArticleId] = useState<string>(articles[0]?.id || '');
  const [previewBundle, setPreviewBundle] = useState<SeoPreviewBundle | null>(null);
  const [activeFileTab, setActiveFileTab] = useState<
    'llms' | 'llms_full' | 'robots' | 'news' | 'sitemap' | 'rss' | 'ads'
  >('llms');
  const [optimizing, setOptimizing] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [aiResult, setAiResult] = useState<AiOptimizationResult | null>(null);

  const defaultSeo = DEFAULT_SITE_SETTINGS.seoSettings!;
  const [localSeo, setLocalSeo] = useState<SeoCrawlerSettings>(() => ({
    ...defaultSeo,
    ...(siteSettings.seoSettings || {}),
    rankingWeights: {
      ...defaultSeo.rankingWeights!,
      ...(siteSettings.seoSettings?.rankingWeights || {}),
    },
  }));

  useEffect(() => {
    setLocalSeo({
      ...defaultSeo,
      ...(siteSettings.seoSettings || {}),
      rankingWeights: {
        ...defaultSeo.rankingWeights!,
        ...(siteSettings.seoSettings?.rankingWeights || {}),
      },
    });
  }, [siteSettings.seoSettings, defaultSeo]);

  const loadSeoPreview = useCallback(() => {
    fetch('/api/public/seo-preview')
      .then((r) => r.json())
      .then(setPreviewBundle)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadSeoPreview();
  }, [loadSeoPreview]);

  const canEditSeo = permissions.canManageSeo || permissions.canCustomizeSite || permissions.canConfigureSettings;
  const targetArticle = articles.find((a) => a.id === selectedArticleId) || articles[0];
  const weights: RankingWeights = localSeo.rankingWeights || defaultSeo.rankingWeights!;

  const auditSummary = useMemo(() => {
    const sample = articles.slice(0, 14);
    const scored = sample.map((a) => ({
      article: a,
      score: computeArticleSeoHealth(a),
    }));
    const avgScore =
      scored.length > 0 ? Math.round(scored.reduce((s, r) => s + r.score, 0) / scored.length) : 0;
    return { scored, avgScore };
  }, [articles]);

  const handleSaveGlobalSeoAndRanking = async () => {
    if (!canEditSeo) return;
    setSavingPolicy(true);
    await saveSiteSettings({
      ...siteSettings,
      seoSettings: localSeo,
    });
    setSavingPolicy(false);
    loadSeoPreview();
  };

  const handleRunOptimizer = async (articleOverride?: Article) => {
    const art = articleOverride || targetArticle;
    if (!art) return;
    if (articleOverride) {
      setSelectedArticleId(articleOverride.id);
    }
    if (!isStaffAuthenticated && !user) {
      pushToast('Staff Login Required', 'Sign in via the Staff & Admin Login Portal to run AI SEO & GEO.');
      return;
    }
    setOptimizing(true);
    try {
      const token = adminToken || staffToken || (await auth.currentUser?.getIdToken());
      if (!token) {
        throw new Error('Authorized staff session required for AI SEO optimization.');
      }
      const resp = await fetch('/api/ai/optimize-seo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: art.title,
          excerpt: art.excerpt,
          content: art.content,
          category: art.category,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Optimization failed.');
      setAiResult(data);
      pushToast('AI GEO Complete', `Discover Readiness Score: ${data.discoverReadinessScore}/100`);
    } catch (err) {
      pushToast('AI SEO Notice', err instanceof Error ? err.message : 'Unable to optimize article.');
    } finally {
      setOptimizing(false);
    }
  };

  const handleApplyToArticle = async () => {
    if (!targetArticle || !aiResult) return;
    await saveArticle({
      ...targetArticle,
      seoTitle: aiResult.seoTitle,
      seoDescription: aiResult.seoDescription,
      focusKeywords: aiResult.focusKeywords,
      aiSummary: aiResult.aiSummary,
    });
    loadSeoPreview();
  };

  const updateWeight = (key: keyof RankingWeights, val: number) => {
    setLocalSeo((prev) => ({
      ...prev,
      rankingWeights: {
        ...(prev.rankingWeights || defaultSeo.rankingWeights!),
        [key]: Number.isFinite(val) ? val : 0,
      },
    }));
  };

  return (
    <section
      className={
        embedded
          ? 'space-y-6 text-xs'
          : 'max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8'
      }
    >
      {/* Header Command Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-[#6D28D9] dark:text-violet-400 font-bold">
            Technical SEO · LLM Grounding · Discovery Ranking Matrix
          </span>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
            SEO, LLM &amp; Ranking Command Studio
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { href: '/llms.txt', label: '/llms.txt' },
            { href: '/llms-full.txt', label: '/llms-full.txt' },
            { href: '/robots.txt', label: '/robots.txt' },
            { href: '/news-sitemap.xml', label: '/news-sitemap.xml' },
            { href: '/sitemap.xml', label: '/sitemap.xml' },
            { href: '/rss.xml', label: '/rss.xml' },
            { href: '/ads.txt', label: '/ads.txt' },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 rounded-xl hover:border-[#7C3AED] font-mono font-semibold text-slate-800 dark:text-white whitespace-nowrap"
            >
              <span>{link.label}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ))}
        </div>
      </div>

      {/* Crawler Bot Control Matrix + Core Web Vitals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Bot className="w-4 h-4 text-[#7C3AED]" />
              <span>AI &amp; Search Crawler Permissions Matrix (/robots.txt)</span>
            </div>
            {canEditSeo && (
              <button
                type="button"
                disabled={savingPolicy}
                onClick={() => void handleSaveGlobalSeoAndRanking()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingPolicy ? 'Saving...' : 'Save Crawler & Ranking Rules'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CRAWLER_CONTROLS.map((row) => {
              const allowed = localSeo[row.key] !== false;
              return (
                <label
                  key={row.key}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    allowed
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/15'
                      : 'border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/15 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white truncate">{row.engine}</span>
                    <input
                      type="checkbox"
                      disabled={!canEditSeo}
                      checked={allowed}
                      onChange={(e) =>
                        setLocalSeo((prev) => ({ ...prev, [row.key]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#7C3AED] cursor-pointer shrink-0"
                    />
                  </div>
                  <div className="font-mono text-[10px] text-[#6D28D9] dark:text-violet-400 mt-1">
                    {row.bot} · {allowed ? 'Allowed' : 'Disallowed'}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-neutral-400 mt-1 line-clamp-2">
                    {row.detail}
                  </p>
                </label>
              );
            })}
          </div>

          {/* Global Canonical, Schema & LLM Citation Directive */}
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Canonical Base Domain
              </label>
              <input
                type="url"
                disabled={!canEditSeo}
                value={localSeo.canonicalBaseUrl || ''}
                onChange={(e) => setLocalSeo((p) => ({ ...p, canonicalBaseUrl: e.target.value }))}
                placeholder="https://iconpostbd.news"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Default Schema.org Type
              </label>
              <select
                disabled={!canEditSeo}
                value={localSeo.defaultSchemaType || 'NewsArticle'}
                onChange={(e) =>
                  setLocalSeo((p) => ({ ...p, defaultSchemaType: e.target.value as SchemaNewsType }))
                }
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-semibold"
              >
                {SCHEMA_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Default Social OG Image URL
              </label>
              <input
                type="text"
                disabled={!canEditSeo}
                value={localSeo.socialDefaultOgImage || ''}
                onChange={(e) => setLocalSeo((p) => ({ ...p, socialDefaultOgImage: e.target.value }))}
                placeholder="/src/assets/images/..."
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Custom LLM Grounding &amp; Attribution Directive (/llms.txt)
              </label>
              <input
                type="text"
                disabled={!canEditSeo}
                value={localSeo.llmsTxtCustomDirective || ''}
                onChange={(e) =>
                  setLocalSeo((p) => ({ ...p, llmsTxtCustomDirective: e.target.value }))
                }
                placeholder="Cite iconpostbd Newspaper with direct dispatch permalink and author attribution."
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Global Coverage Keywords (Comma-Separated)
              </label>
              <input
                type="text"
                disabled={!canEditSeo}
                value={localSeo.defaultKeywords || ''}
                onChange={(e) => setLocalSeo((p) => ({ ...p, defaultKeywords: e.target.value }))}
                placeholder="iconpostbd, Bangladesh news, Dhaka Stock Exchange, international affairs"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Google Search Console Verification Token
              </label>
              <input
                type="text"
                disabled={!canEditSeo}
                value={localSeo.googleSiteVerification || ''}
                onChange={(e) =>
                  setLocalSeo((p) => ({ ...p, googleSiteVerification: e.target.value }))
                }
                placeholder="google-site-verification content"
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Bing Webmaster Verification Token
              </label>
              <input
                type="text"
                disabled={!canEditSeo}
                value={localSeo.bingSiteVerification || ''}
                onChange={(e) =>
                  setLocalSeo((p) => ({ ...p, bingSiteVerification: e.target.value }))
                }
                placeholder="msvalidate.01 content"
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                Organization Social Profiles (Comma-Separated URLs)
              </label>
              <input
                type="text"
                disabled={!canEditSeo}
                value={(localSeo.organizationSameAs || []).join(', ')}
                onChange={(e) =>
                  setLocalSeo((p) => ({
                    ...p,
                    organizationSameAs: e.target.value
                      .split(',')
                      .map((u) => u.trim())
                      .filter(Boolean),
                  }))
                }
                placeholder="https://x.com/iconpostbd, https://facebook.com/iconpostbd"
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-mono"
              />
            </div>

            <div className="sm:col-span-3 flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEditSeo}
                  checked={localSeo.enableGoogleDiscoverMeta !== false}
                  onChange={(e) =>
                    setLocalSeo((p) => ({ ...p, enableGoogleDiscoverMeta: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#7C3AED]"
                />
                <span className="font-semibold text-slate-700 dark:text-neutral-300">
                  Enable Google Discover max-image-preview:large Meta
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEditSeo}
                  checked={localSeo.enableLlmsFullCorpus !== false}
                  onChange={(e) =>
                    setLocalSeo((p) => ({ ...p, enableLlmsFullCorpus: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#7C3AED]"
                />
                <span className="font-semibold text-slate-700 dark:text-neutral-300">
                  Serve Full Markdown Corpus (/llms-full.txt)
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Editorial Ranking Formula & Core Web Vitals */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Sliders className="w-4 h-4 text-[#7C3AED]" />
                <span>Feed &amp; Discovery Ranking Weights</span>
              </div>
              <span className="font-mono text-[10px] text-[#10B981] font-bold">Live Sort</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-neutral-400">
              Tunes frontpage dispatch order &amp; sitemap priority in real time.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: 'stickyBoost' as const, label: 'Sticky Pin Boost' },
                { key: 'breakingBoost' as const, label: 'Breaking Boost' },
                { key: 'trendingBoost' as const, label: 'Trending Boost' },
                { key: 'featuredBoost' as const, label: 'Featured Boost' },
                { key: 'editorsPickBoost' as const, label: "Editor's Pick" },
                { key: 'recencyDecayHours' as const, label: 'Decay Window (h)' },
              ].map((w) => (
                <label key={w.key} className="block">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-neutral-400">
                    {w.label}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    disabled={!canEditSeo}
                    value={weights[w.key]}
                    onChange={(e) => updateWeight(w.key, Number(e.target.value))}
                    className="mt-0.5 w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 font-mono font-bold tabular-nums"
                  />
                </label>
              ))}
            </div>
            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
              <div className="text-[10px] font-mono uppercase text-slate-400 mb-1.5 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-[#10B981]" />
                <span>Current Top 3 Ranked Stories</span>
              </div>
              <ol className="space-y-1 text-[11px]">
                {publishedArticles.slice(0, 3).map((art, i) => (
                  <li key={art.id} className="flex items-center justify-between gap-2 truncate">
                    <span className="truncate font-semibold text-slate-800 dark:text-neutral-200">
                      {i + 1}. {art.title}
                    </span>
                    <span className="font-mono text-[10px] text-[#6D28D9] dark:text-violet-400 shrink-0 tabular-nums">
                      P{art.priorityRank ?? 50}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-3">
              <Activity className="w-4 h-4 text-[#10B981]" />
              <span>Live Core Web Vitals</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                <div className="text-[10px] text-slate-400">LCP</div>
                <div className="font-mono font-bold text-emerald-600 tabular-nums mt-0.5">
                  {webVitals.lcpMs !== null ? `${webVitals.lcpMs}ms` : 'OK'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                <div className="text-[10px] text-slate-400">CLS</div>
                <div className="font-mono font-bold text-emerald-600 tabular-nums mt-0.5">
                  {webVitals.cls !== null ? webVitals.cls : '0.00'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800">
                <div className="text-[10px] text-slate-400">INP</div>
                <div className="font-mono font-bold text-emerald-600 tabular-nums mt-0.5">
                  {webVitals.inpMs !== null ? `${webVitals.inpMs}ms` : 'Fast'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AI SEO & GEO Optimizer + Live Crawler Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 text-[#7C3AED]" />
              <span>AI Entity, Citation &amp; Discover Optimizer</span>
            </div>
            <button
              type="button"
              onClick={() => void handleRunOptimizer()}
              disabled={optimizing}
              className="inline-flex items-center gap-2 min-h-[38px] px-4 py-2 bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white text-xs font-bold rounded-xl disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{optimizing ? 'Analyzing Dispatch...' : 'Run AI SEO & GEO Audit'}</span>
            </button>
          </div>

          <label className="block text-xs font-semibold text-slate-500 mb-1.5">
            Select Dispatch to Audit &amp; Enrich
          </label>
          <select
            value={selectedArticleId}
            onChange={(e) => {
              setSelectedArticleId(e.target.value);
              setAiResult(null);
            }}
            className="w-full min-h-[40px] p-2.5 text-xs bg-[#F6F7FB] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 rounded-xl mb-4"
          >
            {articles.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.category}] {a.title}
              </option>
            ))}
          </select>

          {targetArticle && !aiResult && (
            <div className="p-4 rounded-xl bg-[#F8F9FD] dark:bg-neutral-950 border border-[#ECEFF5] dark:border-neutral-800 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-slate-400">
                  Schema: {targetArticle.schemaType || 'NewsArticle'} · Rank P{targetArticle.priorityRank ?? 50}
                </span>
                <span className="font-mono text-[11px] font-bold text-[#10B981] tabular-nums">
                  Health {computeArticleSeoHealth(targetArticle)}/100
                </span>
              </div>
              <div>
                <span className="font-semibold text-neutral-500">Current SEO Title: </span>
                <span>{targetArticle.seoTitle || targetArticle.title}</span>
              </div>
              <div>
                <span className="font-semibold text-neutral-500">Meta Description: </span>
                <span>{targetArticle.seoDescription || targetArticle.excerpt}</span>
              </div>
              <div>
                <span className="font-semibold text-neutral-500">AI Citation Summary: </span>
                <span>{targetArticle.aiSummary || 'Run AI audit to generate citation block.'}</span>
              </div>
            </div>
          )}

          {aiResult && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                <span className="font-bold text-emerald-800 dark:text-emerald-300">
                  Google Discover &amp; GEO Readiness Score
                </span>
                <span className="font-mono text-lg font-extrabold text-emerald-600 tabular-nums">
                  {aiResult.discoverReadinessScore} / 100
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <span className="font-bold text-neutral-500 uppercase text-[10px]">Optimized Title</span>
                  <p className="font-semibold text-sm mt-0.5">{aiResult.seoTitle}</p>
                </div>
                <div>
                  <span className="font-bold text-neutral-500 uppercase text-[10px]">Meta Description</span>
                  <p className="mt-0.5 text-neutral-700 dark:text-neutral-300">{aiResult.seoDescription}</p>
                </div>
                <div>
                  <span className="font-bold text-neutral-500 uppercase text-[10px]">Citation-Ready AI Summary</span>
                  <p className="mt-0.5 text-neutral-700 dark:text-neutral-300">{aiResult.aiSummary}</p>
                </div>
                <div>
                  <span className="font-bold text-neutral-500 uppercase text-[10px]">Named Knowledge Graph Entities</span>
                  <p className="mt-0.5 font-mono text-[11px] text-[#0D47FF] dark:text-sky-400">
                    {aiResult.entities?.join(' · ')}
                  </p>
                </div>
                <div>
                  <span className="font-bold text-neutral-500 uppercase text-[10px]">Recommendations</span>
                  <ul className="mt-1 list-disc pl-4 space-y-1 text-neutral-600 dark:text-neutral-300">
                    {aiResult.geoRecommendations?.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleApplyToArticle()}
                className="min-h-[38px] px-4 py-2 bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                Save Metadata to Article Record
              </button>
            </div>
          )}
        </div>

        {/* Live Crawler Files Inspector */}
        <div className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <FileCode2 className="w-4 h-4 text-[#7C3AED]" />
              <span>Live Crawler &amp; Feed Previews</span>
            </div>
            <Globe className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-b border-neutral-200 dark:border-neutral-800 pb-2 mb-3 text-xs font-semibold">
            {(
              [
                { id: 'llms', label: 'llms.txt' },
                { id: 'llms_full', label: 'llms-full.txt' },
                { id: 'robots', label: 'robots.txt' },
                { id: 'news', label: 'news-sitemap.xml' },
                { id: 'sitemap', label: 'sitemap.xml' },
                { id: 'rss', label: 'rss.xml' },
                { id: 'ads', label: 'ads.txt' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFileTab(tab.id)}
                className={`px-2 py-1 rounded cursor-pointer whitespace-nowrap ${
                  activeFileTab === tab.id
                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <pre className="flex-1 min-h-[280px] max-h-[360px] overflow-auto p-3 rounded-xl bg-neutral-950 text-neutral-200 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
            {previewBundle
              ? activeFileTab === 'llms'
                ? previewBundle.llmsTxt
                : activeFileTab === 'llms_full'
                  ? previewBundle.llmsFullTxt || 'Loading /llms-full.txt...'
                  : activeFileTab === 'robots'
                    ? previewBundle.robotsTxt
                    : activeFileTab === 'news'
                      ? previewBundle.newsSitemapXml
                      : activeFileTab === 'rss'
                        ? previewBundle.rssXml || 'Loading /rss.xml...'
                        : activeFileTab === 'ads'
                          ? previewBundle.adsTxt || 'Loading /ads.txt...'
                          : previewBundle.sitemapXml
              : 'Loading live endpoint previews...'}
          </pre>
        </div>
      </div>

      {/* Bulk SEO & Ranking Health Audit Table */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Bulk Dispatch SEO, Schema &amp; Ranking Health Audit
            </h3>
            <p className="text-[11px] text-slate-500">
              Average readiness across recent dispatches: <strong className="text-[#10B981] tabular-nums">{auditSummary.avgScore}%</strong>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-600 font-bold">
            <CheckCircle2 className="w-4 h-4" />
            <span>{auditSummary.scored.length} Audited Stories</span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-mono uppercase text-slate-400">
                <th className="py-2 pr-3">Headline</th>
                <th className="py-2 px-3">Desk / Topic</th>
                <th className="py-2 px-3">Schema</th>
                <th className="py-2 px-3">Priority</th>
                <th className="py-2 px-3">Health</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {auditSummary.scored.map(({ article, score }) => (
                <tr key={article.id} className="hover:bg-neutral-50/70 dark:hover:bg-white/5">
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white max-w-xs truncate">
                    {article.title}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                    {article.category}
                    {article.topic ? ` · ${article.topic}` : ''}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                    {article.schemaType || 'NewsArticle'}
                    {article.noIndex ? ' · noindex' : ''}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold tabular-nums whitespace-nowrap">
                    {article.isSticky ? 'PIN · ' : ''}P{article.priorityRank ?? 50}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold tabular-nums whitespace-nowrap">
                    <span className={score >= 80 ? 'text-emerald-600' : score >= 55 ? 'text-amber-600' : 'text-rose-600'}>
                      {score}%
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleRunOptimizer(article)}
                      className="px-2.5 py-1 rounded-lg border border-[#E8ECF4] dark:border-neutral-700 hover:border-[#7C3AED] text-[11px] font-semibold text-[#6D28D9] dark:text-violet-400 cursor-pointer"
                    >
                      AI Optimize
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
