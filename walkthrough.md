# Binduz Newspaper CMS — Audit & Verification Walkthrough

# Security Summary

- **Reverse-Proxy Trust & Rate-Limiter Memory Bounds (`server.ts`)**: Enabled `app.set('trust proxy', 1)` so `req.ip` resolves accurately behind Cloud Run / reverse proxies, and added sliding-window cleanup (`pruneExpiredBuckets`) to both `rateBuckets` and `loginFailureBuckets` to prevent unbounded memory growth.
- **SSRF & HTTP Redirect Hardening (`server.ts`)**: Expanded `isSafeExternalFeedUrl` to reject credentials, loopback (`127.*`, `0.0.0.0`, `[::1]`), RFC-1918 (`10.*`, `172.16.0.0/12`, `192.168.*`), link-local (`169.254.*`), and IPv6 ULA/link-local ranges (`fc*`, `fd*`, `fe80:*`). Enforced `redirect: 'manual'` on webhooks (`dispatchEditorialWebhook`) and multi-hop allowlist validation (`safeFetchAllowedFeed`) across all outbound RSS feed fetches.
- **RBAC Matrix Escalation Prevention (`server.ts`, `firestore.rules`)**: Hardened `save_role_permissions`, `resolvePermissionsForRole`, `restore_backup`, and Firestore `isValidRolePermissionConfig` so `Super Admin` retains full administrative/newsroom privileges and `Guest` / `Registered User` can never be granted editorial, moderation, configuration, or newsroom access.
- **Admin Configuration Redaction (`server.ts`)**: Updated `buildSanitizedAdminResponse` so `webhookUrl`, `automationSettings`, and `publicApiCorsOrigins` are omitted when returning admin state to non-admin editorial roles (`Writer`, `Reporter`, `Proofreader`, `Journalist`).
- **Stored XSS & Unsafe URL Containment (`server.ts`, `CustomPageView.tsx`, `ArticleReaderModal.tsx`, `Header.tsx`, `Footer.tsx`)**: Sanitized `imageUrl`, `ogImageUrl`, `videoUrl`, `audioUrl`, `pdfUrl`, `sourceUrl`, `canonicalUrl`, `embedUrl`, `buttonUrl`, navigation `targetValue`, campaign `targetUrl`, and `restore_backup` payloads server-side, stripping `javascript:`, `vbscript:`, and `data:` URIs. Enforced matching HTTP(S)/local `/uploads/` checks on client media, PDF iframes, YouTube/Vimeo embeds, and `embed_notice` HTTPS frames.
- **Comment Gates & Input Hygiene (`server.ts`)**: Enforced global `siteSettings.enableComments` and per-article `allowComments !== false` checks in `POST /api/comments` alongside HTML angle-bracket and control-character stripping.
- **API Routing & Stealth Gateway Headers (`server.ts`)**: Enforced `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store, no-cache, must-revalidate, private` on `/deep/touch/mock` right before response headers flush (`res.writeHead`), and added a `404` JSON handler for unmatched `/api/*` paths before SPA fallback.
- **Secrets & Upload Storage Hygiene (`.gitignore`)**: Added `.binduz-api-keys.json` and `.binduz-uploads/` to `.gitignore`.
- **Firestore Rules & Schema Parity (`firestore.rules`, `firebase-blueprint.json`, `firestore.rules.test.ts`)**: Synchronized `isValidPageRevision` (`blocks <= 35`), added `HomepageSection` styling fields (`paddingY`, `columns`, `showAuthor`, `showDate`, `showExcerpt`, `showImages`, `themeMode`, `customCssClass`) to both `firestore.rules` and `firebase-blueprint.json`, synced extended `Article`/`CmsPage`/`MediaAsset`/`SiteSettings` properties, linted with `@firebase/eslint-plugin-security-rules`, and deployed via `fax.DeployRules`.
- **Functional & Admin UX Fixes (`HeroEditorial.tsx`, `CustomPageView.tsx`, `NewsGridSections.tsx`, `NewspaperContext.tsx`, `NewsroomDashboard.tsx`)**: Fixed `HeroEditorial` visual-edit link to deep-link directly to the hero section inside CMS, enabled public visitors to trigger `view:frontpage` / `view:page` CTA buttons on Magazine & Blog pages while keeping staff views gated, fixed `syncServerStoreIntoState` so deleted pages/categories/topics/tags/navigation items remain deleted, and added RSS feed deletion in the Admin Console.

## PoC Verification

- **Firestore Rules Lint & Schema/RBAC Verification**:
  - Command: `npx eslint firestore.rules && npx tsx -e "import { runDirtyDozenChecks } from './firestore.rules.test.ts'; console.log('DIRTY_DOZEN_OK:', runDirtyDozenChecks());"`
  - Result: Exit `0`; `DIRTY_DOZEN_OK: true` (covers shadow fields, oversized IDs, unbounded keyword arrays, 35-block cap parity, `HomepageSection` styling fields, and `Super Admin` / `Registered User` privilege invariants).
- **Rules Deployment**:
  - Deployed updated `firestore.rules` via `rpc_action` (`fax.DeployRules`) cleanly (`{}`).
- **TypeScript & Production Build Verification**:
  - `compile_applet` (`vite build`): Succeeded.
  - `lint_applet` (`tsc --noEmit`): Succeeded with zero errors.
- **Live Server Verification (`http://127.0.0.1:3000` after restart)**:
  - Verified `200` on `/`, `/api/health`, `/api/cms/state`, `/api/news/live` (`96` items), `/api/news/global?country=BD` (`31` items), `/api/markets/live`, `/api/weather/live`, `/robots.txt`, `/sitemap.xml`, `/news-sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt`, `/manifest.webmanifest`, `/api/public/feeds.json` (`24` items).
  - Verified `404` JSON on unknown `/api/*`, `401`/`403` denials on all unauthenticated admin/staff/CMS/system/AI/comment endpoints, `400`/`404` on `/uploads/..%2Fpackage.json` and `/uploads/.binduz-cms-store.json`, `400` on invalid subscriber emails, `401` on invalid admin/staff credentials, and `403` on `/api/admin/claim` when `envConfigured: true`.
  - Verified `/robots.txt` excludes `/deep/touch/mock`, while `/deep/touch/mock` and `/deep/touch/mock.` return `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store, no-cache, must-revalidate, private`.
  - Verified `/api/cms/state` omits `webhookUrl`, `automationSettings`, and `publicApiCorsOrigins`.
