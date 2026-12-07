# Security Summary

**Reviewed Files**: 29
**Issues Resolved**: 14

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Session Token Revocation | `server/app.ts` | 378 | Signed session tokens remained valid until their 24-hour expiry even after sign-out, password reset, role downgrade, or account deactivation. | High | Fixed | Added a unique token ID (`jti`) per session, tracked revoked tokens on logout (`POST /api/auth/logout`), and invalidated all active tokens for a user whenever their account is deactivated, deleted, role-changed, or has its password reset. |
| Role-Based Account Modification Boundary | `server/app.ts` | 2264 | Staff (`pengurus`) bulk or single-user updates lacked a forced remote sync before checking target roles and did not skip administrator targets in bulk actions. | High | Fixed | Added mandatory pre-check database sync on `PUT /api/admin/users/:id`, blocked `pengurus` from modifying `admin` accounts (`403`), and skipped `admin` targets in `POST /api/admin/users/bulk` for non-admin callers. |
| Brute-Force & Endpoint Rate Limiting | `server/app.ts` | 405 | Authentication, registration, public contact, KTA verification, and assistant endpoints lacked sliding-window request limits and failed-login lockouts. | High | Fixed | Added sliding-window rate limiters across sensitive routes and locked repeated failed login attempts (10 failures within 5 minutes per IP + identifier) with `429` + `Retry-After`. |
| Overly Permissive CORS Policy | `server/app.ts` | 644 | Cross-origin checks allowed arbitrary third-party subdomains matching `*.vercel.app` or `*.github.io` to make credentialed API requests. | Medium | Fixed | Removed wildcard subdomain patterns and restricted `isAllowedCorsOrigin` to same-host origins, `localhost`/`127.0.0.1`, and explicitly configured deployment origin environment variables. |
| Host & Forwarded-Proto Sanitization | `server/app.ts` | 607 | Public URL generation for `/robots.txt`, `/sitemap.xml`, and canonical HTML tags trusted raw `Host` and `X-Forwarded-Proto` request headers when `APP_URL` was unset. | Medium | Fixed | Restricted `resolvePublicBaseUrl` to `'http'` or `'https'` schemes and validated `Host` strictly against hostname/port characters, falling back safely to `localhost:3000`. |
| Protocol-Relative Asset URL Bypass (`//`) | `server/app.ts`, `src/lib/assetUrl.ts`, `src/lib/brandLogo.ts` | 191, 14, 16 | URL allowlists accepting leading `/` paths also accepted protocol-relative `//external.example/...` URLs and oversized payloads across media, brand logos, officer photos, and attachments. | Medium | Fixed | Rejected `//` prefixes on root-relative path checks, enforced URL and base64 payload size caps on backend and frontend helpers, and wrapped all news/gallery/officer `<img>` tags with `safeImageUrl`. |
| HTTP Security Headers & Cache Protection | `server/app.ts` | 682 | Responses exposed `X-Powered-By` and omitted hardening headers and `no-store` directives on authenticated endpoints. | Medium | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, and `Cross-Origin-Opener-Policy`, and enforced `Cache-Control: no-store` on `/api/auth/*`, `/api/admin/*`, and `/api/portal/*` while keeping preview iframe compatibility. |
| Strict Input & Enum Validation | `server/app.ts` | 3239 | Several public, member portal, and staff update endpoints accepted unbounded text lengths or arbitrary status/category strings without allowlist checks. | Medium | Fixed | Enforced explicit status/category allowlists (`400` on invalid staff status updates, safe default clamping on public/portal submissions), bounded string lengths, and pre-mutation remote sync. |
| Legacy Constant-Time Password Check & ID Entropy | `server/db.ts` | 122 | Legacy non-scrypt password comparisons used `===`, and audit/login log IDs used `Math.random()`. | Low | Fixed | Replaced legacy comparison with constant-time `crypto.timingSafeEqual` over SHA-256 digests and switched log ID suffixes to `crypto.randomBytes(3)`. |
| Real-Time Connection & Polling Exhaustion | `server/app.ts`, `server.ts` | 760, 74 | Unbounded SSE and WebSocket connections could exhaust server resources, and each SSE client spawned a separate database sync interval. | Low | Fixed | Capped concurrent SSE and WebSocket clients (`100` each) and consolidated SSE remote polling into a single shared background timer. |
| Member-Only PKB PDF Exposure | `server/app.ts`, `src/lib/api.ts`, `src/components/public/NewsAndLaborPage.tsx`, `src/components/portal/PortalCommunityModules.tsx`, `src/components/admin/AdminPkbPeriodsPanel.tsx`, `src/components/admin/AdminContent.tsx` | 885, 297, 886, 819, 777, 308 | Official PKB PDFs previously sat inside the public static folder (`public/assets/aistudio/`), and browser download links omitted Bearer authentication headers. | High | Fixed | Moved PKB PDFs to `server/protected-assets/`, blocked legacy public paths (`401`), gated downloads behind `requireAuth` (`/api/portal/pkb-periods/:id/download`, `/api/portal/documents/:id/download`), and routed client downloads through authenticated Blob fetches. |
| First-Run Admin Bootstrap & Password Policy Mismatch | `server/app.ts`, `src/components/auth/FirstEntryLoginGate.tsx`, `src/components/AuthModal.tsx`, `src/components/portal/PortalSidebarApp.tsx`, `src/components/admin/AdminMembersOrg.tsx` | 1361, 64, 51, 605, 976 | Fresh deployments needed a safe first-time administrator activation flow, and client forms accepted 6-character passwords while the server required 8. | High | Fixed | Added `/api/auth/bootstrap-status` and `/api/auth/bootstrap-admin` (locked with `409` once initialized), added first-run setup UI in login screens, aligned all client forms to an 8-character minimum, and surfaced server-generated temporary passwords cleanly. |
| WebSocket Origin Bypass & Prototype Key Injection | `server.ts`, `server/app.ts` | 82, 864 | WebSocket upgrade requests lacked explicit `Origin` allowlist checks, and incoming JSON bodies/queries could include `__proto__` or `constructor` keys. | Medium | Fixed | Enforced `isAllowedCorsOrigin` inside WebSocket `verifyClient` (`403` for untrusted origins) and stripped `__proto__`, `prototype`, and `constructor` keys recursively on incoming API requests. |
| Production Asset Bundle Resolution | `src/lib/assetUrl.ts`, `src/components/public/HomePage.tsx`, `src/components/public/OrganizationPage.tsx` | 1, 361, 165 | Asset helper paths under `/src/assets/images/*` could miss hashed Vite bundle URLs in production builds, and portrait crops centered poorly on vertical photos. | Low | Fixed | Resolved `/src/assets/images/*` via `import.meta.glob` in `assetUrl` and applied consistent `object-[50%_22%]` portrait framing. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets & API Keys | `server/geminiAssistant.ts`, `.env.example` | Gemini API keys and database credentials are read exclusively from server environment variables and never exposed to client bundles. |
| Database Queries | `server/db.ts` | All libSQL/Turso statements use bound `?` parameters (`args: [...]`) rather than string-interpolated SQL. |
| Password Storage | `server/db.ts` | New and migrated user passwords use salted `crypto.scryptSync` (`scrypt$<salt>$<hash>`) verified with `crypto.timingSafeEqual`. |
| HTML & Link Rendering | `src/components/admin/AdminContent.tsx`, `src/lib/assetUrl.ts` | No `dangerouslySetInnerHTML` or `eval` sinks exist; external links open with `rel="noopener noreferrer"` and URLs pass through `safeHrefUrl` / `safeImageUrl`. |
| CSV Export Formula Neutralization | `server/app.ts` | Exported spreadsheet cells prefix leading `=`, `+`, `-`, `@`, tab, or carriage-return characters to prevent formula injection. |
| Event Quota & Stale Draft State | `server/app.ts`, `src/components/admin/AdminAdvocacy.tsx`, `src/components/auth/FirstEntryLoginGate.tsx` | Full (`penuh`) event RSVPs are rejected server-side (`400`), advocacy draft edits clear cleanly after saving, and registration department defaults stay synced after async bootstrap loads. |

---

## PoC Verification

### 1. Session Token Revocation After Sign-Out & Account Deactivation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Session Invalidation on Logout & Privilege Change |
| Impact | High |
| Affected File | `server/app.ts:378`, `server/app.ts:504`, `server/app.ts:2418` |
| Test Scenario | Sign in as temporary `pengurus`, call `POST /api/auth/logout`, then replay the same Bearer token against `GET /api/auth/me`; separately sign in as temporary `anggota`, deactivate the account via admin `PUT /api/admin/users/:id`, and replay the active `anggota` token. |

#### How It Was Fixed
Each token signed by `encodeToken` now includes a random 96-bit `jti`. `POST /api/auth/logout` records the token's `jti` in `revokedTokenExpiries`, and `PUT/DELETE /api/admin/users/:id` plus bulk delete/deactivate handlers record a per-user cutoff timestamp via `invalidateUserTokens(userId)` whenever credentials, roles, or active status are revoked. `decodeToken` rejects any token matching a revoked `jti` or issued before `userTokenInvalidBefore`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/auth/logout` receives temporary `pengurus` Bearer token | Token `jti` added to `revokedTokenExpiries` (`200 OK`) |
| 2 | Replayed token hits `requireAuth` -> `decodeToken` at `server/app.ts:531` | `revokedTokenExpiries.get(parsed.jti)` matches -> returns `null` -> **`401 Unauthorized`** |
| 3 | Admin deactivates temporary `anggota` (`status: "nonaktif"`) at `server/app.ts:2419` | `invalidateUserTokens(target.id)` sets `userTokenInvalidBefore` |
| 4 | Replayed `anggota` token hits `decodeToken` at `server/app.ts:538` | Token `iat` precedes cutoff (and status is `nonaktif`) -> **`401 Unauthorized`** |

#### Conclusion
**Fix Verified** - Logged-out, deactivated, deleted, and role/password-updated user tokens are immediately rejected with `401` on all subsequent requests.

---

### 2. Staff (`pengurus`) Escalation Boundary Against Administrator Accounts

#### Summary
| Field | Value |
|---|---|
| Issue Type | Insufficient Authorization Boundary on User Administration |
| Impact | High |
| Affected File | `server/app.ts:2254`, `server/app.ts:2688` |
| Test Scenario | Authenticate as temporary `pengurus` and send `PUT /api/admin/users/:id` targeting both the primary superadmin and a secondary `admin` account; separately test `GET /api/admin/overview` as an `anggota` account. |

#### How It Was Fixed
`PUT /api/admin/users/:id` synchronizes remote DB state first (`syncFromTursoIfNeeded(true)`), keeps the primary superadmin hidden (`404`), explicitly rejects `pengurus` modifications to any `admin` account (`403`), and restricts role changes and password resets to `admin`. `POST /api/admin/users/bulk` also skips `admin` targets unless the caller is an `admin`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `pengurus` sends `PUT /api/admin/users/<secondaryAdminId>` with `{"status":"nonaktif"}` | Passes `requireStaff` and reaches target lookup at `server/app.ts:2264` |
| 2 | `target.role === 'admin' && req.authUser!.role !== 'admin'` evaluates true | Execution halts and returns **`403 Forbidden`** |
| 3 | `anggota` sends `GET /api/admin/overview` | `requireStaff` middleware rejects non-staff role -> **`403 Forbidden`** |

#### Conclusion
**Fix Verified** - Neither members nor staff (`pengurus`) can modify administrator accounts or access restricted administrative routes.

---

### 3. Login Brute-Force Throttling & Lockout

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Brute-Force Rate Limiting |
| Impact | High |
| Affected File | `server/app.ts:405`, `server/app.ts:445`, `server/app.ts:1014` |
| Test Scenario | Send 11 consecutive `POST /api/auth/login` requests with an invalid password for a test identifier from the same client IP. |

#### How It Was Fixed
`createRateLimiter` applies a per-IP sliding window (`30` requests/min on `/api/auth/login`, plus limits on registration, contact, KTA verification, and assistant routes), and `isLoginBlocked` tracks failed login attempts per IP + identifier (blocking after `10` failures for `5` minutes with `429` and a `Retry-After` header).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Attempts 1–10 hit `POST /api/auth/login` with wrong password | `recordLoginFailure(ip, identifier)` increments failure counter -> `401` |
| 2 | Attempt 11 reaches `isLoginBlocked` at `server/app.ts:1014` | Failure count >= 10 within window -> sets `Retry-After` and returns **`429 Too Many Requests`** |

#### Conclusion
**Fix Verified** - Automated credential-guessing loops are blocked cleanly after 10 failures without triggering repeated database writes.

---

### 4. Protocol-Relative (`//`) & Unsafe Script URL Rejection

#### Summary
| Field | Value |
|---|---|
| Issue Type | URL Allowlist Bypass & Unsafe Image/Document Source |
| Impact | Medium |
| Affected File | `server/app.ts:191`, `server/app.ts:2910`, `src/lib/assetUrl.ts:32`, `src/lib/brandLogo.ts:16` |
| Test Scenario | Submit `photoUrl: "//evil.example/payload.jpg"` to `POST /api/admin/officers`, `fileUrl: "javascript:alert(1)"` to `POST /api/admin/documents`, and `imageUrl: "//evil.example/payload.jpg"` to `POST /api/admin/news`. |

#### How It Was Fixed
Backend (`isSafeNewsAssetUrl`, `isSafeBrandLogoUrl`) and frontend (`safeHrefUrl`, `safeImageUrl`, `resolveBrandLogoUrl`) validators now require `!trimmed.startsWith('//')` whenever accepting root-relative `/` paths, reject `javascript:` and `data:image/svg+xml` payloads, enforce length bounds, and sanitize all news, gallery, and officer `<img>` elements via `safeImageUrl(...)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/admin/officers` receives `photoUrl: "//evil.example/payload.jpg"` | Checked at `server/app.ts:2910` -> `isSafeNewsAssetUrl` returns `false` -> **`400 Bad Request`** |
| 2 | `POST /api/admin/documents` receives `fileUrl: "javascript:alert(1)"` | Checked at `server/app.ts:4033` -> `isSafeNewsAssetUrl` returns `false` -> **`400 Bad Request`** |
| 3 | `POST /api/admin/news` receives `imageUrl: "//evil.example/payload.jpg"` | Checked at `server/app.ts:3723` -> unsafe URL stripped to `undefined` (`201 Created`) |

#### Conclusion
**Fix Verified** - Protocol-relative redirects and script URI schemes are rejected or stripped across both API endpoints and React image/link components.

---

### 5. Wildcard CORS Removal, Host Header Sanitization & Security Headers

#### Summary
| Field | Value |
|---|---|
| Issue Type | Overly Broad CORS Allowlist, Untrusted Header Reflection & Missing Security Headers |
| Impact | Medium |
| Affected File | `server/app.ts:607`, `server/app.ts:644`, `server/app.ts:685` |
| Test Scenario | Send `GET /api/health` with `Origin: https://evil-attacker.vercel.app` and `Origin: https://evil-attacker.github.io`, and send `GET /robots.txt` with spoofed `Host: evil.com/bad@x` and `X-Forwarded-Proto: javascript`. |

#### How It Was Fixed
Removed wildcard `*.vercel.app` and `*.github.io` regexes from `isAllowedCorsOrigin`, locked `resolvePublicBaseUrl` to validated hostnames and `http`/`https` schemes, disabled `x-powered-by`, added standard response security headers + `Cache-Control: no-store` on authenticated API groups, and omitted `X-Frame-Options` so embedded preview frames continue operating normally.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/health` with `Origin: https://evil-attacker.vercel.app` enters `/api` middleware (`server/app.ts:703`) | `isAllowedCorsOrigin` returns `false` -> no `Access-Control-Allow-Origin` header returned |
| 2 | `GET /api/health` includes security header middleware (`server/app.ts:685`) | `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` present; `X-Powered-By` absent |
| 3 | `GET /robots.txt` with `Host: evil.com/bad@x` & `X-Forwarded-Proto: javascript` hits `resolvePublicBaseUrl` (`server/app.ts:607`) | Malicious host & scheme ignored; sitemap URL renders trusted deployment/fallback origin |

#### Conclusion
**Fix Verified** - Untrusted third-party origins cannot read API responses cross-origin, and spoofed Host/protocol headers cannot poison generated links.

---

### 6. Strict Status Enum Validation & Full Event Quota Enforcement

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Status Mutation & Event Capacity Bypass |
| Impact | Medium |
| Affected File | `server/app.ts:1264`, `server/app.ts:3239`, `server/app.ts:3283` |
| Test Scenario | Send `"ArbitraryStatus"` to `PUT /api/admin/aspirations/:id` and `PUT /api/admin/complaints/:id`, and attempt authenticated + unauthenticated RSVPs on a `quota: 1` event already marked `penuh`. |

#### How It Was Fixed
Added allowlist validation on staff status updates (`VALID_ASPIRATION_STATUSES`, `VALID_COMPLAINT_STATUSES`) and normalized public/member submissions against fixed category/urgency sets. Added an explicit `evt.status === 'penuh'` guard alongside `requireAuth` on `POST /api/public/events/:id/register`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `PUT /api/admin/aspirations/:id` with `{"status":"ArbitraryStatus"}` | Fails `VALID_ASPIRATION_STATUSES.includes(...)` at `server/app.ts:3242` -> **`400 Bad Request`** |
| 2 | `PUT /api/admin/complaints/:id` with `{"status":"ArbitraryStatus"}` | Fails `VALID_COMPLAINT_STATUSES.includes(...)` at `server/app.ts:3286` -> **`400 Bad Request`** |
| 3 | Unauthenticated `POST /api/public/events/:id/register` | Rejected by `requireAuth` -> **`401 Unauthorized`** |
| 4 | Authenticated RSVP on event after quota is filled (`status === 'penuh'`) | Blocked at `server/app.ts:1264` -> **`400 Bad Request`** |

#### Conclusion
**Fix Verified** - Arbitrary status values are rejected and full or unauthenticated event registrations are consistently blocked.

---

### 7. Member-Only PKB PDF Protection & Authenticated Downloads

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Sensitive Document Download |
| Impact | High |
| Affected File | `server/app.ts:885`, `server/app.ts:998`, `server/app.ts:1873`, `src/lib/api.ts:297` |
| Test Scenario | Request `/assets/aistudio/PKB_2026_362156e8.pdf`, `/assets/aistudio/PKB_2024_42edd604.pdf`, `/api/portal/pkb-periods/pkb-2026-2028/download`, and `/api/portal/pkb-periods/pkb-2024-2026/download` without credentials, then repeat `/api/portal/...` with a valid Bearer session token (and again after logout). |

#### How It Was Fixed
Both PKB PDF files were moved out of `public/assets/aistudio/` into `server/protected-assets/`. Legacy public URLs now return `401`, while `/api/portal/pkb-periods/:id/download` and `/api/portal/documents/:id/download` require a valid Bearer token (`requireAuth`), resolve files strictly inside `PROTECTED_ASSETS_DIR`, and send `X-Content-Type-Options: nosniff` + `Cache-Control: no-store`. On the client, `api.downloadProtectedFile` attaches the in-memory Bearer token and triggers a Blob download.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated requests hit `/api/portal/pkb-periods/*/download` or `/assets/aistudio/PKB_*.pdf` | Blocked at `requireAuth` (`server/app.ts:1874`) and legacy route (`server/app.ts:998`) -> **`401 Unauthorized`** |
| 2 | Production `vite build` bundles static assets into `dist/` | `PKB_*.pdf` absent from `dist/assets/aistudio/` |
| 3 | Authenticated Bearer request hits `/api/portal/pkb-periods/pkb-2026-2028/download` & `pkb-2024-2026/download` | `sendProtectedFileDownload` streams `PKB_2026_362156e8.pdf` (`5,104,335` bytes, `%PDF-`) & `PKB_2024_42edd604.pdf` (`4,952,966` bytes, `%PDF-`) with **`200 OK`** |
| 4 | Caller calls `POST /api/auth/logout`, then replays same Bearer token to download | Token rejected by `revokedTokenExpiries` check -> **`401 Unauthorized`** |

#### Conclusion
**Fix Verified** - Official PKB PDFs are inaccessible to unauthenticated visitors and immediately locked after logout, while logged-in members can download them seamlessly.

---

### 8. First-Run Administrator Bootstrap & One-Time Lock

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Initial Credential Activation & Re-Activation Guard |
| Impact | High |
| Affected File | `server/app.ts:1361`, `server/app.ts:1370`, `src/components/auth/FirstEntryLoginGate.tsx`, `src/components/AuthModal.tsx` |
| Test Scenario | Query `/api/auth/bootstrap-status` on a fresh database, test weak (< 8 chars) and strong passwords on `POST /api/auth/bootstrap-admin`, and replay `POST /api/auth/bootstrap-admin` after activation (and against the live initialized server). |

#### How It Was Fixed
Added `GET /api/auth/bootstrap-status` and rate-limited `POST /api/auth/bootstrap-admin` (`bootstrapRateLimiter`). On a fresh system with no active admin credential, only the first valid >= 8-character activation succeeds (`201`), hashes the password with salted scrypt, and issues a session token; all subsequent calls return `409 Conflict`. Both `FirstEntryLoginGate` and `AuthModal` detect `needsAdminSetup` and guide first-run setup without exposing default credentials.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Fresh database checked via `GET /api/auth/bootstrap-status` | Returns `{"needsAdminSetup":true}` (`200 OK`) |
| 2 | `POST /api/auth/bootstrap-admin` with `"short"` (5 chars) | Rejected by length guard at `server/app.ts:1384` -> **`400 Bad Request`** |
| 3 | `POST /api/auth/bootstrap-admin` with valid >= 8-char password | Hashes password, activates admin, issues Bearer token -> **`201 Created`** |
| 4 | Replay `POST /api/auth/bootstrap-admin` on fresh or live initialized server | `hasActiveAdminCredential(db)` evaluates true at `server/app.ts:1375` -> **`409 Conflict`** |

#### Conclusion
**Fix Verified** - New deployments activate cleanly without hardcoded passwords, weak bootstrap passwords are rejected, and re-bootstrap attempts after initialization are blocked.

---

### 9. WebSocket Origin Validation, Prototype Sanitization & Headers

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site WebSocket Hijacking & Prototype Key Injection |
| Impact | Medium |
| Affected File | `server.ts:82`, `server/app.ts:864`, `server/app.ts:965`, `server/app.ts:971` |
| Test Scenario | Attempt WebSocket handshakes to `ws://localhost:3000/api/ws` with `Origin: https://evil.example` vs `http://localhost:3000`, submit `__proto__` payloads to `/api/auth/login`, and inspect HTTP security/iframe headers. |

#### How It Was Fixed
`server.ts` enforces `isAllowedCorsOrigin` inside `WebSocketServer`'s `verifyClient` callback and caps concurrent clients (`100`) and per-IP sockets (`10`) with a 16 KB max payload. `stripDangerousKeys` removes `__proto__`, `prototype`, and `constructor` recursively on every JSON body and query object, while response middleware sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on authenticated routes without `X-Frame-Options` so embedded preview frames remain functional.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | WebSocket upgrade from `Origin: https://evil.example` hits `verifyClient` (`server.ts:82`) | `isAllowedCorsOrigin` returns `false` -> **`403 Forbidden`** handshake rejection |
| 2 | WebSocket upgrade from `Origin: http://localhost:3000` | Allowed -> connects and receives `db:hello` |
| 3 | JSON payload containing `"__proto__": {"polluted": true}` enters `stripDangerousKeys` (`server/app.ts:966`) | Key deleted before route handlers run (`({}).polluted === undefined`) |
| 4 | `GET /api/health` and `GET /api/auth/me` header inspection | `X-Content-Type-Options: nosniff`, `CSP`, `Cache-Control: no-store` present; `X-Powered-By` & `X-Frame-Options` omitted |

#### Conclusion
**Fix Verified** - Untrusted WebSocket origins are rejected, prototype-polluting keys are stripped at ingress, and security headers protect APIs while preserving preview iframe compatibility.
