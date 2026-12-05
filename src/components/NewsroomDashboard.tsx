import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Flame,
  Globe,
  GripVertical,
  Headphones,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Layout,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Rss,
  Save,
  Search,
  Settings,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Tag,
  Tags,
  Trash2,
  TrendingUp,
  Upload,
  UserCog,
  UserPlus,
  Video,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { CATEGORIES, DEFAULT_HOMEPAGE_SECTIONS, NEWS_BUREAUS } from '../data/seedArticles';
import {
  ALL_ROLES,
  AdCampaign,
  Article,
  ArticleRevision,
  ArticleStatus,
  AutomationRule,
  AutomationRuleType,
  CategoryName,
  CmsPage,
  CommentItem,
  HomepageSection,
  HomepageSectionType,
  LanguageCode,
  ManagedTopic,
  NavigationItem,
  NewsletterSubscriberRecord,
  PostFormat,
  PostVisibility,
  ROLE_PERMISSIONS,
  RoleName,
  RolePermissionConfig,
  RolePermissionSet,
  RssFeedSource,
  SchemaNewsType,
  SiteSettings,
  StaffAccount,
  SubscriberDispatchRecord,
} from '../types/newspaper';
import { AdminLoginView } from './AdminLoginView';
import { AdminProfilePanel } from './AdminProfilePanel';
import { AiSeoGeoStudio } from './AiSeoGeoStudio';
import { AnalyticsChartsDashboard } from './AnalyticsChartsDashboard';
import { DashboardOverview } from './DashboardOverview';
import { MonetizationSettingsPanel } from './MonetizationSettingsPanel';
import { PageBuilderModal } from './PageBuilderModal';
import { SystemControlsPanel } from './SystemControlsPanel';
import { SocialMediaHub, TrackingAudienceHub } from './TrackingAudienceHub';

type CmsTab =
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

type SidebarGroup = 'Dashboard' | 'Editorial' | 'Design & Growth' | 'Community & Admin';

const STAFF_ASSIGNABLE_ROLES: RoleName[] = ALL_ROLES.filter(
  (r) => r !== 'Guest' && r !== 'Registered User'
);

const WORKFLOW_STATUSES: ArticleStatus[] = [
  'draft',
  'in_review',
  'proofread',
  'approved',
  'scheduled',
  'published',
  'archived',
];

const PERMISSION_KEYS: Array<{ key: keyof RolePermissionSet; label: string }> = [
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
  { key: 'canComment', label: 'Comment' },
  { key: 'canBookmark', label: 'Bookmark' },
];

export function NewsroomDashboard() {
  const {
    user,
    adminToken,
    adminUsername,
    staffToken,
    staffProfile,
    accountProfile,
    effectiveRole,
    permissions,
    rolePermissionMatrix,
    saveRolePermissions,
    isStaffAuthenticated,
    signOut,
    darkMode,
    toggleDarkMode,
    setActiveView,
    articles,
    publishedArticles,
    saveArticle,
    transitionArticleStatus,
    toggleHideArticle,
    softDeleteArticle,
    restoreArticle,
    bulkUpdateArticles,
    deleteArticle,
    fetchArticleRevisions,
    openArticle,
    pages,
    savePage,
    deletePage,
    openCustomPage,
    homepageSections,
    saveHomepageSections,
    navigationItems,
    saveNavigationItems,
    managedCategories,
    saveManagedCategories,
    managedTags,
    saveManagedTags,
    managedTopics,
    saveManagedTopics,
    siteSettings,
    saveSiteSettings,
    visualEditMode,
    setVisualEditMode,
    dashboardIntent,
    setDashboardIntent,
    mediaAssets,
    saveMediaAsset,
    uploadMediaFile,
    getLastUploadError,
    deleteMediaAsset,
    campaigns,
    saveCampaign,
    deleteCampaign,
    auditLogs,
    staffAccounts,
    saveStaffAccount,
    deleteStaffAccount,
    serverComments,
    moderateComment,
    editComment,
    deleteComment,
    bulkModerateComments,
    subscribers,
    subscriberDispatches,
    saveSubscriber,
    bulkUpdateSubscribers,
    sendSubscriberBroadcast,
    deleteSubscriber,
    automationRules,
    automationLogs,
    saveAutomationRule,
    deleteAutomationRule,
    runAutomationRule,
    restoreCmsBackup,
    analytics,
    runAiComposeAssist,
    rssFeeds,
    saveRssFeeds,
    refreshLiveNews,
    liveNewsLoading,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    pushToast,
  } = useNewspaper();

  const availableTabs = useMemo(() => {
    const list: Array<{
      id: CmsTab;
      label: string;
      group: SidebarGroup;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      visible: boolean;
    }> = [
      { id: 'overview', label: 'Dashboard', group: 'Dashboard', icon: BarChart3, visible: true },
      {
        id: 'analytics',
        label: 'Analytics & Graphs',
        group: 'Dashboard',
        icon: TrendingUp,
        visible: Boolean(permissions.canViewAnalytics),
      },
      {
        id: 'tracking',
        label: 'Tracking & Audience',
        group: 'Dashboard',
        icon: Activity,
        badge: (analytics.recentEvents || []).length,
        visible: Boolean(permissions.canViewAnalytics),
      },
      {
        id: 'desk',
        label: 'All Posts',
        group: 'Editorial',
        icon: FileText,
        badge: articles.length,
        visible: Boolean(
          permissions.canWriteDraft ||
            permissions.canEditAll ||
            permissions.canProofread ||
            permissions.canManageSeo ||
            permissions.canPublish
        ),
      },
      {
        id: 'wires',
        label: 'Wire Feeds & Topics',
        group: 'Editorial',
        icon: Rss,
        badge: rssFeeds.filter((f) => f.enabled).length,
        visible: Boolean(
          permissions.canConfigureSettings || permissions.canEditAll || permissions.canWriteDraft
        ),
      },
      {
        id: 'pages',
        label: 'Pages Builder',
        group: 'Editorial',
        icon: Layout,
        badge: pages.length,
        visible: Boolean(permissions.canManagePages),
      },
      {
        id: 'media',
        label: 'Media Library',
        group: 'Editorial',
        icon: ImageIcon,
        badge: mediaAssets.length,
        visible: Boolean(permissions.canManageMedia),
      },
      {
        id: 'sections',
        label: 'Homepage Builder',
        group: 'Design & Growth',
        icon: Layers,
        visible: Boolean(permissions.canCustomizeSite),
      },
      {
        id: 'appearance',
        label: 'Appearance & Menus',
        group: 'Design & Growth',
        icon: Palette,
        visible: Boolean(permissions.canCustomizeSite || permissions.canConfigureSettings),
      },
      {
        id: 'ads',
        label: 'Company Ads & Promos',
        group: 'Design & Growth',
        icon: Megaphone,
        badge: campaigns.filter((c) => c.status === 'active').length,
        visible: Boolean(permissions.canManageAds),
      },
      {
        id: 'social',
        label: 'Social Media Hub',
        group: 'Design & Growth',
        icon: Share2,
        visible: Boolean(
          permissions.canManageSocial ||
            permissions.canEditAll ||
            permissions.canManageAds ||
            permissions.canConfigureSettings
        ),
      },
      {
        id: 'seo',
        label: 'SEO & AI GEO',
        group: 'Design & Growth',
        icon: Bot,
        visible: Boolean(permissions.canManageSeo || permissions.canEditAll),
      },
      {
        id: 'moderation',
        label: 'Comments',
        group: 'Community & Admin',
        icon: MessageSquare,
        badge: serverComments.length,
        visible: Boolean(permissions.canModerateComments),
      },
      {
        id: 'subscribers',
        label: 'Subscribers',
        group: 'Community & Admin',
        icon: Mail,
        badge: subscribers.length,
        visible: Boolean(permissions.canManageSubscribers || permissions.canConfigureSettings),
      },
      {
        id: 'automation',
        label: 'Automation Studio',
        group: 'Community & Admin',
        icon: Zap,
        badge: automationRules.filter((r) => r.enabled).length,
        visible: Boolean(permissions.canManageAutomation || permissions.canConfigureSettings),
      },
      {
        id: 'system',
        label: 'System & Controls',
        group: 'Community & Admin',
        icon: Sliders,
        visible: Boolean(permissions.canConfigureSettings),
      },
      {
        id: 'governance',
        label: 'Staff, Roles & Backups',
        group: 'Community & Admin',
        icon: Shield,
        visible: Boolean(
          permissions.canManageRoles ||
            permissions.canViewAuditLogs ||
            permissions.canConfigureSettings
        ),
      },
      {
        id: 'profile',
        label: 'My Profile & Security',
        group: 'Community & Admin',
        icon: UserCog,
        visible: true,
      },
    ];
    return list.filter((t) => t.visible);
  }, [
    permissions,
    articles.length,
    analytics.recentEvents,
    rssFeeds,
    pages.length,
    mediaAssets.length,
    campaigns,
    serverComments.length,
    subscribers.length,
    automationRules,
  ]);

  const [activeTab, setActiveTab] = useState<CmsTab>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const notificationsWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!availableTabs.some((t) => t.id === activeTab) && availableTabs[0]) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  useEffect(() => {
    const handlePointerDown = (ev: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(ev.target as Node)) {
        setSearchFocused(false);
      }
      if (
        notificationsWrapperRef.current &&
        !notificationsWrapperRef.current.contains(ev.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setSearchFocused(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // --- Editorial Desk State ---
  const [editingArticle, setEditingArticle] = useState<Partial<Article> | null>(null);
  const [isNewArticle, setIsNewArticle] = useState(false);
  const [articleAutosavedAt, setArticleAutosavedAt] = useState<string | null>(null);
  const [articleRevisions, setArticleRevisions] = useState<ArticleRevision[]>([]);
  const [showArticleRevisions, setShowArticleRevisions] = useState(false);
  const [aiAssistLoading, setAiAssistLoading] = useState<
    false | 'headlines' | 'polish' | 'excerpt' | 'tags_seo'
  >(false);
  const [aiHeadlineChoices, setAiHeadlineChoices] = useState<string[]>([]);
  const [composerSplitPreview, setComposerSplitPreview] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [deskSearch, setDeskSearch] = useState('');
  const [deskStatusFilter, setDeskStatusFilter] = useState<string>('all');
  const [deskSourceFilter, setDeskSourceFilter] = useState<'all' | 'cms' | 'wire'>('all');
  const [deskFlagFilter, setDeskFlagFilter] = useState<
    'all' | 'isBreaking' | 'isTrending' | 'isFeatured' | 'isEditorsPick' | 'isSpecialReport'
  >('all');
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>([]);
  const [bulkOpLoading, setBulkOpLoading] = useState(false);

  // RSS Feed & Taxonomy form
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [newFeedCat, setNewFeedCat] = useState<CategoryName>('Bangladesh National');
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#0D47FF');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#E1262D');
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [newTopicColor, setNewTopicColor] = useState('#E1262D');
  const [newTopicTrending, setNewTopicTrending] = useState(true);
  const [newTopicRank, setNewTopicRank] = useState(85);
  const [composerUploading, setComposerUploading] = useState<
    'image' | 'video' | 'audio' | 'pdf' | 'ogImage' | null
  >(null);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickTopicName, setQuickTopicName] = useState('');

  // --- Pages & Builder Modal State ---
  const [builderPage, setBuilderPage] = useState<{ page: Partial<CmsPage>; isNew: boolean } | null>(null);

  // --- Homepage Section Customizer State ---
  const [localSections, setLocalSections] = useState<HomepageSection[]>(homepageSections);
  const isSectionsDirtyRef = useRef(false);
  const [dragSecIdx, setDragSecIdx] = useState<number | null>(null);
  const [selectedSecId, setSelectedSecId] = useState<string>(homepageSections[0]?.id || '');

  useEffect(() => {
    if (!isSectionsDirtyRef.current) {
      setLocalSections(homepageSections);
    }
  }, [homepageSections]);

  // --- Site Appearance & Menus State ---
  const [localSettings, setLocalSettings] = useState(siteSettings);
  const isAppearanceDirtyRef = useRef(false);
  const updateLocalSettings = (
    updater: SiteSettings | ((prev: SiteSettings) => SiteSettings)
  ) => {
    isAppearanceDirtyRef.current = true;
    setLocalSettings(updater);
  };
  const [uploadingBrandAsset, setUploadingBrandAsset] = useState<'siteIcon' | 'favicon' | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [appearanceBanner, setAppearanceBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savingArticle, setSavingArticle] = useState(false);
  const [localNav, setLocalNav] = useState<NavigationItem[]>(navigationItems);
  const isNavDirtyRef = useRef(false);

  const handleBrandAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'siteIcon' | 'favicon'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBrandAsset(target);
    setAppearanceBanner(null);
    try {
      const asset = await uploadMediaFile(file, {
        title: target === 'siteIcon' ? 'Site Brand Icon' : 'Site Browser Favicon',
        altText: `${localSettings.siteName || 'Publication'} ${target === 'siteIcon' ? 'Brand Icon' : 'Favicon'}`,
        aspectRatio: '1:1',
      });
      if (!asset) {
        setAppearanceBanner({
          ok: false,
          msg:
            getLastUploadError() ||
            `Could not upload ${target === 'siteIcon' ? 'brand logo' : 'favicon'}. Check file format and try again.`,
        });
        return;
      }
      const patch = target === 'siteIcon' ? { siteIconUrl: asset.url } : { faviconUrl: asset.url };
      const nextSettings = { ...localSettings, ...patch };
      setLocalSettings(nextSettings);
      const res = await saveSiteSettings(nextSettings);
      if (res?.ok === false) {
        isAppearanceDirtyRef.current = true;
        setAppearanceBanner({ ok: false, msg: res.error || 'Failed to save uploaded brand asset.' });
      } else {
        isAppearanceDirtyRef.current = false;
        setAppearanceBanner({
          ok: true,
          msg: `${target === 'siteIcon' ? 'Brand logo' : 'Browser favicon'} uploaded and applied live.`,
        });
      }
    } finally {
      setUploadingBrandAsset(null);
    }
  };
  const [newNavLabel, setNewNavLabel] = useState('');
  const [newNavLocation, setNewNavLocation] = useState<'header' | 'footer'>('header');
  const [newNavType, setNewNavType] = useState<'view' | 'page' | 'category' | 'url'>('page');
  const [newNavTarget, setNewNavTarget] = useState('');

  useEffect(() => {
    if (!isAppearanceDirtyRef.current) {
      setLocalSettings(siteSettings);
    }
  }, [siteSettings]);

  useEffect(() => {
    if (!isNavDirtyRef.current) {
      setLocalNav(navigationItems);
    }
  }, [navigationItems]);

  // --- Media & Brand Promotions State ---
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'pdf' | 'audio'>('image');
  const [mediaUrl, setMediaUrl] = useState('/src/assets/images/tech_science_screen_1795430986363.jpg');
  const [mediaAlt, setMediaAlt] = useState('');
  const [mediaRatio, setMediaRatio] = useState<'16:9' | '4:3' | '1:1' | '3:4'>('4:3');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video' | 'pdf' | 'audio'>('all');
  const [mediaUploading, setMediaUploading] = useState(false);

  const [campEditingId, setCampEditingId] = useState<string | null>(null);
  const [campTitle, setCampTitle] = useState('');
  const [campSponsor, setCampSponsor] = useState('');
  const [campDescription, setCampDescription] = useState('');
  const [campImageUrl, setCampImageUrl] = useState('');
  const [campTargetUrl, setCampTargetUrl] = useState('scroll:newsletter');
  const [campPlacement, setCampPlacement] = useState<
    'sidebar_featured' | 'hero_ribbon' | 'article_inline' | 'newsletter_sponsor'
  >('sidebar_featured');
  const [campOfferCode, setCampOfferCode] = useState('');
  const [campTargetSegment, setCampTargetSegment] = useState('All Readers');
  const [campBudget, setCampBudget] = useState('');
  const [campStatus, setCampStatus] = useState<AdCampaign['status']>('active');
  const [campStartAt, setCampStartAt] = useState('');
  const [campEndAt, setCampEndAt] = useState('');

  // --- Moderation State ---
  const [commentFilter, setCommentFilter] = useState<'all' | CommentItem['status']>('all');
  const [selectedCommentIds, setSelectedCommentIds] = useState<string[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentContent, setEditingCommentContent] = useState('');

  // --- Subscriber CRM & Broadcasts State ---
  const [subFormId, setSubFormId] = useState<string | null>(null);
  const [subName, setSubName] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subFrequency, setSubFrequency] = useState<'daily' | 'weekly' | 'breaking'>('daily');
  const [subStatus, setSubStatus] = useState<'active' | 'paused' | 'unsubscribed' | 'bounced'>('active');
  const [subExclusive, setSubExclusive] = useState(false);
  const [subLang, setSubLang] = useState<LanguageCode>('en');
  const [subSegmentsInput, setSubSegmentsInput] = useState('General');
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'active' | 'paused' | 'unsubscribed' | 'bounced'>('all');
  const [subSegmentFilter, setSubSegmentFilter] = useState('all');
  const [selectedSubscriberIds, setSelectedSubscriberIds] = useState<string[]>([]);
  const [dispatchSubject, setDispatchSubject] = useState('');
  const [dispatchBody, setDispatchBody] = useState('');
  const [dispatchType, setDispatchType] = useState<SubscriberDispatchRecord['dispatchType']>('newsletter');
  const [dispatchSegment, setDispatchSegment] = useState('All Subscribers');
  const [dispatchPromoCode, setDispatchPromoCode] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // --- Automation Studio State ---
  const [autoFormId, setAutoFormId] = useState<string | null>(null);
  const [autoName, setAutoName] = useState('');
  const [autoType, setAutoType] = useState<AutomationRuleType>('newsletter_digest');
  const [autoTargetSegment, setAutoTargetSegment] = useState('All Subscribers');
  const [autoFrequency, setAutoFrequency] = useState<AutomationRule['frequency']>('daily');
  const [autoSubject, setAutoSubject] = useState('');
  const [autoBody, setAutoBody] = useState('');
  const [autoOfferCode, setAutoOfferCode] = useState('');
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [autoWebhookEnabled, setAutoWebhookEnabled] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [runningRuleId, setRunningRuleId] = useState<string | null>(null);

  // --- Governance: Staff Accounts, Role Matrix & Audit Filter State ---
  const [localMatrix, setLocalMatrix] = useState<RolePermissionConfig[]>(rolePermissionMatrix);
  const isMatrixDirtyRef = useRef(false);
  useEffect(() => {
    if (!isMatrixDirtyRef.current) {
      setLocalMatrix(rolePermissionMatrix);
    }
  }, [rolePermissionMatrix]);

  const [staffFormId, setStaffFormId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<RoleName>('Writer');
  const [staffTitle, setStaffTitle] = useState('');
  const [staffDepartment, setStaffDepartment] = useState('National Desk');
  const [staffStatus, setStaffStatus] = useState<'active' | 'suspended'>('active');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffFormPw, setShowStaffFormPw] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);

  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>('all');
  const [staffStatusFilter, setStaffStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  const [subscriberSearch, setSubscriberSearch] = useState('');
  const [auditQuery, setAuditQuery] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>('all');

  // 15s Debounced Article Autosave
  useEffect(() => {
    if (!editingArticle || isNewArticle || !editingArticle.id || !editingArticle.title || savingArticle) return;
    const timer = setTimeout(async () => {
      const saved = await saveArticle(editingArticle, false, 'Background autosave');
      if (saved) {
        setArticleAutosavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      }
    }, 15000);
    return () => clearTimeout(timer);
  }, [editingArticle, isNewArticle, savingArticle, saveArticle]);

  // Derived Analytics
  const workflowCounts = useMemo(() => {
    const counts: Record<ArticleStatus, number> = {
      draft: 0,
      in_review: 0,
      proofread: 0,
      approved: 0,
      scheduled: 0,
      published: 0,
      archived: 0,
      trashed: 0,
    };
    articles.forEach((a) => {
      counts[a.status] = (counts[a.status] || 0) + 1;
    });
    return counts;
  }, [articles]);

  const hiddenCount = useMemo(
    () => articles.filter((a) => Boolean(a.isHidden) && a.status !== 'trashed').length,
    [articles]
  );

  const cmsOwnCount = useMemo(
    () =>
      articles.filter(
        (a) => !a.id.startsWith('live-') && !a.id.startsWith('newsapi-') && a.status !== 'trashed'
      ).length,
    [articles]
  );

  const wireCount = useMemo(
    () => articles.filter((a) => a.id.startsWith('live-') || a.id.startsWith('newsapi-')).length,
    [articles]
  );

  const categoryOptions = useMemo(() => {
    const names = managedCategories.length > 0 ? managedCategories.map((c) => c.name) : CATEGORIES;
    return Array.from(new Set(names));
  }, [managedCategories]);

  const categoryCounts = useMemo(() => {
    const map = new globalThis.Map<string, number>();
    categoryOptions.forEach((c) => map.set(c, 0));
    publishedArticles.forEach((a) => {
      map.set(a.category, (map.get(a.category) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [publishedArticles, categoryOptions]);

  const filteredDeskArticles = useMemo(() => {
    const q = deskSearch.trim().toLowerCase();
    return articles.filter((art) => {
      const isWire = art.id.startsWith('live-') || art.id.startsWith('newsapi-');
      if (deskSourceFilter === 'cms' && isWire) return false;
      if (deskSourceFilter === 'wire' && !isWire) return false;
      if (deskStatusFilter === 'hidden') {
        if (!art.isHidden || art.status === 'trashed') return false;
      } else if (deskStatusFilter === 'trashed') {
        if (art.status !== 'trashed') return false;
      } else if (deskStatusFilter === 'all') {
        if (art.status === 'trashed') return false;
      } else if (art.status !== deskStatusFilter) {
        return false;
      }
      if (deskFlagFilter !== 'all' && !art[deskFlagFilter]) return false;
      if (
        q &&
        !art.title.toLowerCase().includes(q) &&
        !art.category.toLowerCase().includes(q) &&
        !(art.authorName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [articles, deskSearch, deskStatusFilter, deskSourceFilter, deskFlagFilter]);

  const overviewSevenDaySeries = useMemo(() => {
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
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setUTCDate(now.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const bucket = analytics.daily[key];
      out.push({
        key,
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        views: bucket?.views || 0,
        published: pubByDay.get(key) || 0,
        engagement: (bucket?.likes || 0) + (bucket?.comments || 0) + (bucket?.adClicks || 0),
      });
    }
    return out;
  }, [analytics.daily, publishedArticles]);

  const filteredComments = useMemo(() => {
    if (commentFilter === 'all') return serverComments;
    return serverComments.filter((c) => c.status === commentFilter);
  }, [serverComments, commentFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditRoleFilter !== 'all' && l.actorRole !== auditRoleFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorRole.toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditQuery, auditRoleFilter]);

  const operationalAlerts = useMemo(() => {
    const alerts: Array<{ id: string; title: string; detail: string; tab?: CmsTab; level: 'warn' | 'info' }> = [];
    const pendingCommentsCount = serverComments.filter((c) => c.status === 'pending').length;
    if (pendingCommentsCount > 0 && permissions.canModerateComments) {
      alerts.push({
        id: 'alert-comments',
        title: `${pendingCommentsCount} comment${pendingCommentsCount > 1 ? 's' : ''} awaiting moderation`,
        detail: 'Review reader submissions in Moderation Desk',
        tab: 'moderation',
        level: 'warn',
      });
    }
    if (workflowCounts.in_review > 0 && (permissions.canProofread || permissions.canPublish)) {
      alerts.push({
        id: 'alert-review',
        title: `${workflowCounts.in_review} stor${workflowCounts.in_review > 1 ? 'ies' : 'y'} in review queue`,
        detail: 'Ready for copy edit & publishing check',
        tab: 'desk',
        level: 'info',
      });
    }
    if (workflowCounts.scheduled > 0) {
      alerts.push({
        id: 'alert-sched',
        title: `${workflowCounts.scheduled} scheduled dispatch${workflowCounts.scheduled > 1 ? 'es' : ''}`,
        detail: 'Queued for timed publication',
        tab: 'desk',
        level: 'info',
      });
    }
    if (siteSettings.maintenanceMode) {
      alerts.push({
        id: 'alert-maint',
        title: 'Maintenance Mode Enabled',
        detail: 'Public broadsheet is currently locked for readers',
        tab: 'system',
        level: 'warn',
      });
    }
    return alerts;
  }, [
    serverComments,
    permissions.canModerateComments,
    permissions.canProofread,
    permissions.canPublish,
    workflowCounts.in_review,
    workflowCounts.scheduled,
    siteSettings.maintenanceMode,
  ]);

  const filteredStaffAccounts = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffAccounts.filter((acc) => {
      if (staffRoleFilter !== 'all' && acc.role !== staffRoleFilter) return false;
      if (staffStatusFilter !== 'all' && acc.status !== staffStatusFilter) return false;
      if (
        q &&
        !acc.name.toLowerCase().includes(q) &&
        !acc.email.toLowerCase().includes(q) &&
        !(acc.department || '').toLowerCase().includes(q) &&
        !(acc.title || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [staffAccounts, staffSearch, staffRoleFilter, staffStatusFilter]);

  const filteredSubscribers = useMemo(() => {
    const q = subscriberSearch.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (subStatusFilter !== 'all' && (s.status || 'active') !== subStatusFilter) return false;
      if (subSegmentFilter !== 'all') {
        const segs = s.segments && s.segments.length > 0 ? s.segments : s.topics || [];
        if (subSegmentFilter === 'VIP Exclusive') {
          if (!s.exclusiveAccess && !segs.includes('VIP Exclusive')) return false;
        } else if (!segs.includes(subSegmentFilter)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.email.toLowerCase().includes(q) ||
        (s.name || '').toLowerCase().includes(q) ||
        s.frequency.toLowerCase().includes(q) ||
        (s.segments || s.topics || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [subscribers, subscriberSearch, subStatusFilter, subSegmentFilter]);

  // Require Staff or Admin Authentication
  if (!isStaffAuthenticated) {
    return (
      <div className="space-y-4">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6">
          <div className="p-4 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Lock className="w-4 h-4 shrink-0 text-[#E1262D]" />
            <span>
              The iconpostbd Admin &amp; Staff Dashboard is restricted to authenticated editorial staff and administrators. Sign in below to continue.
            </span>
          </div>
        </div>
        <AdminLoginView />
      </div>
    );
  }

  // --- Handlers ---
  const openNewComposer = () => {
    setIsNewArticle(true);
    setArticleAutosavedAt(null);
    setShowArticleRevisions(false);
    setAiHeadlineChoices([]);
    setEditingArticle({
      title: '',
      subtitle: '',
      slug: '',
      excerpt: '',
      content: '',
      category: 'Bangladesh National',
      topic: managedTopics[0]?.name || 'National Affairs',
      status: 'draft',
      postFormat: 'standard',
      visibility: 'public',
      isSticky: false,
      priorityRank: 50,
      allowComments: true,
      authorName: staffProfile?.name || adminUsername || user?.displayName || 'Editorial Desk',
      imageUrl: '/src/assets/images/hero_climate_desk_1795430987467.jpg',
      ogImageUrl: '',
      videoUrl: '',
      audioUrl: '',
      pdfUrl: '',
      pdfTitle: '',
      canonicalUrl: '',
      schemaType: 'NewsArticle',
      noIndex: false,
      locationName: 'Dhaka, Bangladesh',
      lat: 23.8103,
      lng: 90.4125,
      tags: [],
      isBreaking: false,
      isTrending: true,
      isFeatured: false,
      isEditorsPick: false,
      isSpecialReport: false,
      language: 'en',
    });
  };

  useEffect(() => {
    if (!dashboardIntent) return;
    const rawTab = dashboardIntent.tab;
    const tabMap: Record<string, CmsTab> = {
      posts: 'desk',
      compose: 'desk',
      analytics: 'analytics',
      tracking: 'tracking',
      social: 'social',
      pages: 'pages',
      sections: 'sections',
      appearance: 'appearance',
      media: 'media',
      ads: 'ads',
      comments: 'moderation',
      subscribers: 'subscribers',
      automation: 'automation',
      seo: 'seo',
      wires: 'wires',
      staff: 'governance',
      audit: 'governance',
      system: 'system',
      profile: 'profile',
    };
    if (rawTab && tabMap[rawTab]) {
      setActiveTab(tabMap[rawTab]);
    }
    if (rawTab === 'compose') {
      openNewComposer();
    }
    if (dashboardIntent.sectionId) {
      setSelectedSecId(dashboardIntent.sectionId);
    }
    if (dashboardIntent.pageId) {
      const target = pages.find((p) => p.id === dashboardIntent.pageId);
      if (target) {
        setBuilderPage({ page: target, isNew: false });
      }
    }
    setDashboardIntent(null);
  }, [dashboardIntent, pages, setDashboardIntent]);

  const handleEditExistingArticle = async (art: Article) => {
    const isWire = art.id.startsWith('live-') || art.id.startsWith('newsapi-');
    setIsNewArticle(isWire);
    setArticleAutosavedAt(null);
    setShowArticleRevisions(false);
    setEditingArticle({
      ...art,
      id: isWire ? `cms-${art.slug.slice(0, 48)}` : art.id,
      status: isWire && !permissions.canPublish ? 'draft' : art.status,
    });
    if (!isWire) {
      const revs = await fetchArticleRevisions(art.id);
      setArticleRevisions(revs);
    } else {
      setArticleRevisions([]);
    }
  };

  const handleSaveComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle || savingArticle) return;
    setSavingArticle(true);
    try {
      const saved = await saveArticle(editingArticle, isNewArticle, 'Manual CMS save');
      if (saved) {
        setEditingArticle(null);
        setIsNewArticle(false);
      }
    } finally {
      setSavingArticle(false);
    }
  };

  const handleCloneToDraft = async (art: Article) => {
    if (!permissions.canWriteDraft) return;
    const cloned = await saveArticle(
      {
        ...art,
        id: `copy-${Date.now()}`,
        slug: `${art.slug}-copy-${Date.now().toString().slice(-4)}`,
        title: `${art.title} (Copy)`,
        status: 'draft',
        publishedAt: undefined,
        authorName: staffProfile?.name || adminUsername || 'Editorial Desk',
      },
      true,
      `Cloned from ${art.id}`
    );
    if (cloned) {
      setEditingArticle(cloned);
      setIsNewArticle(false);
    }
  };

  const handleComposerMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'image' | 'video' | 'audio' | 'pdf' | 'ogImage'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setComposerUploading(target);
    const asset = await uploadMediaFile(file, {
      title: editingArticle?.title?.slice(0, 80) || file.name.replace(/\.[^.]+$/, ''),
      altText: editingArticle?.title || file.name,
      aspectRatio: '16:9',
    });
    setComposerUploading(null);
    if (!asset) return;
    setEditingArticle((prev) => {
      if (!prev) return prev;
      if (target === 'image') return { ...prev, imageUrl: asset.url };
      if (target === 'ogImage') return { ...prev, ogImageUrl: asset.url };
      if (target === 'video') {
        return {
          ...prev,
          videoUrl: asset.url,
          postFormat: prev.postFormat === 'standard' ? 'video' : prev.postFormat,
        };
      }
      if (target === 'audio') {
        return {
          ...prev,
          audioUrl: asset.url,
          postFormat: prev.postFormat === 'standard' ? 'audio' : prev.postFormat,
        };
      }
      return {
        ...prev,
        pdfUrl: asset.url,
        pdfTitle: prev.pdfTitle || file.name,
        postFormat: prev.postFormat === 'standard' ? 'pdf_dossier' : prev.postFormat,
      };
    });
  };

  const handleBulkAction = async (
    op: 'publish' | 'draft' | 'archive' | 'hide' | 'unhide' | 'trash' | 'restore' | 'delete'
  ) => {
    if (selectedArticleIds.length === 0) return;
    setBulkOpLoading(true);
    await bulkUpdateArticles(selectedArticleIds, op);
    setSelectedArticleIds([]);
    setBulkOpLoading(false);
  };

  const handleAddRssFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeedName.trim() || !newFeedUrl.trim()) return;
    const next: RssFeedSource[] = [
      ...rssFeeds,
      {
        id: `rss-${Date.now()}`,
        name: newFeedName.trim(),
        url: newFeedUrl.trim(),
        category: newFeedCat,
        enabled: true,
      },
    ];
    await saveRssFeeds(next);
    setNewFeedName('');
    setNewFeedUrl('');
  };

  const moveSection = (from: number, to: number) => {
    if (to < 0 || to >= localSections.length || from === to) return;
    const copy = [...localSections];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    isSectionsDirtyRef.current = true;
    setLocalSections(copy.map((s, idx) => ({ ...s, orderIndex: idx })));
  };

  const addHomepageSection = (sectionType: HomepageSectionType) => {
    const id = `sec-${Date.now()}`;
    const defaultTitles: Partial<Record<HomepageSectionType, string>> = {
      custom_banner: 'Featured Partner Edition',
      live_news: 'Live News',
      global_newspapers: 'Global Newspapers & Live News',
      markets_commodities_pulse: 'Markets & Commodities',
    };
    const defaultSubtitles: Partial<Record<HomepageSectionType, string>> = {
      live_news: 'National and international press & broadcast coverage',
      global_newspapers:
        'Verified country-based reporting across newspapers, broadcasters, and independent desks',
      markets_commodities_pulse: 'Equities, FX, cryptocurrency spot quotes, and bullion rates',
    };
    const newSec: HomepageSection = {
      id,
      sectionType,
      title: defaultTitles[sectionType] || `New ${sectionType.replace(/_/g, ' ')}`,
      subtitle: defaultSubtitles[sectionType] || 'Configured from CMS Section Customizer',
      visible: true,
      orderIndex: localSections.length,
      itemCount: sectionType === 'live_news' ? 12 : 6,
      accentColor: '#E1262D',
      promoHeadline: sectionType === 'custom_banner' ? 'Special Edition Briefing' : undefined,
      promoBody:
        sectionType === 'custom_banner'
          ? 'Highlight important coverage, brand partnerships, or subscriber drives.'
          : undefined,
      promoButtonText: sectionType === 'custom_banner' ? 'Learn More' : undefined,
      promoButtonUrl: sectionType === 'custom_banner' ? 'scroll:newsletter' : undefined,
    };
    isSectionsDirtyRef.current = true;
    setLocalSections([...localSections, newSec]);
    setSelectedSecId(id);
  };

  const updateSelectedSection = (patch: Partial<HomepageSection>) => {
    isSectionsDirtyRef.current = true;
    setLocalSections((prev) =>
      prev.map((s) => (s.id === selectedSecId ? { ...s, ...patch } : s))
    );
  };

  const removeHomepageSection = (id: string) => {
    isSectionsDirtyRef.current = true;
    setLocalSections((prev) => prev.filter((s) => s.id !== id));
  };

  const selectedSec = localSections.find((s) => s.id === selectedSecId) || localSections[0];

  const handleAddNavItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNavLabel.trim() || !newNavTarget.trim()) return;
    const item: NavigationItem = {
      id: `nav-${Date.now()}`,
      label: newNavLabel.trim(),
      location: newNavLocation,
      targetType: newNavType,
      targetValue: newNavTarget.trim(),
      orderIndex: localNav.length,
      visible: true,
    };
    isNavDirtyRef.current = true;
    setLocalNav([...localNav, item]);
    setNewNavLabel('');
    setNewNavTarget('');
  };

  const moveNav = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= localNav.length) return;
    const copy = [...localNav];
    const [m] = copy.splice(idx, 1);
    copy.splice(target, 0, m);
    isNavDirtyRef.current = true;
    setLocalNav(copy.map((n, i) => ({ ...n, orderIndex: i })));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaUploading(true);
    const uploaded = await uploadMediaFile(file, {
      title: mediaTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
      altText: mediaAlt.trim() || file.name,
      aspectRatio: mediaRatio,
    });
    setMediaUploading(false);
    if (uploaded) {
      setMediaTitle('');
      setMediaAlt('');
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaTitle.trim() || !mediaUrl.trim()) return;
    await saveMediaAsset({
      id: `media-${Date.now()}`,
      url: mediaUrl.trim(),
      mediaType,
      title: mediaTitle.trim(),
      altText: mediaAlt.trim() || mediaTitle.trim(),
      aspectRatio: mediaRatio,
      uploadedBy: user?.uid || staffProfile?.id || 'admin-desk',
    });
    setMediaTitle('');
    setMediaAlt('');
  };

  const resetCampaignForm = () => {
    setCampEditingId(null);
    setCampTitle('');
    setCampSponsor('');
    setCampDescription('');
    setCampImageUrl('');
    setCampTargetUrl('scroll:newsletter');
    setCampPlacement('sidebar_featured');
    setCampOfferCode('');
    setCampTargetSegment('All Readers');
    setCampBudget('');
    setCampStatus('active');
    setCampStartAt('');
    setCampEndAt('');
  };

  const handleLoadCampaignForEdit = (c: AdCampaign) => {
    setCampEditingId(c.id);
    setCampTitle(c.title);
    setCampSponsor(c.sponsor);
    setCampDescription(c.description || '');
    setCampImageUrl(c.imageUrl || '');
    setCampTargetUrl(c.targetUrl || 'scroll:newsletter');
    setCampPlacement(c.placement);
    setCampOfferCode(c.offerCode || '');
    setCampTargetSegment(c.targetSegment || 'All Readers');
    setCampBudget(c.budget || '');
    setCampStatus(c.status || 'active');
    setCampStartAt(c.startAt ? c.startAt.slice(0, 16) : '');
    setCampEndAt(c.endAt ? c.endAt.slice(0, 16) : '');
  };

  const handleAddCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campTitle.trim() || !campSponsor.trim()) return;
    const existing = campEditingId ? campaigns.find((c) => c.id === campEditingId) : null;
    await saveCampaign({
      id: campEditingId || `camp-${Date.now()}`,
      title: campTitle.trim(),
      sponsor: campSponsor.trim(),
      ...(campDescription.trim() ? { description: campDescription.trim() } : {}),
      ...(campImageUrl.trim() ? { imageUrl: campImageUrl.trim() } : {}),
      ...(campOfferCode.trim() ? { offerCode: campOfferCode.trim() } : {}),
      ...(campTargetSegment.trim() ? { targetSegment: campTargetSegment.trim() } : {}),
      ...(campBudget.trim() ? { budget: campBudget.trim() } : {}),
      ...(campStartAt ? { startAt: new Date(campStartAt).toISOString() } : {}),
      ...(campEndAt ? { endAt: new Date(campEndAt).toISOString() } : {}),
      placement: campPlacement,
      targetUrl: campTargetUrl.trim() || 'scroll:newsletter',
      status: campStatus,
      impressions: existing?.impressions ?? 0,
      clicks: existing?.clicks ?? 0,
      conversions: existing?.conversions ?? 0,
      ownerId: existing?.ownerId || user?.uid || staffProfile?.id || 'admin-desk',
    });
    resetCampaignForm();
  };

  const handleExportCampaignsCsv = () => {
    const rows = [
      ['Title', 'Sponsor', 'Placement', 'Status', 'Offer Code', 'Segment', 'Budget', 'Impressions', 'Clicks', 'CTR %'],
      ...campaigns.map((c) => {
        const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
        return [
          c.title,
          c.sponsor,
          c.placement,
          c.status,
          c.offerCode || '',
          c.targetSegment || 'All Readers',
          c.budget || '',
          String(c.impressions || 0),
          String(c.clicks || 0),
          ctr,
        ];
      }),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-campaigns-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Campaign Report Exported', `${campaigns.length} campaigns downloaded as CSV.`);
  };

  const resetStaffForm = () => {
    setStaffFormId(null);
    setStaffName('');
    setStaffEmail('');
    setStaffRole('Writer');
    setStaffTitle('');
    setStaffDepartment('National Desk');
    setStaffStatus('active');
    setStaffPassword('');
  };

  const loadStaffIntoForm = (acc: StaffAccount) => {
    setStaffFormId(acc.id);
    setStaffName(acc.name);
    setStaffEmail(acc.email);
    setStaffRole(acc.role);
    setStaffTitle(acc.title || '');
    setStaffDepartment(acc.department || '');
    setStaffStatus(acc.status);
    setStaffPassword('');
  };

  const handleSaveStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStaff(true);
    const res = await saveStaffAccount({
      ...(staffFormId ? { id: staffFormId } : {}),
      name: staffName.trim(),
      email: staffEmail.trim(),
      role: staffRole,
      title: staffTitle.trim(),
      department: staffDepartment.trim(),
      status: staffStatus,
      ...(staffPassword.trim() ? { password: staffPassword } : {}),
    });
    setSavingStaff(false);
    if (res.ok) {
      resetStaffForm();
    }
  };

  const handleToggleStaffStatus = async (acc: StaffAccount) => {
    const nextStatus = acc.status === 'active' ? 'suspended' : 'active';
    await saveStaffAccount({
      id: acc.id,
      name: acc.name,
      email: acc.email,
      role: acc.role,
      title: acc.title || '',
      department: acc.department || '',
      status: nextStatus,
    });
  };

  const toggleRolePermission = (roleName: RoleName, permKey: keyof RolePermissionSet) => {
    isMatrixDirtyRef.current = true;
    setLocalMatrix((prev) =>
      prev.map((row) =>
        row.roleName === roleName ? { ...row, [permKey]: !row[permKey] } : row
      )
    );
  };

  const handleResetRoleDefaults = () => {
    const defaults: RolePermissionConfig[] = ALL_ROLES.map((roleName) => ({
      id: `role-${roleName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      roleName,
      ...ROLE_PERMISSIONS[roleName],
    }));
    isMatrixDirtyRef.current = true;
    setLocalMatrix(defaults);
    pushToast('Defaults Loaded', 'Click "Save Role Permissions" to apply default capabilities.');
  };

  const handleExportBackup = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      exportedBy: adminToken ? adminUsername || 'super-admin' : staffProfile?.email || user?.email,
      siteSettings,
      homepageSections,
      navigationItems,
      rolePermissionMatrix,
      managedCategories,
      managedTags,
      managedTopics,
      articles: articles.filter((a) => !a.id.startsWith('live-')),
      pages,
      mediaAssets,
      campaigns,
      rssFeeds,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-cms-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('CMS Backup Downloaded', 'Full database JSON snapshot exported.');
  };

  const handleRestoreBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object') {
          pushToast('Invalid File', 'Backup must be a valid iconpostbd JSON export.');
          return;
        }
        await restoreCmsBackup(parsed as Record<string, unknown>);
      } catch {
        pushToast('Invalid File', 'Could not parse backup JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportSubscribersCsv = () => {
    const rows = [
      ['Email', 'Frequency', 'Topics', 'Subscribed At'],
      ...subscribers.map((s) => [
        s.email,
        s.frequency,
        (s.topics || []).join('; '),
        s.subscribedAt,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalAdClicks = campaigns.reduce((sum, c) => sum + (c.clicks || 0), 0);
  const canEditEditorialCopy = Boolean(permissions.canWriteDraft || permissions.canEditAll || permissions.canProofread);
  const canEditSeoFields = Boolean(permissions.canManageSeo || permissions.canEditAll);

  const selectableVisibleCmsIds = filteredDeskArticles
    .slice(0, 45)
    .filter((a) => !a.id.startsWith('live-') && !a.id.startsWith('newsapi-'))
    .map((a) => a.id);

  const composerWordCount = (editingArticle?.content || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const composerReadMinutes = Math.max(1, Math.ceil(composerWordCount / 180));

  const globalSearchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return null;
    const matchedTabs = availableTabs
      .filter((t) => t.label.toLowerCase().includes(q) || t.group.toLowerCase().includes(q))
      .slice(0, 4);
    const matchedArticles = articles
      .filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          (a.authorName || '').toLowerCase().includes(q)
      )
      .slice(0, 4);
    const matchedStaff = permissions.canManageRoles
      ? staffAccounts
          .filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.email.toLowerCase().includes(q) ||
              s.role.toLowerCase().includes(q)
          )
          .slice(0, 3)
      : [];
    return { matchedTabs, matchedArticles, matchedStaff };
  }, [globalSearch, availableTabs, articles, permissions.canManageRoles, staffAccounts]);

  const activeTabMeta = availableTabs.find((t) => t.id === activeTab) || availableTabs[0];
  const sidebarGroups: SidebarGroup[] = ['Dashboard', 'Editorial', 'Design & Growth', 'Community & Admin'];

  const renderSidebarLinks = (onSelect?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5" aria-label="iconpostbd CMS Navigation">
      {sidebarGroups.map((group) => {
        const items = availableTabs.filter((t) => t.group === group);
        if (items.length === 0) return null;
        return (
          <div key={group} className="space-y-1">
            <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-neutral-500">
              {group}
            </div>
            {items.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    onSelect?.();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F3EEFE] dark:bg-[#7C3AED]/20 text-[#6D28D9] dark:text-violet-300 font-bold'
                      : 'text-slate-600 dark:text-neutral-300 hover:bg-[#F6F7FB] dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#7C3AED] dark:text-violet-300' : 'text-slate-400 dark:text-neutral-400'
                      }`}
                    />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {typeof tab.badge === 'number' && (
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        isActive ? 'text-[#6D28D9] dark:text-violet-300 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  if (!isStaffAuthenticated || !permissions.canAccessNewsroom) {
    return <AdminLoginView />;
  }

  const activeUserName =
    accountProfile?.displayName ||
    (staffProfile ? staffProfile.name : adminUsername || 'Super Admin');
  const activeUserAvatar = accountProfile?.avatarUrl || staffProfile?.avatarUrl || '';
  const activeUserInitial = activeUserName.slice(0, 1).toUpperCase();

  return (
    <section className="max-w-[1520px] mx-auto px-3 sm:px-6 py-4 sm:py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Floating Geex-Style Light Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 bg-white dark:bg-[#111622] rounded-2xl border border-[#ECEFF5] dark:border-neutral-800 shadow-[0_10px_30px_rgba(15,23,42,0.04)] flex-col sticky top-4 max-h-[calc(100vh-2rem)] overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="px-5 py-5 border-b border-[#F1F5F9] dark:border-neutral-800 flex items-center gap-3 text-left cursor-pointer hover:bg-[#F8F9FD] dark:hover:bg-white/5 transition-colors"
          >
            {siteSettings.siteIconUrl ? (
              <img
                src={siteSettings.siteIconUrl}
                alt={siteSettings.siteName || 'Site Icon'}
                className="w-9 h-9 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700"
              />
            ) : (
              /* Geometric multi-dot mark */
              <div className="grid grid-cols-2 gap-1 shrink-0" aria-hidden="true">
                <span className="w-3 h-3 rounded-full bg-[#8B5CF6]" />
                <span className="w-3 h-3 rounded-tr-full rounded-tl-full rounded-br-full bg-[#FB7185]" />
                <span className="w-3 h-3 rounded-bl-full rounded-tl-full rounded-br-full bg-[#10B981]" />
                <span className="w-3 h-3 rounded-full bg-[#F59E0B]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-base tracking-tight text-slate-900 dark:text-white truncate">
                {siteSettings.siteName || 'iconpostbd'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {siteSettings.primaryDomain
                  ? siteSettings.primaryDomain.replace(/^https?:\/\//i, '')
                  : 'Modern Editorial CMS'}
              </div>
            </div>
          </button>

          {renderSidebarLinks()}

          <div className="p-4 border-t border-[#F1F5F9] dark:border-neutral-800 bg-[#FAFBFD] dark:bg-black/20 space-y-3 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              title="Open Profile & Security Settings"
              className={`w-full flex items-center gap-2.5 min-w-0 p-1.5 -m-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#F3EEFE] dark:bg-[#7C3AED]/20'
                  : 'hover:bg-white dark:hover:bg-white/5'
              }`}
            >
              {activeUserAvatar ? (
                <img
                  src={activeUserAvatar}
                  alt={activeUserName}
                  className="w-9 h-9 rounded-full object-cover shrink-0 border border-[#7C3AED]/30"
                />
              ) : (
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white font-bold flex items-center justify-center shrink-0">
                  {activeUserInitial}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {activeUserName}
                </div>
                <div className="text-[10px] font-semibold text-[#6D28D9] dark:text-violet-400 truncate">
                  {effectiveRole} · Edit Profile
                </div>
              </div>
              <UserCog className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-rose-400 hover:text-rose-600 text-slate-700 dark:text-neutral-200 font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#111622] flex flex-col h-full border-r border-[#ECEFF5] dark:border-neutral-800 shadow-xl">
              <div className="px-4 py-4 border-b border-[#F1F5F9] dark:border-neutral-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {siteSettings.siteIconUrl ? (
                    <img
                      src={siteSettings.siteIconUrl}
                      alt={siteSettings.siteName || 'Site Icon'}
                      className="w-7 h-7 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <div className="grid grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FB7185]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                    </div>
                  )}
                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                    {siteSettings.siteName || 'iconpostbd'} CMS
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close CMS navigation"
                  className="w-10 h-10 rounded-xl bg-[#F5F6FA] dark:bg-white/10 text-slate-700 dark:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarLinks(() => setMobileSidebarOpen(false))}
              <div className="p-4 border-t border-[#F1F5F9] dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="w-full min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Right Main CMS Workspace */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Top Geex Workspace Header Bar */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl px-4 sm:px-6 py-4 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open CMS menu"
                className="lg:hidden w-10 h-10 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 flex items-center justify-center text-slate-700 dark:text-neutral-200 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                  {activeTabMeta?.label || 'Dashboard'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-neutral-400 truncate mt-0.5">
                  Welcome to {siteSettings.siteName || 'iconpostbd'} Editorial CMS · {effectiveRole}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              {/* Working Global Search with Instant Jump */}
              <div ref={searchWrapperRef} className="relative w-full sm:w-56 md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search posts, tools, staff..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-[#F5F6FA] dark:bg-neutral-900 border border-[#E8ECF4] dark:border-neutral-700 text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#7C3AED]"
                />
                {searchFocused && globalSearchMatches && (
                  <div className="absolute right-0 left-0 top-full mt-2 z-40 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-700 rounded-2xl shadow-xl p-3 space-y-2 max-h-80 overflow-y-auto">
                    {globalSearchMatches.matchedTabs.length === 0 &&
                    globalSearchMatches.matchedArticles.length === 0 &&
                    globalSearchMatches.matchedStaff.length === 0 ? (
                      <div className="text-[11px] text-slate-400 py-2 text-center">
                        No matching CMS modules, posts, or staff.
                      </div>
                    ) : (
                      <>
                        {globalSearchMatches.matchedTabs.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(t.id);
                              setGlobalSearch('');
                              setSearchFocused(false);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F3EEFE] dark:hover:bg-white/5 text-left cursor-pointer"
                          >
                            <span className="font-bold text-slate-800 dark:text-white">{t.label}</span>
                            <span className="font-mono text-[10px] text-[#6D28D9]">Module</span>
                          </button>
                        ))}
                        {globalSearchMatches.matchedArticles.map((art) => (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => {
                              if (availableTabs.some((t) => t.id === 'desk')) {
                                setActiveTab('desk');
                                setDeskSearch(art.title);
                              } else {
                                openArticle(art);
                              }
                              setGlobalSearch('');
                              setSearchFocused(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-[#F5F6FA] dark:hover:bg-white/5 text-left cursor-pointer"
                          >
                            <span className="font-semibold text-slate-700 dark:text-neutral-200 truncate">
                              {art.title}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                              {art.category}
                            </span>
                          </button>
                        ))}
                        {globalSearchMatches.matchedStaff.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setActiveTab('governance');
                              setStaffSearch(s.name);
                              setGlobalSearch('');
                              setSearchFocused(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-[#F5F6FA] dark:hover:bg-white/5 text-left cursor-pointer"
                          >
                            <span className="font-semibold text-slate-700 dark:text-neutral-200 truncate">
                              {s.name}
                            </span>
                            <span className="font-mono text-[10px] text-[#10B981] shrink-0">
                              {s.role}
                            </span>
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>

              {permissions.canWriteDraft && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('desk');
                    openNewComposer();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold shadow-xs cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>New Post</span>
                </button>
              )}

              {permissions.canCustomizeSite && (
                <button
                  type="button"
                  onClick={() => setVisualEditMode(!visualEditMode)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl font-bold border cursor-pointer transition-colors ${
                    visualEditMode
                      ? 'bg-[#6D28D9] border-[#6D28D9] text-white'
                      : 'border-[#E8ECF4] dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#7C3AED] text-slate-700 dark:text-neutral-200'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">
                    {visualEditMode ? 'Visual Edit: ON' : 'Visual Edit'}
                  </span>
                </button>
              )}

              {/* Interactive Notifications Center */}
              <div ref={notificationsWrapperRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((v) => !v)}
                  title="Notifications & Editorial Alerts"
                  aria-label="Notifications & Editorial Alerts"
                  className="relative w-[38px] h-[38px] inline-flex items-center justify-center rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F5F6FA] dark:bg-neutral-900 hover:border-[#7C3AED] text-slate-700 dark:text-neutral-200 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount + operationalAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E1262D] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {Math.min(99, unreadCount + operationalAlerts.length)}
                    </span>
                  )}
                </button>
                {notificationsOpen && (
                  <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 z-50 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-700 rounded-2xl shadow-xl p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-[#F1F5F9] dark:border-neutral-800 pb-2.5">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white text-xs">
                          Editorial Alerts &amp; Activity
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {operationalAlerts.length} operational · {notifications.length} session logs
                        </div>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] font-bold text-[#7C3AED] hover:underline cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5">
                      {operationalAlerts.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => {
                            if (al.tab && availableTabs.some((t) => t.id === al.tab)) {
                              setActiveTab(al.tab);
                            }
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-[#F6F7FB] dark:bg-neutral-900 hover:bg-[#F3EEFE] dark:hover:bg-white/5 transition-colors cursor-pointer"
                        >
                          <div className="font-bold text-[11px] text-slate-900 dark:text-white">
                            {al.title}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-neutral-400 mt-0.5">
                            {al.detail}
                          </div>
                        </button>
                      ))}

                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-2.5 rounded-xl border ${
                            n.read
                              ? 'border-[#ECEFF5] dark:border-neutral-800 opacity-75'
                              : 'border-[#7C3AED]/30 bg-[#F3EEFE]/40 dark:bg-[#7C3AED]/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[11px] text-slate-900 dark:text-white truncate">
                              {n.title}
                            </span>
                            <span className="font-mono text-[9px] text-slate-400 shrink-0 tabular-nums">
                              {n.timestamp}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-600 dark:text-neutral-300 mt-0.5">
                            {n.message}
                          </div>
                        </div>
                      ))}

                      {operationalAlerts.length === 0 && notifications.length === 0 && (
                        <div className="py-6 text-center text-[11px] text-slate-400">
                          All editorial queues and systems are clear.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void refreshLiveNews()}
                title="Sync Live Wire Feeds"
                aria-label="Sync Live Wire Feeds"
                className="w-[38px] h-[38px] inline-flex items-center justify-center rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F5F6FA] dark:bg-neutral-900 hover:border-[#7C3AED] text-slate-700 dark:text-neutral-200 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${liveNewsLoading ? 'animate-spin text-[#7C3AED]' : ''}`} />
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="w-[38px] h-[38px] inline-flex items-center justify-center rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F5F6FA] dark:bg-neutral-900 hover:border-[#7C3AED] text-slate-700 dark:text-neutral-200 cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                title="My Profile & Security Settings"
                aria-label="My Profile & Security Settings"
                className={`inline-flex items-center gap-2 px-2.5 py-1.5 min-h-[38px] rounded-xl border font-bold cursor-pointer transition-colors ${
                  activeTab === 'profile'
                    ? 'bg-[#F3EEFE] dark:bg-[#7C3AED]/20 border-[#7C3AED] text-[#6D28D9] dark:text-violet-300'
                    : 'border-[#E8ECF4] dark:border-neutral-700 bg-[#F5F6FA] dark:bg-neutral-900 hover:border-[#7C3AED] text-slate-700 dark:text-neutral-200'
                }`}
              >
                {activeUserAvatar ? (
                  <img
                    src={activeUserAvatar}
                    alt={activeUserName}
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {activeUserInitial}
                  </span>
                )}
                <span className="hidden xl:inline max-w-[110px] truncate">{activeUserName}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('frontpage')}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-slate-900 dark:hover:border-white text-slate-800 dark:text-white font-semibold cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Visit Site</span>
              </button>
            </div>
          </div>

          {/* TAB: DASHBOARD OVERVIEW */}
          {activeTab === 'overview' && (
            <DashboardOverview
              availableTabIds={availableTabs.map((t) => t.id)}
              onSelectTab={(tab) => setActiveTab(tab)}
              onOpenNewComposer={() => {
                setActiveTab('desk');
                openNewComposer();
              }}
              onOpenProofreadQueue={() => {
                setDeskSourceFilter('all');
                setDeskStatusFilter('in_review');
                setActiveTab('desk');
              }}
              onExportBackup={handleExportBackup}
              workflowCounts={workflowCounts}
              categoryCounts={categoryCounts}
              categoryOptions={categoryOptions}
              overviewSevenDaySeries={overviewSevenDaySeries}
              totalAdClicks={totalAdClicks}
            />
          )}

          {/* TAB: ANALYTICS & CHARTS DASHBOARD */}
          {activeTab === 'analytics' && <AnalyticsChartsDashboard />}

          {/* TAB: REAL-TIME TRACKING, DEVICES, CONVERSIONS & AUDIENCE INSIGHTS */}
          {activeTab === 'tracking' && <TrackingAudienceHub />}

          {/* TAB: SOCIAL MEDIA DISTRIBUTION & UTM ATTRIBUTION */}
          {activeTab === 'social' && <SocialMediaHub />}

          {/* TAB: WORDPRESS POSTS (ALL POSTS, COMPOSER, BULK ACTIONS, REVISIONS) */}
          {activeTab === 'desk' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {(
                    [
                      { label: 'All', src: 'all' as const, st: 'all', count: articles.length - workflowCounts.trashed },
                      { label: 'Published', src: 'all' as const, st: 'published', count: workflowCounts.published },
                      { label: 'Drafts', src: 'all' as const, st: 'draft', count: workflowCounts.draft },
                      { label: 'In Review', src: 'all' as const, st: 'in_review', count: workflowCounts.in_review },
                      { label: 'Proofread', src: 'all' as const, st: 'proofread', count: workflowCounts.proofread },
                      { label: 'Scheduled', src: 'all' as const, st: 'scheduled', count: workflowCounts.scheduled },
                      { label: 'Hidden', src: 'all' as const, st: 'hidden', count: hiddenCount },
                      { label: 'Trash', src: 'all' as const, st: 'trashed', count: workflowCounts.trashed },
                      { label: 'CMS Only', src: 'cms' as const, st: 'all', count: cmsOwnCount },
                      { label: 'Live Wires', src: 'wire' as const, st: 'all', count: wireCount },
                    ]
                  ).map((item) => {
                    const active = deskSourceFilter === item.src && deskStatusFilter === item.st;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setDeskSourceFilter(item.src);
                          setDeskStatusFilter(item.st);
                          setSelectedArticleIds([]);
                        }}
                        className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-neutral-900 dark:border-white'
                            : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:border-[#E1262D]'
                        }`}
                      >
                        {item.label}{' '}
                        <span className="font-mono opacity-75 tabular-nums">({item.count})</span>
                      </button>
                    );
                  })}
                </div>

                {permissions.canWriteDraft && (
                  <button
                    type="button"
                    onClick={openNewComposer}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add New Post</span>
                  </button>
                )}
              </div>

              {editingArticle && (
                <form
                  onSubmit={handleSaveComposer}
                  className="bg-white dark:bg-[#111622] border border-[#7C3AED]/40 rounded-2xl p-5 sm:p-6 space-y-4 text-xs shadow-[0_6px_24px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-display text-lg font-bold">
                        {isNewArticle ? 'New Editorial Post' : `Editing: ${editingArticle.title}`}
                      </span>
                      {articleAutosavedAt && (
                        <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                          Autosaved {articleAutosavedAt}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setComposerSplitPreview((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                          composerSplitPreview
                            ? 'bg-[#0D47FF] border-[#0D47FF] text-white'
                            : 'border-neutral-300 dark:border-neutral-700 hover:border-[#0D47FF]'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{composerSplitPreview ? 'Split Preview: ON' : 'Live Preview'}</span>
                      </button>
                      {!isNewArticle && editingArticle.id && (
                        <button
                          type="button"
                          onClick={() => openArticle(editingArticle as Article)}
                          className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 hover:text-[#E1262D] font-semibold cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Reader View</span>
                        </button>
                      )}
                      {articleRevisions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowArticleRevisions((v) => !v)}
                          className="inline-flex items-center gap-1 text-[#0D47FF] font-semibold hover:underline cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Revisions ({articleRevisions.length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingArticle(null)}
                        className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>

                  {/* AI Editorial Assistant Bar */}
                  {canEditEditorialCopy && (
                    <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider font-bold text-[#0D47FF] dark:text-sky-400">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>AI Editorial Assistant (Gemini)</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {(
                            [
                              { mode: 'headlines', label: 'Suggest Headlines' },
                              { mode: 'polish', label: 'Polish Copy' },
                              { mode: 'excerpt', label: 'Auto Excerpt' },
                              { mode: 'tags_seo', label: 'Auto Tags & SEO' },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.mode}
                              type="button"
                              disabled={Boolean(aiAssistLoading)}
                              onClick={async () => {
                                setAiAssistLoading(btn.mode);
                                const res = await runAiComposeAssist({
                                  mode: btn.mode,
                                  title: editingArticle.title,
                                  excerpt: editingArticle.excerpt,
                                  content: editingArticle.content,
                                  category: editingArticle.category,
                                });
                                setAiAssistLoading(false);
                                if (!res) return;
                                if (btn.mode === 'headlines' && res.headlines?.length) {
                                  setAiHeadlineChoices(res.headlines);
                                } else if (btn.mode === 'polish' && res.polishedContent) {
                                  setEditingArticle((prev) =>
                                    prev ? { ...prev, content: res.polishedContent } : prev
                                  );
                                } else if (btn.mode === 'excerpt' && res.excerpt) {
                                  setEditingArticle((prev) =>
                                    prev ? { ...prev, excerpt: res.excerpt } : prev
                                  );
                                } else if (btn.mode === 'tags_seo') {
                                  setEditingArticle((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          tags: res.suggestedTags?.length
                                            ? Array.from(new Set([...(prev.tags || []), ...res.suggestedTags]))
                                            : prev.tags,
                                          seoTitle: res.seoTitle || prev.seoTitle,
                                          seoDescription: res.seoDescription || prev.seoDescription,
                                          focusKeywords: res.focusKeywords?.length
                                            ? res.focusKeywords
                                            : prev.focusKeywords,
                                        }
                                      : prev
                                  );
                                }
                              }}
                              className="px-2.5 py-1.5 min-h-[34px] rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 hover:border-[#0D47FF] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {aiAssistLoading === btn.mode ? 'Thinking...' : btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {aiHeadlineChoices.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                          <div className="text-[10px] font-mono uppercase text-neutral-500">
                            Select an AI-generated headline:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {aiHeadlineChoices.map((hl, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setEditingArticle((prev) => (prev ? { ...prev, title: hl } : prev));
                                  setAiHeadlineChoices([]);
                                }}
                                className="text-left px-2.5 py-1.5 rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 hover:border-[#E1262D] font-medium cursor-pointer"
                              >
                                {hl}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {showArticleRevisions && (
                    <div className="p-3 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 max-h-48 overflow-y-auto">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-neutral-500">
                        Article Revision History
                      </div>
                      {articleRevisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="flex items-center justify-between gap-2 pb-2 border-b last:border-b-0 border-neutral-200 dark:border-neutral-800"
                        >
                          <div>
                            <span className="font-semibold">{rev.title}</span> ·{' '}
                            <span className="text-neutral-500">
                              {rev.editorName} ({rev.status})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingArticle((prev) => ({
                                ...prev,
                                title: rev.title,
                                excerpt: rev.excerpt || prev?.excerpt,
                                content: rev.content,
                              }));
                              setShowArticleRevisions(false);
                              pushToast('Revision Loaded', 'Historical article copy restored into editor.');
                            }}
                            className="inline-flex items-center gap-1 text-[#E1262D] font-bold hover:underline cursor-pointer shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className={composerSplitPreview ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start' : 'space-y-4'}>
                  <div className={composerSplitPreview ? 'xl:col-span-7 space-y-4' : 'space-y-4'}>
                  {canEditEditorialCopy && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                          <label className="block font-semibold mb-1">Headline</label>
                          <input
                            type="text"
                            required
                            value={editingArticle.title || ''}
                            onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Section Category</label>
                          <select
                            value={editingArticle.category || 'Bangladesh National'}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                category: e.target.value as CategoryName,
                              })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            {categoryOptions.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          {(permissions.canConfigureSettings || permissions.canEditAll) && (
                            <div className="flex items-center gap-1 mt-1.5">
                              <input
                                type="text"
                                value={quickCatName}
                                onChange={(e) => setQuickCatName(e.target.value)}
                                placeholder="+ Quick category..."
                                className="flex-1 min-h-[30px] px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const name = quickCatName.trim();
                                  if (!name) return;
                                  const slug = name
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]+/g, '-')
                                    .replace(/^-|-$/g, '');
                                  await saveManagedCategories([
                                    ...managedCategories,
                                    {
                                      id: `cat-${Date.now()}`,
                                      name,
                                      slug: slug || `cat-${Date.now()}`,
                                      accentColor: '#0D47FF',
                                      orderIndex: managedCategories.length,
                                      visible: true,
                                    },
                                  ]);
                                  setEditingArticle((prev) =>
                                    prev ? { ...prev, category: name as CategoryName } : prev
                                  );
                                  setQuickCatName('');
                                }}
                                className="min-h-[30px] px-2.5 rounded bg-[#0D47FF] text-white font-bold text-[11px] cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="block font-semibold mb-1">Subtitle / Editorial Deck</label>
                          <input
                            type="text"
                            placeholder="Concise subheadline appearing beneath the main title..."
                            value={editingArticle.subtitle || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, subtitle: e.target.value })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Topic / Special Desk</label>
                          <select
                            value={editingArticle.topic || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, topic: e.target.value })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="">General Coverage</option>
                            {managedTopics.map((tp) => (
                              <option key={tp.id} value={tp.name}>
                                {tp.name} {tp.isTrending ? '· Trending' : ''}
                              </option>
                            ))}
                          </select>
                          {(permissions.canConfigureSettings || permissions.canEditAll) && (
                            <div className="flex items-center gap-1 mt-1.5">
                              <input
                                type="text"
                                value={quickTopicName}
                                onChange={(e) => setQuickTopicName(e.target.value)}
                                placeholder="+ Quick topic..."
                                className="flex-1 min-h-[30px] px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const name = quickTopicName.trim();
                                  if (!name) return;
                                  const slug = name
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]+/g, '-')
                                    .replace(/^-|-$/g, '');
                                  await saveManagedTopics([
                                    ...managedTopics,
                                    {
                                      id: `topic-${Date.now()}`,
                                      name,
                                      slug: slug || `topic-${Date.now()}`,
                                      accentColor: '#E1262D',
                                      isTrending: true,
                                      rankScore: 85,
                                      orderIndex: managedTopics.length,
                                      visible: true,
                                    },
                                  ]);
                                  setEditingArticle((prev) => (prev ? { ...prev, topic: name } : prev));
                                  setQuickTopicName('');
                                }}
                                className="min-h-[30px] px-2.5 rounded bg-[#E1262D] text-white font-bold text-[11px] cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Permalink Slug</label>
                          <input
                            type="text"
                            placeholder="auto-generated-from-headline"
                            value={editingArticle.slug || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, slug: e.target.value })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <label className="block font-semibold mb-1">Workflow Status</label>
                          <select
                            value={editingArticle.status || 'draft'}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                status: e.target.value as ArticleStatus,
                              })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            {WORKFLOW_STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                disabled={
                                  ((st === 'published' || st === 'scheduled' || st === 'archived') &&
                                    !permissions.canPublish) ||
                                  ((st === 'proofread' || st === 'approved') &&
                                    !permissions.canProofread &&
                                    !permissions.canPublish &&
                                    !permissions.canEditAll)
                                }
                              >
                                {st.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Post Format (WordPress)</label>
                          <select
                            value={editingArticle.postFormat || 'standard'}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                postFormat: e.target.value as PostFormat,
                              })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="standard">Standard Dispatch</option>
                            <option value="video">Video Broadcast</option>
                            <option value="audio">Audio Briefing</option>
                            <option value="pdf_dossier">PDF Dossier / Whitepaper</option>
                            <option value="live_wire">Live Wire Update</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Visibility</label>
                          <select
                            value={editingArticle.visibility || 'public'}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                visibility: e.target.value as PostVisibility,
                              })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="public">Public (Everyone)</option>
                            <option value="members">Registered Readers / Staff</option>
                            <option value="private">Private (Staff Desk Only)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Bureau Location</label>
                          <select
                            value={editingArticle.locationName || 'Dhaka, Bangladesh'}
                            onChange={(e) => {
                              const b = NEWS_BUREAUS.find((item) => e.target.value.startsWith(item.city));
                              setEditingArticle({
                                ...editingArticle,
                                locationName: e.target.value,
                                lat: b?.lat,
                                lng: b?.lng,
                              });
                            }}
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            {NEWS_BUREAUS.map((b) => (
                              <option key={b.id} value={`${b.city}, ${b.country}`}>
                                {b.city}, {b.country}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-end">
                        <div>
                          <label className="block font-semibold mb-1">Scheduled Publish Date</label>
                          <input
                            type="datetime-local"
                            disabled={!permissions.canPublish}
                            value={editingArticle.scheduledAt || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, scheduledAt: e.target.value })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">
                            Discovery Priority Rank ({editingArticle.priorityRank ?? 50}/100)
                          </label>
                          <input
                            type="range"
                            min={1}
                            max={100}
                            value={editingArticle.priorityRank ?? 50}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                priorityRank: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[#7C3AED]"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-4 min-h-[40px]">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(editingArticle.isSticky)}
                              onChange={(e) =>
                                setEditingArticle({ ...editingArticle, isSticky: e.target.checked })
                              }
                            />
                            <span className="font-semibold">Pin Sticky Post</span>
                          </label>
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingArticle.allowComments !== false}
                              onChange={(e) =>
                                setEditingArticle({
                                  ...editingArticle,
                                  allowComments: e.target.checked,
                                })
                              }
                            />
                            <span>Allow Comments</span>
                          </label>
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(editingArticle.isHidden)}
                              onChange={(e) =>
                                setEditingArticle({
                                  ...editingArticle,
                                  isHidden: e.target.checked,
                                })
                              }
                            />
                            <span>Hide from Public</span>
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block font-semibold mb-1">Dispatch Language</label>
                          <select
                            value={editingArticle.language || 'en'}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                language: e.target.value as LanguageCode,
                              })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="en">English (EN)</option>
                            <option value="bn">বাংলা · Bangla (BN)</option>
                            <option value="hi">हिन्दी · Hindi (HI)</option>
                            <option value="ar">العربية · Arabic RTL (AR)</option>
                            <option value="es">Español (ES)</option>
                            <option value="fr">Français (FR)</option>
                            <option value="de">Deutsch (DE)</option>
                            <option value="ja">日本語 (JA)</option>
                          </select>
                        </div>
                      </div>

                      {/* Multimedia Attachments: Image, Video, Audio & PDF Upload + Media Pickers */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 rounded-xl bg-neutral-50/70 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold">Featured Image</label>
                            <label className="inline-flex items-center gap-1 text-[#0D47FF] font-semibold hover:underline cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{composerUploading === 'image' ? 'Uploading...' : 'Upload Image'}</span>
                              <input
                                type="file"
                                accept="image/*,.ico,.jfif,.svg"
                                onChange={(e) => void handleComposerMediaUpload(e, 'image')}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <input
                            type="text"
                            value={editingArticle.imageUrl || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, imageUrl: e.target.value })
                            }
                            placeholder="/uploads/... or https://..."
                            className="w-full min-h-[38px] p-2 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                          <select
                            value=""
                            onChange={(e) =>
                              e.target.value &&
                              setEditingArticle({ ...editingArticle, imageUrl: e.target.value })
                            }
                            className="w-full min-h-[34px] px-2 py-1 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="">Pick Image from Media Library...</option>
                            {mediaAssets
                              .filter((m) => !m.mediaType || m.mediaType === 'image')
                              .map((m) => (
                                <option key={m.id} value={m.url}>
                                  {m.title}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold">Video Dispatch (MP4 / WebM / URL)</label>
                            <label className="inline-flex items-center gap-1 text-[#0D47FF] font-semibold hover:underline cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{composerUploading === 'video' ? 'Uploading...' : 'Upload Video'}</span>
                              <input
                                type="file"
                                accept="video/*"
                                onChange={(e) => void handleComposerMediaUpload(e, 'video')}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <input
                            type="text"
                            placeholder="/uploads/... or https://.../dispatch-video.mp4"
                            value={editingArticle.videoUrl || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, videoUrl: e.target.value })
                            }
                            className="w-full min-h-[38px] p-2 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                          <select
                            value=""
                            onChange={(e) =>
                              e.target.value &&
                              setEditingArticle({ ...editingArticle, videoUrl: e.target.value })
                            }
                            className="w-full min-h-[34px] px-2 py-1 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="">Pick Video from Media Library...</option>
                            {mediaAssets
                              .filter((m) => m.mediaType === 'video')
                              .map((m) => (
                                <option key={m.id} value={m.url}>
                                  {m.title}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold">Audio Briefing (MP3 / WAV / M4A)</label>
                            <label className="inline-flex items-center gap-1 text-[#0D47FF] font-semibold hover:underline cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{composerUploading === 'audio' ? 'Uploading...' : 'Upload Audio'}</span>
                              <input
                                type="file"
                                accept="audio/*"
                                onChange={(e) => void handleComposerMediaUpload(e, 'audio')}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <input
                            type="text"
                            placeholder="/uploads/... or https://.../audio-briefing.mp3"
                            value={editingArticle.audioUrl || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, audioUrl: e.target.value })
                            }
                            className="w-full min-h-[38px] p-2 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                          <select
                            value=""
                            onChange={(e) =>
                              e.target.value &&
                              setEditingArticle({ ...editingArticle, audioUrl: e.target.value })
                            }
                            className="w-full min-h-[34px] px-2 py-1 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="">Pick Audio from Media Library...</option>
                            {mediaAssets
                              .filter((m) => m.mediaType === 'audio')
                              .map((m) => (
                                <option key={m.id} value={m.url}>
                                  {m.title}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold">PDF Dossier Attachment</label>
                            <label className="inline-flex items-center gap-1 text-[#E1262D] font-semibold hover:underline cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{composerUploading === 'pdf' ? 'Uploading...' : 'Upload PDF'}</span>
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                onChange={(e) => void handleComposerMediaUpload(e, 'pdf')}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="/uploads/... or https://.../report.pdf"
                              value={editingArticle.pdfUrl || ''}
                              onChange={(e) =>
                                setEditingArticle({ ...editingArticle, pdfUrl: e.target.value })
                              }
                              className="w-full min-h-[38px] p-2 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                            />
                            <input
                              type="text"
                              placeholder="PDF Dossier Label"
                              value={editingArticle.pdfTitle || ''}
                              onChange={(e) =>
                                setEditingArticle({ ...editingArticle, pdfTitle: e.target.value })
                              }
                              className="w-full min-h-[38px] p-2 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                            />
                          </div>
                          <select
                            value=""
                            onChange={(e) => {
                              const picked = mediaAssets.find((m) => m.url === e.target.value);
                              if (picked) {
                                setEditingArticle({
                                  ...editingArticle,
                                  pdfUrl: picked.url,
                                  pdfTitle: editingArticle.pdfTitle || picked.title,
                                });
                              }
                            }}
                            className="w-full min-h-[34px] px-2 py-1 rounded bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="">Pick PDF from Media Library...</option>
                            {mediaAssets
                              .filter((m) => m.mediaType === 'pdf')
                              .map((m) => (
                                <option key={m.id} value={m.url}>
                                  {m.title}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold mb-1">Executive Summary / Excerpt</label>
                        <textarea
                          rows={2}
                          required
                          value={editingArticle.excerpt || ''}
                          onChange={(e) =>
                            setEditingArticle({ ...editingArticle, excerpt: e.target.value })
                          }
                          className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold">
                            Full Dispatch Copy (separate paragraphs with blank line)
                          </label>
                          <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                            {composerWordCount} words · {composerReadMinutes} min read
                          </span>
                        </div>
                        <textarea
                          rows={7}
                          required
                          value={editingArticle.content || ''}
                          onChange={(e) =>
                            setEditingArticle({ ...editingArticle, content: e.target.value })
                          }
                          className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-sans"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-5 pt-1">
                        {(
                          [
                            { key: 'isBreaking', label: 'Breaking News' },
                            { key: 'isTrending', label: 'Trending Now' },
                            { key: 'isFeatured', label: 'Hero Slider Featured' },
                            { key: 'isEditorsPick', label: "Editor's Pick" },
                            { key: 'isSpecialReport', label: 'Special Report' },
                          ] as const
                        ).map((flag) => (
                          <label key={flag.key} className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(editingArticle[flag.key])}
                              onChange={(e) =>
                                setEditingArticle({
                                  ...editingArticle,
                                  [flag.key]: e.target.checked,
                                })
                              }
                            />
                            <span>{flag.label}</span>
                          </label>
                        ))}
                      </div>

                      {/* Editorial Tags Selector */}
                      <div className="pt-2 space-y-2 border-t border-neutral-100 dark:border-neutral-800">
                        <div className="flex items-center justify-between gap-2">
                          <label className="font-semibold flex items-center gap-1.5">
                            <Tags className="w-3.5 h-3.5 text-[#0D47FF]" />
                            <span>Story Tags ({(editingArticle.tags || []).length})</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={customTagInput}
                              onChange={(e) => setCustomTagInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const cleaned = customTagInput.trim();
                                  if (cleaned) {
                                    setEditingArticle((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            tags: Array.from(new Set([...(prev.tags || []), cleaned])),
                                          }
                                        : prev
                                    );
                                    setCustomTagInput('');
                                  }
                                }
                              }}
                              placeholder="Add custom tag..."
                              className="min-h-[32px] px-2.5 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const cleaned = customTagInput.trim();
                                if (!cleaned) return;
                                setEditingArticle((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        tags: Array.from(new Set([...(prev.tags || []), cleaned])),
                                      }
                                    : prev
                                );
                                setCustomTagInput('');
                              }}
                              className="min-h-[32px] px-2.5 py-1 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from(
                            new Set([
                              ...managedTags.map((t) => t.name),
                              ...(editingArticle.tags || []),
                            ])
                          ).map((tagName) => {
                            const selected = (editingArticle.tags || []).includes(tagName);
                            return (
                              <button
                                key={tagName}
                                type="button"
                                onClick={() =>
                                  setEditingArticle((prev) => {
                                    if (!prev) return prev;
                                    const current = prev.tags || [];
                                    return {
                                      ...prev,
                                      tags: current.includes(tagName)
                                        ? current.filter((x) => x !== tagName)
                                        : [...current, tagName],
                                    };
                                  })
                                }
                                className={`px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#0D47FF] border-[#0D47FF] text-white'
                                    : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                                }`}
                              >
                                #{tagName}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  {/* SEO, Schema & Google Snippet Preview Fields */}
                  {canEditSeoFields && (
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#0D47FF] font-bold">
                          Technical SEO, Schema &amp; AI GEO Metadata
                        </div>
                        <span className="font-mono text-[10px] text-neutral-500">
                          Google News &amp; LLM Citation Ready
                        </span>
                      </div>

                      {/* Live SERP Preview */}
                      <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-1">
                        <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 truncate">
                          https://iconpostbd.news/article/{editingArticle.slug || 'auto-generated-slug'}
                        </div>
                        <div className="text-sm font-semibold text-blue-700 dark:text-blue-400 truncate">
                          {editingArticle.seoTitle?.trim() || editingArticle.title || 'Article SEO Title'}
                        </div>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2">
                          {editingArticle.seoDescription?.trim() ||
                            editingArticle.excerpt ||
                            'Concise search summary for Google Discover & AI citations.'}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="font-semibold">SEO Meta Title</label>
                            <span
                              className={`font-mono text-[10px] tabular-nums ${
                                (editingArticle.seoTitle || '').length > 60
                                  ? 'text-amber-600'
                                  : 'text-neutral-400'
                              }`}
                            >
                              {(editingArticle.seoTitle || '').length}/60
                            </span>
                          </div>
                          <input
                            type="text"
                            value={editingArticle.seoTitle || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, seoTitle: e.target.value })
                            }
                            placeholder="Under 60 characters for Google News"
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Schema.org News Type</label>
                          <select
                            value={editingArticle.schemaType || 'NewsArticle'}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                schemaType: e.target.value as SchemaNewsType,
                              })
                            }
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="NewsArticle">NewsArticle (Standard)</option>
                            <option value="ReportageNewsArticle">ReportageNewsArticle</option>
                            <option value="AnalysisNewsArticle">AnalysisNewsArticle</option>
                            <option value="OpinionNewsArticle">OpinionNewsArticle</option>
                            <option value="LiveBlogPosting">LiveBlogPosting</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold">SEO Meta Description</label>
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              (editingArticle.seoDescription || '').length > 160
                                ? 'text-amber-600'
                                : 'text-neutral-400'
                            }`}
                          >
                            {(editingArticle.seoDescription || '').length}/160
                          </span>
                        </div>
                        <input
                          type="text"
                          value={editingArticle.seoDescription || ''}
                          onChange={(e) =>
                            setEditingArticle({ ...editingArticle, seoDescription: e.target.value })
                          }
                          placeholder="120-160 character Discover snippet"
                          className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="font-semibold">OG Social Image URL</label>
                            <label className="inline-flex items-center gap-1 text-[#0D47FF] font-semibold hover:underline cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{composerUploading === 'ogImage' ? 'Uploading...' : 'Upload'}</span>
                              <input
                                type="file"
                                accept="image/*,.ico,.jfif,.svg"
                                onChange={(e) => void handleComposerMediaUpload(e, 'ogImage')}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <input
                            type="text"
                            value={editingArticle.ogImageUrl || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, ogImageUrl: e.target.value })
                            }
                            placeholder="Optional dedicated OpenGraph image"
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Canonical URL</label>
                          <input
                            type="url"
                            value={editingArticle.canonicalUrl || ''}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, canonicalUrl: e.target.value })
                            }
                            placeholder="https://iconpostbd.news/article/..."
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                        <div>
                          <label className="block font-semibold mb-1">Focus Keywords (comma separated)</label>
                          <input
                            type="text"
                            value={(editingArticle.focusKeywords || []).join(', ')}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                focusKeywords: e.target.value
                                  .split(',')
                                  .map((k) => k.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="Bangladesh economy, export growth, central bank"
                            className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <label className="inline-flex items-center gap-2 cursor-pointer pt-5">
                          <input
                            type="checkbox"
                            checked={Boolean(editingArticle.noIndex)}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, noIndex: e.target.checked })
                            }
                          />
                          <span>NoIndex (hide from search engines &amp; AI bots)</span>
                        </label>
                      </div>

                      <div>
                        <label className="block font-semibold mb-1">AI Citation Executive Summary (GEO)</label>
                        <textarea
                          rows={2}
                          value={editingArticle.aiSummary || ''}
                          onChange={(e) =>
                            setEditingArticle({ ...editingArticle, aiSummary: e.target.value })
                          }
                          placeholder="Concise citation-friendly summary for ChatGPT, Gemini, Claude & Grok"
                          className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                      </div>
                    </div>
                  )}
                  </div>

                  {composerSplitPreview && (
                    <aside className="xl:col-span-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-5 space-y-3 xl:sticky xl:top-4">
                      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider font-bold text-[#E1262D]">
                          Live Reader Preview
                        </span>
                        <span className="font-mono text-[10px] text-neutral-500">
                          {editingArticle.category || 'National'} · {composerReadMinutes} min read
                        </span>
                      </div>
                      {editingArticle.imageUrl && (
                        <img
                          src={editingArticle.imageUrl}
                          alt={editingArticle.title || 'Preview'}
                          className="w-full h-44 object-cover rounded border border-neutral-200 dark:border-neutral-800"
                        />
                      )}
                      <h4 className="font-display text-xl font-black leading-snug">
                        {editingArticle.title || 'Untitled Dispatch'}
                      </h4>
                      {editingArticle.subtitle && (
                        <p className="text-sm text-neutral-600 dark:text-neutral-300 font-medium">
                          {editingArticle.subtitle}
                        </p>
                      )}
                      <p className="text-xs italic text-neutral-500 border-y border-neutral-200 dark:border-neutral-800 py-2">
                        {editingArticle.excerpt || 'Executive summary will appear here.'}
                      </p>
                      {(editingArticle.tags || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {(editingArticle.tags || []).map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 font-mono text-[10px]"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="space-y-2 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300 max-h-60 overflow-y-auto pr-1">
                        {(editingArticle.content || 'Full dispatch copy will stream here...')
                          .split(/\n{2,}/)
                          .map((p, idx) => (
                            <p key={idx}>{p}</p>
                          ))}
                      </div>
                    </aside>
                  )}
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={savingArticle || composerUploading !== null}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[40px] bg-[#E1262D] hover:bg-[#c51e24] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingArticle ? 'Saving Dispatch...' : 'Save Dispatch'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Search + Flag Filter + Bulk Actions Bar */}
              <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={deskSearch}
                      onChange={(e) => setDeskSearch(e.target.value)}
                      placeholder="Search posts by headline, author, or category..."
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                  </div>
                  <select
                    aria-label="Filter by feature flag"
                    value={deskFlagFilter}
                    onChange={(e) =>
                      setDeskFlagFilter(
                        e.target.value as
                          | 'all'
                          | 'isBreaking'
                          | 'isTrending'
                          | 'isFeatured'
                          | 'isEditorsPick'
                          | 'isSpecialReport'
                      )
                    }
                    className="min-h-[38px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                  >
                    <option value="all">All Feature Flags</option>
                    <option value="isBreaking">Breaking Only</option>
                    <option value="isTrending">Trending Only</option>
                    <option value="isFeatured">Hero Featured</option>
                    <option value="isEditorsPick">Editor&apos;s Pick</option>
                    <option value="isSpecialReport">Special Report</option>
                  </select>
                </div>

                {selectedArticleIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 bg-neutral-100 dark:bg-neutral-800 px-3 py-1.5 rounded">
                    <span className="font-mono text-[11px] font-bold tabular-nums">
                      {selectedArticleIds.length} selected:
                    </span>
                    {permissions.canPublish && (
                      <button
                        type="button"
                        disabled={bulkOpLoading}
                        onClick={() => void handleBulkAction('publish')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Publish
                      </button>
                    )}
                    {(permissions.canEditAll || permissions.canWriteDraft) && (
                      <button
                        type="button"
                        disabled={bulkOpLoading}
                        onClick={() => void handleBulkAction('draft')}
                        className="px-2.5 py-1 rounded bg-neutral-700 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Move to Draft
                      </button>
                    )}
                    {permissions.canPublish && (
                      <button
                        type="button"
                        disabled={bulkOpLoading}
                        onClick={() => void handleBulkAction('archive')}
                        className="px-2.5 py-1 rounded bg-amber-600 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Archive
                      </button>
                    )}
                    {(permissions.canEditAll || permissions.canPublish) && (
                      <>
                        <button
                          type="button"
                          disabled={bulkOpLoading}
                          onClick={() => void handleBulkAction('hide')}
                          className="px-2.5 py-1 rounded bg-slate-600 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Hide
                        </button>
                        <button
                          type="button"
                          disabled={bulkOpLoading}
                          onClick={() => void handleBulkAction('unhide')}
                          className="px-2.5 py-1 rounded bg-sky-600 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Unhide
                        </button>
                      </>
                    )}
                    {deskStatusFilter === 'trashed' && permissions.canEditAll && (
                      <button
                        type="button"
                        disabled={bulkOpLoading}
                        onClick={() => void handleBulkAction('restore')}
                        className="px-2.5 py-1 rounded bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Restore
                      </button>
                    )}
                    {permissions.canEditAll && deskStatusFilter !== 'trashed' && (
                      <button
                        type="button"
                        disabled={bulkOpLoading}
                        onClick={() => void handleBulkAction('trash')}
                        className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Move to Trash
                      </button>
                    )}
                    {permissions.canEditAll && (
                      <button
                        type="button"
                        disabled={bulkOpLoading}
                        onClick={() => void handleBulkAction('delete')}
                        className="px-2.5 py-1 rounded bg-[#E1262D] text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Delete Forever
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Posts Registry Table */}
              <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 font-mono uppercase text-[10px] text-neutral-500">
                    <tr>
                      <th className="p-3.5 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all CMS posts"
                          disabled={selectableVisibleCmsIds.length === 0}
                          checked={
                            selectableVisibleCmsIds.length > 0 &&
                            selectableVisibleCmsIds.every((id) => selectedArticleIds.includes(id))
                          }
                          onChange={(e) =>
                            setSelectedArticleIds(e.target.checked ? selectableVisibleCmsIds : [])
                          }
                        />
                      </th>
                      <th className="p-3.5">Headline</th>
                      <th className="p-3.5">Section</th>
                      <th className="p-3.5">Author / Source</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Views / Likes</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {filteredDeskArticles.slice(0, 45).map((art) => {
                      const isLiveWire = art.id.startsWith('live-') || art.id.startsWith('newsapi-');
                      const isOwnArticle = Boolean(
                        art.authorId &&
                          (art.authorId === staffProfile?.id ||
                            art.authorId === user?.uid ||
                            (adminToken && art.authorId === 'admin-desk'))
                      );
                      const canEditThisRow = Boolean(
                        permissions.canEditAll ||
                          (permissions.canWriteDraft && (isLiveWire || isOwnArticle)) ||
                          (permissions.canProofread && !isLiveWire) ||
                          (permissions.canManageSeo && !isLiveWire)
                      );
                      const checked = selectedArticleIds.includes(art.id);
                      const rowViews = Math.max(art.views || 0, analytics.articleViews[art.id] || 0);
                      return (
                        <tr key={art.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                          <td className="p-3.5">
                            {!isLiveWire && (
                              <input
                                type="checkbox"
                                aria-label={`Select ${art.title}`}
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedArticleIds((prev) =>
                                    e.target.checked
                                      ? [...prev, art.id]
                                      : prev.filter((id) => id !== art.id)
                                  )
                                }
                              />
                            )}
                          </td>
                          <td className="p-3.5 max-w-md">
                            <button
                              type="button"
                              onClick={() => openArticle(art)}
                              className="font-bold text-neutral-900 dark:text-white hover:text-[#E1262D] text-left cursor-pointer line-clamp-1"
                            >
                              {art.title}
                            </button>
                            {art.subtitle && (
                              <div className="text-[11px] text-neutral-500 line-clamp-1">
                                {art.subtitle}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 font-mono text-[11px] whitespace-nowrap">{art.category}</td>
                          <td className="p-3.5 text-[11px] text-neutral-500 whitespace-nowrap">
                            {isLiveWire ? `Wire · ${art.sourceName || art.authorName}` : art.authorName}
                          </td>
                          <td className="p-3.5 font-mono text-[11px] uppercase font-bold whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={
                                  art.status === 'trashed'
                                    ? 'text-rose-600'
                                    : art.status === 'published'
                                      ? 'text-emerald-600'
                                      : 'text-[#0D47FF] dark:text-sky-400'
                                }
                              >
                                {art.status.replace('_', ' ')}
                              </span>
                              {art.isHidden && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-[9px]">
                                  HIDDEN
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 text-right font-mono text-[11px] text-neutral-500 tabular-nums whitespace-nowrap">
                            {rowViews} / {art.likesCount || 0}
                          </td>
                          <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openArticle(art)}
                              title="Preview article"
                              className="text-neutral-500 hover:text-[#0D47FF] cursor-pointer align-middle"
                            >
                              <Eye className="w-3.5 h-3.5 inline" />
                            </button>
                            {canEditThisRow && (
                              <button
                                type="button"
                                onClick={() => void handleEditExistingArticle(art)}
                                className="text-neutral-700 dark:text-neutral-200 hover:text-[#E1262D] font-semibold cursor-pointer"
                              >
                                {isLiveWire ? 'Import & Edit' : 'Edit'}
                              </button>
                            )}
                            {!isLiveWire && permissions.canWriteDraft && (
                              <button
                                type="button"
                                onClick={() => void handleCloneToDraft(art)}
                                title="Duplicate post as a new draft"
                                className="text-neutral-500 hover:text-[#0D47FF] cursor-pointer align-middle"
                              >
                                <Copy className="w-3.5 h-3.5 inline" />
                              </button>
                            )}
                            {!isLiveWire &&
                              (permissions.canEditAll || permissions.canPublish) &&
                              art.status !== 'trashed' && (
                                <button
                                  type="button"
                                  onClick={() => void toggleHideArticle(art)}
                                  title={art.isHidden ? 'Unhide post' : 'Hide post from public'}
                                  className="text-neutral-500 hover:text-amber-600 cursor-pointer align-middle"
                                >
                                  {art.isHidden ? (
                                    <Eye className="w-3.5 h-3.5 inline text-amber-500" />
                                  ) : (
                                    <EyeOff className="w-3.5 h-3.5 inline" />
                                  )}
                                </button>
                              )}
                            {!isLiveWire &&
                              permissions.canWriteDraft &&
                              art.status === 'draft' &&
                              (permissions.canEditAll || isOwnArticle) && (
                                <button
                                  type="button"
                                  onClick={() => void transitionArticleStatus(art, 'in_review')}
                                  className="text-[#0D47FF] font-semibold hover:underline cursor-pointer"
                                >
                                  Submit Review
                                </button>
                              )}
                            {!isLiveWire &&
                              permissions.canProofread &&
                              (art.status === 'in_review' || art.status === 'draft') && (
                                <button
                                  type="button"
                                  onClick={() => void transitionArticleStatus(art, 'proofread')}
                                  className="text-amber-600 font-bold hover:underline cursor-pointer"
                                >
                                  Mark Proofread
                                </button>
                              )}
                            {!isLiveWire &&
                              permissions.canPublish &&
                              art.status !== 'published' &&
                              art.status !== 'trashed' && (
                                <button
                                  type="button"
                                  onClick={() => void transitionArticleStatus(art, 'published')}
                                  className="text-emerald-600 font-bold hover:underline cursor-pointer"
                                >
                                  Publish
                                </button>
                              )}
                            {!isLiveWire &&
                              (permissions.canEditAll || permissions.canPublish) &&
                              (art.status === 'trashed' || art.status === 'archived') && (
                                <button
                                  type="button"
                                  onClick={() => void restoreArticle(art)}
                                  className="inline-flex items-center gap-1 text-emerald-600 font-bold hover:underline cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Restore</span>
                                </button>
                              )}
                            {!isLiveWire &&
                              permissions.canEditAll &&
                              art.status !== 'trashed' && (
                                <button
                                  type="button"
                                  onClick={() => void softDeleteArticle(art)}
                                  title="Move post to Trash"
                                  aria-label={`Move ${art.title} to Trash`}
                                  className="text-neutral-400 hover:text-amber-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              )}
                            {!isLiveWire &&
                              permissions.canEditAll &&
                              art.status === 'trashed' && (
                                <button
                                  type="button"
                                  onClick={() => void deleteArticle(art.id)}
                                  title="Delete permanently"
                                  aria-label={`Permanently delete ${art.title}`}
                                  className="text-rose-500 hover:text-[#E1262D] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: WIRE FEEDS, CATEGORIES & TAGS TAXONOMY */}
          {activeTab === 'wires' && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Managed Categories CRUD */}
                <div className="xl:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Tag className="w-4 h-4 text-[#0D47FF]" />
                      <span>Editorial Categories ({managedCategories.length})</span>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-400 uppercase">
                      Live Published Story Distribution
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                    {managedCategories.map((cat) => {
                      const storyCount =
                        categoryCounts.find(([name]) => name === cat.name)?.[1] || 0;
                      return (
                        <div
                          key={cat.id}
                          className="p-3 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: cat.accentColor || '#0D47FF' }}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{cat.name}</div>
                              <div className="font-mono text-[10px] text-neutral-500 truncate">
                                /{cat.slug} · {storyCount} stories
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!permissions.canConfigureSettings && !permissions.canEditAll}
                              onClick={() =>
                                void saveManagedCategories(
                                  managedCategories.map((c) =>
                                    c.id === cat.id ? { ...c, visible: c.visible === false } : c
                                  )
                                )
                              }
                              aria-label={cat.visible === false ? 'Show category' : 'Hide category'}
                              className="p-1.5 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
                            >
                              {cat.visible === false ? (
                                <EyeOff className="w-3.5 h-3.5 text-neutral-400" />
                              ) : (
                                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={
                                managedCategories.length <= 1 ||
                                (!permissions.canConfigureSettings && !permissions.canEditAll)
                              }
                              onClick={() =>
                                void saveManagedCategories(
                                  managedCategories.filter((c) => c.id !== cat.id)
                                )
                              }
                              aria-label={`Delete category ${cat.name}`}
                              className="p-1.5 rounded text-neutral-400 hover:text-[#E1262D] cursor-pointer disabled:opacity-30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(permissions.canConfigureSettings || permissions.canEditAll) && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = newCatName.trim();
                        if (!name) return;
                        const slug = name
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '');
                        void saveManagedCategories([
                          ...managedCategories,
                          {
                            id: `cat-${Date.now()}`,
                            name,
                            slug: slug || `cat-${Date.now()}`,
                            description: newCatDesc.trim() || undefined,
                            accentColor: newCatColor,
                            orderIndex: managedCategories.length,
                            visible: true,
                          },
                        ]);
                        setNewCatName('');
                        setNewCatDesc('');
                      }}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800"
                    >
                      <input
                        type="text"
                        required
                        placeholder="New category name"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="sm:col-span-5 min-h-[38px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                      <input
                        type="text"
                        placeholder="Short desk note (optional)"
                        value={newCatDesc}
                        onChange={(e) => setNewCatDesc(e.target.value)}
                        className="sm:col-span-4 min-h-[38px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                      <input
                        type="color"
                        aria-label="Category accent color"
                        value={newCatColor}
                        onChange={(e) => setNewCatColor(e.target.value)}
                        className="sm:col-span-1 h-[38px] w-full rounded cursor-pointer"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 min-h-[38px] px-3 py-1.5 bg-[#0D47FF] text-white font-bold rounded cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  )}
                </div>

                {/* Managed Tags Registry */}
                <div className="xl:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Tags className="w-4 h-4 text-[#E1262D]" />
                      <span>Editorial Tags Registry ({managedTags.length})</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-72 overflow-y-auto content-start">
                    {managedTags.map((tag) => (
                      <div
                        key={tag.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: tag.color || '#E1262D' }}
                        />
                        <span className="font-semibold">#{tag.name}</span>
                        {(permissions.canConfigureSettings || permissions.canEditAll) && (
                          <button
                            type="button"
                            onClick={() =>
                              void saveManagedTags(managedTags.filter((t) => t.id !== tag.id))
                            }
                            aria-label={`Remove tag ${tag.name}`}
                            className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {(permissions.canConfigureSettings || permissions.canEditAll) && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = newTagName.trim();
                        if (!name) return;
                        const slug = name
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '');
                        void saveManagedTags([
                          ...managedTags,
                          {
                            id: `tag-${Date.now()}`,
                            name,
                            slug: slug || `tag-${Date.now()}`,
                            color: newTagColor,
                          },
                        ]);
                        setNewTagName('');
                      }}
                      className="flex items-center gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800"
                    >
                      <input
                        type="text"
                        required
                        placeholder="New tag (e.g. Budget 2026)"
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                      <input
                        type="color"
                        aria-label="Tag color"
                        value={newTagColor}
                        onChange={(e) => setNewTagColor(e.target.value)}
                        className="w-10 h-[38px] rounded cursor-pointer shrink-0"
                      />
                      <button
                        type="submit"
                        className="min-h-[38px] px-3 py-1.5 bg-[#E1262D] text-white font-bold rounded cursor-pointer"
                      >
                        Add Tag
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Managed Topics & Trends Registry */}
              <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Flame className="w-4 h-4 text-[#E1262D]" />
                    <span>Managed Topics &amp; Trending Desks ({managedTopics.length})</span>
                  </div>
                  <span className="font-mono text-[10px] text-neutral-400 uppercase">
                    Controls Topic Hub Pills &amp; Trend Ranking Priority
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
                  {managedTopics.map((topic) => (
                    <div
                      key={topic.id}
                      className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: topic.accentColor || '#E1262D' }}
                          />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{topic.name}</div>
                            <div className="text-[10px] font-mono text-neutral-500 truncate">
                              /{topic.slug} · Score {topic.rankScore ?? 50}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!permissions.canConfigureSettings && !permissions.canEditAll}
                            onClick={() =>
                              void saveManagedTopics(
                                managedTopics.map((t) =>
                                  t.id === topic.id ? { ...t, isTrending: !t.isTrending } : t
                                )
                              )
                            }
                            title="Toggle Trending badge"
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 ${
                              topic.isTrending
                                ? 'bg-[#E1262D] text-white'
                                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                            }`}
                          >
                            {topic.isTrending ? 'TRENDING' : 'NORMAL'}
                          </button>
                          <button
                            type="button"
                            disabled={!permissions.canConfigureSettings && !permissions.canEditAll}
                            onClick={() =>
                              void saveManagedTopics(
                                managedTopics.map((t) =>
                                  t.id === topic.id ? { ...t, visible: t.visible === false } : t
                                )
                              )
                            }
                            aria-label={topic.visible === false ? 'Show topic' : 'Hide topic'}
                            className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
                          >
                            {topic.visible === false ? (
                              <EyeOff className="w-3.5 h-3.5 text-neutral-400" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={
                              managedTopics.length <= 1 ||
                              (!permissions.canConfigureSettings && !permissions.canEditAll)
                            }
                            onClick={() =>
                              void saveManagedTopics(managedTopics.filter((t) => t.id !== topic.id))
                            }
                            aria-label={`Delete topic ${topic.name}`}
                            className="p-1 rounded text-neutral-400 hover:text-[#E1262D] cursor-pointer disabled:opacity-30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {topic.description && (
                        <div className="text-[11px] text-neutral-500 line-clamp-1">
                          {topic.description}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {(permissions.canConfigureSettings || permissions.canEditAll) && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const name = newTopicName.trim();
                      if (!name) return;
                      const slug = name
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '');
                      const nextTopic: ManagedTopic = {
                        id: `topic-${Date.now()}`,
                        name,
                        slug: slug || `topic-${Date.now()}`,
                        description: newTopicDesc.trim() || undefined,
                        accentColor: newTopicColor,
                        isTrending: newTopicTrending,
                        rankScore: newTopicRank,
                        orderIndex: managedTopics.length,
                        visible: true,
                      };
                      void saveManagedTopics([...managedTopics, nextTopic]);
                      setNewTopicName('');
                      setNewTopicDesc('');
                    }}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800 items-center"
                  >
                    <input
                      type="text"
                      required
                      placeholder="New Topic (e.g. Budget 2026, Padma Trade)"
                      value={newTopicName}
                      onChange={(e) => setNewTopicName(e.target.value)}
                      className="sm:col-span-3 min-h-[38px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                    <input
                      type="text"
                      placeholder="Short description (optional)"
                      value={newTopicDesc}
                      onChange={(e) => setNewTopicDesc(e.target.value)}
                      className="sm:col-span-3 min-h-[38px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                    <div className="sm:col-span-2 flex items-center gap-2 px-2">
                      <span className="font-mono text-[10px] text-neutral-500">Rank:</span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={newTopicRank}
                        onChange={(e) => setNewTopicRank(Number(e.target.value) || 80)}
                        className="w-16 min-h-[38px] px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 tabular-nums"
                      />
                    </div>
                    <label className="sm:col-span-2 inline-flex items-center gap-1.5 cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={newTopicTrending}
                        onChange={(e) => setNewTopicTrending(e.target.checked)}
                      />
                      <span>Trending</span>
                    </label>
                    <input
                      type="color"
                      aria-label="Topic color"
                      value={newTopicColor}
                      onChange={(e) => setNewTopicColor(e.target.value)}
                      className="sm:col-span-1 h-[38px] w-full rounded cursor-pointer"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-1 min-h-[38px] px-3 py-1.5 bg-[#0D47FF] text-white font-bold rounded cursor-pointer"
                    >
                      Add
                    </button>
                  </form>
                )}
              </div>

              <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Rss className="w-4 h-4 text-[#E1262D]" />
                    <span>Authorized Journalism RSS &amp; Wire Feeds ({rssFeeds.length})</span>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {rssFeeds.map((feed) => (
                    <div
                      key={feed.id}
                      className="p-3 rounded border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{feed.name}</div>
                        <div className="text-[10px] font-mono text-neutral-500 truncate">
                          {feed.category}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!permissions.canConfigureSettings && !permissions.canEditAll}
                          onClick={() =>
                            void saveRssFeeds(
                              rssFeeds.map((f) => (f.id === feed.id ? { ...f, enabled: !f.enabled } : f))
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                            feed.enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                          }`}
                        >
                          {feed.enabled ? 'LIVE' : 'OFF'}
                        </button>
                        {(permissions.canConfigureSettings || permissions.canEditAll) && (
                          <button
                            type="button"
                            disabled={rssFeeds.length <= 1}
                            onClick={() =>
                              void saveRssFeeds(rssFeeds.filter((f) => f.id !== feed.id))
                            }
                            aria-label={`Delete feed ${feed.name}`}
                            title="Remove wire feed"
                            className="p-1 rounded text-neutral-400 hover:text-[#E1262D] cursor-pointer disabled:opacity-30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {(permissions.canConfigureSettings || permissions.canEditAll) && (
                  <form
                    onSubmit={handleAddRssFeed}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800"
                  >
                    <input
                      type="text"
                      placeholder="Feed Source Name"
                      value={newFeedName}
                      onChange={(e) => setNewFeedName(e.target.value)}
                      className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                    <input
                      type="url"
                      placeholder="https://feeds.bbci.co.uk/news/..."
                      value={newFeedUrl}
                      onChange={(e) => setNewFeedUrl(e.target.value)}
                      className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 sm:col-span-2"
                    />
                    <div className="flex gap-2">
                      <select
                        value={newFeedCat}
                        onChange={(e) => setNewFeedCat(e.target.value as CategoryName)}
                        className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex-1"
                      >
                        {categoryOptions.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 py-2 bg-[#0D47FF] text-white font-bold rounded cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* TAB: UNLIMITED PAGES & VISUAL DRAG-AND-DROP BUILDER */}
          {activeTab === 'pages' && permissions.canManagePages && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    Unlimited Custom Pages ({pages.length})
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Create unlimited custom pages with Drag &amp; Drop layout blocks, responsive previews, AI page scaffolding, Page SEO metadata, and revision history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setBuilderPage({
                      isNew: true,
                      page: {
                        id: `page-${Date.now()}`,
                        title: 'Special Edition Page',
                        slug: `page-${Date.now().toString().slice(-5)}`,
                        status: 'published',
                        showInHeader: true,
                        showInFooter: true,
                        blocks: [],
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#E1262D] hover:bg-[#c51e24] text-white text-xs font-bold rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Page in Drag &amp; Drop Builder</span>
                </button>
              </div>

              {pages.length === 0 ? (
                <div className="p-10 text-center bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] space-y-3">
                  <Layout className="w-8 h-8 text-neutral-400 mx-auto" />
                  <p className="text-sm font-semibold">No custom pages built yet</p>
                  <p className="text-xs text-neutral-500">
                    Click &ldquo;Create Page in Drag &amp; Drop Builder&rdquo; to launch About, Contact, Special Coverage, or Partner pages.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {pages.map((p) => (
                    <div
                      key={p.id}
                      className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 flex flex-col justify-between gap-4 text-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase font-bold text-[#0D47FF] dark:text-sky-400">
                            {p.status} · {p.blocks.length} blocks
                          </span>
                          <span className="font-mono text-[10px] text-neutral-400">/?page={p.slug}</span>
                        </div>
                        <h4 className="font-display text-lg font-bold mt-1">{p.title}</h4>
                        <p className="text-neutral-500 mt-1 line-clamp-2">
                          {p.description || 'Custom block-built editorial page.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openCustomPage(p.slug)}
                            className="px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-neutral-800 font-semibold hover:text-[#E1262D] cursor-pointer"
                          >
                            View Live
                          </button>
                          <button
                            type="button"
                            onClick={() => setBuilderPage({ page: p, isNew: false })}
                            className="px-2.5 py-1.5 rounded bg-[#0D47FF] text-white font-bold cursor-pointer"
                          >
                            Edit Blocks
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void savePage(
                                {
                                  ...p,
                                  id: `page-${Date.now()}`,
                                  slug: `${p.slug}-copy-${Math.floor(Date.now() / 1000) % 1000}`,
                                  title: `${p.title} (Copy)`,
                                  status: 'draft',
                                  showInHeader: false,
                                  showInFooter: false,
                                },
                                true
                              )
                            }
                            title="Duplicate page as draft"
                            className="px-2 py-1.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#0D47FF] text-neutral-600 dark:text-neutral-300 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void deletePage(p.id)}
                          aria-label={`Delete ${p.title}`}
                          className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: HOMEPAGE SECTION CUSTOMIZER */}
          {activeTab === 'sections' && permissions.canCustomizeSite && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-bold">
                    Homepage Section Stack (Drag &amp; Drop)
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        isSectionsDirtyRef.current = true;
                        setLocalSections(DEFAULT_HOMEPAGE_SECTIONS);
                        setSelectedSecId(DEFAULT_HOMEPAGE_SECTIONS[0]?.id || '');
                        pushToast('Sections Reset', 'Default homepage stack loaded. Click Save to publish.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] border border-neutral-300 dark:border-neutral-700 hover:border-[#0D47FF] font-semibold rounded cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Defaults</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await saveHomepageSections(localSections);
                        if (ok) isSectionsDirtyRef.current = false;
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#E1262D] hover:bg-[#c51e24] text-white font-bold rounded cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Homepage Layout</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {localSections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      draggable
                      onDragStart={() => setDragSecIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragSecIdx !== null) moveSection(dragSecIdx, idx);
                        setDragSecIdx(null);
                      }}
                      onClick={() => setSelectedSecId(sec.id)}
                      className={`p-3.5 rounded-md bg-white dark:bg-neutral-900 border flex items-center justify-between gap-3 cursor-pointer ${
                        selectedSec?.id === sec.id
                          ? 'border-[#E1262D] ring-2 ring-[#E1262D]/20'
                          : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GripVertical className="w-4 h-4 text-neutral-400 cursor-grab shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold truncate">{sec.title}</div>
                          <div className="text-[10px] font-mono text-neutral-400">
                            {sec.sectionType} · {sec.visible ? 'Visible' : 'Hidden'}
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            isSectionsDirtyRef.current = true;
                            setLocalSections((prev) =>
                              prev.map((s) => (s.id === sec.id ? { ...s, visible: !s.visible } : s))
                            );
                          }}
                          aria-label={sec.visible ? 'Hide section' : 'Show section'}
                          className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          {sec.visible ? (
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-neutral-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, idx - 1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, idx + 1)}
                          disabled={idx === localSections.length - 1}
                          className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeHomepageSection(sec.id)}
                          className="p-1.5 rounded text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
                  <div className="font-bold">Add Homepage Section</div>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { type: 'live_news', label: '+ Live News' },
                        { type: 'global_newspapers', label: '+ Global Newspapers' },
                        { type: 'markets_commodities_pulse', label: '+ Markets & Famous Topics Hub' },
                        { type: 'trending_now', label: '+ Trending Now' },
                        { type: 'breaking_news', label: '+ Breaking News' },
                        { type: 'latest_news', label: '+ Latest News' },
                        { type: 'video_news', label: '+ Video News' },
                        { type: 'audio_news', label: '+ Audio News' },
                        { type: 'brand_promotions', label: '+ Brand Promotion' },
                        { type: 'editors_picks', label: "+ Editor's Picks" },
                        { type: 'most_read', label: '+ Most Read' },
                        { type: 'categories_bento', label: '+ Categories Bento' },
                        { type: 'special_reports', label: '+ Special Reports' },
                        { type: 'custom_banner', label: '+ Custom Banner' },
                      ] as Array<{ type: HomepageSectionType; label: string }>
                    ).map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => addHomepageSection(item.type)}
                        className="px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-[#0D47FF] hover:text-white font-semibold cursor-pointer"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-4">
                {selectedSec ? (
                  <>
                    <div className="font-bold uppercase tracking-wider text-[11px] text-[#E1262D]">
                      Customize Section · {selectedSec.sectionType}
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Section Title</label>
                      <input
                        type="text"
                        value={selectedSec.title}
                        onChange={(e) => updateSelectedSection({ title: e.target.value })}
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Subtitle / Description</label>
                      <input
                        type="text"
                        value={selectedSec.subtitle || ''}
                        onChange={(e) => updateSelectedSection({ subtitle: e.target.value })}
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Stories Count</label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={selectedSec.itemCount || 5}
                          onChange={(e) =>
                            updateSelectedSection({ itemCount: Number(e.target.value) || 5 })
                          }
                          className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Category Filter</label>
                        <select
                          value={selectedSec.categoryFilter || 'All'}
                          onChange={(e) => updateSelectedSection({ categoryFilter: e.target.value })}
                          className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="All">All Sections</option>
                          {categoryOptions.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Granular Section Spacing, Grid & Element Controls */}
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                      <div className="font-mono text-[10px] uppercase tracking-wider font-bold text-neutral-500">
                        Element Layout &amp; Visibility Controls
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">Vertical Padding</label>
                          <select
                            value={selectedSec.paddingY || 'normal'}
                            onChange={(e) =>
                              updateSelectedSection({
                                paddingY: e.target.value as 'compact' | 'normal' | 'spacious',
                              })
                            }
                            className="w-full min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="compact">Compact</option>
                            <option value="normal">Normal</option>
                            <option value="spacious">Spacious</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Grid Columns</label>
                          <select
                            value={selectedSec.columns || 3}
                            onChange={(e) =>
                              updateSelectedSection({
                                columns: Number(e.target.value) as 2 | 3 | 4,
                              })
                            }
                            className="w-full min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value={2}>2 Columns</option>
                            <option value={3}>3 Columns</option>
                            <option value={4}>4 Columns</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-4 pt-1">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedSec.showImages !== false}
                            onChange={(e) => updateSelectedSection({ showImages: e.target.checked })}
                          />
                          <span>Show Images</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedSec.showExcerpt !== false}
                            onChange={(e) => updateSelectedSection({ showExcerpt: e.target.checked })}
                          />
                          <span>Show Excerpt</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedSec.showAuthor !== false}
                            onChange={(e) => updateSelectedSection({ showAuthor: e.target.checked })}
                          />
                          <span>Show Author</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedSec.showDate !== false}
                            onChange={(e) => updateSelectedSection({ showDate: e.target.checked })}
                          />
                          <span>Show Date</span>
                        </label>
                      </div>
                    </div>

                    {selectedSec.sectionType === 'hero_slider_trending' && (
                      <div>
                        <label className="block font-semibold mb-1">
                          Slider Auto-Advance Interval (ms)
                        </label>
                        <input
                          type="number"
                          min={2000}
                          max={20000}
                          step={500}
                          value={selectedSec.autoPlayMs || 6000}
                          onChange={(e) =>
                            updateSelectedSection({ autoPlayMs: Number(e.target.value) || 6000 })
                          }
                          className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                        />
                      </div>
                    )}

                    {(selectedSec.sectionType === 'brand_promotions' ||
                      selectedSec.sectionType === 'custom_banner') && (
                      <div className="space-y-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                        <div>
                          <label className="block font-semibold mb-1">Promo Headline</label>
                          <input
                            type="text"
                            value={selectedSec.promoHeadline || ''}
                            onChange={(e) => updateSelectedSection({ promoHeadline: e.target.value })}
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Promo Body</label>
                          <textarea
                            rows={3}
                            value={selectedSec.promoBody || ''}
                            onChange={(e) => updateSelectedSection({ promoBody: e.target.value })}
                            className="w-full p-2 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block font-semibold mb-1">Button Text</label>
                            <input
                              type="text"
                              value={selectedSec.promoButtonText || ''}
                              onChange={(e) =>
                                updateSelectedSection({ promoButtonText: e.target.value })
                              }
                              className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Button Target</label>
                            <input
                              type="text"
                              value={selectedSec.promoButtonUrl || ''}
                              onChange={(e) =>
                                updateSelectedSection({ promoButtonUrl: e.target.value })
                              }
                              className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700 font-mono"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Accent Color</label>
                          <input
                            type="color"
                            value={selectedSec.accentColor || '#E1262D'}
                            onChange={(e) => updateSelectedSection({ accentColor: e.target.value })}
                            className="w-full h-9 rounded cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-neutral-500">Select a section on the left to customize it.</p>
                )}
              </div>
            </div>
          )}

          {/* TAB: SITE APPEARANCE, COLORS, FONTS, HEADER, FOOTER & MENUS */}
          {activeTab === 'appearance' &&
            (permissions.canCustomizeSite || permissions.canConfigureSettings) && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (savingSettings) return;
                    setSavingSettings(true);
                    setAppearanceBanner(null);
                    try {
                      const res = await saveSiteSettings(localSettings);
                      if (res?.ok === false) {
                        setAppearanceBanner({
                          ok: false,
                          msg: res.error || 'Could not save site appearance settings.',
                        });
                      } else {
                        isAppearanceDirtyRef.current = false;
                        setAppearanceBanner({
                          ok: true,
                          msg: 'Live site name, tagline, icon, favicon, colors & bio saved.',
                        });
                      }
                    } finally {
                      setSavingSettings(false);
                    }
                  }}
                  className="lg:col-span-6 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-lg font-bold">
                        Site Name, Icon, Favicon, Domain &amp; Theme
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Updates header, footer, browser tab, PWA manifest, and canonical URLs live.
                      </div>
                    </div>
                    {permissions.canConfigureSettings && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('system')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3EEFE] dark:bg-violet-950/50 text-[#6D28D9] dark:text-violet-300 font-bold hover:opacity-90 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Manage API Keys</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1">Publication / Site Name</label>
                      <input
                        type="text"
                        value={localSettings.siteName}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, siteName: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Fallback Monogram</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={localSettings.brandMarkText || 'B'}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, brandMarkText: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Header Sub-Tagline</label>
                      <input
                        type="text"
                        value={localSettings.tagline || ''}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, tagline: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#7C3AED]" />
                        <span>Primary Domain (Canonical URL)</span>
                      </label>
                      <input
                        type="url"
                        value={localSettings.primaryDomain || ''}
                        onChange={(e) =>
                          updateLocalSettings({
                            ...localSettings,
                            primaryDomain: e.target.value,
                            seoSettings: {
                              ...(localSettings.seoSettings || {}),
                              canonicalBaseUrl: e.target.value,
                            },
                          })
                        }
                        placeholder="https://yourdomain.com"
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                      />
                    </div>
                  </div>

                  {/* Site Icon & Favicon Upload Studio */}
                  <div className="p-3.5 rounded-xl bg-[#F8F9FD] dark:bg-neutral-950/60 border border-[#ECEFF5] dark:border-neutral-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="block font-semibold text-slate-900 dark:text-white">
                          Site Brand Icon / Logo
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="w-12 h-10 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-950 flex items-center justify-center overflow-hidden shrink-0">
                            {localSettings.siteIconUrl ? (
                              <img
                                src={localSettings.siteIconUrl}
                                alt="Site Icon preview"
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <span
                                className="w-full h-full flex items-center justify-center text-white font-display font-black text-base"
                                style={{ backgroundColor: localSettings.primaryColor || '#E1262D' }}
                              >
                                {localSettings.brandMarkText || 'i'}
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            value={localSettings.siteIconUrl || ''}
                            onChange={(e) =>
                              updateLocalSettings({ ...localSettings, siteIconUrl: e.target.value })
                            }
                            placeholder="/assets/aistudio/IMG-20261205-WA0000_1__47b4e567.jpg or https://..."
                            className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono text-[11px]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 hover:border-[#7C3AED] font-semibold cursor-pointer">
                            <Upload className="w-3 h-3 text-[#7C3AED]" />
                            <span>
                              {uploadingBrandAsset === 'siteIcon' ? 'Uploading...' : 'Upload Icon'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,.jfif,.ico,.svg"
                              className="hidden"
                              onChange={(e) => void handleBrandAssetUpload(e, 'siteIcon')}
                            />
                          </label>
                          {localSettings.siteIconUrl && (
                            <button
                              type="button"
                              onClick={async () => {
                                const defaultLogo = '/assets/aistudio/IMG-20261205-WA0000_1__47b4e567.jpg';
                                const next = { ...localSettings, siteIconUrl: defaultLogo };
                                setLocalSettings(next);
                                const res = await saveSiteSettings(next);
                                if (res?.ok !== false) isAppearanceDirtyRef.current = false;
                              }}
                              className="px-2 py-1 text-[11px] text-rose-600 hover:underline cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block font-semibold text-slate-900 dark:text-white">
                          Browser Tab Favicon (.ico / .png / .jpg)
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-10 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-center overflow-hidden shrink-0">
                            <img
                              src={
                                localSettings.faviconUrl ||
                                '/assets/aistudio/WhatsApp_Image_2026-12-03_at_6.50.36_PM__1__8510fbb0.jpeg'
                              }
                              alt="Favicon preview"
                              className="w-6 h-6 object-contain"
                            />
                          </div>
                          <input
                            type="text"
                            value={localSettings.faviconUrl || ''}
                            onChange={(e) =>
                              updateLocalSettings({ ...localSettings, faviconUrl: e.target.value })
                            }
                            placeholder="/favicon-48x48.png or /uploads/..."
                            className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 font-mono text-[11px]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 hover:border-[#7C3AED] font-semibold cursor-pointer">
                            <Upload className="w-3 h-3 text-[#7C3AED]" />
                            <span>
                              {uploadingBrandAsset === 'favicon' ? 'Uploading...' : 'Upload Favicon'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/x-icon,image/vnd.microsoft.icon,image/webp,image/gif,image/svg+xml,.jfif,.ico,.svg"
                              className="hidden"
                              onChange={(e) => void handleBrandAssetUpload(e, 'favicon')}
                            />
                          </label>
                          {localSettings.faviconUrl && (
                            <button
                              type="button"
                              onClick={async () => {
                                const defaultFavicon = '/assets/aistudio/WhatsApp_Image_2026-12-03_at_6.50.36_PM__1__8510fbb0.jpeg';
                                const next = { ...localSettings, faviconUrl: defaultFavicon };
                                setLocalSettings(next);
                                const res = await saveSiteSettings(next);
                                if (res?.ok !== false) isAppearanceDirtyRef.current = false;
                              }}
                              className="px-2 py-1 text-[11px] text-rose-600 hover:underline cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Live Browser Tab & URL Bar Preview */}
                    <div className="rounded-lg border border-[#E8ECF4] dark:border-neutral-800 bg-white dark:bg-neutral-900 p-2.5 space-y-1.5">
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-800 max-w-xs">
                        <img
                          src={
                            localSettings.faviconUrl ||
                            '/assets/aistudio/WhatsApp_Image_2026-12-03_at_6.50.36_PM__1__8510fbb0.jpeg'
                          }
                          alt=""
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                        <span className="truncate font-semibold text-[11px] text-slate-800 dark:text-neutral-200">
                          {localSettings.siteName || 'iconpostbd'} — {localSettings.tagline || 'Edition'}
                        </span>
                      </div>
                      <div className="px-2.5 py-1 rounded bg-neutral-50 dark:bg-neutral-950 font-mono text-[10px] text-slate-500 truncate">
                        {(localSettings.primaryDomain || window.location.origin).replace(/\/+$/, '')}/
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Header CTA Button Text</label>
                      <input
                        type="text"
                        value={localSettings.headerCtaLabel || ''}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, headerCtaLabel: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Header CTA Target</label>
                      <input
                        type="text"
                        value={localSettings.headerCtaUrl || ''}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, headerCtaUrl: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Primary Accent</label>
                      <input
                        type="color"
                        value={localSettings.primaryColor || '#E1262D'}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, primaryColor: e.target.value })
                        }
                        className="w-full h-10 rounded cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Secondary Accent</label>
                      <input
                        type="color"
                        value={localSettings.secondaryColor || '#0D47FF'}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, secondaryColor: e.target.value })
                        }
                        className="w-full h-10 rounded cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Footer Bg Color</label>
                      <input
                        type="color"
                        value={localSettings.footerBgColor || '#0B0F17'}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, footerBgColor: e.target.value })
                        }
                        className="w-full h-10 rounded cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Display Font</label>
                      <select
                        value={localSettings.displayFont || 'Playfair Display'}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, displayFont: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="Playfair Display">Playfair Display</option>
                        <option value="Fraunces">Fraunces</option>
                        <option value="Georgia">Georgia Serif</option>
                        <option value="Merriweather">Merriweather</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Body Font</label>
                      <select
                        value={localSettings.bodyFont || 'Plus Jakarta Sans'}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, bodyFont: e.target.value })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                        <option value="DM Sans">DM Sans</option>
                        <option value="Inter">Inter</option>
                        <option value="system-ui">System Sans</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Footer Editorial Bio</label>
                    <textarea
                      rows={2}
                      value={localSettings.footerBio || ''}
                      onChange={(e) =>
                        updateLocalSettings({ ...localSettings, footerBio: e.target.value })
                      }
                      className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Footer Copyright Text</label>
                    <input
                      type="text"
                      value={localSettings.footerCopyright || ''}
                      onChange={(e) =>
                        updateLocalSettings({ ...localSettings, footerCopyright: e.target.value })
                      }
                      className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                  </div>

                  {/* Header Variant, Default Language & Chrome Toggles */}
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Header Masthead Layout</label>
                      <select
                        value={localSettings.headerVariant || 'classic'}
                        onChange={(e) =>
                          updateLocalSettings({
                            ...localSettings,
                            headerVariant: e.target.value as 'classic' | 'centered' | 'compact',
                          })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="classic">Classic Editorial Masthead</option>
                        <option value="centered">Centered Broadsheet Masthead</option>
                        <option value="compact">Compact Utility Header</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Default Publication Language</label>
                      <select
                        value={localSettings.defaultLanguage || 'en'}
                        onChange={(e) =>
                          updateLocalSettings({
                            ...localSettings,
                            defaultLanguage: e.target.value as LanguageCode,
                          })
                        }
                        className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="en">English (EN)</option>
                        <option value="bn">বাংলা · Bangla (BN)</option>
                        <option value="hi">हिन्दी · Hindi (HI)</option>
                        <option value="ar">العربية · Arabic RTL (AR)</option>
                        <option value="es">Español (ES)</option>
                        <option value="fr">Français (FR)</option>
                        <option value="de">Deutsch (DE)</option>
                        <option value="ja">日本語 (JA)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localSettings.showBreakingBar !== false}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, showBreakingBar: e.target.checked })
                        }
                      />
                      <span>Show Breaking Bar</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localSettings.showHeaderSearch !== false}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, showHeaderSearch: e.target.checked })
                        }
                      />
                      <span>Show Header Search</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localSettings.showFooterNewsletter !== false}
                        onChange={(e) =>
                          updateLocalSettings({
                            ...localSettings,
                            showFooterNewsletter: e.target.checked,
                          })
                        }
                      />
                      <span>Show Footer Newsletter</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localSettings.enableComments}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, enableComments: e.target.checked })
                        }
                      />
                      <span>Enable Comments</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localSettings.enableAiGeo}
                        onChange={(e) =>
                          updateLocalSettings({ ...localSettings, enableAiGeo: e.target.checked })
                        }
                      />
                      <span>Enable AI &amp; GEO Schema</span>
                    </label>
                  </div>

                  {/* Live Masthead & Footer Chrome Preview */}
                  <div className="rounded border border-neutral-200 dark:border-neutral-800 overflow-hidden">
                    <div className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      Live Masthead &amp; Footer Preview ({localSettings.headerVariant || 'classic'})
                    </div>
                    <div className="p-3 bg-white dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
                      <div
                        className={`flex items-center gap-2 ${
                          localSettings.headerVariant === 'centered' ? 'mx-auto' : ''
                        }`}
                      >
                        {localSettings.siteIconUrl ? (
                          <img
                            src={localSettings.siteIconUrl}
                            alt="Brand Icon"
                            className="h-7 w-auto max-w-[84px] rounded object-contain bg-neutral-950 p-0.5 shrink-0"
                          />
                        ) : (
                          <span
                            className="w-7 h-7 rounded text-white font-display font-black flex items-center justify-center text-sm"
                            style={{ backgroundColor: localSettings.primaryColor || '#E1262D' }}
                          >
                            {localSettings.brandMarkText || 'i'}
                          </span>
                        )}
                        <div>
                          <div className="font-display font-bold text-sm leading-tight">
                            {localSettings.siteName || 'iconpostbd'}
                          </div>
                          {localSettings.headerVariant !== 'compact' && (
                            <div className="text-[10px] text-neutral-500">
                              {localSettings.tagline || 'Independent Broadsheet'}
                            </div>
                          )}
                        </div>
                      </div>
                      {localSettings.headerCtaLabel && localSettings.headerVariant !== 'centered' && (
                        <span
                          className="px-2.5 py-1 rounded text-white font-bold text-[10px]"
                          style={{ backgroundColor: localSettings.secondaryColor || '#0D47FF' }}
                        >
                          {localSettings.headerCtaLabel}
                        </span>
                      )}
                    </div>
                    <div
                      className="p-3 text-white text-[10px] flex items-center justify-between gap-2"
                      style={{ backgroundColor: localSettings.footerBgColor || '#0B0F17' }}
                    >
                      <span className="truncate opacity-80">
                        {localSettings.footerCopyright || '© iconpostbd Media'}
                      </span>
                      <span className="font-mono opacity-75">
                        {localSettings.showFooterNewsletter !== false ? 'Newsletter ON' : 'Newsletter OFF'}
                      </span>
                    </div>
                  </div>

                  {appearanceBanner && (
                    <div
                      className={`p-3 rounded-lg border text-xs font-medium ${
                        appearanceBanner.ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {appearanceBanner.msg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingSettings || uploadingBrandAsset !== null}
                    className="w-full min-h-[42px] py-2.5 bg-[#E1262D] hover:bg-[#c51e24] disabled:opacity-60 text-white font-bold rounded cursor-pointer"
                  >
                    {savingSettings ? 'Saving Appearance & Theme...' : 'Save Live Site Appearance & Theme'}
                  </button>
                </form>

                {/* Header & Footer Navigation Menu Editor */}
                {permissions.canCustomizeSite && (
                  <div className="lg:col-span-6 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="font-display text-lg font-bold">
                        Header &amp; Footer Navigation Menus
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await saveNavigationItems(localNav);
                          if (ok) isNavDirtyRef.current = false;
                        }}
                        className="min-h-[38px] px-4 py-1.5 bg-[#0D47FF] text-white font-bold rounded cursor-pointer"
                      >
                        Save Menus
                      </button>
                    </div>

                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {localNav.map((item, idx) => (
                        <div
                          key={item.id}
                          className="p-3 rounded border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold">
                              {item.label}{' '}
                              <span className="font-mono text-[10px] uppercase text-[#E1262D]">
                                [{item.location}]
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-neutral-500">
                              {item.targetType} &rarr; {item.targetValue}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                isNavDirtyRef.current = true;
                                setLocalNav((prev) =>
                                  prev.map((n) => (n.id === item.id ? { ...n, visible: !n.visible } : n))
                                );
                              }}
                              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              {item.visible ? (
                                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 text-neutral-400" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => moveNav(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveNav(idx, 1)}
                              disabled={idx === localNav.length - 1}
                              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                isNavDirtyRef.current = true;
                                setLocalNav((prev) => prev.filter((n) => n.id !== item.id));
                              }}
                              className="p-1.5 rounded text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={handleAddNavItem}
                      className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5"
                    >
                      <div className="font-bold">Add Menu Link</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Label (e.g. About)"
                          value={newNavLabel}
                          onChange={(e) => setNewNavLabel(e.target.value)}
                          className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                        <select
                          value={newNavLocation}
                          onChange={(e) => setNewNavLocation(e.target.value as 'header' | 'footer')}
                          className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="header">Header Menu</option>
                          <option value="footer">Footer Menu</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={newNavType}
                          onChange={(e) =>
                            setNewNavType(e.target.value as 'view' | 'page' | 'category' | 'url')
                          }
                          className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="page">Custom Page Slug</option>
                          <option value="view">Built-in View</option>
                          <option value="category">News Category</option>
                          <option value="url">External HTTPS URL</option>
                        </select>
                        <input
                          type="text"
                          required
                          placeholder="Target slug, view, or https://..."
                          value={newNavTarget}
                          onChange={(e) => setNewNavTarget(e.target.value)}
                          className="min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                        />
                      </div>
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold rounded cursor-pointer"
                      >
                        Add to Navigation List
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

          {/* TAB: MEDIA LIBRARY */}
          {activeTab === 'media' && permissions.canManageMedia && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              <form
                onSubmit={handleAddMedia}
                className="lg:col-span-4 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-3"
              >
                <h3 className="font-display text-lg font-bold">Media Library Upload</h3>
                <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl hover:border-[#E1262D] cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-[#E1262D]" />
                  <span className="font-bold">
                    {mediaUploading
                      ? 'Uploading File to Server...'
                      : 'Upload Image, Video, PDF or Audio'}
                  </span>
                  <span className="text-[10px] text-neutral-500">
                    JPG, PNG, WebP, GIF, MP4, WebM, MOV, MP3, WAV, M4A, PDF (max 25MB)
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*,application/pdf,audio/*,.ico,.jfif,.svg"
                    onChange={(e) => void handleFileUpload(e)}
                    className="hidden"
                  />
                </label>
                <div className="text-center font-mono text-[10px] text-neutral-400">
                  OR REGISTER EXTERNAL URL
                </div>
                <input
                  type="text"
                  required
                  placeholder="Media Title"
                  value={mediaTitle}
                  onChange={(e) => setMediaTitle(e.target.value)}
                  className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={mediaType}
                    onChange={(e) =>
                      setMediaType(e.target.value as 'image' | 'video' | 'pdf' | 'audio')
                    }
                    className="min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                  >
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                    <option value="pdf">PDF Document</option>
                    <option value="audio">Audio Briefing</option>
                  </select>
                  <select
                    value={mediaRatio}
                    onChange={(e) =>
                      setMediaRatio(e.target.value as '16:9' | '4:3' | '1:1' | '3:4')
                    }
                    className="min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                  >
                    <option value="16:9">16:9</option>
                    <option value="4:3">4:3</option>
                    <option value="1:1">1:1</option>
                    <option value="3:4">3:4</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Image / Video / PDF / Audio URL"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <input
                  type="text"
                  placeholder="Accessible SEO Alt Text"
                  value={mediaAlt}
                  onChange={(e) => setMediaAlt(e.target.value)}
                  className="w-full min-h-[40px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <button
                  type="submit"
                  className="w-full min-h-[42px] py-2 bg-[#E1262D] text-white font-bold rounded cursor-pointer"
                >
                  Save to Media Library
                </button>
              </form>

              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All Assets' },
                        { id: 'image', label: 'Images' },
                        { id: 'video', label: 'Videos' },
                        { id: 'pdf', label: 'PDFs' },
                        { id: 'audio', label: 'Audio' },
                      ] as const
                    ).map((tab) => {
                      const count =
                        tab.id === 'all'
                          ? mediaAssets.length
                          : mediaAssets.filter((m) => (m.mediaType || 'image') === tab.id).length;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setMediaFilter(tab.id)}
                          className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            mediaFilter === tab.id
                              ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                          }`}
                        >
                          {tab.label} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {mediaAssets
                    .filter((m) => mediaFilter === 'all' || (m.mediaType || 'image') === mediaFilter)
                    .map((m) => {
                      const mType = m.mediaType || 'image';
                      return (
                        <div
                          key={m.id}
                          className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col"
                        >
                          {mType === 'video' ? (
                            <video
                              controls
                              playsInline
                              src={m.url}
                              className="w-full h-36 object-cover bg-black"
                            />
                          ) : mType === 'audio' ? (
                            <div className="h-36 p-4 bg-neutral-950 text-white flex flex-col justify-center gap-2">
                              <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-emerald-400">
                                <Headphones className="w-4 h-4" />
                                <span>Audio Briefing</span>
                              </div>
                              <audio controls playsInline preload="metadata" src={m.url} className="w-full h-9" />
                            </div>
                          ) : mType === 'pdf' ? (
                            <div className="h-36 p-4 bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 flex flex-col justify-between">
                              <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-[#E1262D]">
                                  <FileText className="w-4 h-4" />
                                  <span>PDF Dossier</span>
                                </span>
                                {m.fileSizeBytes && (
                                  <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                                    {Math.max(1, Math.round(m.fileSizeBytes / 1024))} KB
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300 truncate">
                                {m.fileName || m.title}
                              </div>
                              <div className="flex items-center gap-2">
                                <a
                                  href={m.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold text-[10px]"
                                >
                                  Open PDF
                                </a>
                                <a
                                  href={m.url}
                                  download
                                  className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 font-semibold text-[10px]"
                                >
                                  Download
                                </a>
                              </div>
                            </div>
                          ) : (
                            <img
                              src={m.url || '/src/assets/images/tech_science_screen_1795430986363.jpg'}
                              alt={m.altText || m.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const img = e.currentTarget;
                                const fb = '/src/assets/images/tech_science_screen_1795430986363.jpg';
                                if (!img.src.endsWith(fb)) img.src = fb;
                              }}
                              className="w-full h-36 object-cover bg-neutral-900"
                            />
                          )}
                          <div className="p-3 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="font-bold truncate">{m.title}</div>
                              <div className="text-[11px] text-neutral-500 mt-0.5 line-clamp-1">
                                {m.altText}
                              </div>
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-neutral-400">
                              <span>
                                {mType} · {m.aspectRatio}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (navigator.clipboard?.writeText) {
                                      void navigator.clipboard.writeText(m.url);
                                      pushToast('URL Copied', m.url);
                                    }
                                  }}
                                  title="Copy Asset URL"
                                  className="text-neutral-500 hover:text-[#0D47FF] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                {!m.id.startsWith('media-editorial') && (
                                  <button
                                    type="button"
                                    onClick={() => void deleteMediaAsset(m.id)}
                                    className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {/* TAB: MARKETING CAMPAIGNS & BRAND PROMOTIONS */}
          {activeTab === 'ads' && permissions.canManageAds && (
            <div className="space-y-6">
              <MonetizationSettingsPanel />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              <form
                onSubmit={handleAddCampaign}
                className="lg:col-span-4 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display text-lg font-bold">
                    <Megaphone className="w-4 h-4 text-[#E1262D]" />
                    <span>{campEditingId ? 'Edit Campaign' : 'Create Campaign / Ad'}</span>
                  </div>
                  {campEditingId && (
                    <button
                      type="button"
                      onClick={resetCampaignForm}
                      className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  placeholder="Campaign / Promotion Headline"
                  value={campTitle}
                  onChange={(e) => setCampTitle(e.target.value)}
                  className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <input
                  type="text"
                  required
                  placeholder="Company / Sponsor Name"
                  value={campSponsor}
                  onChange={(e) => setCampSponsor(e.target.value)}
                  className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <textarea
                  rows={2}
                  placeholder="Campaign notes or offer summary (optional)"
                  value={campDescription}
                  onChange={(e) => setCampDescription(e.target.value)}
                  className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Offer Code (e.g. ICONPOST20)"
                    value={campOfferCode}
                    onChange={(e) => setCampOfferCode(e.target.value)}
                    className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Budget (e.g. $500)"
                    value={campBudget}
                    onChange={(e) => setCampBudget(e.target.value)}
                    className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={campPlacement}
                    onChange={(e) =>
                      setCampPlacement(
                        e.target.value as
                          | 'sidebar_featured'
                          | 'hero_ribbon'
                          | 'article_inline'
                          | 'newsletter_sponsor'
                      )
                    }
                    className="w-full min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                  >
                    <option value="sidebar_featured">Sidebar Featured</option>
                    <option value="hero_ribbon">Hero Ribbon</option>
                    <option value="article_inline">Article Inline</option>
                    <option value="newsletter_sponsor">Newsletter Sponsor</option>
                  </select>
                  <select
                    value={campStatus}
                    onChange={(e) => setCampStatus(e.target.value as AdCampaign['status'])}
                    className="w-full min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                  >
                    <option value="active">Active</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="paused">Paused</option>
                    <option value="ended">Ended</option>
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Target Segment (e.g. All Readers, VIP Exclusive)"
                  value={campTargetSegment}
                  onChange={(e) => setCampTargetSegment(e.target.value)}
                  className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                />
                <input
                  type="url"
                  placeholder="Banner Image URL (optional)"
                  value={campImageUrl}
                  onChange={(e) => setCampImageUrl(e.target.value)}
                  className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
                <input
                  type="text"
                  placeholder="Destination URL or scroll:newsletter"
                  value={campTargetUrl}
                  onChange={(e) => setCampTargetUrl(e.target.value)}
                  className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">Start</label>
                    <input
                      type="datetime-local"
                      value={campStartAt}
                      onChange={(e) => setCampStartAt(e.target.value)}
                      className="w-full min-h-[36px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">End</label>
                    <input
                      type="datetime-local"
                      value={campEndAt}
                      onChange={(e) => setCampEndAt(e.target.value)}
                      className="w-full min-h-[36px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono text-[11px]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[40px] py-2 bg-[#0D47FF] hover:bg-blue-700 text-white font-bold rounded cursor-pointer"
                >
                  {campEditingId ? 'Update Campaign' : 'Launch Campaign'}
                </button>
              </form>

              <div className="lg:col-span-8 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] overflow-hidden">
                <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      Marketing Campaigns &amp; Sponsor Performance ({campaigns.length})
                    </h3>
                    <p className="text-[11px] text-neutral-500">
                      Real-time impressions, clicks, CTR%, offer codes &amp; schedule windows
                    </p>
                  </div>
                  {campaigns.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCampaignsCsv}
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 font-mono uppercase text-[10px] text-neutral-500">
                      <tr>
                        <th className="p-3.5">Campaign / Sponsor</th>
                        <th className="p-3.5">Slot &amp; Offer</th>
                        <th className="p-3.5 text-right">Impr.</th>
                        <th className="p-3.5 text-right">Clicks (CTR)</th>
                        <th className="p-3.5 text-right">Status &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {campaigns.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-neutral-500">
                            No marketing campaigns created yet.
                          </td>
                        </tr>
                      ) : (
                        campaigns.map((c) => {
                          const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : '0.0';
                          return (
                            <tr key={c.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30">
                              <td className="p-3.5">
                                <div className="font-bold text-slate-900 dark:text-white">{c.title}</div>
                                <div className="text-[11px] text-neutral-500">
                                  {c.sponsor} {c.budget ? `· ${c.budget}` : ''}
                                </div>
                              </td>
                              <td className="p-3.5 font-mono text-[11px]">
                                <div>{c.placement}</div>
                                {c.offerCode && (
                                  <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 font-bold text-[10px]">
                                    {c.offerCode}
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 text-right font-mono tabular-nums">
                                {(c.impressions || 0).toLocaleString()}
                              </td>
                              <td className="p-3.5 text-right font-mono font-bold tabular-nums">
                                {c.clicks || 0} <span className="text-[10px] text-emerald-600">({ctr}%)</span>
                              </td>
                              <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleLoadCampaignForEdit(c)}
                                  className="text-neutral-600 dark:text-neutral-300 hover:text-[#0D47FF] font-semibold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void saveCampaign({
                                      ...c,
                                      status: c.status === 'active' ? 'paused' : 'active',
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase cursor-pointer ${
                                    c.status === 'active'
                                      ? 'bg-emerald-600 text-white'
                                      : c.status === 'scheduled'
                                        ? 'bg-sky-600 text-white'
                                        : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600'
                                  }`}
                                >
                                  {c.status}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteCampaign(c.id)}
                                  aria-label={`Delete campaign ${c.title}`}
                                  className="text-neutral-400 hover:text-[#E1262D] cursor-pointer align-middle"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              </div>
            </div>
          )}

          {/* TAB: COMMENT MODERATION & SPAM PROTECTION */}
          {activeTab === 'moderation' && permissions.canModerateComments && (
            <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <MessageSquare className="w-4 h-4 text-[#E1262D]" />
                  <span>Reader Commentary &amp; Spam Moderation ({serverComments.length})</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'approved', 'pending', 'flagged', 'hidden', 'rejected', 'removed'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setCommentFilter(st);
                          setSelectedCommentIds([]);
                        }}
                        className={`px-2.5 py-1.5 rounded font-mono text-[10px] uppercase font-bold cursor-pointer ${
                          commentFilter === st
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>

              {selectedCommentIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-neutral-100 dark:bg-neutral-800">
                  <span className="font-mono font-bold text-[11px]">{selectedCommentIds.length} selected:</span>
                  {(['approved', 'hidden', 'flagged', 'rejected', 'removed'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={async () => {
                        await bulkModerateComments(selectedCommentIds, op);
                        setSelectedCommentIds([]);
                      }}
                      className="px-2.5 py-1 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold capitalize cursor-pointer"
                    >
                      {op}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={async () => {
                      await bulkModerateComments(selectedCommentIds, 'delete');
                      setSelectedCommentIds([]);
                    }}
                    className="px-2.5 py-1 rounded bg-[#E1262D] text-white font-bold cursor-pointer"
                  >
                    Delete Permanently
                  </button>
                </div>
              )}

              {filteredComments.length === 0 ? (
                <p className="text-neutral-500 py-6 text-center">
                  No reader comments match this moderation filter yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredComments.map((cmt) => {
                    const isChecked = selectedCommentIds.includes(cmt.id);
                    const isEditing = editingCommentId === cmt.id;
                    return (
                      <div
                        key={cmt.id}
                        className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 flex flex-wrap items-start justify-between gap-4"
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-[260px]">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) =>
                              setSelectedCommentIds((prev) =>
                                e.target.checked ? [...prev, cmt.id] : prev.filter((id) => id !== cmt.id)
                              )
                            }
                            aria-label={`Select comment by ${cmt.authorName}`}
                            className="mt-1"
                          />
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-bold text-neutral-900 dark:text-white">
                                {cmt.authorName}
                              </span>
                              <span className="text-neutral-400">on</span>
                              <span className="font-semibold text-[#0D47FF] dark:text-sky-400 truncate max-w-xs">
                                {cmt.articleTitle || cmt.articleId}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase font-bold ${
                                  cmt.status === 'approved'
                                    ? 'bg-emerald-600/15 text-emerald-600'
                                    : cmt.status === 'flagged' || cmt.status === 'hidden'
                                      ? 'bg-amber-500/15 text-amber-600'
                                      : cmt.status === 'removed' || cmt.status === 'rejected'
                                        ? 'bg-red-600/15 text-red-600'
                                        : 'bg-neutral-200 text-neutral-600'
                                }`}
                              >
                                {cmt.status}
                              </span>
                              {typeof cmt.spamScore === 'number' && cmt.spamScore > 0 && (
                                <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 font-mono text-[10px] font-bold">
                                  Spam {cmt.spamScore}% {cmt.spamReason ? `· ${cmt.spamReason}` : ''}
                                </span>
                              )}
                              {typeof cmt.reportCount === 'number' && cmt.reportCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 font-mono text-[10px] font-bold">
                                  {cmt.reportCount} report{cmt.reportCount > 1 ? 's' : ''}
                                </span>
                              )}
                            </div>
                            {isEditing ? (
                              <div className="space-y-2 pt-1">
                                <textarea
                                  rows={2}
                                  value={editingCommentContent}
                                  onChange={(e) => setEditingCommentContent(e.target.value)}
                                  className="w-full p-2 rounded bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-sm"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const ok = await editComment(
                                        cmt.articleId,
                                        cmt.id,
                                        editingCommentContent
                                      );
                                      if (ok) {
                                        setEditingCommentId(null);
                                        setEditingCommentContent('');
                                      }
                                    }}
                                    className="px-3 py-1 rounded bg-[#0D47FF] text-white font-bold cursor-pointer"
                                  >
                                    Save Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(null);
                                      setEditingCommentContent('');
                                    }}
                                    className="px-3 py-1 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-sm text-neutral-800 dark:text-neutral-200">{cmt.content}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 font-bold shrink-0">
                          <button
                            type="button"
                            onClick={() => void moderateComment(cmt.articleId, cmt.id, 'approved')}
                            className="px-2.5 py-1.5 rounded bg-emerald-600 text-white hover:opacity-90 cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void moderateComment(cmt.articleId, cmt.id, 'hidden')}
                            className="px-2.5 py-1.5 rounded bg-slate-600 text-white hover:opacity-90 cursor-pointer"
                          >
                            Hide
                          </button>
                          <button
                            type="button"
                            onClick={() => void moderateComment(cmt.articleId, cmt.id, 'flagged')}
                            className="px-2.5 py-1.5 rounded bg-amber-500 text-white hover:opacity-90 cursor-pointer"
                          >
                            Flag
                          </button>
                          <button
                            type="button"
                            onClick={() => void moderateComment(cmt.articleId, cmt.id, 'rejected')}
                            className="px-2.5 py-1.5 rounded bg-rose-600 text-white hover:opacity-90 cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(cmt.id);
                              setEditingCommentContent(cmt.content);
                            }}
                            className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#0D47FF] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteComment(cmt.articleId, cmt.id)}
                            aria-label="Delete comment permanently"
                            className="p-1.5 text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: SUBSCRIBERS CRM, SEGMENTATION & BROADCASTS */}
          {activeTab === 'subscribers' &&
            (permissions.canManageSubscribers || permissions.canConfigureSettings) && (
              <div className="space-y-6 text-xs">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Total Subscribers</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                      {subscribers.length}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Active List</div>
                    <div className="text-2xl font-extrabold text-[#10B981] mt-1 tabular-nums">
                      {subscribers.filter((s) => (s.status || 'active') === 'active').length}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">VIP Exclusive</div>
                    <div className="text-2xl font-extrabold text-[#7C3AED] mt-1 tabular-nums">
                      {subscribers.filter((s) => Boolean(s.exclusiveAccess)).length}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Dispatches Sent</div>
                    <div className="text-2xl font-extrabold text-[#0EA5E9] mt-1 tabular-nums">
                      {subscriberDispatches.length}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Left: Add/Edit Subscriber + Broadcast / Offer Composer */}
                  <div className="xl:col-span-5 space-y-6">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!subEmail.trim()) return;
                        const segments = subSegmentsInput
                          .split(',')
                          .map((x) => x.trim())
                          .filter(Boolean);
                        const ok = await saveSubscriber({
                          ...(subFormId ? { id: subFormId } : {}),
                          name: subName.trim() || undefined,
                          email: subEmail.trim(),
                          frequency: subFrequency,
                          status: subStatus,
                          exclusiveAccess: subExclusive,
                          preferredLanguage: subLang,
                          segments: segments.length > 0 ? segments : ['General'],
                        });
                        if (ok) {
                          setSubFormId(null);
                          setSubName('');
                          setSubEmail('');
                          setSubExclusive(false);
                          setSubSegmentsInput('General');
                        }
                      }}
                      className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          <UserPlus className="w-4 h-4 text-[#7C3AED]" />
                          <span>{subFormId ? 'Edit Subscriber' : 'Add Subscriber & Segment'}</span>
                        </div>
                        {subFormId && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubFormId(null);
                              setSubName('');
                              setSubEmail('');
                            }}
                            className="text-[11px] text-neutral-500 hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={subName}
                          onChange={(e) => setSubName(e.target.value)}
                          placeholder="Subscriber Name"
                          className="min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                        <input
                          type="email"
                          required
                          value={subEmail}
                          onChange={(e) => setSubEmail(e.target.value)}
                          placeholder="reader@domain.com"
                          className="min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={subFrequency}
                          onChange={(e) =>
                            setSubFrequency(e.target.value as 'daily' | 'weekly' | 'breaking')
                          }
                          className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                          <option value="breaking">Breaking</option>
                        </select>
                        <select
                          value={subStatus}
                          onChange={(e) =>
                            setSubStatus(
                              e.target.value as 'active' | 'paused' | 'unsubscribed' | 'bounced'
                            )
                          }
                          className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="active">Active</option>
                          <option value="paused">Paused</option>
                          <option value="unsubscribed">Unsubscribed</option>
                          <option value="bounced">Bounced</option>
                        </select>
                        <select
                          value={subLang}
                          onChange={(e) => setSubLang(e.target.value as LanguageCode)}
                          className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="en">EN</option>
                          <option value="bn">BN</option>
                          <option value="hi">HI</option>
                          <option value="ar">AR</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={subSegmentsInput}
                        onChange={(e) => setSubSegmentsInput(e.target.value)}
                        placeholder="Segments (comma separated: General, VIP Exclusive, Offers & Promos)"
                        className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                      <div className="flex items-center justify-between pt-1">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={subExclusive}
                            onChange={(e) => setSubExclusive(e.target.checked)}
                          />
                          <span className="font-semibold">Grant VIP Exclusive Access</span>
                        </label>
                        <button
                          type="submit"
                          className="min-h-[38px] px-4 py-1.5 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold cursor-pointer"
                        >
                          {subFormId ? 'Update' : 'Save Subscriber'}
                        </button>
                      </div>
                    </form>

                    {/* Broadcast / Exclusive Offer Dispatch Composer */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!dispatchSubject.trim() || !dispatchBody.trim()) return;
                        setSendingBroadcast(true);
                        const ok = await sendSubscriberBroadcast({
                          subject: dispatchSubject.trim(),
                          body: dispatchBody.trim(),
                          dispatchType,
                          targetSegment: dispatchSegment,
                          promoCode: dispatchPromoCode.trim() || undefined,
                        });
                        setSendingBroadcast(false);
                        if (ok) {
                          setDispatchSubject('');
                          setDispatchBody('');
                          setDispatchPromoCode('');
                        }
                      }}
                      className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <Mail className="w-4 h-4 text-[#10B981]" />
                        <span>Send Newsletter / Exclusive Offer Broadcast</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={dispatchType}
                          onChange={(e) =>
                            setDispatchType(
                              e.target.value as SubscriberDispatchRecord['dispatchType']
                            )
                          }
                          className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="newsletter">Newsletter Update</option>
                          <option value="exclusive">Exclusive Content</option>
                          <option value="offer">Promotional Offer</option>
                          <option value="notification">Breaking Alert</option>
                        </select>
                        <select
                          value={dispatchSegment}
                          onChange={(e) => setDispatchSegment(e.target.value)}
                          className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        >
                          <option value="All Subscribers">All Active Subscribers</option>
                          <option value="VIP Exclusive">VIP Exclusive List</option>
                          <option value="Breaking Alerts">Breaking Alerts</option>
                          <option value="Markets & Bullion">Markets &amp; Bullion</option>
                          <option value="Offers & Promos">Offers &amp; Promos</option>
                          <option value="General">General Digest</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          required
                          value={dispatchSubject}
                          onChange={(e) => setDispatchSubject(e.target.value)}
                          placeholder="Email Subject / Headline"
                          className="col-span-2 min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                        />
                        <input
                          type="text"
                          value={dispatchPromoCode}
                          onChange={(e) => setDispatchPromoCode(e.target.value)}
                          placeholder="Offer Code (opt)"
                          className="min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                        />
                      </div>
                      <textarea
                        rows={3}
                        required
                        value={dispatchBody}
                        onChange={(e) => setDispatchBody(e.target.value)}
                        placeholder="Newsletter summary, exclusive article links, or subscriber offer details..."
                        className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      />
                      <button
                        type="submit"
                        disabled={sendingBroadcast}
                        className="w-full min-h-[40px] py-2 rounded bg-[#10B981] hover:bg-[#059669] text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {sendingBroadcast ? 'Dispatching...' : 'Send Broadcast Dispatch'}
                      </button>
                    </form>
                  </div>

                  {/* Right: Subscriber Directory & Broadcast History */}
                  <div className="xl:col-span-7 space-y-6">
                    <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sm">
                          Subscriber Directory ({filteredSubscribers.length})
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="search"
                            value={subscriberSearch}
                            onChange={(e) => setSubscriberSearch(e.target.value)}
                            placeholder="Search email or segment..."
                            className="min-h-[36px] px-2.5 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          />
                          <select
                            value={subStatusFilter}
                            onChange={(e) =>
                              setSubStatusFilter(
                                e.target.value as 'all' | 'active' | 'paused' | 'unsubscribed' | 'bounced'
                              )
                            }
                            aria-label="Filter subscribers by status"
                            className="min-h-[36px] px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="all">All Status</option>
                            <option value="active">Active</option>
                            <option value="paused">Paused</option>
                            <option value="unsubscribed">Unsubscribed</option>
                            <option value="bounced">Bounced</option>
                          </select>
                          <select
                            value={subSegmentFilter}
                            onChange={(e) => setSubSegmentFilter(e.target.value)}
                            aria-label="Filter subscribers by segment"
                            className="min-h-[36px] px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="all">All Segments</option>
                            <option value="VIP Exclusive">VIP Exclusive</option>
                            <option value="General">General</option>
                            <option value="Breaking Alerts">Breaking Alerts</option>
                            <option value="Markets & Bullion">Markets &amp; Bullion</option>
                            <option value="Offers & Promos">Offers &amp; Promos</option>
                          </select>
                          {subscribers.length > 0 && (
                            <button
                              type="button"
                              onClick={handleExportSubscribersCsv}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>CSV</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {selectedSubscriberIds.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800">
                          <span className="font-mono font-bold text-[11px]">
                            {selectedSubscriberIds.length} selected:
                          </span>
                          {(
                            [
                              ['activate', 'Activate'],
                              ['pause', 'Pause'],
                              ['grant_vip', 'Grant VIP'],
                              ['revoke_vip', 'Revoke VIP'],
                              ['unsubscribe', 'Unsubscribe'],
                              ['delete', 'Delete'],
                            ] as const
                          ).map(([op, label]) => (
                            <button
                              key={op}
                              type="button"
                              onClick={async () => {
                                await bulkUpdateSubscribers(selectedSubscriberIds, op);
                                setSelectedSubscriberIds([]);
                              }}
                              className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                op === 'delete'
                                  ? 'bg-[#E1262D] text-white'
                                  : 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}

                      {filteredSubscribers.length === 0 ? (
                        <p className="text-neutral-500 py-4 text-center">
                          No subscribers match this filter yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto max-h-80 overflow-y-auto">
                          <table className="w-full text-left">
                            <thead className="bg-neutral-50 dark:bg-neutral-950 font-mono text-[10px] uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                              <tr>
                                <th className="p-2.5 w-8">
                                  <input
                                    type="checkbox"
                                    aria-label="Select all visible subscribers"
                                    checked={
                                      filteredSubscribers.length > 0 &&
                                      filteredSubscribers.every((s) => selectedSubscriberIds.includes(s.id))
                                    }
                                    onChange={(e) =>
                                      setSelectedSubscriberIds(
                                        e.target.checked ? filteredSubscribers.map((s) => s.id) : []
                                      )
                                    }
                                  />
                                </th>
                                <th className="p-2.5">Subscriber</th>
                                <th className="p-2.5">Segments</th>
                                <th className="p-2.5">Status</th>
                                <th className="p-2.5 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                              {filteredSubscribers.map((sub: NewsletterSubscriberRecord) => (
                                <tr key={sub.id}>
                                  <td className="p-2.5">
                                    <input
                                      type="checkbox"
                                      checked={selectedSubscriberIds.includes(sub.id)}
                                      onChange={(e) =>
                                        setSelectedSubscriberIds((prev) =>
                                          e.target.checked
                                            ? [...prev, sub.id]
                                            : prev.filter((id) => id !== sub.id)
                                        )
                                      }
                                      aria-label={`Select ${sub.email}`}
                                    />
                                  </td>
                                  <td className="p-2.5">
                                    <div className="font-bold text-slate-900 dark:text-white">
                                      {sub.name ? `${sub.name} · ` : ''}
                                      {sub.email}
                                    </div>
                                    <div className="font-mono text-[10px] text-neutral-400">
                                      {sub.frequency} · {(sub.preferredLanguage || 'en').toUpperCase()}
                                      {sub.exclusiveAccess ? ' · VIP' : ''}
                                    </div>
                                  </td>
                                  <td className="p-2.5 text-neutral-500">
                                    {(sub.segments || sub.topics || ['General']).join(', ')}
                                  </td>
                                  <td className="p-2.5 font-mono text-[10px] uppercase font-bold">
                                    <span
                                      className={
                                        (sub.status || 'active') === 'active'
                                          ? 'text-emerald-600'
                                          : sub.status === 'paused'
                                            ? 'text-amber-600'
                                            : 'text-rose-600'
                                      }
                                    >
                                      {sub.status || 'active'}
                                    </span>
                                  </td>
                                  <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSubFormId(sub.id);
                                        setSubName(sub.name || '');
                                        setSubEmail(sub.email);
                                        setSubFrequency(sub.frequency);
                                        setSubStatus(sub.status || 'active');
                                        setSubExclusive(Boolean(sub.exclusiveAccess));
                                        setSubLang(sub.preferredLanguage || 'en');
                                        setSubSegmentsInput(
                                          (sub.segments || sub.topics || ['General']).join(', ')
                                        );
                                      }}
                                      className="text-[#0D47FF] font-semibold hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void deleteSubscriber(sub.id)}
                                      aria-label={`Remove subscriber ${sub.email}`}
                                      className="text-neutral-400 hover:text-[#E1262D] cursor-pointer align-middle"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 inline" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Recent Subscriber Dispatches */}
                    <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                      <div className="font-bold text-sm">
                        Recent Subscriber Dispatches &amp; Offers ({subscriberDispatches.length})
                      </div>
                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {subscriberDispatches.map((d) => (
                          <div
                            key={d.id}
                            className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#7C3AED]/10 text-[#6D28D9] dark:text-violet-300 font-mono text-[10px] font-bold uppercase">
                                  {d.dispatchType}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white truncate">
                                  {d.subject}
                                </span>
                                {d.offerCode && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 font-mono text-[10px] font-bold">
                                    {d.offerCode}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-neutral-500 mt-0.5">
                                Segment: {d.targetSegment} · {d.recipientCount} recipients · {d.sentBy}
                              </div>
                            </div>
                            <span className="font-mono text-[10px] text-neutral-400 shrink-0">
                              {new Date(d.sentAt).toLocaleDateString()}
                            </span>
                          </div>
                        ))}
                        {subscriberDispatches.length === 0 && (
                          <p className="text-neutral-500 text-center py-4">
                            No newsletter or offer broadcasts dispatched yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* TAB: AUTOMATION STUDIO */}
          {activeTab === 'automation' &&
            (permissions.canManageAutomation || permissions.canConfigureSettings) && (
              <div className="space-y-6 text-xs">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Automation Rules</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                      {automationRules.length}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Active Workflows</div>
                    <div className="text-2xl font-extrabold text-[#10B981] mt-1 tabular-nums">
                      {automationRules.filter((r) => r.enabled).length}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Total Runs Executed</div>
                    <div className="text-2xl font-extrabold text-[#7C3AED] mt-1 tabular-nums">
                      {automationRules.reduce((s, r) => s + (r.runCount || 0), 0)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Execution Log Events</div>
                    <div className="text-2xl font-extrabold text-[#0EA5E9] mt-1 tabular-nums">
                      {automationLogs.length}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Left: Create/Edit Automation Rule */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!autoName.trim() || !autoSubject.trim() || !autoBody.trim()) return;
                      setSavingRule(true);
                      const ok = await saveAutomationRule({
                        ...(autoFormId ? { id: autoFormId } : {}),
                        name: autoName.trim(),
                        type: autoType,
                        targetSegment: autoTargetSegment,
                        frequency: autoFrequency,
                        subjectTemplate: autoSubject.trim(),
                        bodyTemplate: autoBody.trim(),
                        offerCode: autoOfferCode.trim() || undefined,
                        enabled: autoEnabled,
                        webhookEnabled: autoWebhookEnabled,
                      });
                      setSavingRule(false);
                      if (ok) {
                        setAutoFormId(null);
                        setAutoName('');
                        setAutoSubject('');
                        setAutoBody('');
                        setAutoOfferCode('');
                      }
                    }}
                    className="xl:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-display text-lg font-bold">
                        <Zap className="w-4 h-4 text-[#F59E0B]" />
                        <span>{autoFormId ? 'Edit Automation Rule' : 'New Automation Workflow'}</span>
                      </div>
                      {autoFormId && (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoFormId(null);
                            setAutoName('');
                            setAutoSubject('');
                            setAutoBody('');
                            setAutoOfferCode('');
                          }}
                          className="text-[11px] text-neutral-500 hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      value={autoName}
                      onChange={(e) => setAutoName(e.target.value)}
                      placeholder="Workflow Name (e.g. Morning Briefings or Welcome Email)"
                      className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={autoType}
                        onChange={(e) => setAutoType(e.target.value as AutomationRuleType)}
                        className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="welcome_email">Welcome Email</option>
                        <option value="newsletter_digest">Automated Newsletter</option>
                        <option value="breaking_alert">Breaking Notification</option>
                        <option value="scheduled_content">Scheduled Content</option>
                        <option value="promo_offer">Promotional Offer</option>
                        <option value="subscriber_campaign">Subscriber Campaign</option>
                      </select>
                      <select
                        value={autoFrequency}
                        onChange={(e) =>
                          setAutoFrequency(e.target.value as AutomationRule['frequency'])
                        }
                        className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="on_signup">Trigger: On Signup</option>
                        <option value="on_publish">Trigger: On Publish</option>
                        <option value="hourly">Schedule: Hourly</option>
                        <option value="daily">Schedule: Daily</option>
                        <option value="weekly">Schedule: Weekly</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={autoTargetSegment}
                        onChange={(e) => setAutoTargetSegment(e.target.value)}
                        className="min-h-[38px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                      >
                        <option value="All Subscribers">All Subscribers</option>
                        <option value="VIP Exclusive">VIP Exclusive</option>
                        <option value="Breaking Alerts">Breaking Alerts</option>
                        <option value="Markets & Bullion">Markets &amp; Bullion</option>
                        <option value="Offers & Promos">Offers &amp; Promos</option>
                        <option value="General">General</option>
                      </select>
                      <input
                        type="text"
                        value={autoOfferCode}
                        onChange={(e) => setAutoOfferCode(e.target.value)}
                        placeholder="Promo Code (optional)"
                        className="min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={autoSubject}
                      onChange={(e) => setAutoSubject(e.target.value)}
                      placeholder="Automated Subject Line Template"
                      className="w-full min-h-[38px] p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                    <textarea
                      rows={3}
                      required
                      value={autoBody}
                      onChange={(e) => setAutoBody(e.target.value)}
                      placeholder="Message template (supports {{siteName}}, {{latestHeadline}}, {{offerCode}})..."
                      className="w-full p-2.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoEnabled}
                            onChange={(e) => setAutoEnabled(e.target.checked)}
                          />
                          <span>Enabled</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoWebhookEnabled}
                            onChange={(e) => setAutoWebhookEnabled(e.target.checked)}
                          />
                          <span>Trigger Webhook</span>
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={savingRule}
                        className="min-h-[38px] px-4 py-1.5 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {savingRule ? 'Saving...' : autoFormId ? 'Update Workflow' : 'Create Workflow'}
                      </button>
                    </div>
                  </form>

                  {/* Right: Automation Rules & Execution Logs */}
                  <div className="xl:col-span-7 space-y-6">
                    <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                      <div className="font-bold text-sm">
                        Configured Automation Workflows ({automationRules.length})
                      </div>
                      <div className="space-y-3">
                        {automationRules.map((rule) => (
                          <div
                            key={rule.id}
                            className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-start justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#7C3AED]/10 text-[#6D28D9] dark:text-violet-300 font-mono text-[10px] font-bold uppercase">
                                  {rule.type.replace(/_/g, ' ')}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {rule.name}
                                </span>
                                <span className="font-mono text-[10px] text-neutral-400">
                                  {rule.frequency} · {rule.targetSegment}
                                </span>
                              </div>
                              <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                                Subject: {rule.subjectTemplate}
                              </div>
                              <div className="text-[10px] font-mono text-neutral-400">
                                Runs: {rule.runCount}
                                {rule.lastRunAt ? ` · Last run: ${new Date(rule.lastRunAt).toLocaleString()}` : ''}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={runningRuleId === rule.id}
                                onClick={async () => {
                                  setRunningRuleId(rule.id);
                                  await runAutomationRule(rule.id);
                                  setRunningRuleId(null);
                                }}
                                className="px-2.5 py-1.5 rounded bg-[#10B981] hover:bg-[#059669] text-white font-bold cursor-pointer disabled:opacity-50"
                              >
                                {runningRuleId === rule.id ? 'Running...' : 'Run Now'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void saveAutomationRule({ ...rule, enabled: !rule.enabled })
                                }
                                className={`px-2.5 py-1.5 rounded font-mono text-[10px] font-bold uppercase cursor-pointer ${
                                  rule.enabled
                                    ? 'bg-emerald-600/15 text-emerald-600'
                                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                                }`}
                              >
                                {rule.enabled ? 'Enabled' : 'Paused'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAutoFormId(rule.id);
                                  setAutoName(rule.name);
                                  setAutoType(rule.type);
                                  setAutoTargetSegment(rule.targetSegment);
                                  setAutoFrequency(rule.frequency);
                                  setAutoSubject(rule.subjectTemplate);
                                  setAutoBody(rule.bodyTemplate);
                                  setAutoOfferCode(rule.offerCode || '');
                                  setAutoEnabled(rule.enabled);
                                  setAutoWebhookEnabled(Boolean(rule.webhookEnabled));
                                }}
                                className="text-[#0D47FF] font-semibold hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteAutomationRule(rule.id)}
                                aria-label={`Delete workflow ${rule.name}`}
                                className="text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                        {automationRules.length === 0 && (
                          <p className="text-neutral-500 text-center py-4">
                            No automation workflows configured yet.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3">
                      <div className="font-bold text-sm">
                        Automation Execution Logs ({automationLogs.length})
                      </div>
                      <div className="space-y-2 max-h-60 overflow-y-auto font-mono text-[11px]">
                        {automationLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-2"
                          >
                            <div>
                              <span
                                className={`font-bold uppercase ${
                                  log.status === 'success'
                                    ? 'text-emerald-600'
                                    : log.status === 'failed'
                                      ? 'text-rose-600'
                                      : 'text-amber-600'
                                }`}
                              >
                                {log.status}
                              </span>{' '}
                              · <span className="font-bold">{log.ruleName}</span> ({log.recipientsCount}{' '}
                              recipients)
                              <div className="text-neutral-500 mt-0.5 font-sans">{log.summary}</div>
                            </div>
                            <span className="text-[10px] text-neutral-400 shrink-0">
                              {new Date(log.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                        {automationLogs.length === 0 && (
                          <p className="text-neutral-500 font-sans text-center py-4">
                            Trigger a workflow or wait for scheduled execution to view logs.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* TAB: AI SEO & GEO COMMAND */}
          {activeTab === 'seo' && (permissions.canManageSeo || permissions.canEditAll) && (
            <AiSeoGeoStudio embedded />
          )}

          {/* TAB: SYSTEM & ADVANCED CONTROLS */}
          {activeTab === 'system' && permissions.canConfigureSettings && <SystemControlsPanel />}

          {/* TAB: MY PROFILE & SECURITY */}
          {activeTab === 'profile' && <AdminProfilePanel />}

          {/* TAB: STAFF ROSTER, 14-ROLE PERMISSIONS, AUDIT TRAIL & BACKUP RESTORE */}
          {activeTab === 'governance' &&
            (permissions.canManageRoles ||
              permissions.canViewAuditLogs ||
              permissions.canConfigureSettings) && (
              <div className="space-y-8 text-xs">
                {/* Permission-Based Staff Provisioning & Roster */}
                {permissions.canManageRoles && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <form
                      onSubmit={handleSaveStaffAccount}
                      className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-display text-lg font-bold">
                          <UserPlus className="w-4 h-4 text-[#E1262D]" />
                          <span>
                            {staffFormId ? 'Edit Staff Account' : 'Provision Staff Account'}
                          </span>
                        </div>
                        {staffFormId && (
                          <button
                            type="button"
                            onClick={resetStaffForm}
                            className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                          >
                            New Staff
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">Full Name</label>
                          <input
                            type="text"
                            required
                            value={staffName}
                            onChange={(e) => setStaffName(e.target.value)}
                            placeholder="Farhana Rahman"
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Staff Email</label>
                          <input
                            type="email"
                            required
                            value={staffEmail}
                            onChange={(e) => setStaffEmail(e.target.value)}
                            placeholder="staff@newsroom.com"
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">Assigned Role</label>
                          <select
                            value={staffRole}
                            onChange={(e) => setStaffRole(e.target.value as RoleName)}
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            {STAFF_ASSIGNABLE_ROLES.map((r) => (
                              <option
                                key={r}
                                value={r}
                                disabled={r === 'Super Admin' && effectiveRole !== 'Super Admin'}
                              >
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Account Status</label>
                          <select
                            value={staffStatus}
                            onChange={(e) =>
                              setStaffStatus(e.target.value as 'active' | 'suspended')
                            }
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          >
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">Editorial Title</label>
                          <input
                            type="text"
                            value={staffTitle}
                            onChange={(e) => setStaffTitle(e.target.value)}
                            placeholder="Senior Political Correspondent"
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Department / Desk</label>
                          <input
                            type="text"
                            value={staffDepartment}
                            onChange={(e) => setStaffDepartment(e.target.value)}
                            placeholder="National Desk"
                            className="w-full min-h-[40px] p-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold mb-1">
                          {staffFormId
                            ? 'Reset Password (optional, leave blank to keep current)'
                            : 'Staff Login Password (min 8 characters)'}
                        </label>
                        <div className="relative">
                          <input
                            type={showStaffFormPw ? 'text' : 'password'}
                            required={!staffFormId}
                            minLength={staffFormId ? undefined : 8}
                            value={staffPassword}
                            onChange={(e) => setStaffPassword(e.target.value)}
                            placeholder={staffFormId ? 'Leave blank to preserve password' : 'Minimum 8 characters'}
                            className="w-full min-h-[40px] pl-2.5 pr-10 py-2 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700"
                          />
                          <button
                            type="button"
                            onClick={() => setShowStaffFormPw((v) => !v)}
                            aria-label={showStaffFormPw ? 'Hide staff password' : 'Show staff password'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                          >
                            {showStaffFormPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingStaff}
                        className="w-full min-h-[42px] py-2.5 bg-[#E1262D] hover:bg-[#c51e24] text-white font-bold rounded cursor-pointer disabled:opacity-60"
                      >
                        {savingStaff
                          ? 'Saving Staff Credential...'
                          : staffFormId
                            ? 'Update Staff Account'
                            : 'Create Staff Account'}
                      </button>

                      <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-[11px] text-neutral-500 leading-relaxed">
                        <div>
                          Staff members sign in through the unified portal{' '}
                          <code className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-800 dark:text-neutral-200">
                            /deep/touch/mock
                          </code>{' '}
                          with their Staff Email &amp; Password to automatically unlock their role-gated CMS modules.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const portalUrl = `${window.location.origin}/deep/touch/mock`;
                            if (navigator.clipboard?.writeText) {
                              void navigator.clipboard.writeText(portalUrl);
                              pushToast('Login URL Copied', portalUrl);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#0D47FF] font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3 text-[#0D47FF]" />
                          <span>Copy Unified Login URL</span>
                        </button>
                      </div>
                    </form>

                    {/* Staff Roster Table */}
                    <div className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] overflow-x-auto">
                      <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-display text-lg font-bold">
                            Role-Based Staff Directory ({filteredStaffAccounts.length})
                          </div>
                          <span className="font-mono text-[10px] text-neutral-400 uppercase">
                            Scrypt Hashed Credentials
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="search"
                            value={staffSearch}
                            onChange={(e) => setStaffSearch(e.target.value)}
                            placeholder="Search name, email, desk..."
                            className="min-h-[36px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          />
                          <select
                            value={staffRoleFilter}
                            onChange={(e) => setStaffRoleFilter(e.target.value)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="all">All Staff Roles</option>
                            {STAFF_ASSIGNABLE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <select
                            value={staffStatusFilter}
                            onChange={(e) =>
                              setStaffStatusFilter(e.target.value as 'all' | 'active' | 'suspended')
                            }
                            className="min-h-[36px] px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="all">All Statuses</option>
                            <option value="active">Active Only</option>
                            <option value="suspended">Suspended Only</option>
                          </select>
                        </div>
                      </div>
                      <table className="w-full text-left">
                        <thead className="bg-neutral-50 dark:bg-neutral-950 font-mono text-[10px] uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                          <tr>
                            <th className="p-3">Staff Member</th>
                            <th className="p-3">Role &amp; Desk</th>
                            <th className="p-3">Status &amp; Activity</th>
                            <th className="p-3 text-right">Manage</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                          {filteredStaffAccounts.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="p-6 text-center text-neutral-500">
                                {staffAccounts.length === 0
                                  ? 'No staff accounts created yet. Use the form on the left to add Editors, Journalists, Proofreaders, SEO Managers, or Moderators.'
                                  : 'No staff accounts match your current search or role filter.'}
                              </td>
                            </tr>
                          ) : (
                            filteredStaffAccounts.map((acc) => {
                              const isCurrentSelf = staffProfile?.id === acc.id;
                              return (
                                <tr key={acc.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                                  <td className="p-3">
                                    <div className="font-bold text-neutral-900 dark:text-white">
                                      {acc.name}
                                    </div>
                                    <div className="text-[11px] text-neutral-500">{acc.email}</div>
                                  </td>
                                  <td className="p-3">
                                    <div className="font-semibold text-[#0D47FF] dark:text-sky-400">
                                      {acc.role}
                                    </div>
                                    <div className="text-[10px] text-neutral-400">
                                      {acc.department || acc.title || 'Editorial Staff'}
                                    </div>
                                  </td>
                                  <td className="p-3">
                                    <button
                                      type="button"
                                      disabled={isCurrentSelf}
                                      onClick={() => void handleToggleStaffStatus(acc)}
                                      title={
                                        isCurrentSelf
                                          ? 'Active self session'
                                          : acc.status === 'active'
                                            ? 'Click to suspend staff login'
                                            : 'Click to reactivate staff login'
                                      }
                                      className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase font-bold cursor-pointer disabled:opacity-60 ${
                                        acc.status === 'active'
                                          ? 'bg-emerald-600/15 text-emerald-600 hover:bg-emerald-600 hover:text-white'
                                          : 'bg-red-600/15 text-red-600 hover:bg-red-600 hover:text-white'
                                      }`}
                                    >
                                      {acc.status}
                                    </button>
                                    <div className="text-[10px] text-neutral-400 mt-0.5 font-mono">
                                      {acc.lastLoginAt
                                        ? `Last: ${new Date(acc.lastLoginAt).toLocaleDateString()}`
                                        : 'Never signed in'}
                                    </div>
                                  </td>
                                  <td className="p-3 text-right space-x-2 whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => loadStaffIntoForm(acc)}
                                      className="text-neutral-700 dark:text-neutral-200 hover:text-[#E1262D] font-semibold cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isCurrentSelf}
                                      onClick={() => void deleteStaffAccount(acc.id)}
                                      aria-label={`Delete ${acc.name}`}
                                      className="text-neutral-400 hover:text-[#E1262D] cursor-pointer disabled:opacity-40"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 inline" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Editable Granular 14-Role Permission Matrix */}
                {permissions.canManageRoles && (
                  <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-display text-lg font-bold">
                        <Shield className="w-4 h-4 text-[#E1262D]" />
                        <span>Granular Role-Based Access Control (14 Roles × 20 Permissions)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleResetRoleDefaults}
                          className="min-h-[38px] px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 font-semibold hover:border-[#0D47FF] cursor-pointer"
                        >
                          Reset Defaults
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await saveRolePermissions(localMatrix);
                            if (ok) isMatrixDirtyRef.current = false;
                          }}
                          className="min-h-[38px] px-4 py-1.5 bg-[#E1262D] text-white font-bold rounded cursor-pointer"
                        >
                          Save Role Permissions
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-neutral-50 dark:bg-neutral-950 font-mono text-[10px] uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                          <tr>
                            <th className="p-2.5">Role</th>
                            {PERMISSION_KEYS.map((pk) => (
                              <th key={pk.key} className="p-2 text-center whitespace-nowrap">
                                {pk.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                          {localMatrix.map((row) => (
                            <tr
                              key={row.roleName}
                              className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                            >
                              <td className="p-2.5 font-bold whitespace-nowrap">{row.roleName}</td>
                              {PERMISSION_KEYS.map((pk) => (
                                <td key={pk.key} className="p-2 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={!permissions.canManageRoles || row.roleName === 'Super Admin'}
                                    checked={Boolean(row[pk.key])}
                                    onChange={() => toggleRolePermission(row.roleName, pk.key)}
                                    aria-label={`${row.roleName} ${pk.label}`}
                                    className="cursor-pointer disabled:opacity-60"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Audit Trail & Disaster Recovery JSON Backup */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {permissions.canViewAuditLogs && (
                    <div
                      className={`${
                        permissions.canConfigureSettings && permissions.canManageRoles
                          ? 'lg:col-span-7'
                          : 'lg:col-span-12'
                      } bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 space-y-3`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          <Database className="w-4 h-4 text-[#E1262D]" />
                          <span>Security &amp; Publishing Audit Trail ({filteredAuditLogs.length})</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={auditRoleFilter}
                            onChange={(e) => setAuditRoleFilter(e.target.value)}
                            aria-label="Filter audit logs by actor role"
                            className="min-h-[36px] px-2.5 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          >
                            <option value="all">All Roles</option>
                            {Array.from(new Set(auditLogs.map((l) => l.actorRole))).map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <input
                            type="search"
                            value={auditQuery}
                            onChange={(e) => setAuditQuery(e.target.value)}
                            placeholder="Filter action or detail..."
                            className="min-h-[36px] px-2.5 py-1 rounded bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const rows = [
                                ['Timestamp', 'Action', 'Role', 'Target', 'Details'],
                                ...filteredAuditLogs.map((l) => [
                                  String(l.createdAt || ''),
                                  l.action,
                                  l.actorRole,
                                  l.targetType || '',
                                  `"${(l.details || '').replace(/"/g, '""')}"`,
                                ]),
                              ];
                              const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], {
                                type: 'text/csv;charset=utf-8;',
                              });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `iconpostbd-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
                              a.click();
                              URL.revokeObjectURL(url);
                              pushToast('Audit CSV Exported', `${filteredAuditLogs.length} audit entries downloaded.`);
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>CSV</span>
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2 max-h-64 overflow-y-auto font-mono text-[11px]">
                        {filteredAuditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="pb-2 border-b last:border-b-0 border-neutral-100 dark:border-neutral-800"
                          >
                            <span className="text-[#E1262D] font-bold">{log.action}</span> ·{' '}
                            <span className="text-neutral-400">{log.actorRole}</span>
                            <div className="text-neutral-600 dark:text-neutral-300 mt-0.5">
                              {log.details}
                            </div>
                          </div>
                        ))}
                        {filteredAuditLogs.length === 0 && (
                          <p className="text-neutral-500 font-sans">
                            Audit events appear here automatically on every login and CMS change.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {permissions.canConfigureSettings && permissions.canManageRoles && (
                    <div className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 font-bold text-sm">
                          <Settings className="w-4 h-4 text-[#0D47FF]" />
                          <span>CMS Snapshot Backup &amp; Restore</span>
                        </div>
                        <p className="text-neutral-500 mt-2 leading-relaxed">
                          Export all CMS posts, pages, homepage sections, navigation menus, settings, media, and role permissions or restore from a previous JSON backup.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleExportBackup}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export Full JSON</span>
                        </button>
                        <label className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded border border-[#E1262D] text-[#E1262D] font-bold hover:bg-[#E1262D] hover:text-white transition-colors cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Restore JSON Backup</span>
                          <input
                            type="file"
                            accept="application/json,.json"
                            onChange={handleRestoreBackupFile}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
        </div>
      </div>

      {/* Drag-and-Drop Page Builder Modal */}
      {builderPage && (
        <PageBuilderModal
          initialPage={builderPage.page}
          onClose={() => setBuilderPage(null)}
        />
      )}
    </section>
  );
}
