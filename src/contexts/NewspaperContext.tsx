import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  clampString,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  sanitizeSlug,
  testConnection,
} from '../lib/firebase';
import {
  CATEGORIES,
  DEFAULT_CMS_PAGES,
  DEFAULT_HOMEPAGE_SECTIONS,
  DEFAULT_MANAGED_CATEGORIES,
  DEFAULT_MANAGED_TAGS,
  DEFAULT_MANAGED_TOPICS,
  DEFAULT_NAVIGATION_ITEMS,
  DEFAULT_SITE_SETTINGS,
  I18N_DICT,
  LOCAL_EDITORIAL_MEDIA,
  NEWS_BUREAUS,
} from '../data/seedArticles';
import {
  AccountSessionInfo,
  ActiveView,
  AdCampaign,
  AdminProfileData,
  ALL_ROLES,
  AnalyticsSnapshot,
  Article,
  ArticleRevision,
  ArticleStatus,
  AuditLogItem,
  AutomationLogItem,
  AutomationRule,
  BookmarkItem,
  BureauLocation,
  CategoryName,
  CmsPage,
  CommentItem,
  DashboardIntent,
  HomepageSection,
  LanguageCode,
  ManagedCategory,
  ManagedTag,
  ManagedTopic,
  MediaAsset,
  NavigationItem,
  NewsletterSubscriberRecord,
  PageBlock,
  ROLE_PERMISSIONS,
  RoleName,
  RolePermissionConfig,
  RolePermissionSet,
  RssFeedSource,
  ServerApiConfigSummary,
  SiteSettings,
  SocialAccount,
  SocialScheduledPost,
  StaffAccount,
  SubscriberDispatchRecord,
  SystemDiagnosticsSnapshot,
  UserPublicProfile,
  WebVitalsSnapshot,
} from '../types/newspaper';

const SUPER_ADMIN_EMAIL = 'nioooleo@gmail.com';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

interface NewspaperContextValue {
  user: User | null;
  authReady: boolean;
  adminToken: string | null;
  adminUsername: string | null;
  staffToken: string | null;
  staffProfile: StaffAccount | null;
  adminAuthStatus: {
    checked: boolean;
    apiAvailable: boolean;
    envConfigured: boolean;
    claimed: boolean;
    usernameRequired?: boolean;
  };
  actualRole: RoleName;
  effectiveRole: RoleName;
  permissions: RolePermissionSet;
  rolePermissionMatrix: RolePermissionConfig[];
  isStaffAuthenticated: boolean;
  loginUnified: (
    identifier: string,
    secret: string
  ) => Promise<{ ok: boolean; error?: string; code?: string }>;
  loginWithAdminPasscode: (passcode: string, username?: string) => Promise<{ ok: boolean; error?: string }>;
  claimAdminPasscode: (passcode: string, username?: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithStaffCredentials: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  refreshAdminAuthStatus: () => Promise<void>;
  changeStaffPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  accountProfile: AdminProfileData | null;
  accountSession: AccountSessionInfo | null;
  profileSecurityLogs: AuditLogItem[];
  fetchMyProfile: () => Promise<AdminProfileData | null>;
  updateMyProfile: (payload: Partial<AdminProfileData>) => Promise<{ ok: boolean; error?: string }>;
  updateAdminCredentials: (payload: {
    currentPasscode?: string;
    newUsername?: string;
    newPasscode?: string;
    confirmPasscode?: string;
    revokeOtherSessions?: boolean;
  }) => Promise<{ ok: boolean; error?: string; username?: string }>;
  resetAdminCredentialsToEnv: () => Promise<{ ok: boolean; error?: string; username?: string }>;
  revokeOtherSessions: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;

  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  goHome: () => void;
  activePageSlug: string | null;
  openCustomPage: (slug: string) => void;
  visualEditMode: boolean;
  setVisualEditMode: (on: boolean) => void;
  dashboardIntent: DashboardIntent | null;
  setDashboardIntent: (intent: DashboardIntent | null) => void;
  openCmsWorkspace: (
    tab: NonNullable<DashboardIntent['tab']>,
    options?: Omit<DashboardIntent, 'tab'>
  ) => void;

  selectedCategory: CategoryName | 'All';
  setSelectedCategory: (cat: CategoryName | 'All') => void;
  selectedTopic: string | 'All';
  setSelectedTopic: (topic: string | 'All') => void;
  selectedTag: string | 'All';
  setSelectedTag: (tag: string | 'All') => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  followedTopics: CategoryName[];
  toggleFollowedTopic: (cat: CategoryName) => void;

  articles: Article[];
  publishedArticles: Article[];
  liveNewsLoading: boolean;
  lastLiveNewsUpdatedAt: string | null;
  refreshLiveNews: (force?: boolean) => Promise<void>;
  activeArticle: Article | null;
  openArticle: (article: Article) => void;
  closeArticle: () => void;

  pages: CmsPage[];
  publishedPages: CmsPage[];
  homepageSections: HomepageSection[];
  navigationItems: NavigationItem[];
  managedCategories: ManagedCategory[];
  managedTopics: ManagedTopic[];
  managedTags: ManagedTag[];
  bureaus: BureauLocation[];
  rssFeeds: RssFeedSource[];

  bookmarks: BookmarkItem[];
  isBookmarked: (articleId: string) => boolean;
  toggleBookmark: (article: Article) => Promise<void>;
  removeBookmarkById: (articleId: string) => Promise<void>;
  bookmarksDrawerOpen: boolean;
  setBookmarksDrawerOpen: (open: boolean) => void;

  likedArticleIds: string[];
  toggleLikeArticle: (article: Article) => Promise<void>;

  mediaAssets: MediaAsset[];
  campaigns: AdCampaign[];
  staffProfiles: UserPublicProfile[];
  staffAccounts: StaffAccount[];
  privateUsers: Array<{ uid: string; email: string; role: RoleName }>;
  serverComments: Array<CommentItem & { articleTitle?: string }>;
  subscribers: NewsletterSubscriberRecord[];
  subscriberDispatches: SubscriberDispatchRecord[];
  automationRules: AutomationRule[];
  automationLogs: AutomationLogItem[];
  socialAccounts: SocialAccount[];
  socialPosts: SocialScheduledPost[];
  auditLogs: AuditLogItem[];
  analytics: AnalyticsSnapshot;
  systemDiagnostics: SystemDiagnosticsSnapshot | null;
  siteSettings: SiteSettings;

  darkMode: boolean;
  toggleDarkMode: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  isRtl: boolean;
  t: (typeof I18N_DICT)['en'];

  notifications: NotificationItem[];
  unreadCount: number;
  markAllNotificationsRead: () => void;
  pushToast: (title: string, message: string) => void;
  toastQueue: Array<{ id: string; title: string; message: string }>;

  webVitals: WebVitalsSnapshot;
  selectedBureauId: string;
  setSelectedBureauId: (id: string) => void;
  activeBureauFilterId: string | null;
  setActiveBureauFilterId: (id: string | null) => void;

  saveArticle: (draft: Partial<Article>, isNew?: boolean, changeSummary?: string) => Promise<Article | null>;
  transitionArticleStatus: (article: Article, nextStatus: ArticleStatus) => Promise<void>;
  toggleHideArticle: (article: Article) => Promise<void>;
  softDeleteArticle: (article: Article) => Promise<void>;
  restoreArticle: (article: Article) => Promise<void>;
  bulkUpdateArticles: (
    ids: string[],
    operation: 'publish' | 'draft' | 'archive' | 'hide' | 'unhide' | 'trash' | 'restore' | 'delete'
  ) => Promise<void>;
  deleteArticle: (articleId: string) => Promise<void>;
  fetchArticleRevisions: (articleId: string) => Promise<ArticleRevision[]>;

  savePage: (page: Partial<CmsPage>, isNew?: boolean) => Promise<CmsPage | null>;
  deletePage: (pageId: string) => Promise<void>;
  fetchPageRevisions: (pageId: string) => Promise<Array<Record<string, unknown>>>;

  saveHomepageSections: (sections: HomepageSection[]) => Promise<boolean>;
  saveNavigationItems: (items: NavigationItem[]) => Promise<boolean>;
  saveManagedCategories: (categories: ManagedCategory[]) => Promise<void>;
  saveManagedTopics: (topics: ManagedTopic[]) => Promise<void>;
  saveManagedTags: (tags: ManagedTag[]) => Promise<void>;
  saveSiteSettings: (settings: Partial<SiteSettings>) => Promise<{ ok: boolean; error?: string }>;
  saveRolePermissions: (matrix: RolePermissionConfig[]) => Promise<boolean>;
  saveRssFeeds: (feeds: RssFeedSource[]) => Promise<void>;

  runAiComposeAssist: (params: {
    mode: 'headlines' | 'polish' | 'excerpt' | 'tags_seo';
    title?: string;
    excerpt?: string;
    content?: string;
    category?: string;
  }) => Promise<{
    headlines?: string[];
    polishedContent?: string;
    excerpt?: string;
    suggestedTags?: string[];
    seoTitle?: string;
    seoDescription?: string;
    focusKeywords?: string[];
  } | null>;
  runAiPageAssist: (prompt: string, pageTitle?: string) => Promise<PageBlock[] | null>;
  testEditorialWebhook: (
    webhookUrl: string
  ) => Promise<{ ok: boolean; status?: number; error?: string }>;

  saveStaffAccount: (
    account: Partial<StaffAccount> & { password?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteStaffAccount: (staffId: string) => Promise<void>;
  restoreCmsBackup: (bundle: Record<string, unknown>) => Promise<boolean>;
  refreshAdminState: () => Promise<void>;
  apiConfigSummary: ServerApiConfigSummary | null;
  fetchApiConfig: () => Promise<ServerApiConfigSummary | null>;
  saveApiConfig: (
    payload: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string; config?: ServerApiConfigSummary }>;
  testServerApiKey: (
    target: 'gemini' | 'newsapi'
  ) => Promise<{ ok: boolean; message: string; latencyMs?: number }>;
  fetchSystemDiagnostics: () => Promise<SystemDiagnosticsSnapshot | null>;
  runSystemAction: (
    action: 'flush_cache' | 'publish_due' | 'clear_lockouts' | 'reset_analytics'
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;

  uploadMediaFile: (
    file: File,
    meta?: { title?: string; altText?: string; aspectRatio?: MediaAsset['aspectRatio'] }
  ) => Promise<MediaAsset | null>;
  getLastUploadError: () => string | null;
  saveMediaAsset: (asset: Omit<MediaAsset, 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteMediaAsset: (assetId: string) => Promise<void>;
  saveCampaign: (campaign: Omit<AdCampaign, 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteCampaign: (campaignId: string) => Promise<void>;
  trackCampaignClick: (campaign: AdCampaign) => Promise<void>;
  trackCampaignImpression: (campaign: AdCampaign) => void;
  subscribeNewsletter: (email: string, frequency?: 'daily' | 'weekly' | 'breaking') => Promise<boolean>;
  saveSubscriber: (subscriber: Partial<NewsletterSubscriberRecord> & { email: string }) => Promise<boolean>;
  bulkUpdateSubscribers: (
    ids: string[],
    operation: 'activate' | 'pause' | 'unsubscribe' | 'grant_vip' | 'revoke_vip' | 'add_segment' | 'delete',
    segment?: string
  ) => Promise<boolean>;
  sendSubscriberBroadcast: (payload: {
    subject: string;
    body: string;
    dispatchType: SubscriberDispatchRecord['dispatchType'];
    targetSegment?: string;
    promoCode?: string;
    ctaLabel?: string;
    ctaUrl?: string;
  }) => Promise<boolean>;
  deleteSubscriber: (subscriberId: string) => Promise<void>;
  saveAutomationRule: (rule: Partial<AutomationRule>) => Promise<boolean>;
  deleteAutomationRule: (ruleId: string) => Promise<boolean>;
  runAutomationRule: (ruleId: string) => Promise<{ ok: boolean; count?: number; error?: string }>;
  saveSocialAccount: (account: Partial<SocialAccount>) => Promise<boolean>;
  deleteSocialAccount: (accountId: string) => Promise<boolean>;
  saveSocialPost: (post: Partial<SocialScheduledPost>) => Promise<boolean>;
  deleteSocialPost: (postId: string) => Promise<boolean>;
  publishSocialPost: (postId: string) => Promise<boolean>;
  updateUserRole: (uid: string, role: RoleName) => Promise<void>;
  fetchArticleComments: (articleId: string) => Promise<CommentItem[]>;
  postComment: (articleId: string, content: string, website?: string) => Promise<boolean>;
  moderateComment: (articleId: string, commentId: string, status: CommentItem['status']) => Promise<void>;
  editComment: (articleId: string, commentId: string, content: string) => Promise<boolean>;
  deleteComment: (articleId: string, commentId: string) => Promise<boolean>;
  bulkModerateComments: (
    ids: string[],
    operation: 'approved' | 'pending' | 'flagged' | 'hidden' | 'rejected' | 'removed' | 'delete'
  ) => Promise<boolean>;
  reportComment: (commentId: string, reason?: string) => Promise<boolean>;
  trackShareEvent: (article: Article, channel: string) => void;
}

const NewspaperContext = createContext<NewspaperContextValue | null>(null);

function buildDefaultRoleMatrix(): RolePermissionConfig[] {
  return ALL_ROLES.map((roleName) => ({
    id: sanitizeId(`role-${roleName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`),
    roleName,
    ...ROLE_PERMISSIONS[roleName],
  }));
}

function detectClientDevice(): 'desktop' | 'mobile' | 'tablet' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const w = window.innerWidth || 1280;
  if (/iPad|Tablet/i.test(ua) || (w >= 640 && w < 1024 && /Android|Mobi|Tablet/i.test(ua))) {
    return 'tablet';
  }
  if (/Mobi|Android|iPhone|iPod/i.test(ua) || w < 640) {
    return 'mobile';
  }
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function detectClientChannel(): string {
  if (typeof window === 'undefined') return 'Direct';
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = (params.get('utm_source') || '').trim().toLowerCase();
    if (utm) {
      if (utm === 'x' || utm === 'twitter') return 'X (Twitter)';
      if (utm === 'fb' || utm === 'facebook') return 'Facebook';
      if (utm === 'linkedin' || utm === 'li') return 'LinkedIn';
      if (utm.includes('newsletter') || utm === 'email') return 'Newsletter';
      if (utm === 'rss') return 'RSS Wire';
      if (utm === 'whatsapp') return 'WhatsApp';
      return utm.charAt(0).toUpperCase() + utm.slice(1);
    }
    const ref = (document.referrer || '').toLowerCase();
    if (!ref) return 'Direct';
    if (ref.includes('google.') || ref.includes('bing.') || ref.includes('duckduckgo.') || ref.includes('yahoo.')) {
      return 'Search';
    }
    if (ref.includes('twitter.') || ref.includes('t.co/') || ref.includes('x.com')) return 'X (Twitter)';
    if (ref.includes('facebook.') || ref.includes('fb.com')) return 'Facebook';
    if (ref.includes('linkedin.')) return 'LinkedIn';
    if (ref.includes('youtube.') || ref.includes('youtu.be')) return 'YouTube';
    return 'Direct';
  } catch {
    return 'Direct';
  }
}

function detectClientLocale(): { clientLanguage: string; clientTimezone: string } {
  try {
    const clientLanguage = typeof navigator !== 'undefined' ? (navigator.language || '').slice(0, 12) : 'en';
    const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return { clientLanguage, clientTimezone };
  } catch {
    return { clientLanguage: 'en', clientTimezone: '' };
  }
}

function sanitizeArticleForFirestore(
  article: Partial<Article> & {
    id: string;
    slug: string;
    title: string;
    excerpt: string;
    content: string;
    category: CategoryName;
    status: ArticleStatus;
    authorId: string;
    authorName: string;
    imageUrl: string;
  },
  existingCreatedAt?: unknown
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(article.id),
    slug: sanitizeSlug(article.slug || article.title),
    title: clampString(article.title, 220, 'Untitled Dispatch'),
    excerpt: clampString(article.excerpt, 600, 'Editorial summary pending.'),
    content: clampString(article.content, 30000, 'Full dispatch body pending editorial review.'),
    category: article.category,
    status: article.status,
    authorId: sanitizeId(article.authorId),
    authorName: clampString(article.authorName, 80, 'iconpostbd Staff'),
    imageUrl: clampString(article.imageUrl, 600, '/src/assets/images/hero_climate_desk_1795430987467.jpg'),
    isBreaking: Boolean(article.isBreaking),
    isTrending: Boolean(article.isTrending),
    isFeatured: Boolean(article.isFeatured),
    isEditorsPick: Boolean(article.isEditorsPick),
    isSpecialReport: Boolean(article.isSpecialReport),
    views: Math.max(0, Math.floor(Number(article.views ?? 0))),
    likesCount: Math.max(0, Math.floor(Number(article.likesCount ?? 0))),
    commentsCount: Math.max(0, Math.floor(Number(article.commentsCount ?? 0))),
    language: article.language || 'en',
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (article.subtitle) payload.subtitle = clampString(article.subtitle, 320);
  if (article.topic) payload.topic = clampString(article.topic, 80);
  if (article.videoUrl) payload.videoUrl = clampString(article.videoUrl, 600);
  if (article.audioUrl) payload.audioUrl = clampString(article.audioUrl, 600);
  if (article.pdfUrl) payload.pdfUrl = clampString(article.pdfUrl, 600);
  if (article.pdfTitle) payload.pdfTitle = clampString(article.pdfTitle, 140);
  if (article.ogImageUrl) payload.ogImageUrl = clampString(article.ogImageUrl, 600);
  if (article.locationName) payload.locationName = clampString(article.locationName, 120);
  if (typeof article.lat === 'number' && !Number.isNaN(article.lat)) payload.lat = article.lat;
  if (typeof article.lng === 'number' && !Number.isNaN(article.lng)) payload.lng = article.lng;
  if (article.sourceName) payload.sourceName = clampString(article.sourceName, 100);
  if (article.sourceUrl) payload.sourceUrl = clampString(article.sourceUrl, 500);
  if (article.seoTitle) payload.seoTitle = clampString(article.seoTitle, 120);
  if (article.seoDescription) payload.seoDescription = clampString(article.seoDescription, 240);
  if (Array.isArray(article.focusKeywords) && article.focusKeywords.length > 0) {
    payload.focusKeywords = article.focusKeywords.slice(0, 10).map((k) => clampString(k, 60));
  }
  if (Array.isArray(article.tags) && article.tags.length > 0) {
    payload.tags = article.tags.slice(0, 15).map((tg) => clampString(tg, 48));
  }
  if (article.aiSummary) payload.aiSummary = clampString(article.aiSummary, 1200);
  if (article.canonicalUrl) payload.canonicalUrl = clampString(article.canonicalUrl, 400);
  if (article.schemaType) payload.schemaType = article.schemaType;
  if (typeof article.noIndex === 'boolean') payload.noIndex = article.noIndex;
  if (article.postFormat) payload.postFormat = article.postFormat;
  if (article.visibility) payload.visibility = article.visibility;
  if (typeof article.isSticky === 'boolean') payload.isSticky = article.isSticky;
  if (typeof article.isHidden === 'boolean') payload.isHidden = article.isHidden;
  if (typeof article.priorityRank === 'number') payload.priorityRank = Math.min(100, Math.max(1, Math.round(article.priorityRank)));
  if (typeof article.allowComments === 'boolean') payload.allowComments = article.allowComments;
  if (article.scheduledAt) payload.scheduledAt = clampString(article.scheduledAt, 64);
  if (article.publishedAt) payload.publishedAt = clampString(article.publishedAt, 64);
  if (article.deletedAt) payload.deletedAt = clampString(article.deletedAt, 64);
  if (article.previousStatus && article.previousStatus !== 'trashed') {
    payload.previousStatus = article.previousStatus;
  }

  return payload;
}

async function safeReadJsonResponse<T = Record<string, unknown>>(
  resp: Response
): Promise<{ ok: boolean; status: number; data: T | null; isJson: boolean }> {
  const text = await resp.text();
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: resp.ok, status: resp.status, data: null, isJson: false };
  }
  try {
    const parsed = JSON.parse(trimmed) as T;
    return { ok: resp.ok, status: resp.status, data: parsed, isJson: true };
  } catch {
    return { ok: resp.ok, status: resp.status, data: null, isJson: false };
  }
}

async function prepareImageFileForUpload(
  file: File,
  hint?: { aspectRatio?: MediaAsset['aspectRatio']; title?: string }
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  const lowerName = (file.name || '').toLowerCase();
  const lowerType = (file.type || '').toLowerCase();
  const isSvg = lowerType === 'image/svg+xml' || lowerName.endsWith('.svg');
  const isAnimatedGif = lowerType === 'image/gif' || lowerName.endsWith('.gif');
  const isIco =
    lowerType === 'image/x-icon' ||
    lowerType === 'image/vnd.microsoft.icon' ||
    lowerName.endsWith('.ico');
  const isConvertibleBitmap =
    lowerType === 'image/avif' ||
    lowerType === 'image/bmp' ||
    lowerType === 'image/tiff' ||
    /\.(avif|bmp|tiff?)$/i.test(lowerName);
  const isStandardBitmap =
    lowerType.startsWith('image/') ||
    /\.(png|jpe?g|jfif|webp)$/i.test(lowerName);

  if (isAnimatedGif || (isIco && file.size <= 700 * 1024)) {
    return file;
  }
  if (!isSvg && !isConvertibleBitmap && !(isStandardBitmap && file.size > 700 * 1024)) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });
      const srcW = Math.max(1, img.naturalWidth || 512);
      const srcH = Math.max(1, img.naturalHeight || 512);
      const isSquareIcon =
        hint?.aspectRatio === '1:1' || /favicon|icon|avatar|logo/i.test(hint?.title || lowerName);
      let maxDim = isSquareIcon ? 512 : 1600;
      const preferPng = isSvg || isIco || (isSquareIcon && (lowerType === 'image/png' || lowerName.endsWith('.png')));

      for (let pass = 0; pass < 4; pass++) {
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return file;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const targetMime = preferPng && pass < 3 ? 'image/png' : 'image/jpeg';
        const quality = targetMime === 'image/jpeg' ? Math.max(0.68, 0.9 - pass * 0.08) : undefined;
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), targetMime, quality)
        );
        if (!blob) break;
        if (blob.size <= 720 * 1024 || pass === 3) {
          const base = (file.name || 'image').replace(/\.[^.]+$/, '') || 'image';
          const outExt = targetMime === 'image/png' ? 'png' : 'jpg';
          return new File([blob], `${base}.${outExt}`, {
            type: targetMime,
            lastModified: Date.now(),
          });
        }
        maxDim = Math.max(256, Math.round(maxDim * 0.72));
      }
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    // Fallback to original file if browser canvas cannot decode
  }
  return file;
}

async function fileToBase64Payload(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function NewspaperProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null); // Strictly memory-only
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [staffToken, setStaffToken] = useState<string | null>(null); // Strictly memory-only
  const [staffProfile, setStaffProfile] = useState<StaffAccount | null>(null);
  const [accountProfile, setAccountProfile] = useState<AdminProfileData | null>(null);
  const hasServerSiteSettingsRef = useRef(false);
  const lastUploadErrorRef = useRef<string | null>(null);
  const getLastUploadError = useCallback(() => lastUploadErrorRef.current, []);
  const [accountSession, setAccountSession] = useState<AccountSessionInfo | null>(null);
  const [profileSecurityLogs, setProfileSecurityLogs] = useState<AuditLogItem[]>([]);
  const [adminAuthStatus, setAdminAuthStatus] = useState<{
    checked: boolean;
    apiAvailable: boolean;
    envConfigured: boolean;
    claimed: boolean;
    usernameRequired?: boolean;
  }>({ checked: false, apiAvailable: false, envConfigured: false, claimed: false, usernameRequired: false });
  const [actualRole, setActualRole] = useState<RoleName>('Guest');
  const [visualEditMode, setVisualEditMode] = useState(false);
  const [dashboardIntent, setDashboardIntent] = useState<DashboardIntent | null>(null);

  const isSecretLoginRoute = useCallback(() => {
    if (typeof window === 'undefined') return false;
    const cleanPath = window.location.pathname.replace(/\.+$/, '').replace(/\/+$/, '');
    const cleanHash = window.location.hash.replace(/^#/, '').replace(/\.+$/, '').replace(/\/+$/, '');
    return cleanPath === '/deep/touch/mock' || cleanHash === '/deep/touch/mock';
  }, []);

  const [activeView, setActiveViewState] = useState<ActiveView>(() => {
    if (typeof window !== 'undefined') {
      const cleanPath = window.location.pathname.replace(/\.+$/, '').replace(/\/+$/, '');
      const cleanHash = window.location.hash.replace(/^#/, '').replace(/\.+$/, '').replace(/\/+$/, '');
      if (cleanPath === '/deep/touch/mock' || cleanHash === '/deep/touch/mock') {
        return 'admin_login';
      }
      const params = new URLSearchParams(window.location.search);
      if (params.get('page')) return 'page';
    }
    return 'frontpage';
  });

  const setActiveView = useCallback((view: ActiveView) => {
    setActiveViewState(view);
    if (typeof window !== 'undefined' && view !== 'admin_login') {
      const cleanPath = window.location.pathname.replace(/\.+$/, '').replace(/\/+$/, '');
      if (cleanPath === '/deep/touch/mock' || window.location.hash.includes('/deep/touch/mock')) {
        window.history.replaceState({}, '', '/');
      } else if (view !== 'page') {
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('page')) {
            url.searchParams.delete('page');
            window.history.replaceState({}, '', url.toString());
          }
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const openCmsWorkspace = useCallback(
    (tab: NonNullable<DashboardIntent['tab']>, options?: Omit<DashboardIntent, 'tab'>) => {
      setDashboardIntent({ tab, ...(options || {}) });
      setActiveView('newsroom');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setActiveView]
  );

  const [activePageSlug, setActivePageSlug] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('page');
    }
    return null;
  });

  useEffect(() => {
    const onHashOrPop = () => {
      if (isSecretLoginRoute()) {
        setActiveViewState('admin_login');
      } else if (window.location.pathname === '/') {
        setActiveViewState((prev) => (prev === 'admin_login' ? 'frontpage' : prev));
      }
    };
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, [isSecretLoginRoute]);

  const [selectedCategory, setSelectedCategory] = useState<CategoryName | 'All'>('All');
  const [selectedTopic, setSelectedTopic] = useState<string | 'All'>('All');
  const [selectedTag, setSelectedTag] = useState<string | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [followedTopics, setFollowedTopics] = useState<CategoryName[]>(() => {
    const valid = new Set<string>(CATEGORIES);
    try {
      const raw =
        localStorage.getItem('iconpostbd_followed_topics') ||
        localStorage.getItem('binduz_followed_topics');
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      const filtered = parsed.filter((c) => valid.has(c)) as CategoryName[];
      return filtered.length > 0 ? filtered : ['Bangladesh National', 'Share Bazar', 'Cricket'];
    } catch {
      return ['Bangladesh National', 'Share Bazar', 'Cricket'];
    }
  });

  // Real Live Wire Articles + Firestore Articles + Server CMS Articles
  const [liveWireArticles, setLiveWireArticles] = useState<Article[]>([]);
  const [liveNewsLoading, setLiveNewsLoading] = useState(true);
  const [lastLiveNewsUpdatedAt, setLastLiveNewsUpdatedAt] = useState<string | null>(null);
  const [remoteArticles, setRemoteArticles] = useState<Article[]>([]);
  const [serverArticles, setServerArticles] = useState<Article[]>([]);
  const [myDraftArticles, setMyDraftArticles] = useState<Article[]>([]);
  const [activeArticle, setActiveArticle] = useState<Article | null>(null);

  const [remotePages, setRemotePages] = useState<CmsPage[]>([]);
  const [serverPages, setServerPages] = useState<CmsPage[]>(DEFAULT_CMS_PAGES);
  const [homepageSections, setHomepageSections] = useState<HomepageSection[]>(DEFAULT_HOMEPAGE_SECTIONS);
  const [navigationItems, setNavigationItems] = useState<NavigationItem[]>(DEFAULT_NAVIGATION_ITEMS);
  const [managedCategories, setManagedCategories] = useState<ManagedCategory[]>(DEFAULT_MANAGED_CATEGORIES);
  const [managedTopics, setManagedTopics] = useState<ManagedTopic[]>(DEFAULT_MANAGED_TOPICS);
  const [managedTags, setManagedTags] = useState<ManagedTag[]>(DEFAULT_MANAGED_TAGS);
  const [rolePermissionMatrix, setRolePermissionMatrix] = useState<RolePermissionConfig[]>(
    buildDefaultRoleMatrix()
  );
  const [rssFeeds, setRssFeeds] = useState<RssFeedSource[]>([]);

  const [bureaus, setBureaus] = useState<BureauLocation[]>(NEWS_BUREAUS);

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    try {
      const raw =
        localStorage.getItem('iconpostbd_bookmarks') ||
        localStorage.getItem('binduz_bookmarks');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [bookmarksDrawerOpen, setBookmarksDrawerOpen] = useState(false);

  const [likedArticleIds, setLikedArticleIds] = useState<string[]>(() => {
    try {
      const raw =
        localStorage.getItem('iconpostbd_likes') ||
        localStorage.getItem('binduz_likes');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(LOCAL_EDITORIAL_MEDIA);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<UserPublicProfile[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [privateUsers, setPrivateUsers] = useState<Array<{ uid: string; email: string; role: RoleName }>>([]);
  const [serverComments, setServerComments] = useState<Array<CommentItem & { articleTitle?: string }>>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberRecord[]>([]);
  const [subscriberDispatches, setSubscriberDispatches] = useState<SubscriberDispatchRecord[]>([]);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);
  const [automationLogs, setAutomationLogs] = useState<AutomationLogItem[]>([]);
  const [socialAccounts, setSocialAccounts] = useState<SocialAccount[]>([]);
  const [socialPosts, setSocialPosts] = useState<SocialScheduledPost[]>([]);
  const [serverAuditLogs, setServerAuditLogs] = useState<AuditLogItem[]>([]);
  const [firestoreAuditLogs, setFirestoreAuditLogs] = useState<AuditLogItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot>({
    daily: {},
    articleViews: {},
    categoryViews: {},
    searchTerms: {},
    totalViews: 0,
    totalLikes: 0,
    totalAdClicks: 0,
    devices: { desktop: 0, mobile: 0, tablet: 0 },
    channels: {},
    locations: { countries: {}, regions: {}, cities: {}, languages: {}, timezones: {} },
    conversions: { bookmarks: 0, subscribers: 0, adClicks: 0, shares: 0, comments: 0 },
    recentEvents: [],
  });
  const [systemDiagnostics, setSystemDiagnostics] = useState<SystemDiagnosticsSnapshot | null>(null);
  const [apiConfigSummary, setApiConfigSummary] = useState<ServerApiConfigSummary | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return (localStorage.getItem('iconpostbd_theme') || localStorage.getItem('binduz_theme')) === 'dark';
    } catch {
      return false;
    }
  });
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    try {
      const saved = (localStorage.getItem('iconpostbd_lang') || localStorage.getItem('binduz_lang')) as LanguageCode;
      return saved && I18N_DICT[saved] ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const [selectedBureauId, setSelectedBureauId] = useState<string>(NEWS_BUREAUS[0].id);
  const [activeBureauFilterId, setActiveBureauFilterId] = useState<string | null>(null);
  const [toastQueue, setToastQueue] = useState<Array<{ id: string; title: string; message: string }>>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [webVitals, setWebVitals] = useState<WebVitalsSnapshot>({
    lcpMs: null,
    cls: 0,
    inpMs: null,
  });

  const pushToast = useCallback((title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToastQueue((prev) => [...prev.slice(-2), { id, title, message }]);
    setNotifications((prev) => [
      { id, title, message, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), read: false },
      ...prev.slice(0, 14),
    ]);
    setTimeout(() => {
      setToastQueue((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  // Helper to obtain authorization header from Admin Passcode token, Staff token, or Firebase ID token
  const getAuthHeader = useCallback(
    async (forceRefresh = false): Promise<Record<string, string>> => {
      const bearer = adminToken || staffToken;
      if (bearer) {
        return {
          Authorization: `Bearer ${bearer}`,
          'X-Requested-With': 'iconpostbd-cms',
        };
      }
      if (auth.currentUser) {
        const idTok = await auth.currentUser.getIdToken(forceRefresh);
        return {
          Authorization: `Bearer ${idTok}`,
          'X-Requested-With': 'iconpostbd-cms',
        };
      }
      return { 'X-Requested-With': 'iconpostbd-cms' };
    },
    [adminToken, staffToken]
  );

  const restoreSessionFromCookie = useCallback(async (): Promise<string | null> => {
    try {
      const resp = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'iconpostbd-cms' },
      });
      const parsed = await safeReadJsonResponse<{
        authenticated?: boolean;
        mode?: 'admin' | 'staff';
        token?: string | null;
        username?: string;
        role?: RoleName;
        account?: StaffAccount;
      }>(resp);
      if (!parsed.ok || !parsed.isJson || !parsed.data?.authenticated || !parsed.data.token) {
        return null;
      }
      if (parsed.data.mode === 'admin') {
        setStaffToken(null);
        setStaffProfile(null);
        setAdminToken(parsed.data.token);
        if (parsed.data.username) setAdminUsername(parsed.data.username);
        setActualRole('Super Admin');
      } else if (parsed.data.mode === 'staff') {
        setAdminToken(null);
        setAdminUsername(null);
        setStaffToken(parsed.data.token);
        if (parsed.data.account) setStaffProfile(parsed.data.account);
        setActualRole(parsed.data.role || parsed.data.account?.role || 'Writer');
      }
      return parsed.data.token;
    } catch {
      return null;
    }
  }, []);

  const normalizeLoadedSections = useCallback((rawSections: HomepageSection[]): HomepageSection[] => {
    const deduped = new globalThis.Map<string, HomepageSection>();
    rawSections.forEach((sec) => {
      if (sec.id) {
        if (
          sec.sectionType === 'markets_commodities_pulse' &&
          (sec.title === 'Share Bazar, Coin & Gold Desk' || /Live Financial Desk/i.test(sec.title || ''))
        ) {
          deduped.set(sec.id, {
            ...sec,
            title: 'Markets & Commodities',
            subtitle: 'Equities, FX, cryptocurrency spot quotes, and bullion rates',
          });
        } else {
          deduped.set(sec.id, sec);
        }
      }
    });
    const sorted = Array.from(deduped.values()).sort((a, b) => a.orderIndex - b.orderIndex);
    if (sorted.length > 0) {
      const ensureSection = (type: HomepageSection['sectionType'], preferredIdx: number) => {
        if (!sorted.some((s) => s.sectionType === type)) {
          const def = DEFAULT_HOMEPAGE_SECTIONS.find((s) => s.sectionType === type);
          if (def) sorted.splice(Math.min(preferredIdx, sorted.length), 0, def);
        }
      };
      ensureSection('live_news', 1);
      ensureSection('global_newspapers', 2);
      ensureSection('markets_commodities_pulse', 3);
      const latestNewsIdx = sorted.findIndex((s) => s.sectionType === 'latest_news');
      const promoIdxInList = sorted.findIndex((s) => s.sectionType === 'custom_banner');
      if (promoIdxInList === -1) {
        ensureSection('custom_banner', latestNewsIdx >= 0 ? latestNewsIdx : 4);
      } else if (latestNewsIdx >= 0 && promoIdxInList > latestNewsIdx) {
        const promoSec = sorted[promoIdxInList];
        if (promoSec.id === 'sec-promo-banner' && promoIdxInList <= latestNewsIdx + 2) {
          sorted.splice(promoIdxInList, 1);
          sorted.splice(latestNewsIdx, 0, { ...promoSec, visible: true });
        }
      }
    }
    return sorted.map((s, idx) => ({ ...s, orderIndex: idx }));
  }, []);

  const normalizeLoadedNavigation = useCallback((rawNav: NavigationItem[]): NavigationItem[] => {
    const removedViews = new Set(['frontpage', 'map', 'globe', 'seo', 'newsroom', 'admin_login']);
    const deduped = new globalThis.Map<string, NavigationItem>();
    rawNav.forEach((n) => {
      if (
        !(n.targetType === 'view' && removedViews.has(n.targetValue)) &&
        n.id !== 'nav-bd-national' &&
        n.label.trim().toLowerCase() !== 'bangladesh' &&
        n.id
      ) {
        deduped.set(n.id, n);
      }
    });
    const cleaned = Array.from(deduped.values());
    const hasFooterNav = cleaned.some((n) => n.location === 'footer');
    if (!hasFooterNav) {
      DEFAULT_NAVIGATION_ITEMS.filter((n) => n.location === 'footer').forEach((fn) => {
        cleaned.push(fn);
      });
    }
    return [...cleaned].sort((a, b) => a.orderIndex - b.orderIndex);
  }, []);

  const syncServerStoreIntoState = useCallback((s: Record<string, unknown>) => {
    if (Array.isArray(s.articles)) setServerArticles(s.articles as Article[]);
    if (Array.isArray(s.pages) && s.pages.length > 0) {
      const serverList = s.pages as CmsPage[];
      const seenSlugs = new Set(serverList.map((p) => String(p.slug || '').toLowerCase()));
      const mergedPages = [
        ...serverList,
        ...DEFAULT_CMS_PAGES.filter((def) => !seenSlugs.has(def.slug.toLowerCase())),
      ];
      setServerPages(mergedPages);
    }
    if (Array.isArray(s.homepageSections) && s.homepageSections.length > 0) {
      const normalized = normalizeLoadedSections(s.homepageSections as HomepageSection[]);
      if (normalized.length > 0) setHomepageSections(normalized);
    }
    if (Array.isArray(s.navigationItems) && s.navigationItems.length > 0) {
      const normalizedNav = normalizeLoadedNavigation(s.navigationItems as NavigationItem[]);
      if (normalizedNav.length > 0) setNavigationItems(normalizedNav);
    }
    if (Array.isArray(s.categories) && s.categories.length > 0) {
      setManagedCategories(
        (s.categories as ManagedCategory[]).map((c, idx) => ({ ...c, orderIndex: idx }))
      );
    }
    if (Array.isArray(s.topics) && s.topics.length > 0) {
      setManagedTopics(
        (s.topics as ManagedTopic[]).map((t, idx) => ({ ...t, orderIndex: idx }))
      );
    }
    if (Array.isArray(s.tags) && s.tags.length > 0) {
      setManagedTags(s.tags as ManagedTag[]);
    }
    if (Array.isArray(s.mediaAssets) && s.mediaAssets.length > 0) {
      setMediaAssets([...(s.mediaAssets as MediaAsset[]), ...LOCAL_EDITORIAL_MEDIA.filter((l) => !(s.mediaAssets as MediaAsset[]).some((m) => m.id === l.id))]);
    }
    if (Array.isArray(s.campaigns)) setCampaigns(s.campaigns as AdCampaign[]);
    if (Array.isArray(s.rolePermissions) && s.rolePermissions.length > 0) {
      setRolePermissionMatrix(s.rolePermissions as RolePermissionConfig[]);
    }
    if (s.siteSettings && typeof s.siteSettings === 'object' && Object.keys(s.siteSettings).length > 0) {
      hasServerSiteSettingsRef.current = true;
      const incoming = s.siteSettings as Partial<SiteSettings>;
      const rawName = String(incoming.siteName || '').trim();
      const isLegacyBrand = !rawName || /^(binduz|iconpsotbd)$/i.test(rawName);
      const nextSet: SiteSettings = {
        ...DEFAULT_SITE_SETTINGS,
        ...incoming,
        siteName: isLegacyBrand ? DEFAULT_SITE_SETTINGS.siteName : rawName,
        brandMarkText:
          isLegacyBrand && (!incoming.brandMarkText || incoming.brandMarkText === 'B')
            ? DEFAULT_SITE_SETTINGS.brandMarkText
            : incoming.brandMarkText || DEFAULT_SITE_SETTINGS.brandMarkText,
        siteIconUrl: String(incoming.siteIconUrl || '').trim() || DEFAULT_SITE_SETTINGS.siteIconUrl,
        faviconUrl: String(incoming.faviconUrl || '').trim() || DEFAULT_SITE_SETTINGS.faviconUrl,
        seoSettings: {
          ...(DEFAULT_SITE_SETTINGS.seoSettings || {}),
          ...(incoming.seoSettings || {}),
          rankingWeights: {
            ...DEFAULT_SITE_SETTINGS.seoSettings!.rankingWeights!,
            ...(incoming.seoSettings?.rankingWeights || {}),
          },
        },
        monetizationSettings: {
          ...(DEFAULT_SITE_SETTINGS.monetizationSettings!),
          ...(incoming.monetizationSettings || {}),
          adsense: {
            ...(DEFAULT_SITE_SETTINGS.monetizationSettings!.adsense),
            ...(incoming.monetizationSettings?.adsense || {}),
          },
        },
        ...(isLegacyBrand && typeof incoming.footerCopyright === 'string' && /binduz/i.test(incoming.footerCopyright)
          ? { footerCopyright: DEFAULT_SITE_SETTINGS.footerCopyright }
          : {}),
      };
      if (nextSet.headerCtaLabel === 'Staff Portal' || nextSet.headerCtaUrl === 'view:admin_login') {
        nextSet.headerCtaLabel = DEFAULT_SITE_SETTINGS.headerCtaLabel;
        nextSet.headerCtaUrl = DEFAULT_SITE_SETTINGS.headerCtaUrl;
      }
      setSiteSettings(nextSet);
      try {
        if (
          !localStorage.getItem('iconpostbd_lang') &&
          !localStorage.getItem('binduz_lang') &&
          nextSet.defaultLanguage &&
          I18N_DICT[nextSet.defaultLanguage]
        ) {
          setLanguageState(nextSet.defaultLanguage);
        }
      } catch {
        // ignore
      }
    }
    if (Array.isArray(s.rssFeeds)) setRssFeeds(s.rssFeeds as RssFeedSource[]);
    if (Array.isArray(s.staffAccounts)) setStaffAccounts(s.staffAccounts as StaffAccount[]);
    if (Array.isArray(s.comments)) {
      setServerComments(s.comments as Array<CommentItem & { articleTitle?: string }>);
    }
    if (Array.isArray(s.subscribers)) {
      setSubscribers(s.subscribers as NewsletterSubscriberRecord[]);
    }
    if (Array.isArray(s.subscriberDispatches)) {
      setSubscriberDispatches(s.subscriberDispatches as SubscriberDispatchRecord[]);
    }
    if (Array.isArray(s.automationRules)) {
      setAutomationRules(s.automationRules as AutomationRule[]);
    }
    if (Array.isArray(s.automationLogs)) {
      setAutomationLogs(s.automationLogs as AutomationLogItem[]);
    }
    if (Array.isArray(s.socialAccounts)) {
      setSocialAccounts(s.socialAccounts as SocialAccount[]);
    }
    if (Array.isArray(s.socialPosts)) {
      setSocialPosts(s.socialPosts as SocialScheduledPost[]);
    }
    if (Array.isArray(s.auditLogs)) setServerAuditLogs(s.auditLogs as AuditLogItem[]);
    if (s.analytics && typeof s.analytics === 'object') {
      const rawA = s.analytics as Partial<AnalyticsSnapshot>;
      setAnalytics({
        daily: rawA.daily || {},
        articleViews: rawA.articleViews || {},
        categoryViews: rawA.categoryViews || {},
        searchTerms: rawA.searchTerms || {},
        totalViews: Number(rawA.totalViews || 0),
        totalLikes: Number(rawA.totalLikes || 0),
        totalAdClicks: Number(rawA.totalAdClicks || 0),
        devices: {
          desktop: Number(rawA.devices?.desktop || 0),
          mobile: Number(rawA.devices?.mobile || 0),
          tablet: Number(rawA.devices?.tablet || 0),
        },
        channels: rawA.channels || {},
        locations: {
          countries: rawA.locations?.countries || {},
          regions: rawA.locations?.regions || {},
          cities: rawA.locations?.cities || {},
          languages: rawA.locations?.languages || {},
          timezones: rawA.locations?.timezones || {},
        },
        conversions: {
          bookmarks: Number(rawA.conversions?.bookmarks || 0),
          subscribers: Number(rawA.conversions?.subscribers || 0),
          adClicks: Number(rawA.conversions?.adClicks || rawA.totalAdClicks || 0),
          shares: Number(rawA.conversions?.shares || 0),
          comments: Number(rawA.conversions?.comments || 0),
        },
        recentEvents: Array.isArray(rawA.recentEvents) ? rawA.recentEvents : [],
      });
    }
  }, [normalizeLoadedSections, normalizeLoadedNavigation]);

  const mutateServerCms = useCallback(
    async (action: string, payload: unknown) => {
      let headers = await getAuthHeader();
      if (!headers.Authorization) {
        const cookieToken = await restoreSessionFromCookie();
        if (cookieToken) {
          headers = { Authorization: `Bearer ${cookieToken}`, 'X-Requested-With': 'iconpostbd-cms' };
        } else if (auth.currentUser) {
          headers = await getAuthHeader(true);
        }
      }
      if (!headers.Authorization) {
        throw new Error('Authorized staff or admin session required. Please sign in again via /deep/touch/mock.');
      }
      const sendMutate = async (hdrs: Record<string, string>) =>
        fetch('/api/cms/mutate', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...hdrs },
          body: JSON.stringify({ action, payload }),
        });

      let resp = await sendMutate(headers);
      if (resp.status === 401) {
        const cookieToken = await restoreSessionFromCookie();
        if (cookieToken) {
          headers = { Authorization: `Bearer ${cookieToken}`, 'X-Requested-With': 'iconpostbd-cms' };
          resp = await sendMutate(headers);
        } else if (auth.currentUser) {
          headers = await getAuthHeader(true);
          if (headers.Authorization) resp = await sendMutate(headers);
        }
      }

      const parsed = await safeReadJsonResponse<{ error?: string; store?: Record<string, unknown> }>(resp);
      if (!parsed.isJson) {
        throw new Error(`CMS backend endpoint unreachable on this domain (HTTP ${parsed.status}).`);
      }
      if (!parsed.ok) {
        if (parsed.status === 401 && !auth.currentUser) {
          setAdminToken(null);
          setStaffToken(null);
        }
        throw new Error(parsed.data?.error || 'Server CMS mutation failed.');
      }
      if (parsed.data?.store) syncServerStoreIntoState(parsed.data.store);
      return true;
    },
    [getAuthHeader, restoreSessionFromCookie, syncServerStoreIntoState]
  );

  // Live Theme CSS Variables & Dynamic Head Metadata / Favicon / Icon / Canonical Domain Sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.style.setProperty('--brand-primary', siteSettings.primaryColor || '#E1262D');
    document.documentElement.style.setProperty('--brand-secondary', siteSettings.secondaryColor || '#0D47FF');
    if (siteSettings.displayFont) {
      document.documentElement.style.setProperty('--font-display', `'${siteSettings.displayFont}', Georgia, serif`);
    }
    if (siteSettings.bodyFont) {
      document.documentElement.style.setProperty('--font-sans', `'${siteSettings.bodyFont}', system-ui, sans-serif`);
    }

    const safeAsset = (raw?: string): string => {
      const val = String(raw || '').trim();
      if (!val) return '';
      if (val.startsWith('/') && !val.startsWith('//')) return val;
      try {
        const u = new URL(val);
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
      } catch {
        return '';
      }
    };

    const brandName = (siteSettings.siteName || 'iconpostbd').trim() || 'iconpostbd';
    const tagline = (siteSettings.tagline || 'Bangladesh & International Broadsheet').trim();
    const fullTitle = `${brandName} — ${tagline}`;
    if (activeView !== 'page') {
      document.title = activeArticle ? `${activeArticle.title} | ${brandName}` : fullTitle;
    }

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const desc =
      activeArticle?.seoDescription ||
      activeArticle?.excerpt ||
      siteSettings.footerBio ||
      tagline;
    const keywords =
      (activeArticle?.focusKeywords && activeArticle.focusKeywords.length > 0
        ? activeArticle.focusKeywords.join(', ')
        : activeArticle?.tags?.join(', ')) ||
      siteSettings.seoSettings?.defaultKeywords ||
      'iconpostbd, Bangladesh news, Share Bazar, economy, technology, cricket, international news';
    const canonicalRoot =
      safeAsset(siteSettings.primaryDomain) ||
      safeAsset(siteSettings.seoSettings?.canonicalBaseUrl) ||
      window.location.origin;
    const cleanCanonicalRoot = canonicalRoot.replace(/\/+$/, '');
    const resolvedPageUrl = activeArticle
      ? `${cleanCanonicalRoot}/?article=${encodeURIComponent(activeArticle.slug)}`
      : `${cleanCanonicalRoot}/`;
    const rawOgImage =
      safeAsset(activeArticle?.ogImageUrl) ||
      safeAsset(activeArticle?.imageUrl) ||
      safeAsset(siteSettings.seoSettings?.socialDefaultOgImage) ||
      '/pwa-512x512.png';
    const absoluteOgImage = rawOgImage.startsWith('http')
      ? rawOgImage
      : `${cleanCanonicalRoot}${rawOgImage}`;

    upsertMeta('name', 'description', desc);
    upsertMeta('name', 'keywords', keywords);
    upsertMeta('name', 'author', activeArticle?.authorName || `${brandName} Editorial Desk`);
    upsertMeta('name', 'publisher', brandName);
    upsertMeta('property', 'og:site_name', brandName);
    upsertMeta('property', 'og:title', activeArticle ? `${activeArticle.title} | ${brandName}` : fullTitle);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:url', resolvedPageUrl);
    upsertMeta('property', 'og:image', absoluteOgImage);
    upsertMeta('name', 'twitter:title', activeArticle ? `${activeArticle.title} | ${brandName}` : fullTitle);
    upsertMeta('name', 'twitter:description', desc);
    upsertMeta('name', 'twitter:image', absoluteOgImage);
    upsertMeta('name', 'theme-color', siteSettings.primaryColor || '#E1262D');
    upsertMeta('name', 'apple-mobile-web-app-title', brandName);
    if (siteSettings.seoSettings?.googleSiteVerification?.trim()) {
      upsertMeta('name', 'google-site-verification', siteSettings.seoSettings.googleSiteVerification.trim());
    }
    if (siteSettings.seoSettings?.bingSiteVerification?.trim()) {
      upsertMeta('name', 'msvalidate.01', siteSettings.seoSettings.bingSiteVerification.trim());
    }

    const orgScript = document.getElementById('iconpostbd-org-jsonld');
    if (orgScript) {
      const sameAs = (siteSettings.seoSettings?.organizationSameAs || []).filter(Boolean);
      const rawLogo =
        safeAsset(siteSettings.siteIconUrl) || '/pwa-512x512.png';
      const absLogo = rawLogo.startsWith('http') ? rawLogo : `${cleanCanonicalRoot}${rawLogo}`;
      orgScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'NewsMediaOrganization',
            '@id': `${cleanCanonicalRoot}/#organization`,
            name: brandName,
            alternateName: `${brandName} — ${tagline}`,
            url: `${cleanCanonicalRoot}/`,
            description: siteSettings.footerBio || tagline,
            logo: { '@type': 'ImageObject', url: absLogo },
            ...(sameAs.length > 0 ? { sameAs } : {}),
          },
          {
            '@type': 'WebSite',
            '@id': `${cleanCanonicalRoot}/#website`,
            name: brandName,
            url: `${cleanCanonicalRoot}/`,
            publisher: { '@id': `${cleanCanonicalRoot}/#organization` },
            potentialAction: {
              '@type': 'SearchAction',
              target: `${cleanCanonicalRoot}/?q={search_term_string}`,
              'query-input': 'required name=search_term_string',
            },
          },
        ],
      });
    }

    const customFav = safeAsset(siteSettings.faviconUrl);
    const faviconHref = customFav || '/favicon-48x48.png';
    const cleanFavPath = faviconHref.split('?')[0].toLowerCase();
    const favType = cleanFavPath.endsWith('.svg')
      ? 'image/svg+xml'
      : cleanFavPath.endsWith('.ico')
        ? 'image/x-icon'
        : cleanFavPath.endsWith('.png')
          ? 'image/png'
          : cleanFavPath.endsWith('.webp')
            ? 'image/webp'
            : cleanFavPath.endsWith('.jpg') || cleanFavPath.endsWith('.jpeg') || cleanFavPath.endsWith('.jfif')
              ? 'image/jpeg'
              : '';
    const iconLinks = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
    if (iconLinks.length > 0) {
      iconLinks.forEach((lnk) => {
        lnk.setAttribute('href', faviconHref);
        if (favType) lnk.setAttribute('type', favType);
        else lnk.removeAttribute('type');
      });
    } else {
      const iconEl = document.createElement('link');
      iconEl.setAttribute('rel', 'icon');
      iconEl.setAttribute('href', faviconHref);
      if (favType) iconEl.setAttribute('type', favType);
      document.head.appendChild(iconEl);
    }

    const touchHref = safeAsset(siteSettings.siteIconUrl) || '/apple-touch-icon.png';
    let touchEl = document.querySelector('link[rel="apple-touch-icon"]');
    if (!touchEl) {
      touchEl = document.createElement('link');
      touchEl.setAttribute('rel', 'apple-touch-icon');
      document.head.appendChild(touchEl);
    }
    touchEl.setAttribute('href', touchHref);

    let canonEl = document.querySelector('link[rel="canonical"]');
    if (!canonEl) {
      canonEl = document.createElement('link');
      canonEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonEl);
    }
    canonEl.setAttribute('href', resolvedPageUrl);

    try {
      localStorage.setItem('iconpostbd_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode, siteSettings, activeArticle, activeView]);

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);

  const isRtl = language === 'ar';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
  }, [language, isRtl]);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      try {
        localStorage.setItem('iconpostbd_lang', lang);
      } catch {
        // ignore
      }
      if (user) {
        updateDoc(doc(db, 'users_private', user.uid), {
          preferredLanguage: lang,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [user]
  );

  const toggleFollowedTopic = useCallback((cat: CategoryName) => {
    setFollowedTopics((prev) => {
      const next = prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat];
      try {
        localStorage.setItem('iconpostbd_followed_topics', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Real Core Web Vitals tracking
  useEffect(() => {
    if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
    const observers: PerformanceObserver[] = [];

    try {
      const lcpObs = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) setWebVitals((prev) => ({ ...prev, lcpMs: Math.round(last.startTime) }));
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
      observers.push(lcpObs);
    } catch {
      // ignore
    }

    try {
      let clsTotal = 0;
      const clsObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
          if (!entry.hadRecentInput && typeof entry.value === 'number') clsTotal += entry.value;
        }
        setWebVitals((prev) => ({ ...prev, cls: Number(clsTotal.toFixed(4)) }));
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
      observers.push(clsObs);
    } catch {
      // ignore
    }

    try {
      const inpObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const dur = Math.round(entry.duration);
          if (dur > 0) setWebVitals((prev) => ({ ...prev, inpMs: prev.inpMs === null ? dur : Math.max(prev.inpMs, dur) }));
        }
      });
      inpObs.observe({ type: 'event', buffered: true });
      observers.push(inpObs);
    } catch {
      // ignore
    }

    return () => observers.forEach((o) => o.disconnect());
  }, []);

  // Load Initial Live Journalism, Real Weather, Public CMS State & Admin Auth Status
  const refreshLiveNews = useCallback(async (force = false) => {
    setLiveNewsLoading(true);
    try {
      const resp = await fetch(`/api/news/live${force ? '?refresh=1' : ''}`);
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.items)) setLiveWireArticles(json.items);
        if (Array.isArray(json.feeds)) setRssFeeds(json.feeds);
        setLastLiveNewsUpdatedAt(json.fetchedAt || new Date().toISOString());
      }
    } catch {
      // fallback silently if network unavailable
    } finally {
      setLiveNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    void refreshLiveNews(false);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        void refreshLiveNews(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    void restoreSessionFromCookie();

    fetch('/api/cms/state')
      .then((r) => r.json())
      .then((data) => syncServerStoreIntoState(data))
      .catch(() => {});

    fetch('/api/weather/live')
      .then((r) => r.json())
      .then((json: { bureaus?: Record<string, { tempC: string; tempF: string }> }) => {
        if (json.bureaus) {
          setBureaus(
            NEWS_BUREAUS.map((b) => ({
              ...b,
              weatherTempC: json.bureaus?.[b.id]?.tempC,
              weatherTempF: json.bureaus?.[b.id]?.tempF,
            }))
          );
        }
      })
      .catch(() => {});

    try {
      if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem('iconpostbd_pv_tracked')) {
        sessionStorage.setItem('iconpostbd_pv_tracked', '1');
        fetch('/api/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'page_view',
            device: detectClientDevice(),
            channel: detectClientChannel(),
            ...detectClientLocale(),
            label: 'Frontpage session',
          }),
        }).catch(() => {});
      }
    } catch {
      // ignore sessionStorage constraints
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshLiveNews, syncServerStoreIntoState, restoreSessionFromCookie]);

  const refreshAdminAuthStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/auth-status', { cache: 'no-store' });
      const parsed = await safeReadJsonResponse<{
        envConfigured?: boolean;
        claimed?: boolean;
        usernameRequired?: boolean;
      }>(r);
      if (parsed.ok && parsed.isJson && parsed.data && typeof parsed.data.envConfigured === 'boolean') {
        setAdminAuthStatus({
          checked: true,
          apiAvailable: true,
          envConfigured: Boolean(parsed.data.envConfigured),
          claimed: Boolean(parsed.data.claimed),
          usernameRequired: Boolean(parsed.data.usernameRequired),
        });
      } else {
        setAdminAuthStatus({
          checked: true,
          apiAvailable: false,
          envConfigured: false,
          claimed: false,
          usernameRequired: false,
        });
      }
    } catch {
      setAdminAuthStatus({
        checked: true,
        apiAvailable: false,
        envConfigured: false,
        claimed: false,
        usernameRequired: false,
      });
    }
  }, []);

  // Query admin auth status ONLY when the stealth route / portal is opened
  useEffect(() => {
    if (activeView !== 'admin_login' && !isSecretLoginRoute()) return;
    void refreshAdminAuthStatus();
  }, [activeView, isSecretLoginRoute, refreshAdminAuthStatus]);

  // Configurable Live Wire Polling Interval
  useEffect(() => {
    const intervalSec =
      typeof siteSettings.livePollingIntervalSec === 'number'
        ? siteSettings.livePollingIntervalSec
        : 90;
    if (intervalSec <= 0) return;
    const autoPoll = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void refreshLiveNews(true);
      }
    }, Math.max(30, intervalSec) * 1000);
    return () => clearInterval(autoPoll);
  }, [siteSettings.livePollingIntervalSec, refreshLiveNews]);

  // Debounced Search Query Analytics Telemetry
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'search_query',
          query: q,
          device: detectClientDevice(),
          channel: detectClientChannel(),
          label: q,
        }),
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Firebase Auth & Profile Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
        if (!adminToken && !staffToken) setActualRole('Guest');
        setAuthReady(true);
        return;
      }

      const isSuperAdminEmail = fbUser.email === SUPER_ADMIN_EMAIL && fbUser.emailVerified;
      const initialRole: RoleName = isSuperAdminEmail ? 'Super Admin' : 'Registered User';
      let resolvedRole: RoleName = initialRole;

      try {
        const privRef = doc(db, 'users_private', fbUser.uid);
        const pubRef = doc(db, 'users_public', fbUser.uid);
        const privSnap = await getDoc(privRef);

        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid: fbUser.uid,
            email: fbUser.email || `${fbUser.uid}@users.iconpostbd.news`,
            role: initialRole,
            preferredLanguage: language,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = privSnap.data();
          const role = (data.role as RoleName) || initialRole;
          resolvedRole = isSuperAdminEmail ? 'Super Admin' : role;
        }

        const pubSnap = await getDoc(pubRef);
        if (!pubSnap.exists()) {
          await setDoc(pubRef, {
            uid: fbUser.uid,
            displayName: clampString(fbUser.displayName || fbUser.email?.split('@')[0] || 'Reader', 80),
            ...(fbUser.photoURL ? { photoURL: clampString(fbUser.photoURL, 500) } : {}),
            role: resolvedRole,
            title: isSuperAdminEmail ? 'Global Publisher & Super Admin' : 'iconpostbd Reader',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Auth profile sync warning:', err);
        resolvedRole = isSuperAdminEmail ? 'Super Admin' : 'Registered User';
      }

      // Check server staff registry for Firebase email-matched staff roles if not already Super Admin
      if (!isSuperAdminEmail) {
        try {
          const idTok = await fbUser.getIdToken();
          const sessResp = await fetch('/api/staff/session', {
            headers: { Authorization: `Bearer ${idTok}` },
          });
          if (sessResp.ok) {
            const sessData = await sessResp.json();
            if (
              sessData?.role &&
              sessData.role !== 'Guest' &&
              sessData.role !== 'Registered User' &&
              ROLE_PERMISSIONS[sessData.role as RoleName]
            ) {
              resolvedRole = sessData.role as RoleName;
            }
          }
        } catch {
          // keep Firestore-resolved role
        }
      }

      if (!adminToken && !staffProfile) {
        setActualRole(resolvedRole);
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, [language, adminToken, staffToken, staffProfile]);

  const isBootstrappedSuperAdmin = Boolean(user?.email === SUPER_ADMIN_EMAIL && user?.emailVerified);
  const effectiveRole: RoleName = adminToken
    ? 'Super Admin'
    : staffProfile
      ? staffProfile.role
      : actualRole;

  const permissions: RolePermissionSet = useMemo(() => {
    const custom = rolePermissionMatrix.find((r) => r.roleName === effectiveRole);
    if (custom) return custom;
    return ROLE_PERMISSIONS[effectiveRole] || ROLE_PERMISSIONS.Guest;
  }, [rolePermissionMatrix, effectiveRole]);

  const isStaffAuthenticated = Boolean(
    adminToken ||
      (staffToken && permissions.canAccessNewsroom) ||
      (user && permissions.canAccessNewsroom)
  );

  const refreshAdminState = useCallback(async () => {
    const headers = await getAuthHeader();
    if (!headers.Authorization && !adminToken && !staffToken) return;
    try {
      const resp = await fetch('/api/cms/admin-state', { credentials: 'include', headers });
      if (resp.ok) {
        const store = await resp.json();
        syncServerStoreIntoState(store);
      }
    } catch {
      // ignore
    }
  }, [getAuthHeader, adminToken, staffToken, syncServerStoreIntoState]);

  const fetchSystemDiagnostics = useCallback(async (): Promise<SystemDiagnosticsSnapshot | null> => {
    const headers = await getAuthHeader();
    if (!headers.Authorization) return null;
    try {
      const resp = await fetch('/api/system/diagnostics', { credentials: 'include', headers });
      if (!resp.ok) return null;
      const diag = (await resp.json()) as SystemDiagnosticsSnapshot;
      setSystemDiagnostics(diag);
      return diag;
    } catch {
      return null;
    }
  }, [getAuthHeader]);

  const runSystemAction = useCallback(
    async (
      action: 'flush_cache' | 'publish_due' | 'clear_lockouts' | 'reset_analytics'
    ): Promise<{ ok: boolean; message?: string; error?: string }> => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) return { ok: false, error: 'Authentication required.' };
      try {
        const resp = await fetch('/api/system/action', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ action }),
        });
        const parsed = await safeReadJsonResponse<{
          error?: string;
          message?: string;
          store?: Record<string, unknown>;
        }>(resp);
        if (!parsed.isJson) {
          const msg = `System endpoint unavailable on this domain (HTTP ${parsed.status}).`;
          pushToast('System Action Failed', msg);
          return { ok: false, error: msg };
        }
        const data = parsed.data || {};
        if (!parsed.ok) {
          pushToast('System Action Failed', data.error || 'Unable to execute system control.');
          return { ok: false, error: data.error || 'Unable to execute system control.' };
        }
        if (data.store) syncServerStoreIntoState(data.store);
        if (action === 'flush_cache') {
          await refreshLiveNews(true);
        }
        void fetchSystemDiagnostics();
        pushToast('System Control Applied', data.message || 'Operation completed.');
        return { ok: true, message: data.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error.';
        pushToast('System Error', msg);
        return { ok: false, error: msg };
      }
    },
    [getAuthHeader, syncServerStoreIntoState, refreshLiveNews, fetchSystemDiagnostics, pushToast]
  );

  const fetchApiConfig = useCallback(async (): Promise<ServerApiConfigSummary | null> => {
    const headers = await getAuthHeader();
    if (!headers.Authorization) return null;
    try {
      const resp = await fetch('/api/system/api-config', { credentials: 'include', headers });
      const parsed = await safeReadJsonResponse<ServerApiConfigSummary>(resp);
      if (!parsed.ok || !parsed.isJson || !parsed.data) return null;
      setApiConfigSummary(parsed.data);
      return parsed.data;
    } catch {
      return null;
    }
  }, [getAuthHeader]);

  const saveApiConfig = useCallback(
    async (
      payload: Record<string, unknown>
    ): Promise<{ ok: boolean; error?: string; config?: ServerApiConfigSummary }> => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) return { ok: false, error: 'Authentication required.' };
      try {
        const resp = await fetch('/api/system/api-config', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(payload),
        });
        const parsed = await safeReadJsonResponse<{
          error?: string;
          config?: ServerApiConfigSummary;
          store?: Record<string, unknown>;
        }>(resp);
        const data = parsed.data || {};
        if (!parsed.ok || !parsed.isJson) {
          const errMsg = data.error || `API & Domain endpoint unavailable (HTTP ${parsed.status}).`;
          pushToast('API & Domain Config Error', errMsg);
          return { ok: false, error: errMsg };
        }
        if (data.config) setApiConfigSummary(data.config);
        if (data.store) syncServerStoreIntoState(data.store);
        pushToast('API & Domain Settings Updated', 'Server configuration saved securely.');
        return { ok: true, config: data.config };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error.';
        pushToast('Configuration Error', msg);
        return { ok: false, error: msg };
      }
    },
    [getAuthHeader, syncServerStoreIntoState, pushToast]
  );

  const testServerApiKey = useCallback(
    async (
      target: 'gemini' | 'newsapi'
    ): Promise<{ ok: boolean; message: string; latencyMs?: number }> => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) {
        return { ok: false, message: 'Administrator authorization required.' };
      }
      try {
        const resp = await fetch('/api/system/test-api-key', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ target }),
        });
        const parsed = await safeReadJsonResponse<{
          ok?: boolean;
          message?: string;
          error?: string;
          latencyMs?: number;
        }>(resp);
        if (!parsed.isJson) {
          return { ok: false, message: `API test endpoint unreachable (HTTP ${parsed.status}).` };
        }
        const data = parsed.data || {};
        return {
          ok: Boolean(data.ok),
          message: String(data.message || data.error || 'Verification completed.'),
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Network error.',
        };
      }
    },
    [getAuthHeader]
  );

  const fetchMyProfile = useCallback(async (): Promise<AdminProfileData | null> => {
    const headers = await getAuthHeader();
    if (!headers.Authorization) return null;
    try {
      const resp = await fetch('/api/profile/me', { credentials: 'include', headers, cache: 'no-store' });
      const parsed = await safeReadJsonResponse<{
        profile?: AdminProfileData;
        session?: AccountSessionInfo;
        securityLogs?: AuditLogItem[];
      }>(resp);
      if (!parsed.ok || !parsed.isJson || !parsed.data?.profile) return null;
      setAccountProfile(parsed.data.profile);
      setAccountSession(parsed.data.session || null);
      if (Array.isArray(parsed.data.securityLogs)) {
        setProfileSecurityLogs(parsed.data.securityLogs);
      }
      return parsed.data.profile;
    } catch {
      return null;
    }
  }, [getAuthHeader]);

  // Fetch full Server Admin CMS state when staff/admin authenticates
  useEffect(() => {
    if (!isStaffAuthenticated) return;
    void refreshAdminState();
    void fetchSystemDiagnostics();
    void fetchApiConfig();
    void fetchMyProfile();
  }, [isStaffAuthenticated, refreshAdminState, fetchSystemDiagnostics, fetchApiConfig, fetchMyProfile]);

  // Firestore Real-Time Listeners (Articles, Pages, Homepage Sections, Nav, Role Permissions, Settings)
  useEffect(() => {
    const artQ = isBootstrappedSuperAdmin
      ? query(collection(db, 'articles'))
      : query(collection(db, 'articles'), where('status', '==', 'published'));

    const unsubArticles = onSnapshot(
      artQ,
      (snap) => {
        const loaded = snap.docs.map((d) => {
          const data = d.data() as Article;
          return {
            ...data,
            id: d.id,
            displayDate: data.publishedAt
              ? new Date(data.publishedAt).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Newsroom Desk',
            readMinutes: Math.max(2, Math.ceil((data.content?.split(/\s+/).length || 240) / 180)),
          };
        });
        setRemoteArticles(loaded);
      },
      () => {}
    );

    const pageQ = isBootstrappedSuperAdmin
      ? query(collection(db, 'pages'))
      : query(collection(db, 'pages'), where('status', '==', 'published'));
    const unsubPages = onSnapshot(
      pageQ,
      (snap) => {
        setRemotePages(snap.docs.map((d) => ({ ...(d.data() as CmsPage), id: d.id })));
      },
      () => {}
    );

    const secQ = query(collection(db, 'homepage_sections'), where('orderIndex', '>=', 0));
    const unsubSec = onSnapshot(
      secQ,
      (snap) => {
        if (!snap.empty) {
          const raw = snap.docs.map((d) => ({ ...(d.data() as HomepageSection), id: d.id }));
          const normalized = normalizeLoadedSections(raw);
          if (normalized.length > 0) {
            setHomepageSections(normalized);
          }
        }
      },
      () => {}
    );

    const navQ = query(collection(db, 'navigation_items'), where('orderIndex', '>=', 0));
    const unsubNav = onSnapshot(
      navQ,
      (snap) => {
        if (!snap.empty) {
          const raw = snap.docs.map((d) => ({ ...(d.data() as NavigationItem), id: d.id }));
          const normalizedNav = normalizeLoadedNavigation(raw);
          if (normalizedNav.length > 0) {
            setNavigationItems(normalizedNav);
          }
        }
      },
      () => {}
    );

    const rolePermQ = query(collection(db, 'role_permissions'), where('roleName', '!=', ''));
    const unsubRolePerm = onSnapshot(
      rolePermQ,
      (snap) => {
        if (!snap.empty) {
          setRolePermissionMatrix(
            snap.docs.map((d) => ({ ...(d.data() as RolePermissionConfig), id: d.id }))
          );
        }
      },
      () => {}
    );

    const mediaQ = query(
      collection(db, 'media_assets'),
      where('aspectRatio', 'in', ['16:9', '4:3', '1:1', '3:4'])
    );
    const unsubMedia = onSnapshot(
      mediaQ,
      (snap) => {
        if (!snap.empty) {
          const fsMedia = snap.docs.map((d) => ({ ...(d.data() as MediaAsset), id: d.id }));
          setMediaAssets([...fsMedia, ...LOCAL_EDITORIAL_MEDIA.filter((l) => !fsMedia.some((m) => m.id === l.id))]);
        }
      },
      () => {}
    );

    const campQ = isBootstrappedSuperAdmin
      ? query(collection(db, 'campaigns'))
      : query(collection(db, 'campaigns'), where('status', '==', 'active'));
    const unsubCamp = onSnapshot(
      campQ,
      (snap) => {
        if (!snap.empty) setCampaigns(snap.docs.map((d) => ({ ...(d.data() as AdCampaign), id: d.id })));
      },
      () => {}
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'global'),
      (snap) => {
        if (snap.exists() && !hasServerSiteSettingsRef.current) {
          const fbSettings = snap.data() as Partial<SiteSettings>;
          const rawName = String(fbSettings.siteName || '').trim();
          const isLegacyBrand = !rawName || /^(binduz|iconpsotbd)$/i.test(rawName);
          setSiteSettings((prev) => ({
            ...DEFAULT_SITE_SETTINGS,
            ...prev,
            ...fbSettings,
            siteName: isLegacyBrand ? DEFAULT_SITE_SETTINGS.siteName : rawName,
            brandMarkText:
              isLegacyBrand && (!fbSettings.brandMarkText || fbSettings.brandMarkText === 'B')
                ? DEFAULT_SITE_SETTINGS.brandMarkText
                : fbSettings.brandMarkText || prev.brandMarkText || DEFAULT_SITE_SETTINGS.brandMarkText,
            siteIconUrl: String(fbSettings.siteIconUrl || '').trim() || DEFAULT_SITE_SETTINGS.siteIconUrl,
            faviconUrl: String(fbSettings.faviconUrl || '').trim() || DEFAULT_SITE_SETTINGS.faviconUrl,
            ...(isLegacyBrand && typeof fbSettings.footerCopyright === 'string' && /binduz/i.test(fbSettings.footerCopyright)
              ? { footerCopyright: DEFAULT_SITE_SETTINGS.footerCopyright }
              : {}),
          }));
        }
      },
      () => {}
    );

    const staffQ = query(collection(db, 'users_public'), where('role', '!=', 'Guest'));
    const unsubStaff = onSnapshot(
      staffQ,
      (snap) => setStaffProfiles(snap.docs.map((d) => d.data() as UserPublicProfile)),
      () => {}
    );

    return () => {
      unsubArticles();
      unsubPages();
      unsubSec();
      unsubNav();
      unsubRolePerm();
      unsubMedia();
      unsubCamp();
      unsubSettings();
      unsubStaff();
    };
  }, [isBootstrappedSuperAdmin]);

  // Own drafts + bookmarks + Super Admin user/audit listeners
  useEffect(() => {
    if (!user) {
      setMyDraftArticles([]);
      return;
    }

    const unsubMyDrafts = !isBootstrappedSuperAdmin
      ? onSnapshot(
          query(collection(db, 'articles'), where('authorId', '==', user.uid)),
          (snap) => setMyDraftArticles(snap.docs.map((d) => ({ ...(d.data() as Article), id: d.id }))),
          () => {}
        )
      : () => {};

    const unsubBm = onSnapshot(
      collection(db, 'users_private', user.uid, 'bookmarks'),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as BookmarkItem);
        setBookmarks(items);
        try {
          localStorage.setItem('iconpostbd_bookmarks', JSON.stringify(items));
        } catch {
          // ignore
        }
      },
      () => {}
    );

    let unsubPriv: (() => void) | undefined;
    let unsubAudit: (() => void) | undefined;
    if (isBootstrappedSuperAdmin) {
      unsubPriv = onSnapshot(
        collection(db, 'users_private'),
        (snap) => {
          setPrivateUsers(
            snap.docs.map((d) => ({
              uid: d.id,
              email: String(d.data().email || ''),
              role: (d.data().role as RoleName) || 'Registered User',
            }))
          );
        },
        () => {}
      );
      unsubAudit = onSnapshot(
        collection(db, 'audit_logs'),
        (snap) => {
          setFirestoreAuditLogs(
            snap.docs.map((d) => ({ ...(d.data() as AuditLogItem), id: d.id }))
          );
        },
        () => {}
      );
    }

    return () => {
      unsubMyDrafts();
      unsubBm();
      if (unsubPriv) unsubPriv();
      if (unsubAudit) unsubAudit();
    };
  }, [user, isBootstrappedSuperAdmin]);

  // Combine verified live RSS news + Server CMS articles + Firestore articles
  const articles = useMemo(() => {
    const map = new globalThis.Map<string, Article>();
    liveWireArticles.forEach((a) => map.set(a.id, a));
    serverArticles.forEach((a) => map.set(a.id, a));
    remoteArticles.forEach((a) => map.set(a.id, a));
    myDraftArticles.forEach((a) => map.set(a.id, a));
    return Array.from(map.values()).sort((a, b) => {
      const da = Date.parse(a.publishedAt || '') || 0;
      const dbTime = Date.parse(b.publishedAt || '') || 0;
      return dbTime - da;
    });
  }, [liveWireArticles, serverArticles, remoteArticles, myDraftArticles]);

  const publishedArticles = useMemo(() => {
    const now = Date.now();
    const weights = siteSettings.seoSettings?.rankingWeights || {
      breakingBoost: 45,
      trendingBoost: 30,
      featuredBoost: 25,
      editorsPickBoost: 15,
      stickyBoost: 100,
      recencyDecayHours: 24,
    };
    const decayRate = 24 / Math.max(6, Number(weights.recencyDecayHours || 24));

    const scoreArticle = (a: Article) => {
      const ts = Date.parse(a.publishedAt || '') || now - 86400000;
      const ageHours = Math.max(0, (now - ts) / 3600000);
      const priorityDelta = ((typeof a.priorityRank === 'number' ? a.priorityRank : 50) - 50) * 0.6;
      return (
        (a.isSticky ? weights.stickyBoost + 1000 : 0) +
        priorityDelta +
        (a.isBreaking ? weights.breakingBoost : 0) +
        (a.isTrending ? weights.trendingBoost : 0) +
        (a.isFeatured ? weights.featuredBoost : 0) +
        (a.isEditorsPick ? weights.editorsPickBoost : 0) -
        ageHours * decayRate
      );
    };

    return articles
      .filter((a) => {
        if (a.isHidden || a.status === 'trashed') return false;
        if (a.visibility === 'private' && !isStaffAuthenticated) return false;
        if (a.visibility === 'members' && !user && !isStaffAuthenticated) return false;
        if (a.status === 'published') return true;
        if (a.status === 'scheduled' && a.scheduledAt) {
          const ts = Date.parse(a.scheduledAt);
          return !Number.isNaN(ts) && ts <= now;
        }
        return false;
      })
      .sort((a, b) => scoreArticle(b) - scoreArticle(a));
  }, [articles, siteSettings.seoSettings?.rankingWeights, isStaffAuthenticated, user]);

  const pages = useMemo(() => {
    const map = new globalThis.Map<string, CmsPage>();
    serverPages.forEach((p) => map.set(p.id, p));
    remotePages.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [serverPages, remotePages]);

  const publishedPages = useMemo(
    () => pages.filter((p) => p.status === 'published'),
    [pages]
  );

  const auditLogs = useMemo(() => {
    const map = new globalThis.Map<string, AuditLogItem>();
    serverAuditLogs.forEach((l) => map.set(l.id, l));
    firestoreAuditLogs.forEach((l) => map.set(l.id, l));
    return Array.from(map.values()).sort((a, b) => String(b.id).localeCompare(String(a.id)));
  }, [serverAuditLogs, firestoreAuditLogs]);

  // Deep-link ?article=slug support
  useEffect(() => {
    if (typeof window === 'undefined' || articles.length === 0) return;
    const slugParam = new URLSearchParams(window.location.search).get('article');
    if (slugParam) {
      const matched = articles.find((a) => a.slug === slugParam || a.id === slugParam);
      if (matched) setActiveArticle(matched);
    }
  }, [articles]);

  const loginUnified = useCallback(
    async (identifier: string, secret: string) => {
      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'iconpostbd-cms' },
          body: JSON.stringify({ identifier, secret }),
        });
        const parsed = await safeReadJsonResponse<{
          code?: string;
          error?: string;
          mode?: string;
          token?: string;
          username?: string;
          account?: StaffAccount;
        }>(resp);
        if (!parsed.isJson) {
          setAdminAuthStatus((prev) => ({ ...prev, checked: true, apiAvailable: false }));
          return {
            ok: false,
            error: `CMS backend endpoint (/api/auth/login) did not return JSON on this domain (HTTP ${parsed.status}). Make sure the full-stack Node server (npm start) is running on this host.`,
          };
        }
        setAdminAuthStatus((prev) => ({ ...prev, checked: true, apiAvailable: true }));
        const data = parsed.data || {};
        if (!parsed.ok || !data.token) {
          return { ok: false, error: data.error || 'Authentication failed.', code: data.code };
        }
        if (data.mode === 'admin') {
          setStaffToken(null);
          setStaffProfile(null);
          setAdminToken(data.token);
          setAdminUsername(data.username || identifier.trim());
          setActualRole('Super Admin');
          pushToast('Super Admin Authenticated', 'Unlocked full iconpostbd Editorial CMS & Newsroom controls.');
        } else {
          setAdminToken(null);
          setAdminUsername(null);
          setStaffToken(data.token);
          setStaffProfile((data.account as StaffAccount) || null);
          setActualRole((data.account?.role as RoleName) || 'Writer');
          pushToast(
            'Staff Session Active',
            `Signed in as ${data.account?.name || identifier} (${data.account?.role || 'Staff'}).`
          );
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [pushToast]
  );

  const loginWithAdminPasscode = useCallback(
    async (passcode: string, username?: string) => {
      try {
        const resp = await fetch('/api/admin/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'iconpostbd-cms' },
          body: JSON.stringify({ passcode, ...(username ? { username } : {}) }),
        });
        const parsed = await safeReadJsonResponse<{
          error?: string;
          token?: string;
          username?: string;
        }>(resp);
        if (!parsed.isJson) {
          return {
            ok: false,
            error: `Admin login endpoint unavailable on this domain (HTTP ${parsed.status}). Ensure the Node server is running.`,
          };
        }
        const data = parsed.data || {};
        if (!parsed.ok || !data.token) {
          return { ok: false, error: data.error || 'Authentication failed.' };
        }
        setStaffToken(null);
        setStaffProfile(null);
        setAdminToken(data.token);
        setAdminUsername(data.username || username || null);
        setActualRole('Super Admin');
        pushToast('Admin Authenticated', 'Unlocked full iconpostbd Editorial CMS & Newsroom controls.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [pushToast]
  );

  const claimAdminPasscode = useCallback(
    async (passcode: string, username?: string) => {
      try {
        const resp = await fetch('/api/admin/claim', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'iconpostbd-cms' },
          body: JSON.stringify({ passcode, ...(username ? { username } : {}) }),
        });
        const parsed = await safeReadJsonResponse<{
          error?: string;
          token?: string;
          username?: string;
        }>(resp);
        if (!parsed.isJson) {
          return {
            ok: false,
            error: `Administrator setup endpoint (/api/admin/claim) is unavailable on this domain (HTTP ${parsed.status}). Make sure the full-stack Node server is running on this host.`,
          };
        }
        const data = parsed.data || {};
        if (!parsed.ok || !data.token) {
          return { ok: false, error: data.error || 'Unable to claim admin passcode.' };
        }
        setStaffToken(null);
        setStaffProfile(null);
        setAdminToken(data.token);
        setAdminUsername(data.username || username || null);
        setAdminAuthStatus({
          checked: true,
          apiAvailable: true,
          envConfigured: false,
          claimed: true,
          usernameRequired: Boolean(username && username.trim()),
        });
        setActualRole('Super Admin');
        pushToast('Admin Credentials Claimed', 'Your private admin credentials are now active.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [pushToast]
  );

  const loginWithStaffCredentials = useCallback(
    async (email: string, password: string) => {
      try {
        const resp = await fetch('/api/staff/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'iconpostbd-cms' },
          body: JSON.stringify({ email, password }),
        });
        const parsed = await safeReadJsonResponse<{
          error?: string;
          token?: string;
          account?: StaffAccount;
        }>(resp);
        if (!parsed.isJson) {
          return {
            ok: false,
            error: `Staff login endpoint unavailable on this domain (HTTP ${parsed.status}).`,
          };
        }
        const data = parsed.data || {};
        if (!parsed.ok || !data.token) {
          return { ok: false, error: data.error || 'Staff sign-in failed.' };
        }
        setAdminToken(null);
        setAdminUsername(null);
        setStaffToken(data.token);
        setStaffProfile((data.account as StaffAccount) || null);
        setActualRole((data.account?.role as RoleName) || 'Writer');
        pushToast(
          'Staff Session Active',
          `Signed in as ${data.account?.name || email} (${data.account?.role || 'Staff'}).`
        );
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [pushToast]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const email = cred.user?.email || '';
      if (email === SUPER_ADMIN_EMAIL && cred.user?.emailVerified) {
        setActualRole('Super Admin');
        pushToast('Super Admin Authenticated', `Signed in as ${email}.`);
      } else {
        pushToast('Signed In', `Authenticated as ${email || 'Google user'}.`);
      }
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      const rawMsg = err instanceof Error ? err.message : '';
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        return {
          ok: false,
          error: `Domain "${host}" is not allowlisted for Google Sign-In yet. Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains (or sign in via the Development App URL with your username & passcode).`,
        };
      }
      return { ok: false, error: rawMsg || 'Google sign-in was cancelled or blocked.' };
    }
  }, [pushToast]);

  const changeStaffPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!staffToken) {
        return { ok: false, error: 'Active staff credential session required.' };
      }
      try {
        const resp = await fetch('/api/staff/change-password', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staffToken}`,
            'X-Requested-With': 'iconpostbd-cms',
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const parsed = await safeReadJsonResponse<{ error?: string; token?: string }>(resp);
        if (!parsed.isJson || !parsed.ok) {
          return { ok: false, error: parsed.data?.error || 'Could not update password.' };
        }
        if (parsed.data?.token) {
          setStaffToken(parsed.data.token);
        }
        void fetchMyProfile();
        pushToast('Password Updated', 'Your staff credential password has been rotated.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [staffToken, fetchMyProfile, pushToast]
  );

  const updateMyProfile = useCallback(
    async (payload: Partial<AdminProfileData>) => {
      let headers = await getAuthHeader();
      if (!headers.Authorization) {
        return { ok: false, error: 'Sign in required to update profile.' };
      }
      try {
        const sendReq = (hdrs: Record<string, string>) =>
          fetch('/api/profile/me', {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...hdrs },
            body: JSON.stringify(payload),
          });
        let resp = await sendReq(headers);
        if (resp.status === 401) {
          const cookieTok = await restoreSessionFromCookie();
          if (cookieTok) {
            resp = await sendReq({ Authorization: `Bearer ${cookieTok}`, 'X-Requested-With': 'iconpostbd-cms' });
          } else if (auth.currentUser) {
            headers = await getAuthHeader(true);
            if (headers.Authorization) resp = await sendReq(headers);
          }
        }
        const parsed = await safeReadJsonResponse<{
          ok?: boolean;
          error?: string;
          profile?: AdminProfileData;
          session?: AccountSessionInfo;
          securityLogs?: AuditLogItem[];
          account?: StaffAccount;
        }>(resp);
        if (!parsed.isJson || !parsed.ok) {
          return { ok: false, error: parsed.data?.error || 'Could not save profile updates.' };
        }
        if (parsed.data?.profile) setAccountProfile(parsed.data.profile);
        if (parsed.data?.session) setAccountSession(parsed.data.session);
        if (Array.isArray(parsed.data?.securityLogs)) setProfileSecurityLogs(parsed.data.securityLogs);
        if (parsed.data?.account) setStaffProfile(parsed.data.account);
        void refreshAdminState();
        pushToast('Profile Updated', 'Your profile details and preferences have been saved.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [getAuthHeader, restoreSessionFromCookie, refreshAdminState, pushToast]
  );

  const updateAdminCredentials = useCallback(
    async (payload: {
      currentPasscode?: string;
      newUsername?: string;
      newPasscode?: string;
      confirmPasscode?: string;
      revokeOtherSessions?: boolean;
    }) => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) {
        return { ok: false, error: 'Administrator session required.' };
      }
      try {
        const resp = await fetch('/api/admin/profile/credentials', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(payload),
        });
        const parsed = await safeReadJsonResponse<{
          ok?: boolean;
          error?: string;
          token?: string;
          username?: string;
          profile?: AdminProfileData;
          session?: AccountSessionInfo;
          securityLogs?: AuditLogItem[];
        }>(resp);
        if (!parsed.isJson || !parsed.ok) {
          return { ok: false, error: parsed.data?.error || 'Could not update administrator credentials.' };
        }
        if (parsed.data?.token) setAdminToken(parsed.data.token);
        if (parsed.data?.username) setAdminUsername(parsed.data.username);
        if (parsed.data?.profile) setAccountProfile(parsed.data.profile);
        if (parsed.data?.session) setAccountSession(parsed.data.session);
        if (Array.isArray(parsed.data?.securityLogs)) setProfileSecurityLogs(parsed.data.securityLogs);
        void refreshAdminAuthStatus();
        void refreshAdminState();
        pushToast(
          'Credentials Updated',
          `Active administrator username is now "${parsed.data?.username || payload.newUsername || adminUsername || 'admin'}".`
        );
        return { ok: true, username: parsed.data?.username };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
      }
    },
    [getAuthHeader, adminUsername, refreshAdminAuthStatus, refreshAdminState, pushToast]
  );

  const resetAdminCredentialsToEnv = useCallback(async () => {
    const headers = await getAuthHeader();
    if (!headers.Authorization) {
      return { ok: false, error: 'Administrator session required.' };
    }
    try {
      const resp = await fetch('/api/admin/profile/reset-credentials', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
      });
      const parsed = await safeReadJsonResponse<{
        ok?: boolean;
        error?: string;
        token?: string;
        username?: string;
        profile?: AdminProfileData;
        session?: AccountSessionInfo;
        securityLogs?: AuditLogItem[];
      }>(resp);
      if (!parsed.isJson || !parsed.ok) {
        return { ok: false, error: parsed.data?.error || 'Could not revert administrator credentials.' };
      }
      if (parsed.data?.token) setAdminToken(parsed.data.token);
      if (parsed.data?.username) setAdminUsername(parsed.data.username);
      if (parsed.data?.profile) setAccountProfile(parsed.data.profile);
      if (parsed.data?.session) setAccountSession(parsed.data.session);
      if (Array.isArray(parsed.data?.securityLogs)) setProfileSecurityLogs(parsed.data.securityLogs);
      void refreshAdminAuthStatus();
      void refreshAdminState();
      pushToast('Credentials Reverted', 'Sign-in now uses your host environment Secrets again.');
      return { ok: true, username: parsed.data?.username };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
    }
  }, [getAuthHeader, refreshAdminAuthStatus, refreshAdminState, pushToast]);

  const revokeOtherSessions = useCallback(async () => {
    const headers = await getAuthHeader();
    if (!headers.Authorization) {
      return { ok: false, error: 'Active session required.' };
    }
    try {
      const resp = await fetch('/api/profile/sessions/revoke', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
      });
      const parsed = await safeReadJsonResponse<{
        ok?: boolean;
        error?: string;
        mode?: string;
        token?: string;
        username?: string;
        profile?: AdminProfileData;
        session?: AccountSessionInfo;
        securityLogs?: AuditLogItem[];
      }>(resp);
      if (!parsed.isJson || !parsed.ok) {
        return { ok: false, error: parsed.data?.error || 'Could not revoke other active sessions.' };
      }
      if (parsed.data?.token) {
        if (parsed.data.mode === 'staff') setStaffToken(parsed.data.token);
        else setAdminToken(parsed.data.token);
      }
      if (parsed.data?.username) setAdminUsername(parsed.data.username);
      if (parsed.data?.profile) setAccountProfile(parsed.data.profile);
      if (parsed.data?.session) setAccountSession(parsed.data.session);
      if (Array.isArray(parsed.data?.securityLogs)) setProfileSecurityLogs(parsed.data.securityLogs);
      void refreshAdminState();
      pushToast('Other Sessions Revoked', 'Only this active session remains signed in.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
    }
  }, [getAuthHeader, refreshAdminState, pushToast]);

  const signOut = useCallback(async () => {
    setAdminToken(null);
    setAdminUsername(null);
    setStaffToken(null);
    setStaffProfile(null);
    setAccountProfile(null);
    setAccountSession(null);
    setProfileSecurityLogs([]);
    setStaffAccounts([]);
    setServerComments([]);
    setSubscribers([]);
    setSubscriberDispatches([]);
    setAutomationRules([]);
    setAutomationLogs([]);
    setSocialAccounts([]);
    setSocialPosts([]);
    setServerAuditLogs([]);
    setApiConfigSummary(null);
    setSystemDiagnostics(null);
    setVisualEditMode(false);
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'iconpostbd-cms' },
    }).catch(() => {});
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setActualRole('Guest');
    pushToast('Signed Out', 'Private session ended cleanly.');
  }, [pushToast]);

  const openCustomPage = useCallback((slug: string) => {
    setActivePageSlug(slug);
    setActiveView('page');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('page', slug);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  }, [setActiveView]);

  const goHome = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedTopic('All');
    setSelectedTag('All');
    setActiveBureauFilterId(null);
    setActivePageSlug(null);
    setActiveArticle(null);
    setBookmarksDrawerOpen(false);
    setActiveView('frontpage');
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState({}, '', '/');
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [setActiveView]);

  const logAudit = useCallback(
    async (action: string, targetType: string, targetId: string, details?: string) => {
      if (!user) return;
      const logId = sanitizeId(`log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      try {
        await setDoc(doc(db, 'audit_logs', logId), {
          id: logId,
          actorId: user.uid,
          actorRole: actualRole,
          action: clampString(action, 80),
          targetType: clampString(targetType, 40),
          targetId: clampString(targetId, 128),
          ...(details ? { details: clampString(details, 400) } : {}),
          createdAt: serverTimestamp(),
        });
      } catch {
        // ignore if caller is passcode-only
      }
    },
    [user, actualRole]
  );

  const openArticle = useCallback((article: Article) => {
    setActiveArticle(article);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('article', article.slug);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
    const device = detectClientDevice();
    const channel = detectClientChannel();
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'article_view',
        articleId: article.id,
        category: article.category,
        device,
        channel,
        ...detectClientLocale(),
        label: article.title.slice(0, 90),
      }),
    }).catch(() => {});

    setAnalytics((prev) => ({
      ...prev,
      totalViews: prev.totalViews + 1,
      articleViews: {
        ...prev.articleViews,
        [article.id]: (prev.articleViews[article.id] || 0) + 1,
      },
      categoryViews: {
        ...prev.categoryViews,
        [article.category]: (prev.categoryViews[article.category] || 0) + 1,
      },
      devices: {
        desktop: (prev.devices?.desktop || 0) + (device === 'desktop' ? 1 : 0),
        mobile: (prev.devices?.mobile || 0) + (device === 'mobile' ? 1 : 0),
        tablet: (prev.devices?.tablet || 0) + (device === 'tablet' ? 1 : 0),
      },
      channels: {
        ...(prev.channels || {}),
        [channel]: ((prev.channels || {})[channel] || 0) + 1,
      },
      recentEvents: [
        {
          id: `evt-local-${Date.now()}`,
          type: 'article_view',
          label: article.title.slice(0, 90),
          category: article.category,
          channel,
          device,
          createdAt: new Date().toISOString(),
        },
        ...(prev.recentEvents || []),
      ].slice(0, 40),
    }));

    if (article.status === 'published' && !article.id.startsWith('live-')) {
      updateDoc(doc(db, 'articles', article.id), {
        views: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, []);

  const closeArticle = useCallback(() => {
    setActiveArticle(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('article');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  }, []);

  const isBookmarked = useCallback(
    (articleId: string) => bookmarks.some((b) => b.articleId === articleId),
    [bookmarks]
  );

  const toggleBookmark = useCallback(
    async (article: Article) => {
      const exists = bookmarks.some((b) => b.articleId === article.id);
      const nextLocal = exists
        ? bookmarks.filter((b) => b.articleId !== article.id)
        : [
            {
              articleId: article.id,
              title: article.title,
              category: article.category,
              imageUrl: article.imageUrl,
              sourceUrl: article.sourceUrl,
              sourceName: article.sourceName || article.authorName,
              excerpt: article.excerpt,
              displayDate: article.displayDate,
            },
            ...bookmarks,
          ];
      setBookmarks(nextLocal);
      try {
        localStorage.setItem('iconpostbd_bookmarks', JSON.stringify(nextLocal));
      } catch {
        // ignore
      }
      if (user) {
        const bmRef = doc(db, 'users_private', user.uid, 'bookmarks', article.id);
        try {
          if (exists) await deleteDoc(bmRef);
          else {
            const artSnap = await getDoc(doc(db, 'articles', article.id));
            if (artSnap.exists()) {
              await setDoc(bmRef, {
                articleId: article.id,
                title: clampString(article.title, 220),
                category: clampString(article.category, 60),
                imageUrl: clampString(article.imageUrl, 600),
                savedAt: serverTimestamp(),
              });
            }
          }
        } catch {
          // local fallback retained for live wire dispatches
        }
      }
      if (!exists) {
        fetch('/api/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'article_bookmark',
            articleId: article.id,
            category: article.category,
            device: detectClientDevice(),
            channel: detectClientChannel(),
            label: article.title.slice(0, 90),
          }),
        }).catch(() => {});
        setAnalytics((prev) => ({
          ...prev,
          conversions: {
            bookmarks: (prev.conversions?.bookmarks || 0) + 1,
            subscribers: prev.conversions?.subscribers || 0,
            adClicks: prev.conversions?.adClicks || 0,
            shares: prev.conversions?.shares || 0,
            comments: prev.conversions?.comments || 0,
          },
        }));
      }
      pushToast(exists ? 'Bookmark Removed' : 'Story Saved', article.title.slice(0, 72));
    },
    [bookmarks, user, pushToast]
  );

  const removeBookmarkById = useCallback(
    async (articleId: string) => {
      const target = bookmarks.find((b) => b.articleId === articleId);
      const nextLocal = bookmarks.filter((b) => b.articleId !== articleId);
      setBookmarks(nextLocal);
      try {
        localStorage.setItem('iconpostbd_bookmarks', JSON.stringify(nextLocal));
      } catch {
        // ignore
      }
      if (user) {
        try {
          await deleteDoc(doc(db, 'users_private', user.uid, 'bookmarks', articleId));
        } catch {
          // ignore
        }
      }
      if (target) {
        pushToast('Bookmark Removed', target.title.slice(0, 72));
      }
    },
    [bookmarks, user, pushToast]
  );

  const toggleLikeArticle = useCallback(
    async (article: Article) => {
      const liked = likedArticleIds.includes(article.id);
      const next = liked ? likedArticleIds.filter((id) => id !== article.id) : [...likedArticleIds, article.id];
      setLikedArticleIds(next);
      try {
        localStorage.setItem('iconpostbd_likes', JSON.stringify(next));
      } catch {
        // ignore
      }
      fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'article_like',
          articleId: article.id,
          category: article.category,
          delta: liked ? -1 : 1,
          device: detectClientDevice(),
          channel: detectClientChannel(),
          label: article.title.slice(0, 90),
        }),
      }).catch(() => {});
      if (article.status === 'published') {
        updateDoc(doc(db, 'articles', article.id), {
          likesCount: increment(liked ? -1 : 1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [likedArticleIds]
  );

  // --- Full WordPress CMS Mutations (Dual Server + Firestore Persistence) ---
  const saveArticle = useCallback(
    async (draft: Partial<Article>, isNew = false, changeSummary = 'Editorial save'): Promise<Article | null> => {
      if (!isStaffAuthenticated) {
        pushToast('Staff Login Required', 'Sign in via the Staff & Admin Login Portal to save stories.');
        return null;
      }
      const id = sanitizeId(draft.id || `story-${Date.now()}`);
      const authorId = user?.uid || staffProfile?.id || 'admin-desk';
      const authorName = clampString(
        draft.authorName || staffProfile?.name || user?.displayName || 'Editorial Desk',
        80
      );

      const normalized: Article = {
        id,
        slug: sanitizeSlug(draft.slug || draft.title || id),
        title: clampString(draft.title || 'Untitled Dispatch', 220),
        subtitle: draft.subtitle ? clampString(draft.subtitle, 320) : undefined,
        excerpt: clampString(draft.excerpt || draft.title || 'Editorial summary pending.', 600),
        content: clampString(draft.content || draft.excerpt || 'Full editorial dispatch.', 30000),
        category: (draft.category || 'Bangladesh National') as CategoryName,
        topic: draft.topic ? clampString(draft.topic, 80) : undefined,
        status: (draft.status || 'draft') as ArticleStatus,
        postFormat: draft.postFormat || 'standard',
        visibility: draft.visibility || 'public',
        isSticky: Boolean(draft.isSticky),
        priorityRank:
          typeof draft.priorityRank === 'number'
            ? Math.min(100, Math.max(1, Math.round(draft.priorityRank)))
            : 50,
        allowComments: draft.allowComments ?? true,
        authorId,
        authorName,
        imageUrl: clampString(draft.imageUrl || '/src/assets/images/hero_climate_desk_1795430987467.jpg', 600),
        ogImageUrl: draft.ogImageUrl ? clampString(draft.ogImageUrl, 600) : undefined,
        videoUrl: draft.videoUrl ? clampString(draft.videoUrl, 600) : undefined,
        audioUrl: draft.audioUrl ? clampString(draft.audioUrl, 600) : undefined,
        pdfUrl: draft.pdfUrl ? clampString(draft.pdfUrl, 600) : undefined,
        pdfTitle: draft.pdfTitle ? clampString(draft.pdfTitle, 140) : undefined,
        locationName: draft.locationName ? clampString(draft.locationName, 120) : 'Dhaka, Bangladesh',
        lat: typeof draft.lat === 'number' ? draft.lat : 23.8103,
        lng: typeof draft.lng === 'number' ? draft.lng : 90.4125,
        isBreaking: Boolean(draft.isBreaking),
        isTrending: Boolean(draft.isTrending),
        isFeatured: Boolean(draft.isFeatured),
        isEditorsPick: Boolean(draft.isEditorsPick),
        isSpecialReport: Boolean(draft.isSpecialReport),
        sourceName: draft.sourceName,
        sourceUrl: draft.sourceUrl,
        views: Math.max(0, Math.floor(Number(draft.views ?? 0))),
        likesCount: Math.max(0, Math.floor(Number(draft.likesCount ?? 0))),
        commentsCount: Math.max(0, Math.floor(Number(draft.commentsCount ?? 0))),
        seoTitle: draft.seoTitle,
        seoDescription: draft.seoDescription,
        focusKeywords: draft.focusKeywords,
        tags: Array.isArray(draft.tags) ? draft.tags.slice(0, 12) : undefined,
        aiSummary: draft.aiSummary,
        canonicalUrl: draft.canonicalUrl,
        schemaType: draft.schemaType || 'NewsArticle',
        noIndex: Boolean(draft.noIndex),
        language: draft.language || 'en',
        scheduledAt: draft.scheduledAt,
        publishedAt:
          draft.status === 'published' && !draft.publishedAt
            ? new Date().toISOString()
            : draft.publishedAt,
      };

      try {
        await mutateServerCms('save_article', normalized);
      } catch (err) {
        pushToast('Save Article Failed', err instanceof Error ? err.message : 'Unable to save post.');
        return null;
      }

      if (user) {
        try {
          const ref = doc(db, 'articles', id);
          const snap = await getDoc(ref);
          const payload = sanitizeArticleForFirestore(
            {
              ...normalized,
              authorId: snap.exists() ? String(snap.data().authorId) : user.uid,
            },
            snap.exists() ? snap.data().createdAt : undefined
          );
          await setDoc(ref, payload);
          const revId = sanitizeId(`rev-${Date.now()}`);
          await setDoc(doc(db, 'articles', id, 'revisions', revId), {
            id: revId,
            articleId: id,
            title: normalized.title,
            excerpt: normalized.excerpt,
            content: normalized.content,
            status: normalized.status,
            editorId: user.uid,
            editorName: clampString(user.displayName || 'Editor', 80),
            changeSummary: clampString(changeSummary, 160),
            createdAt: serverTimestamp(),
          });
          await logAudit(isNew ? 'CREATE_ARTICLE' : 'UPDATE_ARTICLE', 'article', id, normalized.title);
        } catch (err) {
          if (!adminToken) {
            handleFirestoreError(err, OperationType.WRITE, `articles/${id}`);
          }
        }
      }

      pushToast('Saved', `${normalized.title.slice(0, 48)} (${normalized.status})`);
      return normalized;
    },
    [isStaffAuthenticated, user, adminToken, mutateServerCms, logAudit, pushToast]
  );

  const transitionArticleStatus = useCallback(
    async (article: Article, nextStatus: ArticleStatus) => {
      await saveArticle(
        {
          ...article,
          status: nextStatus,
          publishedAt: nextStatus === 'published' ? article.publishedAt || new Date().toISOString() : article.publishedAt,
        },
        false,
        `Status changed to ${nextStatus}`
      );
    },
    [saveArticle]
  );

  const toggleHideArticle = useCallback(
    async (article: Article) => {
      if (!isStaffAuthenticated) return;
      const nextHidden = !Boolean(article.isHidden);
      try {
        await mutateServerCms('toggle_hide_article', { id: article.id, isHidden: nextHidden });
      } catch (err) {
        pushToast('Action Denied', err instanceof Error ? err.message : 'Unable to update visibility.');
        return;
      }
      if (user) {
        updateDoc(doc(db, 'articles', article.id), {
          isHidden: nextHidden,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      pushToast(
        nextHidden ? 'Post Hidden' : 'Post Unhidden',
        `${article.title.slice(0, 48)} ${nextHidden ? 'hidden from public site' : 'restored to public feeds'}.`
      );
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const softDeleteArticle = useCallback(
    async (article: Article) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('soft_delete_article', { id: article.id });
      } catch (err) {
        pushToast('Trash Failed', err instanceof Error ? err.message : 'Unable to move post to trash.');
        return;
      }
      if (user) {
        updateDoc(doc(db, 'articles', article.id), {
          status: 'trashed',
          deletedAt: new Date().toISOString(),
          previousStatus: article.status === 'trashed' ? 'draft' : article.status,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      pushToast('Moved to Trash', `${article.title.slice(0, 48)} moved to Trash.`);
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const restoreArticle = useCallback(
    async (article: Article) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('restore_article', { id: article.id });
      } catch (err) {
        pushToast('Restore Failed', err instanceof Error ? err.message : 'Unable to restore post.');
        return;
      }
      const restoredStatus =
        article.previousStatus && article.previousStatus !== 'trashed' ? article.previousStatus : 'draft';
      if (user) {
        updateDoc(doc(db, 'articles', article.id), {
          status: restoredStatus,
          isHidden: false,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      pushToast('Post Restored', `${article.title.slice(0, 48)} restored (${restoredStatus}).`);
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const bulkUpdateArticles = useCallback(
    async (
      ids: string[],
      operation: 'publish' | 'draft' | 'archive' | 'hide' | 'unhide' | 'trash' | 'restore' | 'delete'
    ) => {
      if (!isStaffAuthenticated || ids.length === 0) return;
      try {
        await mutateServerCms('bulk_articles', { ids, operation });
        pushToast(
          'Bulk Action Applied',
          `Updated ${ids.length} dispatch${ids.length === 1 ? '' : 'es'} (${operation}).`
        );
      } catch (err) {
        pushToast('Bulk Action Error', err instanceof Error ? err.message : 'Operation denied.');
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const deleteArticle = useCallback(
    async (articleId: string) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('delete_article', { id: articleId });
      } catch (err) {
        pushToast('Delete Failed', err instanceof Error ? err.message : 'Unable to delete article.');
        return;
      }
      if (user) {
        try {
          await deleteDoc(doc(db, 'articles', articleId));
          await logAudit('DELETE_ARTICLE', 'article', articleId);
        } catch {
          // ignore if article was only in server CMS store
        }
      }
      pushToast('Article Deleted', articleId);
    },
    [isStaffAuthenticated, user, mutateServerCms, logAudit, pushToast]
  );

  const fetchArticleRevisions = useCallback(
    async (articleId: string): Promise<ArticleRevision[]> => {
      const merged: ArticleRevision[] = [];
      if (user) {
        try {
          const snap = await getDocs(collection(db, 'articles', articleId, 'revisions'));
          snap.docs.forEach((d) => merged.push(d.data() as ArticleRevision));
        } catch {
          // fallback to server revisions
        }
      }
      try {
        const headers = await getAuthHeader();
        if (headers.Authorization) {
          const resp = await fetch('/api/cms/admin-state', { credentials: 'include', headers });
          if (resp.ok) {
            const store = await resp.json();
            const list = (store.revisions?.[articleId] || []) as ArticleRevision[];
            list.forEach((rev) => {
              if (!merged.some((m) => m.id === rev.id)) merged.push(rev);
            });
          }
        }
      } catch {
        // ignore
      }
      return merged.sort((a, b) => String(b.id).localeCompare(String(a.id)));
    },
    [user, getAuthHeader]
  );

  const savePage = useCallback(
    async (pageDraft: Partial<CmsPage>, isNew = false): Promise<CmsPage | null> => {
      if (!isStaffAuthenticated) {
        pushToast('Staff Login Required', 'Authenticate as Admin/Editor to manage CMS pages.');
        return null;
      }
      const id = sanitizeId(pageDraft.id || `page-${Date.now()}`);
      const authorId = user?.uid || 'admin-desk';
      const authorName = clampString(pageDraft.authorName || user?.displayName || 'Editorial Desk', 80);

      const page: CmsPage = {
        id,
        slug: sanitizeSlug(pageDraft.slug || pageDraft.title || id),
        title: clampString(pageDraft.title || 'Untitled Page', 160),
        description: pageDraft.description ? clampString(pageDraft.description, 400) : '',
        status: pageDraft.status || 'draft',
        showInHeader: Boolean(pageDraft.showInHeader),
        showInFooter: Boolean(pageDraft.showInFooter),
        blocks: Array.isArray(pageDraft.blocks) ? pageDraft.blocks.slice(0, 35) : [],
        seoTitle: pageDraft.seoTitle ? clampString(pageDraft.seoTitle, 120) : undefined,
        seoDescription: pageDraft.seoDescription ? clampString(pageDraft.seoDescription, 240) : undefined,
        ogImageUrl: pageDraft.ogImageUrl ? clampString(pageDraft.ogImageUrl, 600) : undefined,
        canonicalUrl: pageDraft.canonicalUrl ? clampString(pageDraft.canonicalUrl, 400) : undefined,
        focusKeywords: Array.isArray(pageDraft.focusKeywords)
          ? pageDraft.focusKeywords.slice(0, 12)
          : undefined,
        noIndex: Boolean(pageDraft.noIndex),
        rankingPriority:
          typeof pageDraft.rankingPriority === 'number'
            ? Math.min(100, Math.max(1, Math.round(pageDraft.rankingPriority)))
            : 50,
        authorId,
        authorName,
        scheduledAt: pageDraft.scheduledAt,
        publishedAt:
          pageDraft.status === 'published' && !pageDraft.publishedAt
            ? new Date().toISOString()
            : pageDraft.publishedAt,
      };

      try {
        await mutateServerCms('save_page', page);
      } catch (err) {
        pushToast('Save Page Failed', err instanceof Error ? err.message : 'Unable to save page.');
        return null;
      }

      if (user) {
        try {
          const ref = doc(db, 'pages', id);
          const snap = await getDoc(ref);
          await setDoc(ref, {
            ...page,
            authorId: snap.exists() ? snap.data().authorId : user.uid,
            createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          const revId = sanitizeId(`rev-${Date.now()}`);
          await setDoc(doc(db, 'pages', id, 'revisions', revId), {
            id: revId,
            pageId: id,
            title: page.title,
            status: page.status,
            blocks: page.blocks,
            editorId: user.uid,
            editorName: authorName,
            createdAt: serverTimestamp(),
          });
          await logAudit(isNew ? 'CREATE_PAGE' : 'UPDATE_PAGE', 'page', id, page.title);
        } catch {
          // persisted in server CMS store
        }
      }

      pushToast('Page Saved', `${page.title} (${page.status})`);
      return page;
    },
    [isStaffAuthenticated, user, mutateServerCms, logAudit, pushToast]
  );

  const deletePage = useCallback(
    async (pageId: string) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('delete_page', { id: pageId });
      } catch (err) {
        pushToast('Delete Page Failed', err instanceof Error ? err.message : 'Unable to delete page.');
        return;
      }
      if (user) {
        await deleteDoc(doc(db, 'pages', pageId)).catch(() => {});
        await logAudit('DELETE_PAGE', 'page', pageId);
      }
      pushToast('Page Deleted', pageId);
    },
    [isStaffAuthenticated, user, mutateServerCms, logAudit, pushToast]
  );

  const fetchPageRevisions = useCallback(
    async (pageId: string): Promise<Array<Record<string, unknown>>> => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) return [];
      try {
        const resp = await fetch('/api/cms/admin-state', { credentials: 'include', headers });
        if (!resp.ok) return [];
        const store = await resp.json();
        return store.revisions?.[`page_${pageId}`] || [];
      } catch {
        return [];
      }
    },
    [getAuthHeader]
  );

  const saveHomepageSections = useCallback(
    async (sections: HomepageSection[]): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      const ordered = sections.map((s, idx) => ({ ...s, orderIndex: idx }));
      try {
        await mutateServerCms('save_homepage_sections', { sections: ordered });
        setHomepageSections(ordered);
      } catch (err) {
        pushToast('Save Layout Failed', err instanceof Error ? err.message : 'Unable to save homepage layout.');
        return false;
      }

      if (user) {
        try {
          const batch = writeBatch(db);
          ordered.forEach((sec) => {
            const cleanSec: Record<string, unknown> = {
              id: sanitizeId(sec.id),
              sectionType: sec.sectionType,
              title: clampString(sec.title, 120),
              visible: Boolean(sec.visible),
              orderIndex: sec.orderIndex,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            };
            if (sec.subtitle) cleanSec.subtitle = clampString(sec.subtitle, 240);
            if (sec.itemCount) cleanSec.itemCount = Math.min(30, Math.max(1, Math.floor(sec.itemCount)));
            if (sec.categoryFilter) cleanSec.categoryFilter = clampString(sec.categoryFilter, 40);
            if (sec.layoutVariant) cleanSec.layoutVariant = sec.layoutVariant;
            if (sec.accentColor) cleanSec.accentColor = clampString(sec.accentColor, 32);
            if (sec.promoHeadline) cleanSec.promoHeadline = clampString(sec.promoHeadline, 180);
            if (sec.promoBody) cleanSec.promoBody = clampString(sec.promoBody, 400);
            if (sec.promoImageUrl) cleanSec.promoImageUrl = clampString(sec.promoImageUrl, 600);
            if (sec.promoVideoUrl) cleanSec.promoVideoUrl = clampString(sec.promoVideoUrl, 600);
            if (sec.promoButtonText) cleanSec.promoButtonText = clampString(sec.promoButtonText, 60);
            if (sec.promoButtonUrl) cleanSec.promoButtonUrl = clampString(sec.promoButtonUrl, 300);
            if (sec.autoPlayMs) cleanSec.autoPlayMs = Math.min(30000, Math.max(2000, sec.autoPlayMs));
            batch.set(doc(db, 'homepage_sections', sanitizeId(sec.id)), cleanSec);
          });
          await batch.commit();
        } catch {
          // persisted in server CMS store
        }
      }
      pushToast('Homepage Updated', 'Section order and layout saved live.');
      return true;
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const saveNavigationItems = useCallback(
    async (items: NavigationItem[]): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      const ordered = items.map((item, idx) => ({ ...item, orderIndex: idx }));
      try {
        await mutateServerCms('save_navigation', { items: ordered });
        setNavigationItems(ordered);
      } catch (err) {
        pushToast('Save Menus Failed', err instanceof Error ? err.message : 'Unable to save menus.');
        return false;
      }

      if (user) {
        try {
          const batch = writeBatch(db);
          ordered.forEach((item) => {
            batch.set(doc(db, 'navigation_items', sanitizeId(item.id)), {
              id: sanitizeId(item.id),
              label: clampString(item.label, 60),
              location: item.location,
              targetType: item.targetType,
              targetValue: clampString(item.targetValue, 300),
              orderIndex: item.orderIndex,
              visible: Boolean(item.visible),
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } catch {
          // persisted in server CMS store
        }
      }
      pushToast('Menus Updated', 'Header & footer navigation saved.');
      return true;
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const saveSiteSettings = useCallback(
    async (partial: Partial<SiteSettings>): Promise<{ ok: boolean; error?: string }> => {
      if (!isStaffAuthenticated) {
        const msg = 'Administrator or editor session required to update site settings.';
        pushToast('Sign In Required', msg);
        return { ok: false, error: msg };
      }
      const domainCandidate =
        typeof partial.primaryDomain === 'string'
          ? partial.primaryDomain.trim()
          : typeof partial.seoSettings?.canonicalBaseUrl === 'string'
            ? partial.seoSettings.canonicalBaseUrl.trim()
            : siteSettings.primaryDomain || siteSettings.seoSettings?.canonicalBaseUrl || '';
      const merged: SiteSettings = {
        ...siteSettings,
        ...partial,
        primaryDomain: domainCandidate,
        seoSettings: {
          ...(siteSettings.seoSettings || {}),
          ...(partial.seoSettings || {}),
          canonicalBaseUrl: domainCandidate,
        },
        monetizationSettings: {
          ...(DEFAULT_SITE_SETTINGS.monetizationSettings!),
          ...(siteSettings.monetizationSettings || {}),
          ...(partial.monetizationSettings || {}),
          adsense: {
            ...(DEFAULT_SITE_SETTINGS.monetizationSettings!.adsense),
            ...(siteSettings.monetizationSettings?.adsense || {}),
            ...(partial.monetizationSettings?.adsense || {}),
          },
        },
        updatedBy: user?.uid || 'admin-desk',
      };
      let serverSaved = false;
      let serverErrorMsg = '';
      try {
        serverSaved = await mutateServerCms('save_settings', merged);
        if (serverSaved) {
          hasServerSiteSettingsRef.current = true;
          setSiteSettings(merged);
        }
      } catch (err) {
        serverErrorMsg = err instanceof Error ? err.message : 'Unable to save site settings.';
      }

      let firestoreSaved = false;
      if (user) {
        try {
          await setDoc(doc(db, 'settings', 'global'), {
            siteName: clampString(merged.siteName, 80, 'iconpostbd'),
            tagline: clampString(merged.tagline || '', 180),
            brandMarkText: clampString(merged.brandMarkText || 'i', 4),
            siteIconUrl: clampString(merged.siteIconUrl || '', 600),
            faviconUrl: clampString(merged.faviconUrl || '', 600),
            primaryDomain: clampString(merged.primaryDomain || '', 240),
            headerCtaLabel: clampString(merged.headerCtaLabel || 'Listen Live', 40),
            headerCtaUrl: clampString(merged.headerCtaUrl || 'section:audio_news', 200),
            headerVariant: merged.headerVariant || 'classic',
            footerCopyright: clampString(merged.footerCopyright || '', 160),
            footerBio: clampString(merged.footerBio || '', 400),
            primaryColor: clampString(merged.primaryColor || '#E1262D', 24),
            secondaryColor: clampString(merged.secondaryColor || '#0D47FF', 24),
            headerBgColor: clampString(merged.headerBgColor || '', 24),
            footerBgColor: clampString(merged.footerBgColor || '#0B0F17', 24),
            displayFont: clampString(merged.displayFont || 'Playfair Display', 60),
            bodyFont: clampString(merged.bodyFont || 'Plus Jakarta Sans', 60),
            showBreakingBar: Boolean(merged.showBreakingBar ?? true),
            showHeaderSearch: Boolean(merged.showHeaderSearch ?? true),
            showFooterNewsletter: Boolean(merged.showFooterNewsletter ?? true),
            enableBookmarks: Boolean(merged.enableBookmarks ?? true),
            enableReaderSearch: Boolean(merged.enableReaderSearch ?? true),
            defaultLanguage: merged.defaultLanguage,
            enableComments: Boolean(merged.enableComments),
            enableAiGeo: Boolean(merged.enableAiGeo),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
          firestoreSaved = true;
        } catch {
          // ignored if non-Firebase or non-super-admin
        }
      }

      if (!serverSaved && !firestoreSaved) {
        const msg = serverErrorMsg || 'Unable to save site settings.';
        pushToast('Save Settings Failed', msg);
        return { ok: false, error: msg };
      }

      setSiteSettings(merged);
      pushToast('Appearance & Settings Saved', 'Live site theme and settings updated.');
      return { ok: true };
    },
    [isStaffAuthenticated, siteSettings, user, mutateServerCms, pushToast]
  );

  const saveRolePermissions = useCallback(
    async (matrix: RolePermissionConfig[]): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('save_role_permissions', { roles: matrix });
        setRolePermissionMatrix(matrix);
      } catch (err) {
        pushToast('Save Permissions Failed', err instanceof Error ? err.message : 'Unable to save role permissions.');
        return false;
      }
      if (user) {
        try {
          const batch = writeBatch(db);
          matrix.forEach((r) => {
            batch.set(doc(db, 'role_permissions', sanitizeId(r.id)), {
              id: sanitizeId(r.id),
              roleName: r.roleName,
              canPublish: Boolean(r.canPublish),
              canEditAll: Boolean(r.canEditAll),
              canWriteDraft: Boolean(r.canWriteDraft),
              canProofread: Boolean(r.canProofread),
              canManageSeo: Boolean(r.canManageSeo),
              canManageMedia: Boolean(r.canManageMedia),
              canManageAds: Boolean(r.canManageAds),
              canModerateComments: Boolean(r.canModerateComments),
              canManagePages: Boolean(r.canManagePages),
              canCustomizeSite: Boolean(r.canCustomizeSite),
              canManageRoles: Boolean(r.canManageRoles),
              canViewAuditLogs: Boolean(r.canViewAuditLogs),
              canConfigureSettings: Boolean(r.canConfigureSettings),
              canViewAnalytics: Boolean(r.canViewAnalytics),
              canManageSubscribers: Boolean(r.canManageSubscribers),
              canManageAutomation: Boolean(r.canManageAutomation),
              canManageSocial: Boolean(r.canManageSocial),
              canComment: Boolean(r.canComment),
              canBookmark: Boolean(r.canBookmark),
              canAccessNewsroom: Boolean(r.canAccessNewsroom),
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } catch {
          // persisted in server CMS store
        }
      }
      pushToast('Permissions Updated', 'Granular role capabilities applied across all dashboards.');
      return true;
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const saveRssFeeds = useCallback(
    async (feeds: RssFeedSource[]) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('save_rss_feeds', { feeds });
      } catch (err) {
        pushToast('Feed Save Failed', err instanceof Error ? err.message : 'Unable to update RSS sources.');
        return;
      }
      await refreshLiveNews(true);
      pushToast('Live Feeds Updated', 'Verified journalism feeds refreshed.');
    },
    [isStaffAuthenticated, mutateServerCms, refreshLiveNews, pushToast]
  );

  const saveManagedCategories = useCallback(
    async (cats: ManagedCategory[]) => {
      if (!isStaffAuthenticated) return;
      const ordered = cats.map((c, idx) => ({ ...c, orderIndex: idx }));
      try {
        await mutateServerCms('save_categories', { categories: ordered });
        setManagedCategories(ordered);
        pushToast('Categories Updated', `${ordered.length} editorial desks saved.`);
      } catch (err) {
        pushToast('Save Categories Failed', err instanceof Error ? err.message : 'Unable to save categories.');
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const saveManagedTopics = useCallback(
    async (topics: ManagedTopic[]) => {
      if (!isStaffAuthenticated) return;
      const ordered = topics.map((t, idx) => ({ ...t, orderIndex: idx }));
      try {
        await mutateServerCms('save_topics', { topics: ordered });
        setManagedTopics(ordered);
        pushToast('Topics & Trends Updated', `${ordered.length} editorial topics saved.`);
      } catch (err) {
        pushToast('Save Topics Failed', err instanceof Error ? err.message : 'Unable to save topics.');
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const saveManagedTags = useCallback(
    async (tags: ManagedTag[]) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('save_tags', { tags });
        setManagedTags(tags);
        pushToast('Tags Registry Updated', `${tags.length} taxonomy tags saved.`);
      } catch (err) {
        pushToast('Save Tags Failed', err instanceof Error ? err.message : 'Unable to save tags.');
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const runAiComposeAssist = useCallback(
    async (params: {
      mode: 'headlines' | 'polish' | 'excerpt' | 'tags_seo';
      title?: string;
      excerpt?: string;
      content?: string;
      category?: string;
    }) => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) {
        pushToast('Sign In Required', 'Staff credentials required to run AI assist.');
        return null;
      }
      try {
        const resp = await fetch('/api/ai/compose-assist', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(params),
        });
        const parsed = await safeReadJsonResponse<{
          headlines?: string[];
          polishedContent?: string;
          excerpt?: string;
          suggestedTags?: string[];
          seoTitle?: string;
          seoDescription?: string;
          focusKeywords?: string[];
          error?: string;
        }>(resp);
        if (!parsed.isJson || !parsed.ok) {
          pushToast('AI Editorial Notice', parsed.data?.error || 'Unable to process AI request.');
          return null;
        }
        return parsed.data;
      } catch (err) {
        pushToast('AI Error', err instanceof Error ? err.message : 'Network error.');
        return null;
      }
    },
    [getAuthHeader, pushToast]
  );

  const runAiPageAssist = useCallback(
    async (prompt: string, pageTitle?: string): Promise<PageBlock[] | null> => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) {
        pushToast('Sign In Required', 'Staff credentials required for AI Page Architect.');
        return null;
      }
      try {
        const resp = await fetch('/api/ai/page-assist', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ prompt, pageTitle }),
        });
        const parsed = await safeReadJsonResponse<{ error?: string; blocks?: Partial<PageBlock>[] }>(resp);
        if (!parsed.isJson || !parsed.ok) {
          pushToast('AI Architect Notice', parsed.data?.error || 'Unable to generate blocks.');
          return null;
        }
        const rawBlocks = Array.isArray(parsed.data?.blocks) ? parsed.data.blocks : [];
        return rawBlocks.map((b: Partial<PageBlock>, idx: number) => ({
          id: `blk-ai-${Date.now()}-${idx}`,
          type: (b.type as PageBlock['type']) || 'rich_text',
          heading: b.heading || 'Editorial Section',
          subheading: b.subheading || '',
          secondaryHeading: b.secondaryHeading || '',
          body: b.body || '',
          buttonText: b.buttonText || '',
          align: b.align === 'center' ? 'center' : 'left',
          paddingY: 'normal',
          maxWidth: 'standard',
          borderRadius: 'md',
          borderStyle: 'hairline',
          items: Array.isArray(b.items)
            ? b.items.map((it, iIdx) => ({
                id: `item-ai-${Date.now()}-${idx}-${iIdx}`,
                title: it.title || 'Highlight',
                subtitle: it.subtitle || '',
                value: it.value || '',
                description: it.description || '',
              }))
            : undefined,
        }));
      } catch (err) {
        pushToast('AI Error', err instanceof Error ? err.message : 'Network error.');
        return null;
      }
    },
    [getAuthHeader, pushToast]
  );

  const testEditorialWebhook = useCallback(
    async (webhookUrl: string) => {
      const headers = await getAuthHeader();
      if (!headers.Authorization) return { ok: false, error: 'Authentication required.' };
      try {
        const resp = await fetch('/api/system/test-webhook', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ webhookUrl }),
        });
        const parsed = await safeReadJsonResponse<{ error?: string; status?: number }>(resp);
        const data = parsed.data || {};
        if (!parsed.isJson || !parsed.ok) {
          const msg = data.error || `Webhook endpoint unreachable (HTTP ${parsed.status}).`;
          pushToast('Webhook Check Failed', msg);
          return { ok: false, status: data.status, error: msg };
        }
        pushToast('Webhook Verified', `Delivered test event (HTTP ${data.status || 200}).`);
        return { ok: true, status: data.status };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error.';
        pushToast('Webhook Error', msg);
        return { ok: false, error: msg };
      }
    },
    [getAuthHeader, pushToast]
  );

  const saveStaffAccount = useCallback(
    async (account: Partial<StaffAccount> & { password?: string }) => {
      if (!isStaffAuthenticated) {
        return { ok: false, error: 'Authentication required.' };
      }
      try {
        await mutateServerCms('save_staff_account', account);
        pushToast(
          'Staff Roster Updated',
          `${account.name || account.email} (${account.role || 'Staff'}) saved.`
        );
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to save staff account.';
        pushToast('Staff Error', msg);
        return { ok: false, error: msg };
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const deleteStaffAccount = useCallback(
    async (staffId: string) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('delete_staff_account', { id: staffId });
        pushToast('Staff Account Removed', 'Credential revoked immediately.');
      } catch (err) {
        pushToast('Staff Error', err instanceof Error ? err.message : 'Unable to remove staff account.');
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const restoreCmsBackup = useCallback(
    async (bundle: Record<string, unknown>): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('restore_backup', bundle);
        pushToast('Backup Restored', 'CMS data restored from JSON snapshot.');
        return true;
      } catch (err) {
        pushToast('Restore Failed', err instanceof Error ? err.message : 'Invalid backup file.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const uploadMediaFile = useCallback(
    async (
      file: File,
      meta?: { title?: string; altText?: string; aspectRatio?: MediaAsset['aspectRatio'] }
    ): Promise<MediaAsset | null> => {
      lastUploadErrorRef.current = null;
      let headers = await getAuthHeader();
      if (!headers.Authorization) {
        const cookieToken = await restoreSessionFromCookie();
        if (cookieToken) {
          headers = { Authorization: `Bearer ${cookieToken}`, 'X-Requested-With': 'iconpostbd-cms' };
        } else if (auth.currentUser) {
          headers = await getAuthHeader(true);
        }
      }
      if (!headers.Authorization && !isStaffAuthenticated) {
        const msg = 'Please sign in as an Administrator or authorized Staff member to upload files.';
        lastUploadErrorRef.current = msg;
        pushToast('Staff Login Required', msg);
        return null;
      }

      const preparedFile = await prepareImageFileForUpload(file, meta);
      const safeName = preparedFile.name.replace(/[^\w.\-\s]/g, '').trim() || 'upload.bin';
      const declaredMime = preparedFile.type || file.type || 'application/octet-stream';

      const sendBinaryUpload = async (hdrs: Record<string, string>) =>
        fetch('/api/cms/upload', {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...hdrs,
            'Content-Type': declaredMime,
            'x-upload-mime': declaredMime,
            'x-upload-filename': safeName,
            ...(meta?.title ? { 'x-upload-title': meta.title.slice(0, 140) } : {}),
            ...(meta?.altText ? { 'x-upload-alt': meta.altText.slice(0, 200) } : {}),
            ...(meta?.aspectRatio ? { 'x-upload-ratio': meta.aspectRatio } : {}),
          },
          body: preparedFile,
        });

      const sendJsonBase64Upload = async (hdrs: Record<string, string>) => {
        const fileBase64 = await fileToBase64Payload(preparedFile);
        return fetch('/api/cms/upload', {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...hdrs,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fileBase64,
            fileName: safeName,
            mimeType: declaredMime,
            ...(meta?.title ? { title: meta.title.slice(0, 140) } : {}),
            ...(meta?.altText ? { altText: meta.altText.slice(0, 200) } : {}),
            ...(meta?.aspectRatio ? { aspectRatio: meta.aspectRatio } : {}),
          }),
        });
      };

      const preferJson = preparedFile.size <= 2.5 * 1024 * 1024;
      const sendPreferred = (hdrs: Record<string, string>) =>
        preferJson ? sendJsonBase64Upload(hdrs) : sendBinaryUpload(hdrs);

      try {
        let resp = await sendPreferred(headers);

        if (resp.status === 401) {
          const cookieTok = await restoreSessionFromCookie();
          if (cookieTok) {
            headers = { Authorization: `Bearer ${cookieTok}`, 'X-Requested-With': 'iconpostbd-cms' };
            resp = await sendPreferred(headers);
          } else if (auth.currentUser) {
            headers = await getAuthHeader(true);
            if (headers.Authorization) {
              resp = await sendPreferred(headers);
            }
          }
        }

        if (resp.status === 400 || resp.status === 413 || resp.status === 415 || resp.status >= 500) {
          if (preferJson) {
            const binaryResp = await sendBinaryUpload(headers);
            if (binaryResp.ok || binaryResp.status === 401 || binaryResp.status === 403) {
              resp = binaryResp;
            }
          } else if (preparedFile.size <= 3 * 1024 * 1024) {
            const jsonResp = await sendJsonBase64Upload(headers);
            if (jsonResp.ok || jsonResp.status === 401 || jsonResp.status === 403) {
              resp = jsonResp;
            }
          }
        }

        const parsed = await safeReadJsonResponse<{
          error?: string;
          asset?: MediaAsset;
          store?: Record<string, unknown>;
        }>(resp);

        if (!parsed.ok) {
          if (parsed.status === 401 && !auth.currentUser) {
            setAdminToken(null);
            setStaffToken(null);
          }
          const fallbackMsg =
            parsed.status === 413
              ? 'File exceeds live host upload limit (max ~4 MB on serverless hosting).'
              : parsed.status === 401 || parsed.status === 403
                ? 'Session expired or unauthorized for upload. Please sign in again via /deep/touch/mock.'
                : `Upload failed (HTTP ${parsed.status}).`;
          const finalError = parsed.data?.error || fallbackMsg;
          lastUploadErrorRef.current = finalError;
          pushToast('Upload Rejected', finalError);
          return null;
        }
        const data = parsed.data || {};
        if (data.store) syncServerStoreIntoState(data.store);
        const asset = data.asset;
        if (asset) {
          lastUploadErrorRef.current = null;
          pushToast(
            'File Uploaded',
            `${asset.title} (${(asset.mediaType || 'media').toUpperCase()}) added to library.`
          );
          return asset;
        }
        lastUploadErrorRef.current = 'Server accepted upload but did not return asset metadata.';
        pushToast('Upload Failed', lastUploadErrorRef.current);
        return null;
      } catch (err) {
        lastUploadErrorRef.current = err instanceof Error ? err.message : 'Network error during upload.';
        pushToast('Upload Failed', lastUploadErrorRef.current);
        return null;
      }
    },
    [
      isStaffAuthenticated,
      getAuthHeader,
      restoreSessionFromCookie,
      syncServerStoreIntoState,
      pushToast,
    ]
  );

  const saveMediaAsset = useCallback(
    async (asset: Omit<MediaAsset, 'createdAt' | 'updatedAt'>) => {
      if (!isStaffAuthenticated) return;
      const id = sanitizeId(asset.id || `media-${Date.now()}`);
      try {
        await mutateServerCms('save_media', { ...asset, id });
      } catch (err) {
        pushToast('Save Media Failed', err instanceof Error ? err.message : 'Unable to save media asset.');
        return;
      }
      if (user) {
        try {
          await setDoc(doc(db, 'media_assets', id), {
            id,
            url: clampString(asset.url, 600),
            mediaType: asset.mediaType || 'image',
            title: clampString(asset.title, 160),
            altText: clampString(asset.altText, 260),
            aspectRatio: asset.aspectRatio,
            uploadedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // persisted on server
        }
      }
      pushToast('Media Asset Saved', asset.title);
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const deleteMediaAsset = useCallback(
    async (assetId: string) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('delete_media', { id: assetId });
      } catch (err) {
        pushToast('Delete Media Failed', err instanceof Error ? err.message : 'Unable to delete media asset.');
        return;
      }
      if (user) await deleteDoc(doc(db, 'media_assets', assetId)).catch(() => {});
      pushToast('Media Deleted', assetId);
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const saveCampaign = useCallback(
    async (campaign: Omit<AdCampaign, 'createdAt' | 'updatedAt'>) => {
      if (!isStaffAuthenticated) return;
      const id = sanitizeId(campaign.id || `camp-${Date.now()}`);
      try {
        await mutateServerCms('save_campaign', { ...campaign, id });
      } catch (err) {
        pushToast('Campaign Save Failed', err instanceof Error ? err.message : 'Unable to save campaign.');
        return;
      }
      if (user) {
        try {
          const ref = doc(db, 'campaigns', id);
          const snap = await getDoc(ref);
          await setDoc(ref, {
            ...campaign,
            id,
            ownerId: snap.exists() ? snap.data().ownerId : user.uid,
            createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // persisted on server
        }
      }
      pushToast('Promotion Updated', campaign.title);
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const deleteCampaign = useCallback(
    async (campaignId: string) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('delete_campaign', { id: campaignId });
      } catch (err) {
        pushToast('Campaign Delete Failed', err instanceof Error ? err.message : 'Unable to delete campaign.');
        return;
      }
      if (user) await deleteDoc(doc(db, 'campaigns', campaignId)).catch(() => {});
      pushToast('Promotion Deleted', 'Brand promotion campaign removed.');
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const trackCampaignClick = useCallback(async (campaign: AdCampaign) => {
    const device = detectClientDevice();
    const channel = detectClientChannel();
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'campaign_click',
        campaignId: campaign.id,
        device,
        channel,
        label: campaign.title.slice(0, 90),
      }),
    }).catch(() => {});
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaign.id ? { ...c, clicks: (c.clicks || 0) + 1 } : c))
    );
    setAnalytics((prev) => ({
      ...prev,
      totalAdClicks: prev.totalAdClicks + 1,
      conversions: {
        bookmarks: prev.conversions?.bookmarks || 0,
        subscribers: prev.conversions?.subscribers || 0,
        adClicks: (prev.conversions?.adClicks || prev.totalAdClicks) + 1,
        shares: prev.conversions?.shares || 0,
        comments: prev.conversions?.comments || 0,
      },
    }));
    try {
      const ref = doc(db, 'campaigns', campaign.id);
      const snap = await getDoc(ref);
      if (snap.exists() && snap.data().status === 'active') {
        await updateDoc(ref, { clicks: increment(1), updatedAt: serverTimestamp() });
      }
    } catch {
      // ignore
    }
  }, []);

  const trackCampaignImpression = useCallback((campaign: AdCampaign) => {
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'campaign_impression',
        campaignId: campaign.id,
        device: detectClientDevice(),
        channel: detectClientChannel(),
        label: campaign.title.slice(0, 90),
      }),
    }).catch(() => {});
  }, []);

  const trackShareEvent = useCallback((article: Article, channel: string) => {
    const device = detectClientDevice();
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'article_share',
        articleId: article.id,
        category: article.category,
        channel,
        device,
        label: article.title.slice(0, 90),
      }),
    }).catch(() => {});
    setAnalytics((prev) => ({
      ...prev,
      channels: {
        ...(prev.channels || {}),
        [channel]: ((prev.channels || {})[channel] || 0) + 1,
      },
      conversions: {
        bookmarks: prev.conversions?.bookmarks || 0,
        subscribers: prev.conversions?.subscribers || 0,
        adClicks: prev.conversions?.adClicks || 0,
        shares: (prev.conversions?.shares || 0) + 1,
        comments: prev.conversions?.comments || 0,
      },
      recentEvents: [
        {
          id: `evt-share-${Date.now()}`,
          type: 'article_share',
          label: `${channel}: ${article.title.slice(0, 72)}`,
          category: article.category,
          channel,
          device,
          createdAt: new Date().toISOString(),
        },
        ...(prev.recentEvents || []),
      ].slice(0, 40),
    }));
  }, []);

  const subscribeNewsletter = useCallback(
    async (email: string, frequency: 'daily' | 'weekly' | 'breaking' = 'daily') => {
      const clean = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        pushToast('Invalid Email', 'Please enter a valid email address.');
        return false;
      }
      const id = sanitizeId(`sub-${clean.replace(/[^a-z0-9]/g, '-')}`);
      let serverOk = false;
      try {
        const resp = await fetch('/api/subscribers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: clean, frequency, topics: followedTopics.slice(0, 6) }),
        });
        serverOk = resp.ok;
      } catch {
        serverOk = false;
      }
      try {
        await setDoc(doc(db, 'subscribers', id), {
          id,
          email: clean.slice(0, 180),
          frequency,
          topics: followedTopics.slice(0, 6),
          subscribedAt: serverTimestamp(),
        });
      } catch {
        if (!serverOk) {
          pushToast('Subscription Notice', 'Unable to save subscription right now.');
          return false;
        }
      }
      if (isStaffAuthenticated) {
        void refreshAdminState();
      }
      pushToast('Subscribed', `Confirmed ${frequency} briefing for ${clean}.`);
      return true;
    },
    [followedTopics, isStaffAuthenticated, refreshAdminState, pushToast]
  );

  const deleteSubscriber = useCallback(
    async (subscriberId: string) => {
      if (!isStaffAuthenticated) return;
      try {
        await mutateServerCms('delete_subscriber', { id: subscriberId });
      } catch (err) {
        pushToast('Delete Subscriber Failed', err instanceof Error ? err.message : 'Unable to delete subscriber.');
        return;
      }
      if (user) await deleteDoc(doc(db, 'subscribers', subscriberId)).catch(() => {});
      pushToast('Subscriber Removed', 'Reader email removed from newsletter list.');
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const saveSubscriber = useCallback(
    async (subscriber: Partial<NewsletterSubscriberRecord> & { email: string }): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('save_subscriber', subscriber);
        pushToast('Subscriber Saved', `${subscriber.email} updated in subscriber CRM.`);
        return true;
      } catch (err) {
        pushToast('Subscriber Error', err instanceof Error ? err.message : 'Unable to save subscriber.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const bulkUpdateSubscribers = useCallback(
    async (
      ids: string[],
      operation: 'activate' | 'pause' | 'unsubscribe' | 'grant_vip' | 'revoke_vip' | 'add_segment' | 'delete',
      segment?: string
    ): Promise<boolean> => {
      if (!isStaffAuthenticated || ids.length === 0) return false;
      try {
        await mutateServerCms('bulk_subscribers', { ids, operation, segment });
        pushToast('Subscribers Updated', `Applied ${operation} to ${ids.length} subscriber(s).`);
        return true;
      } catch (err) {
        pushToast('Subscriber Bulk Error', err instanceof Error ? err.message : 'Bulk update failed.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const sendSubscriberBroadcast = useCallback(
    async (payload: {
      subject: string;
      body: string;
      dispatchType: SubscriberDispatchRecord['dispatchType'];
      targetSegment?: string;
      promoCode?: string;
      ctaLabel?: string;
      ctaUrl?: string;
    }): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('send_subscriber_broadcast', payload);
        pushToast('Broadcast Queued', `Dispatched "${payload.subject.slice(0, 48)}" to targeted readers.`);
        return true;
      } catch (err) {
        pushToast('Broadcast Error', err instanceof Error ? err.message : 'Failed to send broadcast.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const saveAutomationRule = useCallback(
    async (rule: Partial<AutomationRule>): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('save_automation_rule', rule);
        pushToast('Automation Saved', `${rule.name || 'Workflow rule'} updated.`);
        return true;
      } catch (err) {
        pushToast('Automation Error', err instanceof Error ? err.message : 'Unable to save rule.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const deleteAutomationRule = useCallback(
    async (ruleId: string): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('delete_automation_rule', { id: ruleId });
        pushToast('Automation Removed', 'Workflow rule deleted.');
        return true;
      } catch (err) {
        pushToast('Automation Error', err instanceof Error ? err.message : 'Unable to delete rule.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const runAutomationRule = useCallback(
    async (ruleId: string): Promise<{ ok: boolean; count?: number; error?: string }> => {
      if (!isStaffAuthenticated) return { ok: false, error: 'Authentication required.' };
      try {
        const headers = await getAuthHeader();
        const resp = await fetch('/api/cms/mutate', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ action: 'run_automation_rule', payload: { id: ruleId } }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          pushToast('Automation Trigger Failed', data.error || 'Could not run rule.');
          return { ok: false, error: data.error || 'Could not run rule.' };
        }
        if (data.store) syncServerStoreIntoState(data.store);
        const count = Number(data.log?.processedCount ?? 0);
        pushToast('Automation Executed', `${data.log?.summary || 'Rule completed.'}`);
        return { ok: true, count };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Execution error.';
        pushToast('Automation Error', msg);
        return { ok: false, error: msg };
      }
    },
    [isStaffAuthenticated, getAuthHeader, syncServerStoreIntoState, pushToast]
  );

  const saveSocialAccount = useCallback(
    async (account: Partial<SocialAccount>): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('save_social_account', account);
        pushToast('Social Channel Saved', `${account.platform || 'Social'}: ${account.handle || ''}`);
        return true;
      } catch (err) {
        pushToast('Social Account Error', err instanceof Error ? err.message : 'Unable to save social channel.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const deleteSocialAccount = useCallback(
    async (accountId: string): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('delete_social_account', { id: accountId });
        pushToast('Social Channel Removed', 'Social account disconnected.');
        return true;
      } catch (err) {
        pushToast('Social Error', err instanceof Error ? err.message : 'Unable to remove account.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const saveSocialPost = useCallback(
    async (post: Partial<SocialScheduledPost>): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('save_social_post', post);
        pushToast('Social Post Saved', `${post.platform || 'Social'} post queued (${post.status || 'scheduled'}).`);
        return true;
      } catch (err) {
        pushToast('Social Queue Error', err instanceof Error ? err.message : 'Unable to save social post.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const deleteSocialPost = useCallback(
    async (postId: string): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('delete_social_post', { id: postId });
        pushToast('Social Post Removed', 'Removed from social queue.');
        return true;
      } catch (err) {
        pushToast('Social Error', err instanceof Error ? err.message : 'Unable to remove post.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const publishSocialPost = useCallback(
    async (postId: string): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('publish_social_post', { id: postId });
        pushToast('Social Post Published', 'Dispatch marked live across connected social channels.');
        return true;
      } catch (err) {
        pushToast('Social Publish Error', err instanceof Error ? err.message : 'Unable to publish social post.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const updateUserRole = useCallback(
    async (uid: string, role: RoleName) => {
      if (!user) {
        pushToast(
          'Staff Directory Active',
          'Assign and update staff roles directly in the Staff Accounts & Role Matrix panel.'
        );
        return;
      }
      try {
        await updateDoc(doc(db, 'users_private', uid), { role, updatedAt: serverTimestamp() });
        await updateDoc(doc(db, 'users_public', uid), { role, updatedAt: serverTimestamp() });
        await logAudit('UPDATE_ROLE', 'user', uid, `Assigned role ${role}`);
        pushToast('Role Updated', `User assigned ${role}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users_private/${uid}`);
      }
    },
    [user, logAudit, pushToast]
  );

  const fetchArticleComments = useCallback(
    async (articleId: string): Promise<CommentItem[]> => {
      const merged = new globalThis.Map<string, CommentItem>();
      try {
        const headers = await getAuthHeader();
        const resp = await fetch(`/api/comments?articleId=${encodeURIComponent(articleId)}`, { headers });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data.comments)) {
            (data.comments as CommentItem[]).forEach((c) => merged.set(c.id, c));
          }
        }
      } catch {
        // continue to Firestore
      }
      try {
        const q =
          isBootstrappedSuperAdmin || permissions.canModerateComments
            ? query(collection(db, 'articles', articleId, 'comments'))
            : query(collection(db, 'articles', articleId, 'comments'), where('status', '==', 'approved'));
        const snap = await getDocs(q);
        snap.docs.forEach((d) => {
          const c = { ...(d.data() as CommentItem), id: d.id };
          if (!merged.has(c.id)) merged.set(c.id, c);
        });
      } catch {
        // ignore if Firestore collection not present
      }
      return Array.from(merged.values());
    },
    [getAuthHeader, isBootstrappedSuperAdmin, permissions.canModerateComments]
  );

  const postComment = useCallback(
    async (articleId: string, content: string, website = ''): Promise<boolean> => {
      if (!user && !isStaffAuthenticated) {
        pushToast('Sign In Required', 'Please sign in to post reader commentary.');
        return false;
      }
      const clean = clampString(content, 1500);
      if (clean.length < 2) return false;
      const headers = await getAuthHeader();
      const targetArt = articles.find((a) => a.id === articleId);
      let serverSaved = false;
      let heldForModeration = false;

      if (headers.Authorization) {
        try {
          const resp = await fetch('/api/comments', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              articleId,
              articleTitle: targetArt?.title || articleId,
              content: clean,
              authorName: staffProfile?.name || user?.displayName || 'Subscriber',
              website,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok) {
            pushToast('Comment Blocked', data.error || 'Comment blocked by anti-spam protection.');
            return false;
          }
          serverSaved = true;
          heldForModeration = Boolean(data.heldForModeration);
        } catch {
          serverSaved = false;
        }
      }

      if (user && !heldForModeration) {
        const commentId = sanitizeId(`cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        try {
          const artSnap = await getDoc(doc(db, 'articles', articleId));
          if (artSnap.exists()) {
            await setDoc(doc(db, 'articles', articleId, 'comments', commentId), {
              id: commentId,
              articleId,
              authorId: user.uid,
              authorName: clampString(user.displayName || 'Subscriber', 80),
              content: clean,
              status: 'approved',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await updateDoc(doc(db, 'articles', articleId), {
              commentsCount: increment(1),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        } catch {
          if (!serverSaved) return false;
        }
      }

      if (!serverSaved && !user) {
        pushToast('Comment Error', 'Unable to submit commentary.');
        return false;
      }
      if (isStaffAuthenticated) {
        void refreshAdminState();
      }
      pushToast(
        heldForModeration ? 'Held for Moderation' : 'Comment Published',
        heldForModeration
          ? 'Your comment was flagged for moderator verification before appearing publicly.'
          : 'Your reader note is now live.'
      );
      return true;
    },
    [user, isStaffAuthenticated, getAuthHeader, articles, staffProfile, refreshAdminState, pushToast]
  );

  const moderateComment = useCallback(
    async (articleId: string, commentId: string, status: CommentItem['status']) => {
      if (!isStaffAuthenticated && !user) return;
      if (isStaffAuthenticated) {
        try {
          await mutateServerCms('moderate_comment', { id: commentId, status });
        } catch {
          // ignore if only in Firestore
        }
      }
      if (user) {
        try {
          await updateDoc(doc(db, 'articles', articleId, 'comments', commentId), {
            status,
            updatedAt: serverTimestamp(),
          });
          await logAudit('MODERATE_COMMENT', 'comment', commentId, `Set status to ${status}`);
        } catch {
          // persisted in server CMS store
        }
      }
      pushToast('Comment Moderated', `Status updated to ${status}.`);
    },
    [isStaffAuthenticated, user, mutateServerCms, logAudit, pushToast]
  );

  const editComment = useCallback(
    async (articleId: string, commentId: string, content: string): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('edit_comment', { id: commentId, content });
        if (user) {
          await updateDoc(doc(db, 'articles', articleId, 'comments', commentId), {
            content: clampString(content, 1500),
            editedBy: clampString(staffProfile?.name || user.displayName || 'Moderator', 80),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        pushToast('Comment Updated', 'Edited reader commentary saved.');
        return true;
      } catch (err) {
        pushToast('Moderation Error', err instanceof Error ? err.message : 'Unable to edit comment.');
        return false;
      }
    },
    [isStaffAuthenticated, user, staffProfile, mutateServerCms, pushToast]
  );

  const deleteComment = useCallback(
    async (articleId: string, commentId: string): Promise<boolean> => {
      if (!isStaffAuthenticated) return false;
      try {
        await mutateServerCms('delete_comment', { id: commentId });
        if (user) {
          await deleteDoc(doc(db, 'articles', articleId, 'comments', commentId)).catch(() => {});
        }
        pushToast('Comment Deleted', 'Comment permanently removed.');
        return true;
      } catch (err) {
        pushToast('Moderation Error', err instanceof Error ? err.message : 'Unable to delete comment.');
        return false;
      }
    },
    [isStaffAuthenticated, user, mutateServerCms, pushToast]
  );

  const bulkModerateComments = useCallback(
    async (
      ids: string[],
      operation: 'approved' | 'pending' | 'flagged' | 'hidden' | 'rejected' | 'removed' | 'delete'
    ): Promise<boolean> => {
      if (!isStaffAuthenticated || ids.length === 0) return false;
      try {
        await mutateServerCms('bulk_moderate_comments', { ids, operation });
        pushToast('Comments Updated', `Applied ${operation} to ${ids.length} comment(s).`);
        return true;
      } catch (err) {
        pushToast('Bulk Moderation Error', err instanceof Error ? err.message : 'Bulk action failed.');
        return false;
      }
    },
    [isStaffAuthenticated, mutateServerCms, pushToast]
  );

  const reportComment = useCallback(
    async (commentId: string, reason = 'Reader report'): Promise<boolean> => {
      try {
        const resp = await fetch('/api/comments/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: commentId, reason }),
        });
        if (!resp.ok) return false;
        pushToast('Comment Reported', 'Sent to newsroom moderators for review.');
        return true;
      } catch {
        return false;
      }
    },
    [pushToast]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const t = I18N_DICT[language] || I18N_DICT.en;

  const value: NewspaperContextValue = {
    user,
    authReady,
    adminToken,
    adminUsername,
    staffToken,
    staffProfile,
    adminAuthStatus,
    actualRole,
    effectiveRole,
    permissions,
    rolePermissionMatrix,
    isStaffAuthenticated,
    loginUnified,
    loginWithAdminPasscode,
    claimAdminPasscode,
    loginWithStaffCredentials,
    signInWithGoogle,
    refreshAdminAuthStatus,
    changeStaffPassword,
    accountProfile,
    accountSession,
    profileSecurityLogs,
    fetchMyProfile,
    updateMyProfile,
    updateAdminCredentials,
    resetAdminCredentialsToEnv,
    revokeOtherSessions,
    signOut,
    activeView,
    setActiveView,
    goHome,
    activePageSlug,
    openCustomPage,
    visualEditMode,
    setVisualEditMode,
    dashboardIntent,
    setDashboardIntent,
    openCmsWorkspace,
    selectedCategory,
    setSelectedCategory,
    selectedTopic,
    setSelectedTopic,
    selectedTag,
    setSelectedTag,
    searchQuery,
    setSearchQuery,
    followedTopics,
    toggleFollowedTopic,
    articles,
    publishedArticles,
    liveNewsLoading,
    lastLiveNewsUpdatedAt,
    refreshLiveNews: (force = true) => refreshLiveNews(force),
    activeArticle,
    openArticle,
    closeArticle,
    pages,
    publishedPages,
    homepageSections,
    navigationItems,
    managedCategories,
    managedTopics,
    managedTags,
    bureaus,
    rssFeeds,
    bookmarks,
    isBookmarked,
    toggleBookmark,
    removeBookmarkById,
    bookmarksDrawerOpen,
    setBookmarksDrawerOpen,
    likedArticleIds,
    toggleLikeArticle,
    mediaAssets,
    campaigns,
    staffProfiles,
    staffAccounts,
    privateUsers,
    serverComments,
    subscribers,
    subscriberDispatches,
    automationRules,
    automationLogs,
    socialAccounts,
    socialPosts,
    auditLogs,
    analytics,
    systemDiagnostics,
    siteSettings,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    isRtl,
    t,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    pushToast,
    toastQueue,
    webVitals,
    selectedBureauId,
    setSelectedBureauId,
    activeBureauFilterId,
    setActiveBureauFilterId,
    saveArticle,
    transitionArticleStatus,
    toggleHideArticle,
    softDeleteArticle,
    restoreArticle,
    bulkUpdateArticles,
    deleteArticle,
    fetchArticleRevisions,
    savePage,
    deletePage,
    fetchPageRevisions,
    saveHomepageSections,
    saveNavigationItems,
    saveManagedCategories,
    saveManagedTopics,
    saveManagedTags,
    saveSiteSettings,
    saveRolePermissions,
    saveRssFeeds,
    runAiComposeAssist,
    runAiPageAssist,
    testEditorialWebhook,
    saveStaffAccount,
    deleteStaffAccount,
    restoreCmsBackup,
    refreshAdminState,
    apiConfigSummary,
    fetchApiConfig,
    saveApiConfig,
    testServerApiKey,
    fetchSystemDiagnostics,
    runSystemAction,
    uploadMediaFile,
    getLastUploadError,
    saveMediaAsset,
    deleteMediaAsset,
    saveCampaign,
    deleteCampaign,
    trackCampaignClick,
    trackCampaignImpression,
    subscribeNewsletter,
    saveSubscriber,
    bulkUpdateSubscribers,
    sendSubscriberBroadcast,
    deleteSubscriber,
    saveAutomationRule,
    deleteAutomationRule,
    runAutomationRule,
    saveSocialAccount,
    deleteSocialAccount,
    saveSocialPost,
    deleteSocialPost,
    publishSocialPost,
    updateUserRole,
    fetchArticleComments,
    postComment,
    moderateComment,
    editComment,
    deleteComment,
    bulkModerateComments,
    reportComment,
    trackShareEvent,
  };

  return <NewspaperContext.Provider value={value}>{children}</NewspaperContext.Provider>;
}

export function useNewspaper() {
  const ctx = useContext(NewspaperContext);
  if (!ctx) throw new Error('useNewspaper must be used within NewspaperProvider');
  return ctx;
}
