import {
  CheckCircle2,
  Coins,
  ExternalLink,
  FileCode2,
  HeartHandshake,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { DEFAULT_SITE_SETTINGS } from '../data/seedArticles';
import {
  AffiliateOfferItem,
  AffiliatePlatformName,
  MonetizationSettings,
} from '../types/newspaper';
import { isValidAdsensePublisherId, isValidAdsenseSlotId } from './AdSlotUnit';

const AFFILIATE_PLATFORMS: AffiliatePlatformName[] = [
  'Amazon Associates',
  'Daraz Affiliate',
  'Impact',
  'PartnerStack',
  'Direct Partner',
  'Reader Support',
];

function createDefaultMonetization(
  existing?: MonetizationSettings
): MonetizationSettings {
  const base = DEFAULT_SITE_SETTINGS.monetizationSettings!;
  return {
    ...base,
    ...(existing || {}),
    adsense: {
      ...base.adsense,
      ...(existing?.adsense || {}),
    },
    affiliateOffers: Array.isArray(existing?.affiliateOffers)
      ? existing!.affiliateOffers
      : [],
  };
}

export function MonetizationSettingsPanel() {
  const { siteSettings, saveSiteSettings, pushToast } = useNewspaper();
  const [form, setForm] = useState<MonetizationSettings>(() =>
    createDefaultMonetization(siteSettings.monetizationSettings)
  );
  const [saving, setSaving] = useState(false);

  const [offerTitle, setOfferTitle] = useState('');
  const [offerPlatform, setOfferPlatform] =
    useState<AffiliatePlatformName>('Amazon Associates');
  const [offerBadge, setOfferBadge] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [offerCta, setOfferCta] = useState('View Partner Deal');
  const [offerUrl, setOfferUrl] = useState('');
  const [offerCoupon, setOfferCoupon] = useState('');

  useEffect(() => {
    setForm(createDefaultMonetization(siteSettings.monetizationSettings));
  }, [siteSettings.monetizationSettings]);

  const pubId = form.adsense.publisherId.trim();
  const pubIdValid = !pubId || isValidAdsensePublisherId(pubId);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pubId && !isValidAdsensePublisherId(pubId)) {
      pushToast(
        'Invalid Publisher ID',
        'Google AdSense Publisher ID must follow the format ca-pub-1234567890123456.'
      );
      return;
    }
    const slotIds = [
      form.adsense.leaderboardSlotId,
      form.adsense.inFeedSlotId,
      form.adsense.inArticleSlotId,
      form.adsense.sidebarSlotId,
    ];
    for (const s of slotIds) {
      if (s && s.trim() && !isValidAdsenseSlotId(s)) {
        pushToast(
          'Invalid Ad Slot ID',
          'AdSense slot IDs must be 6 to 20 numeric digits.'
        );
        return;
      }
    }
    setSaving(true);
    await saveSiteSettings({ monetizationSettings: form });
    setSaving(false);
  };

  const handleAddOffer = () => {
    if (!offerTitle.trim() || !offerUrl.trim()) {
      pushToast(
        'Affiliate Offer Incomplete',
        'Provide both a headline and an HTTPS destination URL.'
      );
      return;
    }
    let cleanUrl = '';
    try {
      const parsed = new URL(offerUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Invalid protocol');
      }
      cleanUrl = parsed.toString();
    } catch {
      pushToast(
        'Invalid URL',
        'Destination URL must start with https:// or http://'
      );
      return;
    }

    const nextOffer: AffiliateOfferItem = {
      id: `aff-${Date.now()}`,
      title: offerTitle.trim(),
      platform: offerPlatform,
      ...(offerBadge.trim() ? { badge: offerBadge.trim() } : {}),
      description:
        offerDesc.trim() || 'Verified partner showcase curated by iconpostbd.',
      ctaLabel: offerCta.trim() || 'Open Offer',
      targetUrl: cleanUrl,
      ...(offerCoupon.trim() ? { couponCode: offerCoupon.trim() } : {}),
      active: true,
    };

    const nextForm: MonetizationSettings = {
      ...form,
      affiliateOffers: [nextOffer, ...(form.affiliateOffers || [])],
    };
    setForm(nextForm);
    setOfferTitle('');
    setOfferBadge('');
    setOfferDesc('');
    setOfferUrl('');
    setOfferCoupon('');
    void saveSiteSettings({ monetizationSettings: nextForm });
  };

  const toggleOfferActive = (id: string) => {
    const nextOffers = (form.affiliateOffers || []).map((o) =>
      o.id === id ? { ...o, active: !o.active } : o
    );
    const nextForm = { ...form, affiliateOffers: nextOffers };
    setForm(nextForm);
    void saveSiteSettings({ monetizationSettings: nextForm });
  };

  const removeOffer = (id: string) => {
    const nextOffers = (form.affiliateOffers || []).filter((o) => o.id !== id);
    const nextForm = { ...form, affiliateOffers: nextOffers };
    setForm(nextForm);
    void saveSiteSettings({ monetizationSettings: nextForm });
  };

  return (
    <div className="space-y-6 text-xs">
      <form
        onSubmit={(e) => void handleSaveSettings(e)}
        className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[#E1262D] font-bold">
              <Coins className="w-3.5 h-3.5" />
              <span>Google AdSense · Multi-Network · Reader Revenue</span>
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              Ad Networks, Auto Ads &amp; Revenue Configuration
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/ads.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-mono text-[11px] font-semibold hover:border-[#0D47FF]"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#0D47FF]" />
              <span>View /ads.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-lg bg-[#0D47FF] hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Monetization'}</span>
            </button>
          </div>
        </div>

        {/* Master Switches */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 cursor-pointer">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                Enable Site Monetization
              </div>
              <div className="text-[11px] text-neutral-500">
                Activates leaderboard, in-feed &amp; article placements
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.enableMonetization}
              onChange={(e) =>
                setForm((p) => ({ ...p, enableMonetization: e.target.checked }))
              }
              className="w-4 h-4 accent-[#0D47FF] cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 cursor-pointer">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                Show Sponsor Disclosures
              </div>
              <div className="text-[11px] text-neutral-500">
                Renders Google/FTC compliant Advertisement labels
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.showSponsorLabels}
              onChange={(e) =>
                setForm((p) => ({ ...p, showSponsorLabels: e.target.checked }))
              }
              className="w-4 h-4 accent-[#0D47FF] cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 cursor-pointer">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                Enable Google AdSense
              </div>
              <div className="text-[11px] text-neutral-500">
                Loads AdSense SDK &amp; auto-generates /ads.txt
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.adsense.enabled}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  adsense: { ...p.adsense, enabled: e.target.checked },
                }))
              }
              className="w-4 h-4 accent-[#10B981] cursor-pointer shrink-0"
            />
          </label>
        </div>

        {/* Google AdSense Credentials & Slot Mapping */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F8F9FD] dark:bg-neutral-950/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                <span>Google AdSense Configuration</span>
              </div>
              {pubId && (
                <span
                  className={`font-mono text-[10px] font-bold ${
                    pubIdValid ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {pubIdValid ? 'Valid ca-pub ID' : 'Invalid Format'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  AdSense Publisher ID (ca-pub-...)
                </label>
                <input
                  type="text"
                  placeholder="ca-pub-1234567890123456"
                  value={form.adsense.publisherId}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      adsense: { ...p.adsense, publisherId: e.target.value },
                    }))
                  }
                  className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Leaderboard Slot ID
                </label>
                <input
                  type="text"
                  placeholder="10-digit numeric ID"
                  value={form.adsense.leaderboardSlotId || ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      adsense: { ...p.adsense, leaderboardSlotId: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  In-Feed Slot ID
                </label>
                <input
                  type="text"
                  placeholder="10-digit numeric ID"
                  value={form.adsense.inFeedSlotId || ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      adsense: { ...p.adsense, inFeedSlotId: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  In-Article Slot ID
                </label>
                <input
                  type="text"
                  placeholder="10-digit numeric ID"
                  value={form.adsense.inArticleSlotId || ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      adsense: { ...p.adsense, inArticleSlotId: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Sidebar Slot ID
                </label>
                <input
                  type="text"
                  placeholder="10-digit numeric ID"
                  value={form.adsense.sidebarSlotId || ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      adsense: { ...p.adsense, sidebarSlotId: e.target.value },
                    }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={form.adsense.autoAdsEnabled !== false}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    adsense: { ...p.adsense, autoAdsEnabled: e.target.checked },
                  }))
                }
                className="w-4 h-4 accent-[#0D47FF]"
              />
              <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                Allow Google Auto Ads optimization
              </span>
            </label>
          </div>

          {/* Partner Ad Networks & Affiliate IDs */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F8F9FD] dark:bg-neutral-950/60 space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 text-[#7C3AED]" />
              <span>Multi-Platform Revenue &amp; Native Networks</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Ezoic Site ID
                </label>
                <input
                  type="text"
                  placeholder="e.g. 421908"
                  value={form.ezoicSiteId || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, ezoicSiteId: e.target.value }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  MGID Native Widget / Site ID
                </label>
                <input
                  type="text"
                  placeholder="e.g. mgid-984210"
                  value={form.mgidSiteId || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, mgidSiteId: e.target.value }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Taboola Publisher ID
                </label>
                <input
                  type="text"
                  placeholder="e.g. iconpostbd-network"
                  value={form.taboolaPublisherId || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, taboolaPublisherId: e.target.value }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Amazon Associates Tracking Tag
                </label>
                <input
                  type="text"
                  placeholder="e.g. iconpostbd-20"
                  value={form.amazonAffiliateTag || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, amazonAffiliateTag: e.target.value }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                  Adsterra Direct SmartLink (HTTPS)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={form.adsterraDirectLink || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, adsterraDirectLink: e.target.value }))
                  }
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Reader Support + Custom /ads.txt Lines */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F8F9FD] dark:bg-neutral-950/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <HeartHandshake className="w-4 h-4 text-[#E1262D]" />
                <span>Reader Support &amp; Direct Contribution Fallback</span>
              </div>
              <input
                type="checkbox"
                checked={form.readerSupportEnabled !== false}
                onChange={(e) =>
                  setForm((p) => ({ ...p, readerSupportEnabled: e.target.checked }))
                }
                aria-label="Enable Reader Support CTA"
                className="w-4 h-4 accent-[#E1262D] cursor-pointer"
              />
            </div>
            <input
              type="text"
              placeholder="Headline"
              value={form.readerSupportHeadline || ''}
              onChange={(e) =>
                setForm((p) => ({ ...p, readerSupportHeadline: e.target.value }))
              }
              className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
            />
            <input
              type="text"
              placeholder="Description"
              value={form.readerSupportDescription || ''}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  readerSupportDescription: e.target.value,
                }))
              }
              className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="CTA Label (e.g. Support Newsroom)"
                value={form.readerSupportCtaLabel || ''}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    readerSupportCtaLabel: e.target.value,
                  }))
                }
                className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
              />
              <input
                type="url"
                placeholder="Support / Payment Link (optional)"
                value={form.readerSupportUrl || ''}
                onChange={(e) =>
                  setForm((p) => ({ ...p, readerSupportUrl: e.target.value }))
                }
                className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
              />
            </div>
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F8F9FD] dark:bg-neutral-950/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <CheckCircle2 className="w-4 h-4 text-[#0D47FF]" />
                <span>Custom /ads.txt Seller Declarations</span>
              </div>
              <span className="font-mono text-[10px] text-neutral-400">
                Auto-includes AdSense pub ID
              </span>
            </div>
            <textarea
              rows={5}
              value={form.adsTxtLines || ''}
              onChange={(e) =>
                setForm((p) => ({ ...p, adsTxtLines: e.target.value }))
              }
              placeholder="ezoic.ai, 12345, DIRECT&#10;taboola.com, 67890, RESELLER, c228e6794e811952"
              className="w-full p-3 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono text-[11px] leading-relaxed"
            />
          </div>
        </div>
      </form>

      {/* Affiliate & Multi-Platform Offers Showcase Manager */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Affiliate &amp; Income Platform Offers ({(form.affiliateOffers || []).length})
            </h3>
            <p className="text-[11px] text-neutral-500">
              Rotated automatically inside In-Feed and In-Article revenue units alongside AdSense &amp; Sponsor Campaigns
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <input
            type="text"
            placeholder="Offer Title (e.g. Dhaka Business Laptops & Gear)"
            value={offerTitle}
            onChange={(e) => setOfferTitle(e.target.value)}
            className="lg:col-span-4 min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
          />
          <select
            value={offerPlatform}
            onChange={(e) =>
              setOfferPlatform(e.target.value as AffiliatePlatformName)
            }
            className="lg:col-span-2 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
          >
            {AFFILIATE_PLATFORMS.map((plat) => (
              <option key={plat} value={plat}>
                {plat}
              </option>
            ))}
          </select>
          <input
            type="url"
            placeholder="Target HTTPS URL"
            value={offerUrl}
            onChange={(e) => setOfferUrl(e.target.value)}
            className="lg:col-span-3 min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
          />
          <input
            type="text"
            placeholder="Coupon / Tag (optional)"
            value={offerCoupon}
            onChange={(e) => setOfferCoupon(e.target.value)}
            className="lg:col-span-3 min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono"
          />
          <input
            type="text"
            placeholder="Short partner description"
            value={offerDesc}
            onChange={(e) => setOfferDesc(e.target.value)}
            className="lg:col-span-5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
          />
          <input
            type="text"
            placeholder="Badge (e.g. 20% Off)"
            value={offerBadge}
            onChange={(e) => setOfferBadge(e.target.value)}
            className="lg:col-span-2 min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
          />
          <input
            type="text"
            placeholder="CTA Label"
            value={offerCta}
            onChange={(e) => setOfferCta(e.target.value)}
            className="lg:col-span-3 min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
          />
          <button
            type="button"
            onClick={handleAddOffer}
            className="lg:col-span-2 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#E1262D] hover:bg-[#c51e24] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Offer</span>
          </button>
        </div>

        {(form.affiliateOffers || []).length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(form.affiliateOffers || []).map((offer) => (
              <div
                key={offer.id}
                className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="font-bold uppercase text-[#0D47FF]">
                      {offer.platform}
                    </span>
                    {offer.couponCode && (
                      <span className="font-bold text-amber-600">
                        {offer.couponCode}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white mt-1">
                    {offer.title}
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5 line-clamp-2">
                    {offer.description}
                  </p>
                </div>
                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleOfferActive(offer.id)}
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase cursor-pointer ${
                      offer.active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                    }`}
                  >
                    {offer.active ? 'active' : 'paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeOffer(offer.id)}
                    aria-label={`Delete affiliate offer ${offer.title}`}
                    className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
