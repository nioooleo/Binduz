import { ArrowUpRight, Building2, Check, Copy, ExternalLink, HeartHandshake, Megaphone, Sparkles } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { AdCampaign, AffiliateOfferItem } from '../types/newspaper';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export function isValidAdsensePublisherId(id?: string): boolean {
  return Boolean(id && /^ca-pub-\d{10,20}$/.test(id.trim()));
}

export function isValidAdsenseSlotId(id?: string): boolean {
  return Boolean(id && /^\d{6,20}$/.test(id.trim()));
}

function isSafeHttpsUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if ((u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function openSafeUrl(url: string) {
  const safe = isSafeHttpsUrl(url);
  if (!safe) return;
  const link = document.createElement('a');
  link.href = safe;
  link.target = '_blank';
  link.rel = 'noopener noreferrer sponsored';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Loads Google AdSense script cleanly once when enabled & configured with a verified ca-pub-* ID.
 */
export function AdsenseScriptLoader() {
  const { siteSettings } = useNewspaper();
  const monetization = siteSettings.monetizationSettings;
  const pubId = monetization?.adsense?.publisherId?.trim() || '';
  const enabled = Boolean(
    monetization?.enableMonetization &&
      monetization?.adsense?.enabled &&
      isValidAdsensePublisherId(pubId)
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('iconpostbd-adsense-sdk');
    if (!enabled) {
      existing?.remove();
      return;
    }
    if (existing && existing.getAttribute('data-pub-id') === pubId) {
      return;
    }
    existing?.remove();
    const script = document.createElement('script');
    script.id = 'iconpostbd-adsense-sdk';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.setAttribute('data-pub-id', pubId);
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      pubId
    )}`;
    document.head.appendChild(script);
  }, [enabled, pubId]);

  return null;
}

export type AdSlotPlacement = 'leaderboard' | 'in_feed' | 'in_article' | 'sidebar';

interface AdSlotUnitProps {
  placement: AdSlotPlacement;
  className?: string;
  compact?: boolean;
}

const CAMPAIGN_PLACEMENT_MAP: Record<AdSlotPlacement, AdCampaign['placement']> = {
  leaderboard: 'hero_ribbon',
  in_feed: 'newsletter_sponsor',
  in_article: 'article_inline',
  sidebar: 'sidebar_featured',
};

export function AdSlotUnit({ placement, className = '', compact = false }: AdSlotUnitProps) {
  const {
    siteSettings,
    campaigns,
    trackCampaignClick,
    trackCampaignImpression,
    openCustomPage,
  } = useNewspaper();

  const monetization = siteSettings.monetizationSettings;
  const pubId = monetization?.adsense?.publisherId?.trim() || '';
  const slotId =
    placement === 'leaderboard'
      ? monetization?.adsense?.leaderboardSlotId?.trim()
      : placement === 'in_feed'
        ? monetization?.adsense?.inFeedSlotId?.trim()
        : placement === 'in_article'
          ? monetization?.adsense?.inArticleSlotId?.trim()
          : monetization?.adsense?.sidebarSlotId?.trim();

  const canRenderAdsense = Boolean(
    monetization?.enableMonetization &&
      monetization?.adsense?.enabled &&
      isValidAdsensePublisherId(pubId) &&
      isValidAdsenseSlotId(slotId)
  );

  const adsensePushedRef = useRef<string | null>(null);
  const trackedCampRef = useRef<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!canRenderAdsense || !slotId) return;
    const key = `${pubId}:${slotId}:${placement}`;
    if (adsensePushedRef.current === key) return;
    adsensePushedRef.current = key;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense script still loading or blocked by extension
    }
  }, [canRenderAdsense, pubId, slotId, placement]);

  const activeCampaign = campaigns.find(
    (c) =>
      c.status === 'active' &&
      (c.placement === CAMPAIGN_PLACEMENT_MAP[placement] || placement === 'leaderboard')
  );

  useEffect(() => {
    if (canRenderAdsense || !activeCampaign) return;
    if (trackedCampRef.current === activeCampaign.id) return;
    trackedCampRef.current = activeCampaign.id;
    trackCampaignImpression(activeCampaign);
  }, [canRenderAdsense, activeCampaign, trackCampaignImpression]);

  if (monetization?.enableMonetization === false) {
    return null;
  }

  const primaryColor = siteSettings.primaryColor || '#E1262D';
  const showLabel = monetization?.showSponsorLabels !== false;

  // 1. Live Google AdSense Slot when configured
  if (canRenderAdsense && slotId) {
    return (
      <aside
        aria-label="Advertisement"
        className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 p-3 sm:p-4 text-center ${className}`}
      >
        {showLabel && (
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400 mb-2">
            Advertisement
          </div>
        )}
        <ins
          className="adsbygoogle block w-full overflow-hidden"
          data-ad-client={pubId}
          data-ad-slot={slotId}
          data-ad-format={placement === 'in_article' ? 'fluid' : 'auto'}
          data-ad-layout={placement === 'in_article' ? 'in-article' : undefined}
          data-full-width-responsive="true"
        />
      </aside>
    );
  }

  // 2. Direct Sponsor Campaign Fallback
  if (activeCampaign) {
    return (
      <aside
        aria-label={`Sponsored by ${activeCampaign.sponsor}`}
        className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-2xs ${className}`}
      >
        <div
          className={`p-4 sm:p-5 flex ${
            compact ? 'flex-col gap-3' : 'flex-col sm:flex-row sm:items-center justify-between gap-4'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500">
              <span className="inline-flex items-center gap-1 font-bold text-[#E1262D]">
                <Building2 className="w-3 h-3" />
                <span>{showLabel ? `Sponsored · ${activeCampaign.sponsor}` : activeCampaign.sponsor}</span>
              </span>
              {activeCampaign.offerCode && (
                <span className="text-amber-600 dark:text-amber-400 font-bold">
                  Code: {activeCampaign.offerCode}
                </span>
              )}
            </div>
            <h4 className="font-display text-base sm:text-lg font-bold text-neutral-900 dark:text-white leading-snug">
              {activeCampaign.title}
            </h4>
            {activeCampaign.description && (
              <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                {activeCampaign.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              void trackCampaignClick(activeCampaign);
              if (activeCampaign.targetUrl.startsWith('page:')) {
                openCustomPage(activeCampaign.targetUrl.slice(5));
              } else {
                openSafeUrl(activeCampaign.targetUrl);
              }
            }}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[36px] rounded text-white text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{activeCampaign.buttonText || 'Learn More'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  // 3. Active Affiliate / Multi-Platform Income Offer Fallback
  const activeOffers = (monetization?.affiliateOffers || []).filter(
    (o): o is AffiliateOfferItem => Boolean(o && o.active && isSafeHttpsUrl(o.targetUrl))
  );
  if (activeOffers.length > 0 && (placement === 'in_feed' || placement === 'in_article')) {
    const offer = activeOffers[placement === 'in_article' && activeOffers.length > 1 ? 1 : 0];
    return (
      <aside
        aria-label={`${offer.platform} Partner Recommendation`}
        className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-neutral-900/90 p-4 sm:p-5 ${className}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
              <span className="font-bold text-[#0D47FF] dark:text-sky-400">{offer.platform}</span>
              {offer.badge && <span>· {offer.badge}</span>}
              {showLabel && <span>· Partner Affiliate</span>}
            </div>
            <h4 className="font-display text-base font-bold text-neutral-900 dark:text-white">
              {offer.title}
            </h4>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {offer.description}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {offer.couponCode && (
              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(offer.couponCode || '');
                    setCopiedCodeId(offer.id);
                    setTimeout(() => setCopiedCodeId(null), 2000);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 font-mono text-[11px] font-bold hover:border-[#E1262D] cursor-pointer"
              >
                {copiedCodeId === offer.id ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{offer.couponCode}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => openSafeUrl(offer.targetUrl)}
              style={{ backgroundColor: primaryColor }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-white text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <span>{offer.ctaLabel || 'View Offer'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // 4. Clean House Editorial Support / Media Kit Placement
  if (monetization?.readerSupportEnabled !== false) {
    const customSupportUrl = isSafeHttpsUrl(monetization?.readerSupportUrl);
    const headline =
      placement === 'leaderboard'
        ? 'Advertise & Partner Across iconpostbd Global Editions'
        : monetization?.readerSupportHeadline || 'Support Independent Digital Journalism';
    const desc =
      placement === 'leaderboard'
        ? 'Reach decision-makers across Dhaka, South Asia, and global diaspora desks via Google AdSense, direct broadsheet sponsorships, and branded newsletters.'
        : monetization?.readerSupportDescription ||
          'Every dispatch on iconpostbd remains open-access. Partner with our newsroom or back independent South Asian journalism.';
    const cta =
      placement === 'leaderboard'
        ? 'View Media Kit & Income Options'
        : monetization?.readerSupportCtaLabel || 'Partner With Us';

    return (
      <aside
        aria-label="Editorial Partnership & Reader Support"
        className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/80 px-4 py-3.5 sm:px-5 sm:py-4 ${className}`}
      >
        <div
          className={`flex ${
            compact ? 'flex-col gap-3' : 'flex-col sm:flex-row sm:items-center justify-between gap-3'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
              className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5"
            >
              {placement === 'leaderboard' ? (
                <Megaphone className="w-4 h-4" />
              ) : (
                <HeartHandshake className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500 flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>{placement === 'leaderboard' ? 'Sponsor & Ad Network Desk' : 'Reader Support & Partnerships'}</span>
              </div>
              <div className="font-display text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-snug mt-0.5">
                {headline}
              </div>
              {!compact && (
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5 line-clamp-1">
                  {desc}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (placement !== 'leaderboard' && customSupportUrl) {
                openSafeUrl(customSupportUrl);
              } else {
                openCustomPage('advertise');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[34px] rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#E1262D] hover:text-[#E1262D] text-xs font-bold text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{cta}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  return null;
}
