import assert from 'node:assert/strict';

/**
 * Security Rules Parity & Payload Verification Suite.
 * Ensures client-side payload sanitization matches firebase-blueprint.json & firestore.rules constraints.
 */
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const SLUG_REGEX = /^[a-z0-9-]{2,160}$/;

export function validateArticlePayloadShape(payload: Record<string, unknown>): { valid: boolean; reason?: string } {
  const allowedKeys = new Set([
    'id', 'slug', 'title', 'subtitle', 'excerpt', 'content', 'category', 'topic', 'status',
    'postFormat', 'visibility', 'isSticky', 'isHidden', 'priorityRank', 'allowComments',
    'authorId', 'authorName', 'imageUrl', 'ogImageUrl', 'videoUrl', 'audioUrl', 'pdfUrl', 'pdfTitle',
    'locationName', 'lat', 'lng', 'isBreaking', 'isTrending', 'isFeatured', 'isEditorsPick', 'isSpecialReport',
    'sourceName', 'sourceUrl', 'views', 'likesCount', 'commentsCount',
    'seoTitle', 'seoDescription', 'focusKeywords', 'tags', 'aiSummary', 'canonicalUrl',
    'schemaType', 'noIndex', 'language', 'scheduledAt', 'publishedAt', 'deletedAt', 'previousStatus', 'createdAt', 'updatedAt',
  ]);

  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) {
      return { valid: false, reason: `Shadow field rejected: ${key}` };
    }
  }

  if (typeof payload.id !== 'string' || !ID_REGEX.test(payload.id)) {
    return { valid: false, reason: 'Invalid or oversized document ID' };
  }

  if (typeof payload.slug !== 'string' || !SLUG_REGEX.test(payload.slug)) {
    return { valid: false, reason: 'Invalid slug format' };
  }

  if (Array.isArray(payload.focusKeywords) && payload.focusKeywords.length > 10) {
    return { valid: false, reason: 'focusKeywords exceeds 10 items' };
  }

  if (Array.isArray(payload.tags) && payload.tags.length > 15) {
    return { valid: false, reason: 'tags exceeds 15 items' };
  }

  return { valid: true };
}

export function validateCmsPagePayloadShape(payload: Record<string, unknown>): { valid: boolean; reason?: string } {
  const allowedKeys = new Set([
    'id', 'slug', 'title', 'description', 'status', 'showInHeader', 'showInFooter',
    'blocks', 'seoTitle', 'seoDescription', 'ogImageUrl', 'canonicalUrl', 'focusKeywords',
    'noIndex', 'rankingPriority', 'authorId', 'authorName',
    'scheduledAt', 'publishedAt', 'createdAt', 'updatedAt',
  ]);

  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) {
      return { valid: false, reason: `Shadow field rejected on page: ${key}` };
    }
  }

  if (typeof payload.id !== 'string' || !ID_REGEX.test(payload.id)) {
    return { valid: false, reason: 'Invalid page ID' };
  }

  if (typeof payload.slug !== 'string' || !SLUG_REGEX.test(payload.slug)) {
    return { valid: false, reason: 'Invalid page slug' };
  }

  if (!Array.isArray(payload.blocks) || payload.blocks.length > 35) {
    return { valid: false, reason: 'Page blocks must be an array of <= 35 items' };
  }

  return { valid: true };
}

export function validateHomepageSectionPayloadShape(payload: Record<string, unknown>): { valid: boolean; reason?: string } {
  const allowedKeys = new Set([
    'id', 'sectionType', 'title', 'subtitle', 'visible', 'orderIndex', 'itemCount',
    'categoryFilter', 'layoutVariant', 'accentColor', 'promoHeadline', 'promoBody',
    'promoImageUrl', 'promoVideoUrl', 'promoButtonText', 'promoButtonUrl',
    'autoPlayMs', 'paddingY', 'columns', 'showAuthor', 'showDate', 'showExcerpt',
    'showImages', 'themeMode', 'customCssClass', 'updatedBy', 'updatedAt',
  ]);

  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) {
      return { valid: false, reason: `Shadow field rejected on homepage section: ${key}` };
    }
  }

  if (typeof payload.id !== 'string' || !ID_REGEX.test(payload.id)) {
    return { valid: false, reason: 'Invalid section ID' };
  }

  if (payload.columns !== undefined && payload.columns !== 2 && payload.columns !== 3 && payload.columns !== 4) {
    return { valid: false, reason: 'Invalid columns value' };
  }

  return { valid: true };
}

export function validateRoleMatrixInvariant(entry: Record<string, unknown>): { valid: boolean; reason?: string } {
  const roleName = String(entry.roleName || '');
  if (roleName === 'Super Admin') {
    if (
      !entry.canPublish ||
      !entry.canManageRoles ||
      !entry.canConfigureSettings ||
      !entry.canAccessNewsroom ||
      entry.canViewAnalytics === false ||
      entry.canManageSubscribers === false ||
      entry.canManageAutomation === false ||
      entry.canManageSocial === false
    ) {
      return { valid: false, reason: 'Super Admin cannot be stripped of core privileges' };
    }
  }
  if (roleName === 'Guest' || roleName === 'Registered User') {
    if (
      entry.canAccessNewsroom ||
      entry.canManageRoles ||
      entry.canConfigureSettings ||
      entry.canEditAll ||
      entry.canPublish ||
      entry.canViewAnalytics ||
      entry.canManageSubscribers ||
      entry.canManageAutomation ||
      entry.canManageSocial
    ) {
      return { valid: false, reason: 'Reader/Guest roles cannot receive newsroom or admin privileges' };
    }
  }
  return { valid: true };
}

export function runDirtyDozenChecks(): boolean {
  // 1. Shadow field injection on article
  assert.equal(
    validateArticlePayloadShape({ id: 'art-1', slug: 'valid-slug', isVerifiedAdminHack: true }).valid,
    false
  );
  // 2. 1.5KB junk ID poisoning
  assert.equal(
    validateArticlePayloadShape({ id: 'A'.repeat(1500), slug: 'valid-slug' }).valid,
    false
  );
  // 3. Unbounded array exhaustion on article
  assert.equal(
    validateArticlePayloadShape({
      id: 'art-2',
      slug: 'valid-slug',
      focusKeywords: Array.from({ length: 25 }, (_, i) => `kw-${i}`),
    }).valid,
    false
  );
  // 4. Oversized CMS page blocks > 35
  assert.equal(
    validateCmsPagePayloadShape({
      id: 'page-1',
      slug: 'about',
      blocks: Array.from({ length: 36 }, () => ({ type: 'rich_text' })),
    }).valid,
    false
  );
  // 5. Valid article with extended fields passes
  assert.equal(
    validateArticlePayloadShape({
      id: 'art-3',
      slug: 'climate-prospective-2026',
      topic: 'Climate & Disaster Desk',
      tags: ['Energy', 'Policy'],
      focusKeywords: ['climate', 'energy'],
    }).valid,
    true
  );
  // 6. Valid CMS page with up to 35 blocks & SEO fields passes
  assert.equal(
    validateCmsPagePayloadShape({
      id: 'page-magazine',
      slug: 'magazine',
      ogImageUrl: '/src/assets/images/hero_climate_desk_1795430987467.jpg',
      rankingPriority: 95,
      blocks: Array.from({ length: 30 }, (_, idx) => ({ id: `b-${idx}`, type: 'rich_text' })),
    }).valid,
    true
  );
  // 7. HomepageSection styling fields parity passes & rejects unknown shadow field
  assert.equal(
    validateHomepageSectionPayloadShape({
      id: 'sec-latest-news',
      paddingY: 'normal',
      columns: 3,
      showExcerpt: true,
      showImages: true,
      themeMode: 'auto',
    }).valid,
    true
  );
  assert.equal(
    validateHomepageSectionPayloadShape({
      id: 'sec-latest-news',
      evilInjectedFlag: true,
    }).valid,
    false
  );
  // 8. Role matrix privilege escalation invariants
  assert.equal(
    validateRoleMatrixInvariant({ roleName: 'Registered User', canAccessNewsroom: true, canManageRoles: true }).valid,
    false
  );
  assert.equal(
    validateRoleMatrixInvariant({ roleName: 'Super Admin', canPublish: false, canManageRoles: true }).valid,
    false
  );
  assert.equal(
    validateRoleMatrixInvariant({ roleName: 'Registered User', canComment: true, canBookmark: true, canAccessNewsroom: false }).valid,
    true
  );
  return true;
}
