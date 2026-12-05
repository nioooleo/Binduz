export type RoleName =
  | 'Super Admin'
  | 'Admin'
  | 'Editor-in-Chief'
  | 'Editor'
  | 'Journalist'
  | 'Reporter'
  | 'Writer'
  | 'Proofreader'
  | 'SEO Manager'
  | 'Media Manager'
  | 'Advertisement Manager'
  | 'Moderator'
  | 'Registered User'
  | 'Guest';

export const ALL_ROLES: RoleName[] = [
  'Super Admin',
  'Admin',
  'Editor-in-Chief',
  'Editor',
  'Journalist',
  'Reporter',
  'Writer',
  'Proofreader',
  'SEO Manager',
  'Media Manager',
  'Advertisement Manager',
  'Moderator',
  'Registered User',
  'Guest',
];

export type ArticleStatus =
  | 'draft'
  | 'in_review'
  | 'proofread'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived'
  | 'trashed';

export type CategoryName =
  | 'Bangladesh National'
  | 'Politics'
  | 'Economy'
  | 'Business'
  | 'Share Bazar'
  | 'Coin'
  | 'Gold'
  | 'Cricket'
  | 'Football'
  | 'Technology'
  | 'Sports'
  | 'Adventure'
  | 'Scholarship'
  | 'Emergency'
  | 'Entertainment'
  | 'Education'
  | 'Health'
  | 'Beauty'
  | 'Cook'
  | 'Food'
  | 'Travel'
  | 'Motivation'
  | 'Honorm'
  | 'Science & Health'
  | 'Lifestyle'
  | 'International';

export type LanguageCode = 'en' | 'es' | 'fr' | 'de' | 'ja' | 'bn' | 'hi' | 'ar';

export interface RolePermissionSet {
  canPublish: boolean;
  canEditAll: boolean;
  canWriteDraft: boolean;
  canProofread: boolean;
  canManageSeo: boolean;
  canManageMedia: boolean;
  canManageAds: boolean;
  canModerateComments: boolean;
  canManagePages: boolean;
  canCustomizeSite: boolean;
  canManageRoles: boolean;
  canViewAuditLogs: boolean;
  canConfigureSettings: boolean;
  canViewAnalytics: boolean;
  canManageSubscribers: boolean;
  canManageAutomation: boolean;
  canManageSocial: boolean;
  canComment: boolean;
  canBookmark: boolean;
  canAccessNewsroom: boolean;
}

export const ROLE_PERMISSIONS: Record<RoleName, RolePermissionSet> = {
  'Super Admin': {
    canPublish: true,
    canEditAll: true,
    canWriteDraft: true,
    canProofread: true,
    canManageSeo: true,
    canManageMedia: true,
    canManageAds: true,
    canModerateComments: true,
    canManagePages: true,
    canCustomizeSite: true,
    canManageRoles: true,
    canViewAuditLogs: true,
    canConfigureSettings: true,
    canViewAnalytics: true,
    canManageSubscribers: true,
    canManageAutomation: true,
    canManageSocial: true,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Admin: {
    canPublish: true,
    canEditAll: true,
    canWriteDraft: true,
    canProofread: true,
    canManageSeo: true,
    canManageMedia: true,
    canManageAds: true,
    canModerateComments: true,
    canManagePages: true,
    canCustomizeSite: true,
    canManageRoles: true,
    canViewAuditLogs: true,
    canConfigureSettings: true,
    canViewAnalytics: true,
    canManageSubscribers: true,
    canManageAutomation: true,
    canManageSocial: true,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  'Editor-in-Chief': {
    canPublish: true,
    canEditAll: true,
    canWriteDraft: true,
    canProofread: true,
    canManageSeo: true,
    canManageMedia: true,
    canManageAds: false,
    canModerateComments: true,
    canManagePages: true,
    canCustomizeSite: true,
    canManageRoles: false,
    canViewAuditLogs: true,
    canConfigureSettings: false,
    canViewAnalytics: true,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: true,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Editor: {
    canPublish: true,
    canEditAll: true,
    canWriteDraft: true,
    canProofread: true,
    canManageSeo: false,
    canManageMedia: true,
    canManageAds: false,
    canModerateComments: true,
    canManagePages: true,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: true,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: true,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Journalist: {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: true,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Reporter: {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: true,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Writer: {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: true,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Proofreader: {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: true,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  'SEO Manager': {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: false,
    canManageSeo: true,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: true,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  'Media Manager': {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: true,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  'Advertisement Manager': {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: true,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: true,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: true,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  Moderator: {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: true,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: true,
  },
  'Registered User': {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: true,
    canBookmark: true,
    canAccessNewsroom: false,
  },
  Guest: {
    canPublish: false,
    canEditAll: false,
    canWriteDraft: false,
    canProofread: false,
    canManageSeo: false,
    canManageMedia: false,
    canManageAds: false,
    canModerateComments: false,
    canManagePages: false,
    canCustomizeSite: false,
    canManageRoles: false,
    canViewAuditLogs: false,
    canConfigureSettings: false,
    canViewAnalytics: false,
    canManageSubscribers: false,
    canManageAutomation: false,
    canManageSocial: false,
    canComment: false,
    canBookmark: false,
    canAccessNewsroom: false,
  },
};

export type PostFormat = 'standard' | 'video' | 'audio' | 'pdf_dossier' | 'live_wire';
export type PostVisibility = 'public' | 'members' | 'private';
export type SchemaNewsType =
  | 'NewsArticle'
  | 'ReportageNewsArticle'
  | 'OpinionNewsArticle'
  | 'LiveBlogPosting'
  | 'AnalysisNewsArticle';

export interface Article {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  excerpt: string;
  content: string;
  category: CategoryName;
  topic?: string;
  status: ArticleStatus;
  postFormat?: PostFormat;
  visibility?: PostVisibility;
  isSticky?: boolean;
  priorityRank?: number;
  allowComments?: boolean;
  authorId: string;
  authorName: string;
  imageUrl: string;
  ogImageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  pdfUrl?: string;
  pdfTitle?: string;
  locationName?: string;
  lat?: number;
  lng?: number;
  isBreaking?: boolean;
  isTrending?: boolean;
  isFeatured?: boolean;
  isEditorsPick?: boolean;
  isSpecialReport?: boolean;
  sourceName?: string;
  sourceUrl?: string;
  sourceDomain?: string;
  sourceType?: 'tv' | 'newspaper' | 'digital' | 'x_twitter' | 'independent';
  perspective?: string;
  verificationTier?: 'verified_wire' | 'independent_verified' | 'social_press';
  countryCode?: string;
  countryName?: string;
  regionName?: string;
  isUnderreported?: boolean;
  crossSourceCount?: number;
  views: number;
  likesCount: number;
  commentsCount: number;
  seoTitle?: string;
  seoDescription?: string;
  focusKeywords?: string[];
  tags?: string[];
  aiSummary?: string;
  canonicalUrl?: string;
  schemaType?: SchemaNewsType;
  noIndex?: boolean;
  language?: LanguageCode;
  isHidden?: boolean;
  deletedAt?: string;
  previousStatus?: ArticleStatus;
  scheduledAt?: string;
  publishedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  displayDate?: string;
  readMinutes?: number;
}

export interface ManagedCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  accentColor?: string;
  orderIndex: number;
  visible?: boolean;
}

export interface ManagedTag {
  id: string;
  name: string;
  slug: string;
  description?: string;
  color?: string;
}

export interface ManagedTopic {
  id: string;
  name: string;
  slug: string;
  description?: string;
  accentColor?: string;
  isTrending?: boolean;
  rankScore?: number;
  orderIndex: number;
  visible?: boolean;
}

export interface ArticleRevision {
  id: string;
  articleId: string;
  title: string;
  excerpt?: string;
  content: string;
  status: ArticleStatus;
  editorId: string;
  editorName: string;
  changeSummary?: string;
  createdAt?: unknown;
}

export type PageBlockType =
  | 'hero_banner'
  | 'rich_text'
  | 'media_spotlight'
  | 'video_embed'
  | 'news_feed_grid'
  | 'cta_promotion'
  | 'spacer_divider'
  | 'two_column_split'
  | 'feature_cards_grid'
  | 'accordion_faq'
  | 'testimonial_quote'
  | 'stats_counter_row'
  | 'newsletter_embed'
  | 'pdf_document'
  | 'audio_briefing'
  | 'topic_trend_grid'
  | 'media_gallery'
  | 'embed_notice';

export interface PageBlockItem {
  id: string;
  title: string;
  subtitle?: string;
  value?: string;
  description?: string;
  badge?: string;
  imageUrl?: string;
  videoUrl?: string;
}

export interface PageBlock {
  id: string;
  type: PageBlockType;
  heading?: string;
  subheading?: string;
  secondaryHeading?: string;
  body?: string;
  imageUrl?: string;
  videoUrl?: string;
  pdfUrl?: string;
  audioUrl?: string;
  embedUrl?: string;
  topicFilter?: string;
  tagFilter?: string;
  trendOnly?: boolean;
  aspectRatio?: string;
  buttonText?: string;
  buttonUrl?: string;
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
  categoryFilter?: CategoryName | string | 'All';
  itemLimit?: number;
  align?: 'left' | 'center';
  paddingY?: 'compact' | 'normal' | 'spacious';
  maxWidth?: 'narrow' | 'standard' | 'wide' | 'full';
  borderRadius?: 'none' | 'sm' | 'md' | 'xl';
  borderStyle?: 'none' | 'hairline' | 'accent';
  shadow?: 'none' | 'soft' | 'elevated';
  fontScale?: 'sm' | 'md' | 'lg';
  hideOnMobile?: boolean;
  hideOnDesktop?: boolean;
  items?: PageBlockItem[];
}

export interface CmsPage {
  id: string;
  slug: string;
  title: string;
  description?: string;
  status: 'draft' | 'scheduled' | 'published' | 'archived';
  showInHeader?: boolean;
  showInFooter?: boolean;
  blocks: PageBlock[];
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  canonicalUrl?: string;
  focusKeywords?: string[];
  noIndex?: boolean;
  rankingPriority?: number;
  authorId: string;
  authorName: string;
  scheduledAt?: string;
  publishedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HomepageSectionType =
  | 'hero_slider_trending'
  | 'trending_now'
  | 'live_news'
  | 'global_newspapers'
  | 'markets_commodities_pulse'
  | 'sports_arena'
  | 'famous_topics_hub'
  | 'breaking_news'
  | 'latest_news'
  | 'video_news'
  | 'audio_news'
  | 'brand_promotions'
  | 'editors_picks'
  | 'most_read'
  | 'categories_bento'
  | 'special_reports'
  | 'crawler_endpoints'
  | 'custom_banner';

export interface HomepageSection {
  id: string;
  sectionType: HomepageSectionType;
  title: string;
  subtitle?: string;
  visible: boolean;
  orderIndex: number;
  itemCount?: number;
  categoryFilter?: string;
  layoutVariant?: 'default' | 'grid' | 'list' | 'bento' | 'spotlight';
  accentColor?: string;
  promoHeadline?: string;
  promoBody?: string;
  promoImageUrl?: string;
  promoVideoUrl?: string;
  promoButtonText?: string;
  promoButtonUrl?: string;
  autoPlayMs?: number;
  paddingY?: 'compact' | 'normal' | 'spacious';
  columns?: 2 | 3 | 4;
  showAuthor?: boolean;
  showDate?: boolean;
  showExcerpt?: boolean;
  showImages?: boolean;
  themeMode?: 'auto' | 'light' | 'dark';
  customCssClass?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface NavigationItem {
  id: string;
  label: string;
  location: 'header' | 'footer';
  targetType: 'view' | 'page' | 'category' | 'url';
  targetValue: string;
  orderIndex: number;
  visible: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface RolePermissionConfig extends RolePermissionSet {
  id: string;
  roleName: RoleName;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface CommentItem {
  id: string;
  articleId: string;
  authorId: string;
  authorName: string;
  content: string;
  status: 'approved' | 'pending' | 'flagged' | 'hidden' | 'rejected' | 'removed';
  spamScore?: number;
  spamReason?: string;
  editedBy?: string;
  reportCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookmarkItem {
  articleId: string;
  title: string;
  category: string;
  imageUrl?: string;
  sourceUrl?: string;
  sourceName?: string;
  excerpt?: string;
  displayDate?: string;
  savedAt?: unknown;
}

export interface MediaAsset {
  id: string;
  url: string;
  mediaType?: 'image' | 'video' | 'pdf' | 'audio';
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  title: string;
  altText: string;
  aspectRatio: '16:9' | '4:3' | '1:1' | '3:4';
  uploadedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdCampaign {
  id: string;
  title: string;
  sponsor: string;
  description?: string;
  offerCode?: string;
  targetSegment?: string;
  budget?: string;
  placement: 'sidebar_featured' | 'hero_ribbon' | 'article_inline' | 'newsletter_sponsor';
  targetUrl: string;
  imageUrl?: string;
  buttonText?: string;
  status: 'active' | 'paused' | 'scheduled' | 'ended';
  startAt?: string;
  endAt?: string;
  impressions: number;
  clicks: number;
  conversions?: number;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
  createdAt?: unknown;
}

export interface AutomationSettings {
  autoPublishScheduled: boolean;
  autoEnrichSeoOnPublish: boolean;
  webhookOnPublish: boolean;
}

export interface DashboardIntent {
  tab?:
    | 'posts'
    | 'compose'
    | 'analytics'
    | 'tracking'
    | 'social'
    | 'pages'
    | 'sections'
    | 'appearance'
    | 'media'
    | 'ads'
    | 'comments'
    | 'subscribers'
    | 'automation'
    | 'seo'
    | 'wires'
    | 'staff'
    | 'audit'
    | 'system'
    | 'profile';
  sectionId?: string;
  pageId?: string;
  area?: 'header' | 'footer' | 'theme';
}

export interface RankingWeights {
  breakingBoost: number;
  trendingBoost: number;
  featuredBoost: number;
  editorsPickBoost: number;
  stickyBoost: number;
  recencyDecayHours: number;
}

export interface SeoCrawlerSettings {
  canonicalBaseUrl?: string;
  defaultSchemaType?: SchemaNewsType;
  llmsTxtCustomDirective?: string;
  socialDefaultOgImage?: string;
  defaultKeywords?: string;
  googleSiteVerification?: string;
  bingSiteVerification?: string;
  organizationSameAs?: string[];
  enableGoogleDiscoverMeta?: boolean;
  enableLlmsFullCorpus?: boolean;
  allowGoogleNews?: boolean;
  allowGoogleExtended?: boolean;
  allowOaiSearchBot?: boolean;
  allowGptBot?: boolean;
  allowChatGptUser?: boolean;
  allowClaudeBot?: boolean;
  allowPerplexityBot?: boolean;
  allowGrok?: boolean;
  allowApplebotExtended?: boolean;
  rankingWeights?: RankingWeights;
}

export interface AdsenseConfig {
  enabled: boolean;
  publisherId: string;
  autoAdsEnabled?: boolean;
  leaderboardSlotId?: string;
  inFeedSlotId?: string;
  inArticleSlotId?: string;
  sidebarSlotId?: string;
}

export type AffiliatePlatformName =
  | 'Amazon Associates'
  | 'Daraz Affiliate'
  | 'Impact'
  | 'PartnerStack'
  | 'Direct Partner'
  | 'Reader Support';

export interface AffiliateOfferItem {
  id: string;
  title: string;
  platform: AffiliatePlatformName;
  badge?: string;
  description: string;
  ctaLabel: string;
  targetUrl: string;
  couponCode?: string;
  active: boolean;
}

export interface MonetizationSettings {
  enableMonetization: boolean;
  showSponsorLabels: boolean;
  adsense: AdsenseConfig;
  ezoicSiteId?: string;
  adsterraDirectLink?: string;
  mgidSiteId?: string;
  taboolaPublisherId?: string;
  amazonAffiliateTag?: string;
  readerSupportEnabled?: boolean;
  readerSupportHeadline?: string;
  readerSupportDescription?: string;
  readerSupportCtaLabel?: string;
  readerSupportUrl?: string;
  adsTxtLines?: string;
  affiliateOffers?: AffiliateOfferItem[];
}

export interface SiteSettings {
  siteName: string;
  tagline?: string;
  brandMarkText?: string;
  siteIconUrl?: string;
  faviconUrl?: string;
  primaryDomain?: string;
  publicApiEnabled?: boolean;
  publicApiCorsOrigins?: string;
  headerVariant?: 'classic' | 'centered' | 'compact';
  showHeaderSearch?: boolean;
  showFooterNewsletter?: boolean;
  headerCtaLabel?: string;
  headerCtaUrl?: string;
  footerCopyright?: string;
  footerBio?: string;
  primaryColor?: string;
  secondaryColor?: string;
  headerBgColor?: string;
  footerBgColor?: string;
  displayFont?: string;
  bodyFont?: string;
  showBreakingBar?: boolean;
  defaultLanguage: LanguageCode;
  enableComments: boolean;
  enableAiGeo: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  livePollingIntervalSec?: number;
  enableBookmarks?: boolean;
  enableAudioBriefings?: boolean;
  enableLiveMarkets?: boolean;
  enableReaderSearch?: boolean;
  webhookUrl?: string;
  automationSettings?: AutomationSettings;
  seoSettings?: SeoCrawlerSettings;
  monetizationSettings?: MonetizationSettings;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface ServerApiConfigSummary {
  geminiKeyConfigured: boolean;
  geminiKeySource: 'admin' | 'env' | 'none';
  geminiKeyMask: string;
  newsApiKeyConfigured: boolean;
  newsApiKeySource: 'admin' | 'env' | 'none';
  newsApiKeyMask: string;
  publicApiEnabled: boolean;
  publicApiCorsOrigins: string;
  primaryDomain: string;
  webhookConfigured: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface AnalyticsDailyBucket {
  date: string;
  views: number;
  likes: number;
  adClicks: number;
  adImpressions: number;
  subscribers: number;
  comments: number;
  searches: number;
}

export interface AnalyticsLiveEvent {
  id: string;
  type: string;
  label: string;
  category?: string;
  device: 'desktop' | 'mobile' | 'tablet';
  channel: string;
  country?: string;
  countryCode?: string;
  region?: string;
  city?: string;
  language?: string;
  createdAt: string;
}

export interface AnalyticsLocationsSnapshot {
  countries: Record<string, { name: string; code: string; hits: number }>;
  regions: Record<string, number>;
  cities: Record<string, number>;
  languages: Record<string, number>;
  timezones: Record<string, number>;
}

export interface AnalyticsSnapshot {
  daily: Record<string, AnalyticsDailyBucket>;
  articleViews: Record<string, number>;
  categoryViews: Record<string, number>;
  searchTerms: Record<string, number>;
  devices?: {
    desktop: number;
    mobile: number;
    tablet: number;
  };
  channels?: Record<string, number>;
  locations?: AnalyticsLocationsSnapshot;
  conversions?: {
    bookmarks: number;
    subscribers: number;
    adClicks: number;
    shares: number;
    comments: number;
  };
  recentEvents?: AnalyticsLiveEvent[];
  totalViews: number;
  totalLikes: number;
  totalAdClicks: number;
}

export interface SystemDiagnosticsSnapshot {
  uptimeSec: number;
  nodeVersion: string;
  storeBytes: number;
  activeLoginLockouts: number;
  activeRateLimitIps: number;
  liveNewsCachedAt: number | null;
  liveNewsCount: number;
  marketsCachedAt: number | null;
  weatherCachedAt: number | null;
  revisionCount: number;
  auditLogCount: number;
  feedBreakdown: Array<{ source: string; count: number }>;
  serverTime: string;
  kvConfigured?: boolean;
  blobConfigured?: boolean;
  isServerless?: boolean;
}

export interface RssFeedSource {
  id: string;
  name: string;
  url: string;
  category: CategoryName;
  enabled: boolean;
}

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: RoleName;
  title?: string;
  bio?: string;
  updatedAt?: unknown;
}

export interface BureauLocation {
  id: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  deskFocus: string;
  weatherTempC?: string;
  weatherTempF?: string;
  timezone: string;
}

export interface AccountNotificationPreferences {
  breakingAlerts: boolean;
  commentModeration: boolean;
  subscriberDigest: boolean;
  securityLogins: boolean;
}

export interface AccountSocialLinks {
  x?: string;
  linkedin?: string;
  website?: string;
}

export interface AdminProfileData {
  accountType: 'admin' | 'staff' | 'google';
  id: string;
  displayName: string;
  username: string;
  email: string;
  role: RoleName;
  title: string;
  department: string;
  bio: string;
  avatarUrl?: string;
  phone?: string;
  location?: string;
  timezone: string;
  preferredLanguage: LanguageCode;
  socialLinks: AccountSocialLinks;
  notifications: AccountNotificationPreferences;
  sessionTtlHours: number;
  credentialVersion: number;
  authSource: 'env' | 'profile_override' | 'claimed' | 'google' | 'staff';
  envConfigured: boolean;
  canEditUsernameAndPasscode: boolean;
  isEphemeralServerless?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface AccountSessionInfo {
  authMethod: 'admin_credentials' | 'staff_credentials' | 'google_firebase';
  expiresAt?: number | null;
  clientIp?: string;
  userAgent?: string;
  firebaseEmail?: string | null;
}

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: RoleName;
  title?: string;
  department?: string;
  bio?: string;
  avatarUrl?: string;
  phone?: string;
  location?: string;
  timezone?: string;
  preferredLanguage?: LanguageCode;
  socialLinks?: AccountSocialLinks;
  notifications?: Partial<AccountNotificationPreferences>;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  name?: string;
  frequency: 'daily' | 'weekly' | 'breaking';
  status?: 'active' | 'paused' | 'unsubscribed' | 'bounced';
  segments?: string[];
  exclusiveAccess?: boolean;
  preferredLanguage?: LanguageCode;
  notes?: string;
  topics?: string[];
  lastSentAt?: string;
  subscribedAt: string;
}

export interface SubscriberDispatchRecord {
  id: string;
  subject: string;
  message: string;
  dispatchType: 'newsletter' | 'exclusive' | 'offer' | 'notification';
  targetSegment: string;
  offerCode?: string;
  recipientCount: number;
  status: 'sent' | 'scheduled';
  scheduledAt?: string;
  sentBy: string;
  sentAt: string;
}

export type AutomationRuleType =
  | 'welcome_email'
  | 'newsletter_digest'
  | 'breaking_alert'
  | 'scheduled_content'
  | 'promo_offer'
  | 'subscriber_campaign';

export interface AutomationRule {
  id: string;
  name: string;
  type: AutomationRuleType;
  enabled: boolean;
  targetSegment: string;
  frequency: 'on_signup' | 'hourly' | 'daily' | 'weekly' | 'on_publish';
  subjectTemplate: string;
  bodyTemplate: string;
  offerCode?: string;
  webhookEnabled?: boolean;
  lastRunAt?: string;
  runCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AutomationLogItem {
  id: string;
  ruleId: string;
  ruleName: string;
  ruleType: AutomationRuleType;
  status: 'success' | 'skipped' | 'failed';
  recipientsCount: number;
  summary: string;
  triggeredBy: string;
  createdAt: string;
}

export type SocialPlatform =
  | 'X'
  | 'Facebook'
  | 'LinkedIn'
  | 'Instagram'
  | 'YouTube'
  | 'Telegram'
  | 'WhatsApp';

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  handle: string;
  profileUrl?: string;
  status: 'connected' | 'paused';
  autoShareOnPublish?: boolean;
  followersCount?: number;
  updatedAt?: string;
}

export interface SocialScheduledPost {
  id: string;
  platform: SocialPlatform | 'All Connected';
  accountId?: string;
  articleId?: string;
  headline: string;
  caption: string;
  targetUrl?: string;
  utmCampaign?: string;
  status: 'draft' | 'scheduled' | 'published' | 'failed';
  scheduledAt?: string;
  publishedAt?: string;
  impressions?: number;
  clicks?: number;
  engagements?: number;
  createdBy?: string;
  createdAt: string;
}

export interface WebVitalsSnapshot {
  lcpMs: number | null;
  cls: number | null;
  inpMs: number | null;
}

export type ActiveView = 'frontpage' | 'map' | 'globe' | 'seo' | 'newsroom' | 'page' | 'admin_login';

