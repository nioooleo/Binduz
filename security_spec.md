# Security Specification & Verification Matrix

## 1. Data & Access Control Invariants
1. **Strict PII & Vault Isolation**: Reader email addresses live solely in `/users_private/{userId}` and `/subscribers/{subscriberId}`. Server API secrets (`GEMINI_API_KEY`, `NEWS_API_KEY`) live strictly server-side in `.binduz-api-keys.json` (`0600`) or `process.env` and are masked (`maskApiSecret`) in admin summaries. Non-config staff (`Writer`, `Reporter`, `Proofreader`, `Journalist`) receive redacted `siteSettings` without `webhookUrl`, `automationSettings`, or `publicApiCorsOrigins`.
2. **RBAC Escalation Prevention**: Newly registered Firebase users default to `"Registered User"`, while `"Super Admin"` bootstrap is bound exclusively to verified `nioooleo@gmail.com` (`email_verified == true`) or private server Admin credentials (`scrypt` + HMAC Bearer). Both Firestore Rules and `POST /api/cms/mutate` (`save_role_permissions` & `restore_backup`) forbid stripping `Super Admin` privileges or granting `canAccessNewsroom` / editorial / admin booleans to `Guest` or `Registered User`.
3. **Immutable Audit & Ownership Fields**: `createdAt`, `authorId` / `ownerId`, and `/audit_logs/*` cannot be modified or deleted after creation. All Firestore writes verify `createdAt`/`updatedAt == request.time`.
4. **Published Content & Comment Gates**: Unauthenticated guests and standard readers can only fetch `status == "published"` (and non-`private`) articles and pages. `POST /api/comments` requires a verified session and enforces both global `enableComments` and article-level `allowComments`.
5. **URL, Upload & SSRF Containment**: All uploaded media passes magic-byte verification, filename regex checks, and non-executable MIME allowlists (blocking SVG/HTML/JS). Outbound RSS fetches (`ALLOWED_RSS_HOSTS` + validated redirect hops) and HTTPS webhooks (`redirect: 'manual'`) block private, loopback, link-local, and metadata IP ranges. All rendered media, embeds, and action URLs strip `javascript:`, `vbscript:`, and `data:text/html` payloads.
6. **Bounded Payloads & Stealth Admin**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), CMS pages & revisions support `<= 35` blocks, and stealth admin routes (`/deep/touch/mock`, `/api/admin/*`, `/api/system/*`, `/api/cms/admin-state`, `/api/cms/mutate`) emit `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store`.

## 2. Adversarial Verification Cases
1. **Role Self-Escalation on Signup / Matrix Mutation**: Attempt to register with `role: "Super Admin"` or mutate `Registered User` to `canAccessNewsroom: true` -> Denied / stripped.
2. **Shadow Field Injection on Article / HomepageSection**: `POST` with unknown fields (`isVerifiedAdminHack`, `evilInjectedFlag`) -> `hasOnly` rejects.
3. **Spoofed Unverified Admin Email**: Auth token with `email: "nioooleo@gmail.com", email_verified: false` -> Denied.
4. **Cross-User PII Scraping**: Authenticated reader requests `GET /users_private/otherUser` or `GET /subscribers` -> Denied.
5. **Client-Side Timestamp Forgery & Author Swap**: Forged `createdAt` or swapped `authorId` -> Denied.
6. **Unauthenticated Admin / System Endpoint Access**: Unauthenticated requests to `/api/cms/admin-state`, `/api/cms/mutate`, `/api/system/api-config`, `/api/system/diagnostics`, `/api/system/action`, `/api/cms/upload` -> `401` / `403`.
7. **Path Traversal on `/uploads/:filename`**: Request `/uploads/..%2Fpackage.json` -> `400 Invalid upload filename`.
8. **SSRF & Redirect Bypass**: Webhook or RSS feed targeting `http://127.0.0.1`, `http://169.254.169.254`, or HTTP 302 redirect -> Blocked.
9. **Stored XSS URL Injection**: `javascript:alert(1)` in article `pdfUrl`/`videoUrl`/`sourceUrl`, block `embedUrl`/`imageUrl`, or navigation `targetValue` -> Sanitized server-side and blocked client-side.
10. **Brute-Force Login Lockout**: Repeated invalid `/api/admin/login` attempts -> `429` with `Retry-After`.
11. **Comment Gate & Draft Comment**: Posting comments when `enableComments === false`, `allowComments === false`, or on draft Firestore articles -> Denied (`403` / `PERMISSION_DENIED`).
12. **Audit Log Tampering & Cross-Tenant Bookmarks**: Attempts to edit/delete `/audit_logs` or write another user's `/bookmarks` -> Denied.
