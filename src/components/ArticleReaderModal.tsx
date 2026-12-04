import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Globe2,
  Heart,
  MessageSquare,
  Play,
  Share2,
  Sparkles,
  Tag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { CommentItem, LanguageCode } from '../types/newspaper';
import { AdSlotUnit } from './AdSlotUnit';
import {
  claimAudioFocus,
  fetchServerTtsAudioUrl,
  onOtherAudioClaimed,
  playMediaElementSafely,
  setMediaSessionMetadata,
  SpeechController,
  startChunkedSpeech,
  unlockMobileAudio,
} from '../utils/audioPlayer';

const FALLBACK_ARTICLE_IMG = '/src/assets/images/hero_climate_desk_1795430987467.jpg';

function toAbsoluteSafeUrl(rawUrl: string | undefined, baseUrl: string): string {
  try {
    return new URL(rawUrl || FALLBACK_ARTICLE_IMG, baseUrl).toString();
  } catch {
    return `${baseUrl}${FALLBACK_ARTICLE_IMG}`;
  }
}

export function ArticleReaderModal() {
  const {
    activeArticle,
    closeArticle,
    openArticle,
    publishedArticles,
    setSelectedCategory,
    setSelectedTopic,
    setSelectedTag,
    setSearchQuery,
    setActiveView,
    isBookmarked,
    toggleBookmark,
    likedArticleIds,
    toggleLikeArticle,
    fetchArticleComments,
    postComment,
    moderateComment,
    reportComment,
    permissions,
    user,
    isStaffAuthenticated,
    pushToast,
    siteSettings,
    isRtl,
    t,
  } = useNewspaper();

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [honeypotWebsite, setHoneypotWebsite] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(true);
  const speechCtrlRef = useRef<SpeechController | null>(null);
  const modalAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechReqIdRef = useRef(0);

  const [aiBriefing, setAiBriefing] = useState<{
    summary: string;
    keyTakeaways: string[];
    entities: string[];
    citationLine: string;
  } | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);

  const [translated, setTranslated] = useState<{
    lang: LanguageCode;
    title: string;
    excerpt: string;
    content: string;
  } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    speechReqIdRef.current += 1;
    setShowVideo(false);
    setShowPdfPreview(true);
    setAiBriefing(null);
    setTranslated(null);
    setIsSpeaking(false);
    setLoadingAudio(false);
    speechCtrlRef.current?.stop();
    speechCtrlRef.current = null;
    if (modalAudioRef.current) {
      modalAudioRef.current.pause();
      modalAudioRef.current.removeAttribute('src');
      modalAudioRef.current.load();
    }
    if (!activeArticle) return;

    fetchArticleComments(activeArticle.id).then(setComments).catch(() => setComments([]));

    // Respect per-article noIndex directive dynamically
    const robotsMetaId = 'iconpostbd-article-robots';
    let robotsEl = document.getElementById(robotsMetaId) as HTMLMetaElement | null;
    if (activeArticle.noIndex) {
      if (!robotsEl) {
        robotsEl = document.createElement('meta');
        robotsEl.id = robotsMetaId;
        robotsEl.name = 'robots';
        document.head.appendChild(robotsEl);
      }
      robotsEl.content = 'noindex, nofollow';
    } else if (robotsEl) {
      robotsEl.remove();
    }

    // Inject NewsArticle / ReportageNewsArticle / AnalysisNewsArticle JSON-LD for Google News & LLM crawlers
    const scriptId = 'iconpostbd-article-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    const baseUrl = window.location.origin;
    scriptEl.text = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': activeArticle.schemaType || 'NewsArticle',
      headline: activeArticle.seoTitle || activeArticle.title,
      description: activeArticle.seoDescription || activeArticle.excerpt,
      image: [toAbsoluteSafeUrl(activeArticle.ogImageUrl || activeArticle.imageUrl, baseUrl)],
      datePublished: activeArticle.publishedAt || new Date().toISOString(),
      dateModified: activeArticle.publishedAt || new Date().toISOString(),
      author: [{ '@type': 'Person', name: activeArticle.authorName }],
      publisher: {
        '@type': 'NewsMediaOrganization',
        name: siteSettings.siteName || 'iconpostbd Newspaper',
      },
      mainEntityOfPage: activeArticle.canonicalUrl || `${baseUrl}/?article=${activeArticle.slug}`,
      articleSection: activeArticle.category,
      keywords: (activeArticle.focusKeywords || activeArticle.tags || []).join(', '),
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeArticle();
    };
    window.addEventListener('keydown', onKeyDown);

    const unsubAudio = onOtherAudioClaimed('article-modal', () => {
      speechCtrlRef.current?.stop();
      speechCtrlRef.current = null;
      modalAudioRef.current?.pause();
      setIsSpeaking(false);
      setLoadingAudio(false);
    });

    const audioEl = modalAudioRef.current;
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unsubAudio();
      speechCtrlRef.current?.stop();
      speechCtrlRef.current = null;
      audioEl?.pause();
      document.getElementById(scriptId)?.remove();
      document.getElementById(robotsMetaId)?.remove();
    };
  }, [activeArticle, fetchArticleComments, closeArticle, siteSettings.siteName]);

  const { prevStory, nextStory, relatedStories } = useMemo(() => {
    if (!activeArticle) {
      return { prevStory: null, nextStory: null, relatedStories: [] };
    }
    const idx = publishedArticles.findIndex((a) => a.id === activeArticle.id);
    const prev = idx > 0 ? publishedArticles[idx - 1] : null;
    const next = idx >= 0 && idx < publishedArticles.length - 1 ? publishedArticles[idx + 1] : null;
    const sameCat = publishedArticles.filter(
      (a) => a.id !== activeArticle.id && a.category === activeArticle.category
    );
    const fallbackPool = publishedArticles.filter(
      (a) => a.id !== activeArticle.id && a.category !== activeArticle.category
    );
    return {
      prevStory: prev,
      nextStory: next,
      relatedStories: [...sameCat, ...fallbackPool].slice(0, 3),
    };
  }, [activeArticle, publishedArticles]);

  if (!activeArticle) return null;

  const displayTitle = translated ? translated.title : activeArticle.title;
  const displayExcerpt = translated ? translated.excerpt : activeArticle.excerpt;
  const displayContent = translated ? translated.content : activeArticle.content;
  const paragraphs = displayContent.split(/\n\s*\n/).filter(Boolean);
  const liked = likedArticleIds.includes(activeArticle.id);
  const bookmarked = isBookmarked(activeArticle.id);

  const playServerTtsFallback = async () => {
    const reqId = ++speechReqIdRef.current;
    setLoadingAudio(true);
    const wavUrl = await fetchServerTtsAudioUrl(`${displayTitle}. ${displayExcerpt}. ${displayContent}`);
    if (speechReqIdRef.current !== reqId) return;
    setLoadingAudio(false);
    if (!wavUrl || !modalAudioRef.current) {
      setIsSpeaking(false);
      pushToast('Audio Notice', 'Device speech engine unavailable. Add Gemini key or MP3 audio in Admin.');
      return;
    }
    claimAudioFocus('article-modal');
    setMediaSessionMetadata({
      title: displayTitle,
      artist: activeArticle.authorName,
      album: activeArticle.category,
      artworkUrl: activeArticle.imageUrl,
    });
    const ok = await playMediaElementSafely(modalAudioRef.current, wavUrl);
    if (speechReqIdRef.current !== reqId) {
      modalAudioRef.current.pause();
      return;
    }
    if (ok) {
      setIsSpeaking(true);
    } else {
      setIsSpeaking(false);
      pushToast('Audio Notice', 'Tap Listen again to allow audio playback on this device.');
    }
  };

  const startModalSpeech = () => {
    const reqId = ++speechReqIdRef.current;
    setMediaSessionMetadata({
      title: displayTitle,
      artist: activeArticle.authorName,
      album: activeArticle.category,
      artworkUrl: activeArticle.imageUrl,
    });
    const ctrl = startChunkedSpeech({
      playerId: 'article-modal',
      text: `${displayTitle}. ${displayExcerpt}. ${displayContent}`,
      rate: 1.0,
      onComplete: () => {
        if (speechReqIdRef.current !== reqId) return;
        speechCtrlRef.current = null;
        setIsSpeaking(false);
      },
      onFallbackAudioNeeded: () => {
        if (speechReqIdRef.current !== reqId) return;
        speechCtrlRef.current = null;
        void playServerTtsFallback();
      },
      onError: () => {
        if (speechReqIdRef.current !== reqId) return;
        speechCtrlRef.current = null;
        void playServerTtsFallback();
      },
    });
    if (ctrl) {
      speechCtrlRef.current = ctrl;
      setIsSpeaking(true);
    }
  };

  const handleToggleSpeech = () => {
    if (isSpeaking || loadingAudio) {
      speechReqIdRef.current += 1;
      speechCtrlRef.current?.stop();
      speechCtrlRef.current = null;
      modalAudioRef.current?.pause();
      setIsSpeaking(false);
      setLoadingAudio(false);
      return;
    }

    unlockMobileAudio();

    if (activeArticle.audioUrl && !translated && modalAudioRef.current) {
      claimAudioFocus('article-modal');
      setMediaSessionMetadata({
        title: displayTitle,
        artist: activeArticle.authorName,
        album: activeArticle.category,
        artworkUrl: activeArticle.imageUrl,
      });
      setIsSpeaking(true);
      void playMediaElementSafely(modalAudioRef.current, activeArticle.audioUrl).then((ok) => {
        if (!ok) {
          startModalSpeech();
        }
      });
      return;
    }

    startModalSpeech();
  };

  const handleGenerateBriefing = async () => {
    setLoadingBriefing(true);
    try {
      const resp = await fetch('/api/ai/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeArticle.title,
          content: activeArticle.content,
          category: activeArticle.category,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Briefing failed.');
      setAiBriefing(data);
    } catch (err) {
      pushToast('AI Briefing Notice', err instanceof Error ? err.message : 'Unable to fetch AI briefing.');
    } finally {
      setLoadingBriefing(false);
    }
  };

  const handleTranslate = async (lang: LanguageCode) => {
    if (lang === 'en') {
      setTranslated(null);
      return;
    }
    setTranslating(true);
    try {
      const resp = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeArticle.title,
          excerpt: activeArticle.excerpt,
          content: activeArticle.content,
          targetLanguage: lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Translation unavailable.');
      setTranslated({ lang, ...data });
    } catch (err) {
      pushToast('Translation Notice', err instanceof Error ? err.message : 'Unable to translate article.');
    } finally {
      setTranslating(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?article=${activeArticle.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: activeArticle.title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2000);
        pushToast('Link Copied', 'Canonical dispatch URL copied to clipboard.');
      }
    } catch {
      // cancelled
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    const ok = await postComment(activeArticle.id, commentText, honeypotWebsite);
    if (ok) {
      setCommentText('');
      setHoneypotWebsite('');
      const refreshed = await fetchArticleComments(activeArticle.id);
      setComments(refreshed);
    }
    setPostingComment(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      onClick={closeArticle}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs overflow-y-auto flex justify-center p-0 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl min-h-screen sm:min-h-0 bg-[#FDFBF7] dark:bg-[#0B0F17] text-neutral-900 dark:text-neutral-100 rounded-none sm:rounded-md shadow-2xl border-0 sm:border border-neutral-200 dark:border-neutral-800 my-auto overflow-hidden"
      >
        {/* Top Modal Action Bar */}
        <div className="sticky top-0 z-20 bg-white/95 dark:bg-[#0f1623]/95 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
            <button
              type="button"
              onClick={() => {
                closeArticle();
                setSearchQuery('');
                setSelectedTopic('All');
                setSelectedTag('All');
                setSelectedCategory(activeArticle.category);
                setActiveView('frontpage');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-2 py-0.5 bg-[#E1262D] hover:opacity-90 text-white font-bold uppercase rounded-sm shrink-0 cursor-pointer transition-opacity"
            >
              {activeArticle.category}
            </button>
            <span className="font-mono text-neutral-500 truncate">{activeArticle.displayDate}</span>
            <span className="hidden sm:inline text-neutral-400">·</span>
            <span className="hidden sm:inline font-mono text-neutral-500 tabular-nums">
              {activeArticle.readMinutes || 4} min read
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Language Translation Selector */}
            <label className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-xs border border-neutral-200 dark:border-neutral-700 rounded bg-neutral-50 dark:bg-neutral-900">
              <Globe2 className="w-3.5 h-3.5 text-neutral-500" />
              <select
                aria-label="Translate article"
                disabled={translating}
                value={translated?.lang || 'en'}
                onChange={(e) => void handleTranslate(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-semibold uppercase focus:outline-none cursor-pointer"
              >
                <option value="en">EN</option>
                <option value="es">ES</option>
                <option value="fr">FR</option>
                <option value="de">DE</option>
                <option value="ja">JA</option>
                <option value="bn">BN · বাংলা</option>
                <option value="hi">HI · हिन्दी</option>
                <option value="ar">AR · العربية</option>
              </select>
            </label>

            <audio
              ref={modalAudioRef}
              playsInline
              preload="metadata"
              onEnded={() => setIsSpeaking(false)}
              onError={() => {
                if (isSpeaking) {
                  setIsSpeaking(false);
                }
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleToggleSpeech}
              className={`inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
                isSpeaking || loadingAudio
                  ? 'border-[#E1262D] bg-[#E1262D]/10 text-[#E1262D]'
                  : 'border-neutral-200 dark:border-neutral-700 hover:border-[#E1262D]'
              }`}
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {loadingAudio ? 'Loading Audio...' : isSpeaking ? 'Stop Audio' : 'Listen'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void toggleBookmark(activeArticle)}
              className="w-9 h-9 inline-flex items-center justify-center rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#E1262D] cursor-pointer"
              title="Bookmark story"
              aria-label="Bookmark story"
            >
              <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-[#E1262D] text-[#E1262D]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="w-9 h-9 inline-flex items-center justify-center rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#E1262D] cursor-pointer"
              title="Share canonical URL"
              aria-label="Share canonical URL"
            >
              {copiedShare ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={closeArticle}
              aria-label="Close article reader"
              className="w-9 h-9 inline-flex items-center justify-center rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-[#E1262D] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Article Body */}
        <article
          dir={translated?.lang === 'ar' || (!translated && (activeArticle.language === 'ar' || isRtl)) ? 'rtl' : 'ltr'}
          className="p-5 sm:p-10 max-w-3xl mx-auto"
        >
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight text-neutral-950 dark:text-white">
            {displayTitle}
          </h1>

          {activeArticle.subtitle && (
            <p className="mt-3 text-lg text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {activeArticle.subtitle}
            </p>
          )}

          <div className="mt-5 pb-5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-600 dark:text-neutral-400">
            <div>
              By <strong className="text-neutral-900 dark:text-white">{activeArticle.authorName}</strong>
              {activeArticle.locationName && <> · {activeArticle.locationName}</>}
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => void toggleLikeArticle(activeArticle)}
                className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                  liked ? 'text-[#E1262D]' : 'hover:text-[#E1262D]'
                }`}
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-[#E1262D]' : ''}`} />
                <span>{activeArticle.likesCount + (liked ? 1 : 0)}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateBriefing()}
                disabled={loadingBriefing}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#0D47FF] hover:bg-[#0a38cc] text-white font-semibold rounded cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loadingBriefing ? 'Synthesizing...' : 'AI Citation Brief'}</span>
              </button>
            </div>
          </div>

          {(activeArticle.verificationTier || activeArticle.sourceDomain || activeArticle.perspective) && (
            <div className="mt-4 px-4 py-2.5 rounded-md bg-neutral-100/80 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-300">
              <span>
                <strong className="text-neutral-900 dark:text-white">
                  {activeArticle.verificationTier === 'verified_wire'
                    ? 'Verified Newsroom'
                    : activeArticle.verificationTier === 'independent_verified'
                      ? 'Independent / OSINT Verified'
                      : 'Social Press Link (Verify Primary Context)'}
                </strong>
                {activeArticle.sourceDomain ? ` · ${activeArticle.sourceDomain}` : ''}
                {activeArticle.perspective ? ` · ${activeArticle.perspective}` : ''}
                {(activeArticle.crossSourceCount || 1) >= 2
                  ? ` · Corroborated by ${activeArticle.crossSourceCount} outlets`
                  : ''}
              </span>
              {activeArticle.sourceUrl &&
                (/^https?:\/\//i.test(activeArticle.sourceUrl.trim()) ||
                  activeArticle.sourceUrl.trim().startsWith('/')) && (
                  <a
                    href={activeArticle.sourceUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#0D47FF] dark:text-sky-400 hover:underline whitespace-nowrap"
                  >
                    <span>Original Publisher</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
            </div>
          )}

          {/* Lead Visual or Video News Player */}
          <div className="my-6 relative rounded-md overflow-hidden bg-neutral-900">
            {showVideo &&
            activeArticle.videoUrl &&
            (/^https?:\/\//i.test(activeArticle.videoUrl.trim()) ||
              activeArticle.videoUrl.trim().startsWith('/uploads/')) ? (
              <video
                src={activeArticle.videoUrl.trim()}
                controls
                autoPlay
                className="w-full max-h-[420px] bg-black"
              />
            ) : (
              <>
                <img
                  src={activeArticle.imageUrl || FALLBACK_ARTICLE_IMG}
                  alt={displayTitle}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith(FALLBACK_ARTICLE_IMG)) img.src = FALLBACK_ARTICLE_IMG;
                  }}
                  className="w-full max-h-[420px] object-cover"
                />
                {activeArticle.videoUrl &&
                  (/^https?:\/\//i.test(activeArticle.videoUrl.trim()) ||
                    activeArticle.videoUrl.trim().startsWith('/uploads/')) && (
                    <button
                      type="button"
                      onClick={() => setShowVideo(true)}
                      className="absolute bottom-4 left-4 inline-flex items-center gap-2 px-4 py-2 bg-[#E1262D] hover:bg-[#c51e24] text-white text-xs font-bold rounded shadow-lg cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Play Video Dispatch</span>
                    </button>
                  )}
              </>
            )}
          </div>

          {/* Generative AI Citation Summary (Always available from article metadata or live Gemini call) */}
          {(aiBriefing || activeArticle.aiSummary) && (
            <div className="my-6 p-5 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D47FF] dark:text-sky-400 mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Citation & Executive Summary</span>
              </div>
              <p className="text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed">
                {aiBriefing?.summary || activeArticle.aiSummary}
              </p>
              {aiBriefing?.keyTakeaways && aiBriefing.keyTakeaways.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300 list-disc pl-5">
                  {aiBriefing.keyTakeaways.map((point, idx) => (
                    <li key={idx}>{point}</li>
                  ))}
                </ul>
              )}
              {aiBriefing?.citationLine && (
                <div className="mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 font-mono text-[11px] text-neutral-500">
                  Citation: {aiBriefing.citationLine}
                </div>
              )}
            </div>
          )}

          {/* Attached PDF Dossier Document */}
          {activeArticle.pdfUrl &&
            (/^https?:\/\//i.test(activeArticle.pdfUrl.trim()) ||
              activeArticle.pdfUrl.trim().startsWith('/uploads/') ||
              activeArticle.pdfUrl.trim().startsWith('/assets/')) && (
            <div className="my-6 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#E1262D] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                      Attached PDF Dossier
                    </div>
                    <div className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                      {activeArticle.pdfTitle || `${activeArticle.title} (PDF Brief)`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowPdfPreview((p) => !p)}
                    className="px-3 py-1.5 rounded border border-neutral-200 dark:border-neutral-700 text-xs font-semibold hover:border-[#E1262D] cursor-pointer whitespace-nowrap"
                  >
                    {showPdfPreview ? 'Hide Viewer' : 'Preview PDF'}
                  </button>
                  <a
                    href={activeArticle.pdfUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-neutral-200 dark:border-neutral-700 text-xs font-semibold hover:border-[#0D47FF] whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </a>
                  <a
                    href={activeArticle.pdfUrl.trim()}
                    download
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#0D47FF] hover:bg-[#0a38cc] text-white text-xs font-bold whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </a>
                </div>
              </div>
              {showPdfPreview && (
                <iframe
                  src={activeArticle.pdfUrl.trim()}
                  title={activeArticle.pdfTitle || 'PDF Document Preview'}
                  className="w-full h-[460px] bg-neutral-100 dark:bg-neutral-950"
                />
              )}
            </div>
          )}

          {/* Editorial Copy with Drop Cap */}
          <div className="space-y-5 text-[16px] leading-[1.8] text-neutral-800 dark:text-neutral-200">
            {paragraphs.map((para, idx) => (
              <p key={idx} className={idx === 0 ? 'drop-cap' : ''}>
                {para}
              </p>
            ))}
          </div>

          <AdSlotUnit placement="in_article" className="my-7" />

          {/* Topics, Tags & Canonical SEO Metadata */}
          {(activeArticle.topic ||
            activeArticle.isTrending ||
            (activeArticle.tags && activeArticle.tags.length > 0) ||
            (activeArticle.focusKeywords && activeArticle.focusKeywords.length > 0)) && (
            <div className="mt-8 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs text-neutral-500 dark:text-neutral-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {activeArticle.topic && (
                  <button
                    type="button"
                    onClick={() => {
                      closeArticle();
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setSelectedTag('All');
                      setSelectedTopic(activeArticle.topic!);
                      setActiveView('frontpage');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200 hover:text-[#E1262D] cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5 text-[#E1262D]" />
                    <span>Topic: {activeArticle.topic}</span>
                  </button>
                )}
                {activeArticle.isTrending && (
                  <span className="font-mono uppercase text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    Trending Dispatch
                  </span>
                )}
                {activeArticle.tags && activeArticle.tags.length > 0 && (
                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                    <Tag className="w-3.5 h-3.5 text-[#0D47FF]" />
                    {activeArticle.tags.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => {
                          closeArticle();
                          setSearchQuery('');
                          setSelectedCategory('All');
                          setSelectedTopic('All');
                          setSelectedTag(tg);
                          setActiveView('frontpage');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-[#0D47FF] hover:text-white transition-colors cursor-pointer"
                      >
                        {tg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {activeArticle.focusKeywords && activeArticle.focusKeywords.length > 0 && (
                <div>
                  <span className="font-semibold text-neutral-700 dark:text-neutral-200 mr-2">
                    Indexed Entities:
                  </span>
                  {activeArticle.focusKeywords.join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* Previous / Next Dispatch Bar */}
          {(prevStory || nextStory) && (
            <div className="mt-8 pt-6 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {prevStory ? (
                <button
                  type="button"
                  onClick={() => openArticle(prevStory)}
                  className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#E1262D] text-left flex items-start gap-2.5 cursor-pointer transition-colors group"
                >
                  <ChevronLeft className="w-4 h-4 text-neutral-400 group-hover:text-[#E1262D] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase text-neutral-400">Previous Story</div>
                    <div className="font-display font-bold text-neutral-900 dark:text-white line-clamp-1 group-hover:text-[#E1262D] mt-0.5">
                      {prevStory.title}
                    </div>
                  </div>
                </button>
              ) : (
                <div />
              )}
              {nextStory && (
                <button
                  type="button"
                  onClick={() => openArticle(nextStory)}
                  className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#E1262D] text-right flex items-start justify-end gap-2.5 cursor-pointer transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase text-neutral-400">Next Story</div>
                    <div className="font-display font-bold text-neutral-900 dark:text-white line-clamp-1 group-hover:text-[#E1262D] mt-0.5">
                      {nextStory.title}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-[#E1262D] shrink-0 mt-0.5" />
                </button>
              )}
            </div>
          )}

          {/* Related Dispatches */}
          {relatedStories.length > 0 && (
            <section aria-label="Related Dispatches" className="mt-8 pt-6 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
              <h3 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
                More from {activeArticle.category} &amp; Related Desks
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {relatedStories.map((rel, rIdx) => (
                  <button
                    key={`rel-${rel.id}-${rIdx}`}
                    type="button"
                    onClick={() => openArticle(rel)}
                    className="text-left rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#E1262D] transition-colors cursor-pointer group flex flex-col"
                  >
                    <img
                      src={rel.imageUrl || FALLBACK_ARTICLE_IMG}
                      alt={rel.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-28 object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="p-3 space-y-1">
                      <div className="font-mono text-[10px] font-bold uppercase text-[#E1262D]">
                        {rel.category}
                      </div>
                      <div className="font-display text-xs font-bold text-neutral-900 dark:text-white line-clamp-2 group-hover:text-[#E1262D] leading-snug">
                        {rel.title}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Comments Section */}
          {siteSettings.enableComments && (
            <section className="mt-10 pt-8 border-t border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 mb-4">
                <MessageSquare className="w-4 h-4 text-[#E1262D]" />
                <h3 className="font-display text-xl font-bold">
                  {t.commentsTitle || 'Reader Commentary'} ({comments.length})
                </h3>
              </div>

              {isStaffAuthenticated || (user && permissions.canComment) ? (
                <form onSubmit={handleCommentSubmit} className="mb-6">
                  <div className="sr-only" aria-hidden="true">
                    <label htmlFor="comment-website-hp">Website</label>
                    <input
                      id="comment-website-hp"
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypotWebsite}
                      onChange={(e) => setHoneypotWebsite(e.target.value)}
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={t.postCommentPlaceholder || 'Contribute an informed perspective to this dispatch...'}
                    className="w-full p-3 text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded focus:outline-none focus:border-[#E1262D]"
                  />
                  <div className="mt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={postingComment || commentText.trim().length < 2}
                      className="px-4 py-2 bg-[#E1262D] hover:bg-[#c51e24] text-white text-xs font-bold rounded disabled:opacity-50 cursor-pointer"
                    >
                      {postingComment ? 'Posting...' : t.postCommentBtn || 'Post Comment'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-5">
                  Editorial commentary is restricted to verified newsroom contributors.
                </p>
              )}

              <div className="space-y-3">
                {comments.length === 0 ? (
                  <p className="text-xs text-neutral-500">No comments on this dispatch yet.</p>
                ) : (
                  comments.map((cmt) => (
                    <div
                      key={cmt.id}
                      className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-bold text-neutral-900 dark:text-white">
                          {cmt.authorName}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] uppercase text-neutral-400">
                            {cmt.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => void reportComment(cmt.id)}
                            className="text-[11px] font-semibold text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                            title="Report spam or abuse"
                          >
                            Report
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-neutral-700 dark:text-neutral-300">{cmt.content}</p>
                      {permissions.canModerateComments && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={async () => {
                              await moderateComment(activeArticle.id, cmt.id, 'approved');
                              setComments(await fetchArticleComments(activeArticle.id));
                            }}
                            className="text-emerald-600 hover:underline cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await moderateComment(activeArticle.id, cmt.id, 'hidden');
                              setComments(await fetchArticleComments(activeArticle.id));
                            }}
                            className="text-neutral-500 hover:underline cursor-pointer"
                          >
                            Hide
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await moderateComment(activeArticle.id, cmt.id, 'flagged');
                              setComments(await fetchArticleComments(activeArticle.id));
                            }}
                            className="text-amber-600 hover:underline cursor-pointer"
                          >
                            Flag
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await moderateComment(activeArticle.id, cmt.id, 'removed');
                              setComments(await fetchArticleComments(activeArticle.id));
                            }}
                            className="text-[#E1262D] hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  );
}
