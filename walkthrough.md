# Security Summary

**Reviewed Files**: 64
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Revoked / Disabled Admin Token Check | `server.ts` | 174 | `requireAdminAuth` verified JWT signature and expiration locally, but did not verify live account disabled/revoked status with Firebase Auth. | High | Fixed | Added `verifyAdminAccountActive` calling Firebase Identity Toolkit `accounts:lookup` (cached 20s per token) inside `requireAdminAuth` so disabled or revoked administrator accounts are immediately rejected with `401`. |
| Missing Production Security Headers & Cross-Origin API Guard | `server.ts` | 246 | Express responses did not emit `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, or `X-Robots-Tag`, and `/api/*` did not validate incoming `Origin` headers. | Medium | Fixed | Added production security headers middleware (preserving AI Studio iframe compatibility), `X-Robots-Tag: noindex, nofollow, noarchive` on `/admin/*` and `/api/*`, and `isAllowedApiOrigin` validation rejecting cross-origin `/api/*` requests with `403`. |
| Unvalidated External Social Link Rendering | `src/components/layout/Footer.tsx`, `src/pages/MemberProfilePage.tsx` | 55, 250 | Public social link anchors rendered `social.url` directly without checking the protocol on read, relying solely on write-time rules. | Medium | Fixed | Added defense-in-depth `isValidHttpUrl` filtering before rendering external social links in both `Footer.tsx` and `MemberProfilePage.tsx` so non-HTTP(S) schemes can never be rendered in `href`. |
| Cloudinary Credentials Shared Earlier in Conversation | External Configuration (`CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) | — | Cloudinary API key and secret were pasted in an earlier chat message during setup. | High | Needs Follow-Up | Credentials are stored strictly in server environment secrets (never committed to code or bundled into the frontend); rotate the Cloudinary API key/secret in Cloudinary Console -> Settings -> Access Keys before public launch (steps documented in `MAINTENANCE.md`). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Single Administrator Access Control | `server.ts`, `firestore.rules` | Server verifies Firebase ID tokens, matches `ADMIN_UID` via constant-time comparison, checks live account active status, and fails closed (`503`) if `ADMIN_UID` is unset. Firestore rules enforce `/admins/{uid}` document verification and block all client writes to `/admins`. |
| Secrets & Credential Boundaries | `server.ts`, `.env.example`, `vite.config.ts` | Cloudinary secrets and `ADMIN_UID` are read exclusively on the server (`process.env`) and never exposed to browser bundles. |
| Signed Media Uploads & Safe Deletion | `server.ts`, `server/mediaSecurity.ts` | Upload signatures allowlist only MEXICANA folders, formats, and file size limits; post-upload verification destroys oversized files; deletions require `mexicana/` namespace ownership and fail closed if Firestore reference checks show the asset is still referenced. |
| Draft Media Confidentiality | `server.ts`, `server/seoMeta.ts`, `firestore.rules` | Unpublished drafts upload with Cloudinary `authenticated` delivery and are previewed only via admin-authenticated signed URLs. Server-side OpenGraph/sitemap generation strictly ignores drafts, inactive members, and `authenticated` assets. |
| Member Birthday Privacy | `firestore.rules`, `src/services/membersService.ts` | Public member documents enforce `(showBirthday == true || birthday == null)`; hidden birthdays are isolated in admin-only `members/{id}/private/details`. |
| Safe Rendering & Redirects | `src/utils/adminAuth.ts`, `server/seoMeta.ts` | React text bindings prevent script injection; server-injected HTML meta tags escape all special HTML characters via `escapeHtmlAttr`; post-login redirects only permit approved `/admin` paths. |
| Dependency Audit | `package.json`, `bun.lock` | `bun audit` flagged a transitive gRPC advisory (`@grpc/grpc-js <1.13.6` inside `firebase` / `firebase-admin`). The server does not host gRPC services or use `getAuthContext`; tracked as a low-risk upstream dependency update. |

---

## PoC Verification

### 1. Cross-Origin Request Blocked on Privileged API Routes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin API Access |
| Impact | Medium |
| Affected File | `server.ts` / `server/seoMeta.ts` |
| Test Scenario | `POST /api/media/sign-upload` with `Origin: https://evil.attacker.test` |

#### How It Was Fixed
Added an `/api` middleware calling `isAllowedApiOrigin(origin, host, process.env.APP_URL)` before route handlers execute. Any request carrying an `Origin` whose host does not match the app's `Host` / `X-Forwarded-Host` or `APP_URL` is immediately rejected with HTTP `403` and never receives wildcard CORS headers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters Express `/api` middleware (`server.ts`) with `Origin: https://evil.attacker.test` | Middleware intercepts before auth or route logic |
| 2 | `isAllowedApiOrigin` parses URL and compares against request `Host`/`X-Forwarded-Host` and `APP_URL` (`server/seoMeta.ts`) | Returns `false` |
| 3 | Middleware responds `403 { code: 'origin_not_allowed' }` and terminates request | **Handled Safely** |

#### Conclusion
**Fix Verified** — Cross-origin browser calls to privileged API endpoints are rejected with HTTP `403`, verified by unit tests (`server/seoMeta.test.ts`) and live `curl` verification against `http://localhost:3000`.

---

### 2. Script Injection & Draft Leakage in Server-Generated Social Metadata

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized HTML Attribute Injection & Draft Exposure |
| Impact | High |
| Affected File | `server/seoMeta.ts` |
| Test Scenario | Published post caption containing `<script>alert(1)</script>`, plus crawler request to a draft post with `authenticated` media |

#### How It Was Fixed
`resolveRouteSeoMeta` verifies `post.status === 'published'` and passes every candidate media object through `extractSafePublicPreviewImage`, which returns `null` for any `deliveryType === 'authenticated'` asset. All dynamic strings injected into `<title>` and `<meta>` attributes are escaped via `escapeHtmlAttr`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crawler requests `/feed/draft_1` or `/feed/pub_1` (`server.ts`) | Enters `resolveRouteSeoMeta` |
| 2 | Draft post fails `post.status === 'published'` check; `authenticated` media rejected by `extractSafePublicPreviewImage` | Falls back to generic brand metadata with `ogImage: null` |
| 3 | Published caption passes through `escapeHtmlAttr` inside `injectSeoMetaIntoHtml` | `<script>` converted to `&lt;script&gt;` |

#### Conclusion
**Fix Verified** — Neither draft posts nor private media can leak through social previews, and injected HTML metadata cannot break out of attribute boundaries.

---

### 3. Defense-in-Depth External URL Filtering on Social Links

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Protocol in External Anchor (`javascript:` URI) |
| Impact | Medium |
| Affected File | `src/components/layout/Footer.tsx`, `src/pages/MemberProfilePage.tsx` |
| Test Scenario | Social link entry `{ label: 'Test', url: 'javascript:alert(1)' }` |

#### How It Was Fixed
Filtered all rendered social link arrays through `isValidHttpUrl(social.url)` before rendering `<a>` elements, ensuring only `http:` and `https:` URLs are ever rendered in the DOM (in addition to Firestore security rule enforcement).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Social links array loaded into `Footer` or `MemberProfilePage` | Filtered before JSX map |
| 2 | `isValidHttpUrl('javascript:alert(1)')` checks `parsed.protocol` (`src/utils/adminHelpers.ts`) | Returns `false` |
| 3 | Non-HTTP(S) link is omitted from the rendered DOM | **Handled Safely** |

#### Conclusion
**Fix Verified** — Malicious URI schemes cannot be rendered in public social links even if a document were modified outside the admin panel.
