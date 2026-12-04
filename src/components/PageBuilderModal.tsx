import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Check,
  Columns2,
  Copy,
  Download,
  Eye,
  FileText,
  Flame,
  Globe,
  GripVertical,
  Headphones,
  HelpCircle,
  History,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  LayoutTemplate,
  Mail,
  Megaphone,
  Minus,
  Monitor,
  Newspaper,
  Quote,
  Redo2,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Undo2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { CmsPage, PageBlock, PageBlockItem, PageBlockType } from '../types/newspaper';
import { PageBlocksRenderer } from './CustomPageView';

interface PageBuilderModalProps {
  initialPage: Partial<CmsPage> | null;
  onClose: () => void;
  onSaved?: (page: CmsPage) => void;
}

const BLOCK_CATALOG: Array<{
  type: PageBlockType;
  label: string;
  group: 'Layout' | 'Editorial' | 'Conversion';
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultData: Omit<PageBlock, 'id'>;
}> = [
  {
    type: 'hero_banner',
    label: 'Hero Banner',
    group: 'Layout',
    description: 'Full-width editorial banner with image & CTA.',
    icon: LayoutTemplate,
    defaultData: {
      type: 'hero_banner',
      subheading: 'Special Coverage',
      heading: 'Inside Bangladesh’s Next Economic Decade',
      body: 'Investigative reporting, infrastructure deep-dives, and live data across every regional desk.',
      buttonText: 'Explore Dossier',
      buttonUrl: '',
      backgroundColor: '#0D1117',
      textColor: '#FFFFFF',
      accentColor: '#E1262D',
      align: 'left',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'two_column_split',
    label: '2-Column Split',
    group: 'Layout',
    description: 'Side-by-side copy and visual showcase.',
    icon: Columns2,
    defaultData: {
      type: 'two_column_split',
      subheading: 'Bureau Analysis',
      heading: 'Regional Trade Corridors & Port Modernization',
      secondaryHeading: 'Key Briefing Takeaways',
      body: 'Maritime capacity expansions and customs digitization are reshaping regional logistics schedules.',
      imageUrl: '/src/assets/images/world_summit_urban_1795430987551.jpg',
      buttonText: 'Read Full Report',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
    },
  },
  {
    type: 'feature_cards_grid',
    label: 'Feature Cards Grid',
    group: 'Layout',
    description: 'Three structured cards with titles & summaries.',
    icon: LayoutGrid,
    defaultData: {
      type: 'feature_cards_grid',
      subheading: 'Core Pillars',
      heading: 'Coverage Priorities',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
      items: [
        { id: 'fc-1', title: 'Verified Bureau Reporting', subtitle: 'National Desk', description: 'Field correspondents across every division.' },
        { id: 'fc-2', title: 'Live Market Telemetry', subtitle: 'Financial Desk', description: 'Continuous indices, currency rates, and bullion prices.' },
        { id: 'fc-3', title: 'Editorial Standards', subtitle: 'Copy Desk', description: 'Multi-stage review before every publication.' },
      ],
    },
  },
  {
    type: 'spacer_divider',
    label: 'Section Divider',
    group: 'Layout',
    description: 'Clean horizontal rule with optional label.',
    icon: Minus,
    defaultData: {
      type: 'spacer_divider',
      heading: 'Section',
      maxWidth: 'full',
    },
  },
  {
    type: 'rich_text',
    label: 'Rich Text Section',
    group: 'Editorial',
    description: 'Formatted long-form editorial copy.',
    icon: FileText,
    defaultData: {
      type: 'rich_text',
      subheading: 'Editorial Desk',
      heading: 'Transparency & Reporting Standards',
      body: 'Write structured announcements, editorial policies, or special investigative notes here.',
      align: 'left',
      paddingY: 'normal',
      maxWidth: 'standard',
      borderRadius: 'md',
      borderStyle: 'hairline',
    },
  },
  {
    type: 'media_spotlight',
    label: 'Image + Text Feature',
    group: 'Editorial',
    description: 'Split media photography with editorial summary.',
    icon: ImageIcon,
    defaultData: {
      type: 'media_spotlight',
      subheading: 'Photojournalism',
      heading: 'Visual Essay Spotlight',
      body: 'Add high-resolution reporting photography alongside concise editorial context.',
      imageUrl: '/src/assets/images/hero_climate_desk_1795430987467.jpg',
      buttonText: 'View Gallery',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
    },
  },
  {
    type: 'video_embed',
    label: 'Video Report',
    group: 'Editorial',
    description: 'Embed YouTube, Vimeo, or MP4 broadcast.',
    icon: Video,
    defaultData: {
      type: 'video_embed',
      heading: 'Evening Broadcast Briefing',
      videoUrl: '',
      body: 'Paste a YouTube, Vimeo, or MP4 link to stream inside this custom page.',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'news_feed_grid',
    label: 'Dynamic News Grid',
    group: 'Editorial',
    description: 'Live auto-updating grid filtered by desk.',
    icon: Newspaper,
    defaultData: {
      type: 'news_feed_grid',
      heading: 'Latest Dispatches',
      subheading: 'Live desk feed',
      categoryFilter: 'All',
      itemLimit: 6,
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'testimonial_quote',
    label: 'Pull Quote / Endorsement',
    group: 'Editorial',
    description: 'Editorial pull quote with attribution.',
    icon: Quote,
    defaultData: {
      type: 'testimonial_quote',
      body: '“Reliable data and disciplined local reporting give readers clarity when markets move rapidly.”',
      heading: 'Editorial Board',
      subheading: 'iconpostbd National Desk',
      align: 'center',
      paddingY: 'normal',
      maxWidth: 'standard',
      borderRadius: 'md',
      borderStyle: 'hairline',
    },
  },
  {
    type: 'stats_counter_row',
    label: 'Metrics & KPI Row',
    group: 'Conversion',
    description: 'Four aligned tabular metric readouts.',
    icon: BarChart3,
    defaultData: {
      type: 'stats_counter_row',
      heading: 'Publication Reach',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
      items: [
        { id: 'st-1', value: '16', title: 'Editorial Desks', subtitle: 'National & Global' },
        { id: 'st-2', value: '24/7', title: 'Wire Polling', subtitle: 'Live Verified Sources' },
        { id: 'st-3', value: '14', title: 'Staff Roles', subtitle: 'Role-Scoped CMS' },
        { id: 'st-4', value: '100%', title: 'Structured GEO', subtitle: 'Search & AI Ready' },
      ],
    },
  },
  {
    type: 'accordion_faq',
    label: 'Accordion FAQ',
    group: 'Conversion',
    description: 'Expandable Q&A list with clean dividers.',
    icon: HelpCircle,
    defaultData: {
      type: 'accordion_faq',
      subheading: 'Reader Guide',
      heading: 'Frequently Asked Questions',
      paddingY: 'normal',
      maxWidth: 'standard',
      borderRadius: 'md',
      borderStyle: 'hairline',
      items: [
        { id: 'faq-1', title: 'How do readers subscribe to daily briefings?', description: 'Enter an email in any newsletter form or footer subscription field to receive daily dispatches.' },
        { id: 'faq-2', title: 'How are market prices updated?', description: 'Financial and crypto rates refresh automatically from verified market feeds.' },
      ],
    },
  },
  {
    type: 'newsletter_embed',
    label: 'Newsletter Embed',
    group: 'Conversion',
    description: 'Live briefing signup form.',
    icon: Mail,
    defaultData: {
      type: 'newsletter_embed',
      subheading: 'Daily Briefing',
      heading: 'Get Morning Headlines Delivered',
      body: 'Concise national, economic, and global coverage before the markets open.',
      buttonText: 'Subscribe',
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'cta_promotion',
    label: 'Promo / CTA Banner',
    group: 'Conversion',
    description: 'High-impact brand or subscription banner.',
    icon: Megaphone,
    defaultData: {
      type: 'cta_promotion',
      subheading: 'Partner With Us',
      heading: 'Subscribe to iconpostbd Morning Dispatch',
      body: 'Get verified Bangladesh & international coverage every morning.',
      buttonText: 'Subscribe Now',
      buttonUrl: 'https://iconpostbd.news',
      backgroundColor: '#E1262D',
      textColor: '#FFFFFF',
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'pdf_document',
    label: 'PDF Dossier',
    group: 'Editorial',
    description: 'Inline PDF reader with download bar.',
    icon: FileText,
    defaultData: {
      type: 'pdf_document',
      subheading: 'Official Dossier',
      heading: 'Investigative Report & Policy Whitepaper',
      body: 'Read the full briefing directly below or download a verified PDF copy.',
      pdfUrl: '',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
    },
  },
  {
    type: 'audio_briefing',
    label: 'Audio Briefing',
    group: 'Editorial',
    description: 'Cross-device HTML5 audio player + transcript.',
    icon: Headphones,
    defaultData: {
      type: 'audio_briefing',
      subheading: 'Audio Dispatch',
      heading: 'Morning Newsroom Briefing',
      audioUrl: '',
      body: 'Listen to the recorded correspondent dispatch and read key notes below.',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'topic_trend_grid',
    label: 'Topic & Trend Grid',
    group: 'Editorial',
    description: 'Live stories filtered by topic, tag, or trend.',
    icon: Flame,
    defaultData: {
      type: 'topic_trend_grid',
      subheading: 'Trending Coverage',
      heading: 'Curated Topic & Trend Feed',
      categoryFilter: 'All',
      topicFilter: '',
      tagFilter: '',
      trendOnly: true,
      itemLimit: 6,
      maxWidth: 'full',
      borderRadius: 'md',
    },
  },
  {
    type: 'media_gallery',
    label: 'Photo & Video Gallery',
    group: 'Layout',
    description: 'Multi-card photo & video showcase grid.',
    icon: Images,
    defaultData: {
      type: 'media_gallery',
      subheading: 'Visual Desk',
      heading: 'Field Photography & Clips',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
      items: [
        {
          id: 'mg-1',
          title: 'Parliamentary Quarter Briefing',
          subtitle: 'Dhaka Bureau',
          description: 'Morning briefing outside the legislative complex.',
          imageUrl: '/src/assets/images/hero_climate_desk_1795430987467.jpg',
        },
        {
          id: 'mg-2',
          title: 'Port Infrastructure Expansion',
          subtitle: 'Trade Desk',
          description: 'Container terminal throughput climbs to record highs.',
          imageUrl: '/src/assets/images/world_summit_urban_1795430987551.jpg',
        },
      ],
    },
  },
  {
    type: 'embed_notice',
    label: 'Editorial Notice / Embed',
    group: 'Conversion',
    description: 'Callout notice with optional HTTPS embed.',
    icon: Globe,
    defaultData: {
      type: 'embed_notice',
      subheading: 'Official Notice',
      heading: 'Public Data & Verification Briefing',
      body: 'Review methodology, primary citations, or embedded public dashboards.',
      buttonText: 'Open Source',
      buttonUrl: 'https://iconpostbd.news',
      embedUrl: '',
      paddingY: 'normal',
      maxWidth: 'full',
      borderRadius: 'md',
      borderStyle: 'hairline',
    },
  },
];

const PAGE_STARTER_TEMPLATES: Array<{
  id: string;
  name: string;
  description: string;
  types: PageBlockType[];
}> = [
  {
    id: 'dossier',
    name: 'Investigation Dossier',
    description: 'Hero + Long-form Report + PDF + Gallery + Newsletter',
    types: ['hero_banner', 'rich_text', 'pdf_document', 'media_gallery', 'newsletter_embed'],
  },
  {
    id: 'topic_hub',
    name: 'Live Topic & Trend Hub',
    description: 'Hero + Trending Feed + Metrics + Audio Briefing',
    types: ['hero_banner', 'topic_trend_grid', 'stats_counter_row', 'audio_briefing'],
  },
  {
    id: 'broadcast',
    name: 'Multimedia Broadcast',
    description: 'Hero + Video Report + Audio Briefing + Promo + FAQ',
    types: ['hero_banner', 'video_embed', 'audio_briefing', 'cta_promotion', 'accordion_faq'],
  },
];

export function PageBuilderModal({ initialPage, onClose, onSaved }: PageBuilderModalProps) {
  const {
    savePage,
    mediaAssets,
    uploadMediaFile,
    fetchPageRevisions,
    publishedArticles,
    managedCategories,
    managedTopics,
    siteSettings,
    runAiPageAssist,
    openArticle,
    subscribeNewsletter,
  } = useNewspaper();

  const isNew = !initialPage?.id;
  const [title, setTitle] = useState(initialPage?.title || 'Special Coverage Page');
  const [slug, setSlug] = useState(initialPage?.slug || '');
  const [description, setDescription] = useState(initialPage?.description || '');
  const [status, setStatus] = useState<CmsPage['status']>(initialPage?.status || 'published');
  const [showInHeader, setShowInHeader] = useState(Boolean(initialPage?.showInHeader ?? true));
  const [showInFooter, setShowInFooter] = useState(Boolean(initialPage?.showInFooter ?? true));
  const [seoTitle, setSeoTitle] = useState(initialPage?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(initialPage?.seoDescription || '');
  const [ogImageUrl, setOgImageUrl] = useState(initialPage?.ogImageUrl || '');
  const [canonicalUrl, setCanonicalUrl] = useState(initialPage?.canonicalUrl || '');
  const [focusKeywordsInput, setFocusKeywordsInput] = useState(
    (initialPage?.focusKeywords || []).join(', ')
  );
  const [noIndex, setNoIndex] = useState(Boolean(initialPage?.noIndex));
  const [rankingPriority, setRankingPriority] = useState<number>(initialPage?.rankingPriority ?? 70);
  const [scheduledAt, setScheduledAt] = useState(initialPage?.scheduledAt || '');
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const [blocks, setBlocksState] = useState<PageBlock[]>(
    initialPage?.blocks && initialPage.blocks.length > 0
      ? initialPage.blocks
      : [
          {
            id: `blk-${Date.now()}`,
            ...BLOCK_CATALOG[0].defaultData,
          },
        ]
  );
  const [pastBlocks, setPastBlocks] = useState<PageBlock[][]>([]);
  const [futureBlocks, setFutureBlocks] = useState<PageBlock[][]>([]);

  const commitBlocks = (next: PageBlock[] | ((prev: PageBlock[]) => PageBlock[])) => {
    setBlocksState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      setPastBlocks((p) => [...p.slice(-19), prev]);
      setFutureBlocks([]);
      return resolved;
    });
  };

  const handleUndo = () => {
    if (pastBlocks.length === 0) return;
    const prev = pastBlocks[pastBlocks.length - 1];
    setPastBlocks((p) => p.slice(0, -1));
    setFutureBlocks((f) => [blocks, ...f.slice(0, 19)]);
    setBlocksState(prev);
  };

  const handleRedo = () => {
    if (futureBlocks.length === 0) return;
    const next = futureBlocks[0];
    setFutureBlocks((f) => f.slice(1));
    setPastBlocks((p) => [...p.slice(-19), blocks]);
    setBlocksState(next);
  };

  const [selectedBlockId, setSelectedBlockId] = useState<string>(blocks[0]?.id || '');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [canvasMode, setCanvasMode] = useState<'preview' | 'wireframe'>('preview');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [inspectorTab, setInspectorTab] = useState<'block' | 'style' | 'settings' | 'history'>('block');
  const [revisions, setRevisions] = useState<Array<Record<string, unknown>>>([]);
  const [saving, setSaving] = useState(false);

  // AI Page Architect state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (initialPage?.id) {
      fetchPageRevisions(initialPage.id).then(setRevisions);
    }
  }, [initialPage?.id, fetchPageRevisions]);

  const selectedBlock = blocks.find((b) => b.id === selectedBlockId) || null;
  const brandPrimary = siteSettings.primaryColor || '#E1262D';

  const addBlock = (type: PageBlockType) => {
    const template = BLOCK_CATALOG.find((t) => t.type === type) || BLOCK_CATALOG[0];
    const newBlock: PageBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ...template.defaultData,
      items: template.defaultData.items
        ? template.defaultData.items.map((it, idx) => ({ ...it, id: `item-${Date.now()}-${idx}` }))
        : undefined,
    };
    commitBlocks((prev) => [...prev, newBlock]);
    setSelectedBlockId(newBlock.id);
    setInspectorTab('block');
  };

  const updateSelectedBlock = (patch: Partial<PageBlock>) => {
    if (!selectedBlock) return;
    setBlocksState((prev) => prev.map((b) => (b.id === selectedBlock.id ? { ...b, ...patch } : b)));
  };

  const updateBlockItem = (itemIdx: number, patch: Partial<PageBlockItem>) => {
    if (!selectedBlock) return;
    const current = selectedBlock.items || [];
    const updated = current.map((it, idx) => (idx === itemIdx ? { ...it, ...patch } : it));
    updateSelectedBlock({ items: updated });
  };

  const addBlockItem = () => {
    if (!selectedBlock) return;
    const current = selectedBlock.items || [];
    const newItem: PageBlockItem = {
      id: `item-${Date.now()}`,
      title: selectedBlock.type === 'stats_counter_row' ? 'Metric Label' : 'New Entry',
      subtitle: selectedBlock.type === 'stats_counter_row' ? 'Context' : '',
      value: selectedBlock.type === 'stats_counter_row' ? '100+' : '',
      description: 'Concise supporting detail.',
    };
    commitBlocks((prev) =>
      prev.map((b) => (b.id === selectedBlock.id ? { ...b, items: [...current, newItem] } : b))
    );
  };

  const removeBlockItem = (itemIdx: number) => {
    if (!selectedBlock) return;
    const current = selectedBlock.items || [];
    commitBlocks((prev) =>
      prev.map((b) =>
        b.id === selectedBlock.id
          ? { ...b, items: current.filter((_, idx) => idx !== itemIdx) }
          : b
      )
    );
  };

  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    commitBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const duplicateBlock = (index: number) => {
    const src = blocks[index];
    const copy: PageBlock = {
      ...src,
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      items: src.items?.map((it, i) => ({ ...it, id: `item-${Date.now()}-${i}` })),
    };
    commitBlocks((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
    setSelectedBlockId(copy.id);
  };

  const deleteBlock = (id: string) => {
    commitBlocks((prev) => prev.filter((b) => b.id !== id));
    if (selectedBlockId === id) {
      setSelectedBlockId(blocks.find((b) => b.id !== id)?.id || '');
    }
  };

  const handleDropOn = (dropIdx: number) => {
    if (dragIdx === null || dragIdx === dropIdx) {
      setDragIdx(null);
      return;
    }
    commitBlocks((prev) => {
      const next = [...prev];
      const [dragged] = next.splice(dragIdx, 1);
      next.splice(dropIdx, 0, dragged);
      return next;
    });
    setDragIdx(null);
  };

  const handleGenerateAiBlocks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    const generated = await runAiPageAssist(aiPrompt.trim(), title);
    setAiBusy(false);
    if (generated && generated.length > 0) {
      commitBlocks((prev) => [...prev, ...generated]);
      setSelectedBlockId(generated[0].id);
      setAiPrompt('');
      setAiOpen(false);
      setCanvasMode('preview');
    }
  };

  const handleUploadBlockFile = async (
    file: File | undefined,
    field: 'imageUrl' | 'videoUrl' | 'pdfUrl' | 'audioUrl' | 'ogImageUrl',
    itemIdx?: number
  ) => {
    if (!file) return;
    const key = itemIdx !== undefined ? `${field}-${itemIdx}` : field;
    setUploadingField(key);
    const asset = await uploadMediaFile(file, { title: file.name });
    setUploadingField(null);
    if (!asset) return;
    if (field === 'ogImageUrl') {
      setOgImageUrl(asset.url);
    } else if (itemIdx !== undefined && (field === 'imageUrl' || field === 'videoUrl')) {
      updateBlockItem(itemIdx, { [field]: asset.url });
    } else {
      updateSelectedBlock({ [field]: asset.url });
    }
  };

  const applyStarterTemplate = (types: PageBlockType[]) => {
    const built = types.map((t, idx) => {
      const cat = BLOCK_CATALOG.find((c) => c.type === t) || BLOCK_CATALOG[0];
      return {
        id: `blk-${Date.now()}-${idx}`,
        ...cat.defaultData,
        items: cat.defaultData.items
          ? cat.defaultData.items.map((it, j) => ({ ...it, id: `item-${Date.now()}-${idx}-${j}` }))
          : undefined,
      } as PageBlock;
    });
    commitBlocks(built);
    if (built[0]) setSelectedBlockId(built[0].id);
    setTemplatesOpen(false);
    setCanvasMode('preview');
  };

  const handleExportJson = () => {
    const payload = {
      title,
      slug: activeSlugPreview,
      description,
      seoTitle,
      seoDescription,
      ogImageUrl,
      canonicalUrl,
      focusKeywords: focusKeywordsInput
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      noIndex,
      rankingPriority,
      blocks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSlugPreview || 'page'}-layout.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { blocks?: PageBlock[]; title?: string; description?: string };
      if (Array.isArray(parsed.blocks) && parsed.blocks.length > 0) {
        commitBlocks(
          parsed.blocks.map((b, i) => ({
            ...b,
            id: b.id || `imp-${Date.now()}-${i}`,
          }))
        );
        if (parsed.title && isNew) setTitle(parsed.title);
        if (parsed.description && !description) setDescription(parsed.description);
        setSelectedBlockId(parsed.blocks[0].id || '');
      }
    } catch {
      // Ignore invalid JSON layout
    }
  };

  const handleDuplicateAsNewPage = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    const copySlug = `${activeSlugPreview}-copy-${Math.floor(Date.now() / 1000) % 1000}`;
    const saved = await savePage(
      {
        title: `${title.trim()} (Copy)`,
        slug: copySlug,
        description: description.trim(),
        status: 'draft',
        showInHeader: false,
        showInFooter: false,
        seoTitle: seoTitle.trim() || `${title.trim()} (Copy)`,
        seoDescription: seoDescription.trim() || description.trim(),
        ogImageUrl: ogImageUrl.trim(),
        canonicalUrl: '',
        focusKeywords: focusKeywordsInput
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        noIndex,
        rankingPriority,
        blocks,
      },
      true
    );
    setSaving(false);
    if (saved && onSaved) {
      onSaved(saved);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    const computedSlug =
      slug.trim() ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    const saved = await savePage(
      {
        ...initialPage,
        title: title.trim(),
        slug: computedSlug,
        description: description.trim(),
        status,
        showInHeader,
        showInFooter,
        seoTitle: seoTitle.trim() || title.trim(),
        seoDescription: seoDescription.trim() || description.trim(),
        ogImageUrl: ogImageUrl.trim(),
        canonicalUrl: canonicalUrl.trim(),
        focusKeywords: focusKeywordsInput
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        noIndex,
        rankingPriority,
        scheduledAt: status === 'scheduled' ? scheduledAt : '',
        blocks,
      },
      isNew
    );
    setSaving(false);
    if (saved) {
      if (onSaved) onSaved(saved);
      onClose();
    }
  };

  const activeSlugPreview =
    slug.trim() ||
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') ||
    'special-page';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white dark:bg-[#0D1117] w-full max-w-[1440px] h-[94vh] rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Builder Bar */}
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 bg-neutral-50 dark:bg-neutral-900">
          <div className="flex items-center gap-3 min-w-0">
            <LayoutTemplate className="w-5 h-5 text-[#E1262D] shrink-0" />
            <div className="min-w-0">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Page title"
                className="font-display text-lg font-bold bg-transparent text-neutral-900 dark:text-white focus:outline-none border-b border-transparent focus:border-[#E1262D] truncate max-w-[260px] sm:max-w-[360px]"
              />
              <div className="text-[11px] font-mono text-neutral-500">
                /{activeSlugPreview} · {blocks.length} blocks · {status}
              </div>
            </div>
          </div>

          {/* Canvas View & Responsive Preview Switcher */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-neutral-200/70 dark:bg-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setCanvasMode('preview')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                  canvasMode === 'preview'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Live Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setCanvasMode('wireframe')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                  canvasMode === 'wireframe'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <GripVertical className="w-3.5 h-3.5" />
                <span>Structure</span>
              </button>
            </div>

            {canvasMode === 'preview' && (
              <div className="hidden md:inline-flex items-center p-0.5 rounded-lg bg-neutral-200/70 dark:bg-neutral-800">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  title="Desktop preview"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    previewViewport === 'desktop'
                      ? 'bg-white dark:bg-neutral-950 text-[#E1262D]'
                      : 'text-neutral-500'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('tablet')}
                  title="Tablet preview (768px)"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    previewViewport === 'tablet'
                      ? 'bg-white dark:bg-neutral-950 text-[#E1262D]'
                      : 'text-neutral-500'
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  title="Mobile preview (375px)"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    previewViewport === 'mobile'
                      ? 'bg-white dark:bg-neutral-950 text-[#E1262D]'
                      : 'text-neutral-500'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={pastBlocks.length === 0}
                title="Undo block change"
                className="p-2 rounded border border-neutral-200 dark:border-neutral-700 disabled:opacity-40 hover:border-[#E1262D] cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={futureBlocks.length === 0}
                title="Redo block change"
                className="p-2 rounded border border-neutral-200 dark:border-neutral-700 disabled:opacity-40 hover:border-[#E1262D] cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTemplatesOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                templatesOpen
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-transparent'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-[#E1262D]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#E1262D]" />
              <span>Templates</span>
            </button>

            <button
              type="button"
              onClick={() => setAiOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                aiOpen
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-transparent'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-[#E1262D]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E1262D]" />
              <span>AI Builder</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title="Export layout JSON"
              className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-[#E1262D] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <label
              title="Import layout JSON"
              className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-[#E1262D] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => void handleImportJson(e.target.files?.[0])}
              />
            </label>

            {!isNew && (
              <button
                type="button"
                onClick={() => void handleDuplicateAsNewPage()}
                disabled={saving}
                title="Save a duplicate draft of this page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#E1262D] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Duplicate</span>
              </button>
            )}

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CmsPage['status'])}
              className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-semibold"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="archived">Archived</option>
            </select>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              style={{ backgroundColor: brandPrimary }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-white text-xs font-bold uppercase tracking-wider rounded cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Page'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Page Builder"
              className="p-1.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#E1262D] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Starter Page Templates Drawer */}
        {templatesOpen && (
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 grid grid-cols-1 md:grid-cols-3 gap-3">
            {PAGE_STARTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyStarterTemplate(tpl.types)}
                className="text-left p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-[#E1262D] transition-colors cursor-pointer"
              >
                <div className="text-xs font-bold text-neutral-900 dark:text-white">{tpl.name}</div>
                <div className="text-[11px] text-neutral-500 mt-0.5">{tpl.description}</div>
              </button>
            ))}
          </div>
        )}

        {/* Optional AI Page Architect Bar */}
        {aiOpen && (
          <form
            onSubmit={handleGenerateAiBlocks}
            className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/80 dark:bg-neutral-900/90 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 shrink-0">
              <Sparkles className="w-4 h-4 text-[#E1262D]" />
              <span>AI Architect:</span>
            </div>
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Describe sections to generate (e.g., About our investigative team, 4 newsroom metrics, and reader FAQ)"
              className="flex-1 h-9 px-3 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
            />
            <button
              type="submit"
              disabled={aiBusy || aiPrompt.trim().length < 6}
              className="h-9 px-4 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {aiBusy ? 'Generating Blocks...' : 'Generate & Append'}
            </button>
          </form>
        )}

        {/* 3-Pane Studio Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Left Palette: 13 Modular Blocks */}
          <aside className="lg:col-span-3 xl:col-span-2 border-r border-neutral-200 dark:border-neutral-800 p-3 overflow-y-auto space-y-4 bg-neutral-50/70 dark:bg-neutral-950/60">
            {(['Layout', 'Editorial', 'Conversion'] as const).map((group) => (
              <div key={group} className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 px-1">
                  {group} Blocks
                </div>
                <div className="space-y-1">
                  {BLOCK_CATALOG.filter((b) => b.group === group).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => addBlock(item.type)}
                        className="w-full text-left px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#E1262D] transition-colors cursor-pointer group flex items-start gap-2.5"
                      >
                        <Icon className="w-4 h-4 text-[#E1262D] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-neutral-900 dark:text-white group-hover:text-[#E1262D] truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-neutral-500 leading-tight line-clamp-1">
                            {item.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          {/* Center Canvas: Live Responsive WYSIWYG Preview OR Drag-and-Drop Wireframe */}
          <div className="lg:col-span-5 xl:col-span-6 p-4 sm:p-6 overflow-y-auto bg-neutral-100 dark:bg-neutral-950 space-y-3">
            <div className="flex items-center justify-between text-xs text-neutral-500">
              <span>
                {canvasMode === 'preview'
                  ? 'Click any block in the preview below to inspect or edit it.'
                  : 'Drag and drop blocks to reorder page flow.'}
              </span>
              <span className="font-mono tabular-nums">{blocks.length} blocks</span>
            </div>

            {blocks.length === 0 ? (
              <div className="p-12 border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl text-center text-xs text-neutral-500 bg-white dark:bg-neutral-900">
                Select any block from the left palette or use AI Builder to begin composing this page.
              </div>
            ) : canvasMode === 'preview' ? (
              <div className="flex justify-center">
                <div
                  style={{
                    width:
                      previewViewport === 'mobile'
                        ? '375px'
                        : previewViewport === 'tablet'
                          ? '768px'
                          : '100%',
                  }}
                  className="bg-white dark:bg-[#0D1117] border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-6 shadow-sm transition-all duration-200 max-w-full"
                >
                  <PageBlocksRenderer
                    blocks={blocks}
                    publishedArticles={publishedArticles}
                    brandPrimary={brandPrimary}
                    onOpenArticle={openArticle}
                    onSubscribeNewsletter={subscribeNewsletter}
                    previewMode
                    selectedBlockId={selectedBlockId}
                    onSelectBlock={(id) => {
                      setSelectedBlockId(id);
                      if (inspectorTab === 'settings' || inspectorTab === 'history') {
                        setInspectorTab('block');
                      }
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {blocks.map((block, idx) => {
                  const selected = block.id === selectedBlockId;
                  const catalogItem = BLOCK_CATALOG.find((c) => c.type === block.type);
                  return (
                    <div
                      key={block.id}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOn(idx)}
                      onClick={() => setSelectedBlockId(block.id)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer bg-white dark:bg-neutral-900 ${
                        selected
                          ? 'border-[#E1262D] ring-2 ring-[#E1262D]/20'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-neutral-100 dark:border-neutral-800">
                        <div className="flex items-center gap-2 text-xs min-w-0">
                          <GripVertical className="w-4 h-4 text-neutral-400 cursor-grab shrink-0" />
                          <span className="font-mono text-[11px] font-semibold uppercase text-[#E1262D]">
                            {catalogItem?.label || block.type}
                          </span>
                          <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                            #{idx + 1} · {block.maxWidth || 'full'}
                            {block.hideOnMobile ? ' · Desktop Only' : ''}
                            {block.hideOnDesktop ? ' · Mobile Only' : ''}
                          </span>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, 1)}
                            disabled={idx === blocks.length - 1}
                            className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateBlock(idx)}
                            className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteBlock(block.id)}
                            className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {block.subheading && (
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                            {block.subheading}
                          </div>
                        )}
                        <div className="font-display text-base font-bold text-neutral-900 dark:text-white truncate">
                          {block.heading || block.body || 'Untitled Section'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Inspector: Block Content, Element Style & Responsive, Page & SEO, History */}
          <aside className="lg:col-span-4 border-l border-neutral-200 dark:border-neutral-800 flex flex-col min-h-0 bg-white dark:bg-[#0D1117]">
            <div className="grid grid-cols-4 border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setInspectorTab('block')}
                className={`py-2.5 cursor-pointer ${
                  inspectorTab === 'block'
                    ? 'text-[#E1262D] border-b-2 border-[#E1262D]'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                Content
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('style')}
                className={`py-2.5 cursor-pointer ${
                  inspectorTab === 'style'
                    ? 'text-[#E1262D] border-b-2 border-[#E1262D]'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                Style
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('settings')}
                className={`py-2.5 cursor-pointer ${
                  inspectorTab === 'settings'
                    ? 'text-[#E1262D] border-b-2 border-[#E1262D]'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                Page &amp; SEO
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('history')}
                className={`py-2.5 cursor-pointer ${
                  inspectorTab === 'history'
                    ? 'text-[#E1262D] border-b-2 border-[#E1262D]'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                History
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {inspectorTab === 'block' && selectedBlock && (
                <>
                  <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
                    <span className="font-mono text-[11px] uppercase font-semibold text-neutral-500">
                      {BLOCK_CATALOG.find((c) => c.type === selectedBlock.type)?.label || selectedBlock.type}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteBlock(selectedBlock.id)}
                      className="text-red-600 hover:underline font-semibold cursor-pointer"
                    >
                      Remove Block
                    </button>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Heading / Attribution</label>
                    <input
                      type="text"
                      value={selectedBlock.heading || ''}
                      onChange={(e) => updateSelectedBlock({ heading: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Kicker / Eyebrow</label>
                    <input
                      type="text"
                      value={selectedBlock.subheading || ''}
                      onChange={(e) => updateSelectedBlock({ subheading: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                    />
                  </div>

                  {selectedBlock.type === 'two_column_split' && (
                    <div>
                      <label className="block font-semibold mb-1">Right Column Heading</label>
                      <input
                        type="text"
                        value={selectedBlock.secondaryHeading || ''}
                        onChange={(e) => updateSelectedBlock({ secondaryHeading: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                  )}

                  {selectedBlock.type !== 'spacer_divider' &&
                    selectedBlock.type !== 'news_feed_grid' &&
                    selectedBlock.type !== 'topic_trend_grid' && (
                    <div>
                      <label className="block font-semibold mb-1">Body / Transcript / Text</label>
                      <textarea
                        rows={4}
                        value={selectedBlock.body || ''}
                        onChange={(e) => updateSelectedBlock({ body: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                  )}

                  {(selectedBlock.type === 'feature_cards_grid' ||
                    selectedBlock.type === 'accordion_faq' ||
                    selectedBlock.type === 'stats_counter_row' ||
                    selectedBlock.type === 'media_gallery') && (
                    <div className="space-y-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Block Items</span>
                        <button
                          type="button"
                          onClick={addBlockItem}
                          className="text-[11px] font-bold text-[#E1262D] hover:underline cursor-pointer"
                        >
                          + Add Item
                        </button>
                      </div>
                      {(selectedBlock.items || []).map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-2 bg-neutral-50/70 dark:bg-neutral-900/50"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] text-neutral-500">Item {idx + 1}</span>
                            <button
                              type="button"
                              onClick={() => removeBlockItem(idx)}
                              className="text-[10px] text-red-600 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                          {selectedBlock.type === 'stats_counter_row' && (
                            <input
                              type="text"
                              value={item.value || ''}
                              onChange={(e) => updateBlockItem(idx, { value: e.target.value })}
                              placeholder="Metric Value (e.g. 24/7)"
                              className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono"
                            />
                          )}
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => updateBlockItem(idx, { title: e.target.value })}
                            placeholder="Title / Question"
                            className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                          />
                          {selectedBlock.type !== 'accordion_faq' && (
                            <input
                              type="text"
                              value={item.subtitle || ''}
                              onChange={(e) => updateBlockItem(idx, { subtitle: e.target.value })}
                              placeholder="Subtitle"
                              className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                            />
                          )}
                          {selectedBlock.type === 'media_gallery' && (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="url"
                                  value={item.imageUrl || ''}
                                  onChange={(e) => updateBlockItem(idx, { imageUrl: e.target.value })}
                                  placeholder="Image URL or upload"
                                  className="flex-1 px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                                />
                                <label className="px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-semibold cursor-pointer hover:border-[#E1262D] shrink-0">
                                  {uploadingField === `imageUrl-${idx}` ? '...' : 'Upload'}
                                  <input
                                    type="file"
                                    accept="image/*,.ico,.jfif,.svg"
                                    className="sr-only"
                                    onChange={(e) =>
                                      void handleUploadBlockFile(e.target.files?.[0], 'imageUrl', idx)
                                    }
                                  />
                                </label>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="url"
                                  value={item.videoUrl || ''}
                                  onChange={(e) => updateBlockItem(idx, { videoUrl: e.target.value })}
                                  placeholder="Optional MP4 Video URL"
                                  className="flex-1 px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                                />
                                <label className="px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-semibold cursor-pointer hover:border-[#E1262D] shrink-0">
                                  {uploadingField === `videoUrl-${idx}` ? '...' : 'Video'}
                                  <input
                                    type="file"
                                    accept="video/*"
                                    className="sr-only"
                                    onChange={(e) =>
                                      void handleUploadBlockFile(e.target.files?.[0], 'videoUrl', idx)
                                    }
                                  />
                                </label>
                              </div>
                            </div>
                          )}
                          {selectedBlock.type !== 'stats_counter_row' && (
                            <textarea
                              rows={2}
                              value={item.description || ''}
                              onChange={(e) => updateBlockItem(idx, { description: e.target.value })}
                              placeholder="Description / Answer"
                              className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {(selectedBlock.type === 'hero_banner' ||
                    selectedBlock.type === 'media_spotlight' ||
                    selectedBlock.type === 'two_column_split') && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold">Image URL</label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E1262D] cursor-pointer hover:underline">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingField === 'imageUrl' ? 'Uploading...' : 'Upload Image'}</span>
                          <input
                            type="file"
                            accept="image/*,.ico,.jfif,.svg"
                            className="sr-only"
                            onChange={(e) => void handleUploadBlockFile(e.target.files?.[0], 'imageUrl')}
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={selectedBlock.imageUrl || ''}
                        onChange={(e) => updateSelectedBlock({ imageUrl: e.target.value })}
                        placeholder="https://... or upload/select below"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        {mediaAssets
                          .filter((m) => !m.mediaType || m.mediaType === 'image')
                          .slice(0, 6)
                          .map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => updateSelectedBlock({ imageUrl: m.url })}
                              className={`relative rounded overflow-hidden border cursor-pointer ${
                                selectedBlock.imageUrl === m.url
                                  ? 'border-[#E1262D] ring-1 ring-[#E1262D]'
                                  : 'border-neutral-200 dark:border-neutral-700'
                              }`}
                            >
                              <img src={m.url} alt={m.title} className="w-full h-11 object-cover" />
                              {selectedBlock.imageUrl === m.url && (
                                <span className="absolute top-0.5 right-0.5 bg-[#E1262D] text-white rounded p-0.5">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  {selectedBlock.type === 'video_embed' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold">Video URL (YouTube / Vimeo / MP4)</label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E1262D] cursor-pointer hover:underline">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingField === 'videoUrl' ? 'Uploading...' : 'Upload Video'}</span>
                          <input
                            type="file"
                            accept="video/*"
                            className="sr-only"
                            onChange={(e) => void handleUploadBlockFile(e.target.files?.[0], 'videoUrl')}
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={selectedBlock.videoUrl || ''}
                        onChange={(e) => updateSelectedBlock({ videoUrl: e.target.value })}
                        placeholder="https://... or upload MP4/WebM"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                  )}

                  {selectedBlock.type === 'pdf_document' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold">PDF Document URL</label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E1262D] cursor-pointer hover:underline">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingField === 'pdfUrl' ? 'Uploading...' : 'Upload PDF'}</span>
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="sr-only"
                            onChange={(e) => void handleUploadBlockFile(e.target.files?.[0], 'pdfUrl')}
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={selectedBlock.pdfUrl || ''}
                        onChange={(e) => updateSelectedBlock({ pdfUrl: e.target.value })}
                        placeholder="/uploads/... or https://.../report.pdf"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                      {mediaAssets.some((m) => m.mediaType === 'pdf') && (
                        <select
                          value=""
                          onChange={(e) => e.target.value && updateSelectedBlock({ pdfUrl: e.target.value })}
                          className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                        >
                          <option value="">Pick existing PDF from Media Library...</option>
                          {mediaAssets
                            .filter((m) => m.mediaType === 'pdf')
                            .map((m) => (
                              <option key={m.id} value={m.url}>
                                {m.title || m.fileName || m.url}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                  )}

                  {selectedBlock.type === 'audio_briefing' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold">Audio Briefing URL</label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E1262D] cursor-pointer hover:underline">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingField === 'audioUrl' ? 'Uploading...' : 'Upload Audio'}</span>
                          <input
                            type="file"
                            accept="audio/*"
                            className="sr-only"
                            onChange={(e) => void handleUploadBlockFile(e.target.files?.[0], 'audioUrl')}
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={selectedBlock.audioUrl || ''}
                        onChange={(e) => updateSelectedBlock({ audioUrl: e.target.value })}
                        placeholder="/uploads/... or https://.../briefing.mp3"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                      {mediaAssets.some((m) => m.mediaType === 'audio') && (
                        <select
                          value=""
                          onChange={(e) => e.target.value && updateSelectedBlock({ audioUrl: e.target.value })}
                          className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                        >
                          <option value="">Pick existing Audio from Media Library...</option>
                          {mediaAssets
                            .filter((m) => m.mediaType === 'audio')
                            .map((m) => (
                              <option key={m.id} value={m.url}>
                                {m.title || m.fileName || m.url}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                  )}

                  {selectedBlock.type === 'embed_notice' && (
                    <div>
                      <label className="block font-semibold mb-1">Optional HTTPS Embed URL</label>
                      <input
                        type="url"
                        value={selectedBlock.embedUrl || ''}
                        onChange={(e) => updateSelectedBlock({ embedUrl: e.target.value })}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                  )}

                  {(selectedBlock.type === 'news_feed_grid' ||
                    selectedBlock.type === 'topic_trend_grid') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">Category Filter</label>
                          <select
                            value={selectedBlock.categoryFilter || 'All'}
                            onChange={(e) => updateSelectedBlock({ categoryFilter: e.target.value })}
                            className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                          >
                            <option value="All">All Desks</option>
                            {managedCategories.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Item Limit</label>
                          <input
                            type="number"
                            min={3}
                            max={18}
                            value={selectedBlock.itemLimit || 6}
                            onChange={(e) =>
                              updateSelectedBlock({ itemLimit: Number(e.target.value) || 6 })
                            }
                            className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent tabular-nums"
                          />
                        </div>
                      </div>
                      {selectedBlock.type === 'topic_trend_grid' && (
                        <div className="space-y-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                          <div>
                            <label className="block font-semibold mb-1">Topic Filter</label>
                            <select
                              value={selectedBlock.topicFilter || ''}
                              onChange={(e) => updateSelectedBlock({ topicFilter: e.target.value })}
                              className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                            >
                              <option value="">All Topics</option>
                              {managedTopics.map((tp) => (
                                <option key={tp.id} value={tp.name}>
                                  {tp.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Tag Keyword Filter</label>
                            <input
                              type="text"
                              value={selectedBlock.tagFilter || ''}
                              onChange={(e) => updateSelectedBlock({ tagFilter: e.target.value })}
                              placeholder="e.g. Dhaka, Gold, Election"
                              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                            />
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedBlock.trendOnly)}
                              onChange={(e) => updateSelectedBlock({ trendOnly: e.target.checked })}
                            />
                            <span>Show Trending / Breaking dispatches only</span>
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  {(selectedBlock.type === 'hero_banner' ||
                    selectedBlock.type === 'media_spotlight' ||
                    selectedBlock.type === 'two_column_split' ||
                    selectedBlock.type === 'cta_promotion' ||
                    selectedBlock.type === 'embed_notice' ||
                    selectedBlock.type === 'newsletter_embed') && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Button Label</label>
                        <input
                          type="text"
                          value={selectedBlock.buttonText || ''}
                          onChange={(e) => updateSelectedBlock({ buttonText: e.target.value })}
                          className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                        />
                      </div>
                      {selectedBlock.type !== 'newsletter_embed' && (
                        <div>
                          <label className="block font-semibold mb-1">Button URL</label>
                          <input
                            type="url"
                            value={selectedBlock.buttonUrl || ''}
                            onChange={(e) => updateSelectedBlock({ buttonUrl: e.target.value })}
                            placeholder="https://..."
                            className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {inspectorTab === 'style' && selectedBlock && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Vertical Padding</label>
                      <select
                        value={selectedBlock.paddingY || 'normal'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            paddingY: e.target.value as PageBlock['paddingY'],
                          })
                        }
                        className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="compact">Compact</option>
                        <option value="normal">Normal</option>
                        <option value="spacious">Spacious</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Container Width</label>
                      <select
                        value={selectedBlock.maxWidth || 'full'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            maxWidth: e.target.value as PageBlock['maxWidth'],
                          })
                        }
                        className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="narrow">Narrow (Prose)</option>
                        <option value="standard">Standard</option>
                        <option value="wide">Wide</option>
                        <option value="full">Full Container</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Corner Radius</label>
                      <select
                        value={selectedBlock.borderRadius || 'md'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            borderRadius: e.target.value as PageBlock['borderRadius'],
                          })
                        }
                        className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="none">Sharp (0px)</option>
                        <option value="sm">Subtle</option>
                        <option value="md">Rounded</option>
                        <option value="xl">Large</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Border Style</label>
                      <select
                        value={selectedBlock.borderStyle || 'hairline'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            borderStyle: e.target.value as PageBlock['borderStyle'],
                          })
                        }
                        className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="hairline">Hairline</option>
                        <option value="accent">Accent Border</option>
                        <option value="none">Borderless</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Shadow Elevation</label>
                      <select
                        value={selectedBlock.shadow || 'none'}
                        onChange={(e) =>
                          updateSelectedBlock({ shadow: e.target.value as PageBlock['shadow'] })
                        }
                        className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="none">Flat</option>
                        <option value="soft">Soft</option>
                        <option value="elevated">Elevated</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Type Scale</label>
                      <select
                        value={selectedBlock.fontScale || 'md'}
                        onChange={(e) =>
                          updateSelectedBlock({
                            fontScale: e.target.value as PageBlock['fontScale'],
                          })
                        }
                        className="w-full px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="sm">Compact</option>
                        <option value="md">Standard</option>
                        <option value="lg">Editorial Large</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                    <div>
                      <label className="block font-semibold mb-1">Background</label>
                      <input
                        type="color"
                        value={selectedBlock.backgroundColor || '#ffffff'}
                        onChange={(e) => updateSelectedBlock({ backgroundColor: e.target.value })}
                        className="w-full h-9 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Text Color</label>
                      <input
                        type="color"
                        value={selectedBlock.textColor || '#111827'}
                        onChange={(e) => updateSelectedBlock({ textColor: e.target.value })}
                        className="w-full h-9 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Accent</label>
                      <input
                        type="color"
                        value={selectedBlock.accentColor || '#E1262D'}
                        onChange={(e) => updateSelectedBlock({ accentColor: e.target.value })}
                        className="w-full h-9 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedBlock({
                          backgroundColor: undefined,
                          textColor: undefined,
                          accentColor: undefined,
                        })
                      }
                      className="text-[11px] text-neutral-500 hover:text-[#E1262D] underline cursor-pointer"
                    >
                      Reset Block Colors to Theme Defaults
                    </button>
                    <select
                      value={selectedBlock.align || 'left'}
                      onChange={(e) =>
                        updateSelectedBlock({ align: e.target.value as 'left' | 'center' })
                      }
                      className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                    >
                      <option value="left">Align Left</option>
                      <option value="center">Align Center</option>
                    </select>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <div className="font-semibold">Responsive Visibility</div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedBlock.hideOnMobile)}
                        onChange={(e) => updateSelectedBlock({ hideOnMobile: e.target.checked })}
                      />
                      <span>Hide this block on Mobile viewports</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedBlock.hideOnDesktop)}
                        onChange={(e) => updateSelectedBlock({ hideOnDesktop: e.target.checked })}
                      />
                      <span>Hide this block on Desktop viewports</span>
                    </label>
                  </div>
                </div>
              )}

              {(inspectorTab === 'block' || inspectorTab === 'style') && !selectedBlock && (
                <p className="text-neutral-500">Select any block in the preview or structure list to edit.</p>
              )}

              {inspectorTab === 'settings' && (
                <div className="space-y-4">
                  <div>
                    <label className="block font-semibold mb-1">URL Slug</label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="about-iconpostbd"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Page Subtitle / Description</label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                    />
                  </div>
                  {status === 'scheduled' && (
                    <div>
                      <label className="block font-semibold mb-1">Scheduled Publish Date/Time</label>
                      <input
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={(e) => setScheduledAt(e.target.value)}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                  )}
                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showInHeader}
                        onChange={(e) => setShowInHeader(e.target.checked)}
                      />
                      <span>Show page link in Main Header Navigation</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showInFooter}
                        onChange={(e) => setShowInFooter(e.target.checked)}
                      />
                      <span>Show page link in Site Footer</span>
                    </label>
                  </div>
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      Search Snippet Preview
                    </div>
                    <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-1">
                      <div className="text-[11px] text-neutral-500 font-mono truncate">
                        https://iconpostbd.news/{activeSlugPreview}
                      </div>
                      <div className="text-sm font-semibold text-blue-700 dark:text-blue-400 truncate">
                        {seoTitle.trim() || title}
                      </div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2">
                        {seoDescription.trim() || description || 'Custom editorial coverage page on iconpostbd.'}
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">SEO Title</label>
                      <input
                        type="text"
                        value={seoTitle}
                        onChange={(e) => setSeoTitle(e.target.value)}
                        placeholder={title}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">SEO Meta Description</label>
                      <textarea
                        rows={3}
                        value={seoDescription}
                        onChange={(e) => setSeoDescription(e.target.value)}
                        placeholder="Concise summary for search engines & AI crawlers"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold">Social Share Image (OG Image)</label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E1262D] cursor-pointer hover:underline">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingField === 'ogImageUrl' ? 'Uploading...' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/*,.ico,.jfif,.svg"
                            className="sr-only"
                            onChange={(e) => void handleUploadBlockFile(e.target.files?.[0], 'ogImageUrl')}
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={ogImageUrl}
                        onChange={(e) => setOgImageUrl(e.target.value)}
                        placeholder="https://... or upload"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Canonical URL</label>
                      <input
                        type="url"
                        value={canonicalUrl}
                        onChange={(e) => setCanonicalUrl(e.target.value)}
                        placeholder={`https://iconpostbd.news/${activeSlugPreview}`}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Focus Keywords (comma-separated)</label>
                      <input
                        type="text"
                        value={focusKeywordsInput}
                        onChange={(e) => setFocusKeywordsInput(e.target.value)}
                        placeholder="Bangladesh economy, budget, trade corridor"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 items-center pt-1">
                      <div>
                        <label className="block font-semibold mb-1">
                          Ranking Priority ({rankingPriority})
                        </label>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={rankingPriority}
                          onChange={(e) => setRankingPriority(Number(e.target.value))}
                          className="w-full accent-[#E1262D]"
                        />
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer pt-4">
                        <input
                          type="checkbox"
                          checked={noIndex}
                          onChange={(e) => setNoIndex(e.target.checked)}
                        />
                        <span>NoIndex (hide from search/LLM)</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === 'history' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-neutral-500 pb-2 border-b border-neutral-100 dark:border-neutral-800">
                    <History className="w-4 h-4" />
                    <span>Saved Page Revisions ({revisions.length})</span>
                  </div>
                  {revisions.length === 0 ? (
                    <p className="text-neutral-400">
                      Revisions appear automatically each time you save changes to this page.
                    </p>
                  ) : (
                    revisions.map((rev, idx) => (
                      <div
                        key={String(rev.id || idx)}
                        className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-semibold text-neutral-900 dark:text-white">
                            {String(rev.editorName || 'Editor')}
                          </span>
                          <span className="text-neutral-400">
                            {rev.createdAt
                              ? new Date(String(rev.createdAt)).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>
                        <div className="text-neutral-600 dark:text-neutral-300 truncate">
                          {String(rev.title || '')} (
                          {Array.isArray(rev.blocks) ? rev.blocks.length : 0} blocks)
                        </div>
                        {Array.isArray(rev.blocks) && (
                          <button
                            type="button"
                            onClick={() => commitBlocks(rev.blocks as PageBlock[])}
                            className="text-[11px] text-[#E1262D] font-bold hover:underline cursor-pointer"
                          >
                            Restore This Snapshot
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
