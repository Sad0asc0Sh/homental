# Phase 13B.1 — Frontend platform modernization

## 1. Starting commit

| Item | Verified value |
|---|---|
| Audit date | December 4, 2026 |
| Starting commit | `745d5e85552f141a733d75ee0e808de052a5cb02` |
| Approved parent | Phase 13A at the same commit on `feat/phase-13a-stabilization` |
| Starting branch | `main`, matching the Phase 13A commit and `origin/main` |
| Working branch | `feat/phase-13b1-frontend-modernization` |
| Local checkpoint A | `6430fdfddc67708d66f104b0552af3f5c3bbdb05` |

The initial worktree was clean. The Phase 13A branch and approved integration into `main` were present. The new branch was created at the exact approved commit. Review inputs included [the architecture invariants](../../ARCHITECTURE.md) and [the Phase 13A audit](PHASE_13A_AUDIT.md).

## 2. Baseline verification

The Phase 13A results were reproduced before dependency changes. Windows ran Node.js 24.22.1 and npm 11.19.1 from the existing setup. The Linux Docker builders used the same versions. The audit used separate disposable PostgreSQL 16.15/PostGIS 3.6.4 and Redis 7.4.12 instances, six independent API suite databases and an independent browser fixture database. The committed Jest configuration discovered 32 unit suites and 10 integration and E2E suites. All five Prisma migrations deployed to each suite database. The seller suite used the documented seed.

The baseline had 321 API unit tests, 67 integration and E2E tests, and 13 Playwright tests. All passed. `npm run test:api` independently discovered and passed the combined 388. The API and both portals built on Windows and as Linux Docker images. Phase 13A's audit total of ten flagged packages was reproduced. The baseline screenshot run visited 17 cases at six widths using the two standalone images and the seeded API.

Prisma 6 warned about the `package.json#prisma` configuration, and the original Playwright launcher warned about using `next start` with standalone output. The API tests intentionally logged a sanitized Prisma error fixture and a Redis-offline fallback. The first screenshot attempt failed because the seed's fixed demo address ID was outside the order DTO's UUID validation. The successful run used a valid fixture address created in the disposable browser database.

## 3. Dependency compatibility

The table gives installed resolutions. The npm lockfile is the installation authority for the full workspace. Both portals pin the same framework, renderer, type definitions and lint versions.

| Component | Phase 13A | Checkpoint A | Phase 13B.1 | Compatibility decision |
|---|---|---|---|---|
| Next.js | 14.2.35 | 15.5.29 | 16.5.0 | Stable Active LTS, with App Router and standalone output |
| React / React DOM | 18.3.1 / 18.3.1 | 19.3.1 / 19.3.1 | 19.3.1 / 19.3.1 | Stable peer-compatible pair, with a single installed copy of each |
| `@types/react` / `@types/react-dom` | 18.3.32 / 18.3.7 | 19.3.3 / 19.3.0 | 19.3.3 / 19.3.0 | React 19 declarations, including the shared API client's hook types |
| Node.js / npm | 24.22.1 / 11.19.1 | 24.22.1 / 11.19.1 | 24.23.0 / 11.21.3 | Maintenance LTS with a newer security fix than the baseline, and its bundled npm |
| TypeScript | 5.9.3 | 5.9.3 | 5.9.3 | Existing supported compiler resolution pinned in the portals |
| Portal ESLint | 8.57.1 | 8.57.1 | 10.16.0 | Flat configuration and standalone CLI |
| API ESLint | 9.39.5 | 9.39.5 | 9.39.5 | Existing configuration and rules |
| `eslint-config-next` | 14.2.35 | 15.5.29 | 16.5.0 | Same version as the framework and its React Hooks 7.1.1 rules |
| Zustand | 4.5.7 | 4.5.7 | 4.5.7 | React 19 peer range accepts the installed version, with hydration and auth regressions exercised |
| Tailwind CSS | 3.4.19 | 3.4.19 | 3.4.19 | Shared preset and current PostCSS path |
| Lucide React | 0.454.0 | 0.454.0 | 0.454.0 | Installed peers and existing icon catalog verified with React 19 |
| Playwright | 1.65.2 | 1.65.2 | 1.65.2 | Retained Chromium coverage and added focused WebKit coverage |
| Capacitor | On-demand CLI | On-demand CLI | CLI 9.0.0 checked on demand | Both existing live-URL configurations loaded under Node 24, with no packaging dependency added |

Next.js 15 is in Maintenance LTS and 14 is unsupported. Version 16.5.0 was the registry's stable release at selection. Its peer ranges accept React 19 and ESLint 10. Framework-managed React Server Components code ships inside Next.js. The application manifests use the stable React packages above. [Next.js support policy](https://nextjs.org/support-policy) · [Next.js 16.5.0 release](https://github.com/vercel/next.js/releases/tag/v16.5.0) · [React 19.3.1 release](https://github.com/react/react/releases/tag/v19.3.1) · [Next.js ESLint configuration](https://nextjs.org/docs/app/api-reference/config/eslint)

Node 24 remains maintained until April 2028. Node 26.14.0 is Active LTS and passed the shared package type checks and 321 API unit tests in the same workspace. Node 22 remains supported through April 2027. The selected Node 24 line has the established Prisma 6 and Alpine release path and passed the larger runtime and integration verification. Node 24.23.0 also includes the cumulative changes after the baseline, including the November HTTP/2 security release. [Node.js release schedule](https://github.com/nodejs/Release/blob/main/schedule.json) · [Node.js 24.23.0 release](https://nodejs.org/en/blog/release/v24.23.0) · [Node.js 24.22.3 security release](https://nodejs.org/en/blog/release/v24.22.3) · [Prisma runtime requirements](https://www.prisma.io/docs/orm/reference/system-requirements)

## 4. Migration checkpoints

### A — Next.js 15 and React 19

The Next.js 15 build initially failed while prerendering `/404` with React error `#31`. `npm ls` showed React 18 installed at the root for Next.js, Zustand and Lucide while the portal workspaces resolved React 19. Pinning the supported React and React DOM pair at the workspace root and aligning the API client's peer and development dependencies removed the duplicate resolutions. After a clean install both portal builds and all 14 Chromium tests passed. The added authenticated order deep-link test verified the requested order ID, the authenticated GET and the response error UI.

The order detail Client Component now gets its ID from `useParams`. The two Next.js configs set `outputFileTracingRoot` at the supported top-level location. The TypeScript target follows the Next.js 15 requirement. The intermediate Next.js 15 `next lint` command passed and emitted its migration warning. [Next.js 15 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15) · [React 19 upgrade guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)

### B — Next.js 16 and standalone verification

Both portals keep Webpack explicitly selected in `dev` and `build`. This preserves the existing Tailwind 3, shared package transpilation and Docker file tracing. Both TypeScript configs use the modern JSX transform and include generated development route types. Flat Core Web Vitals configuration replaces the legacy ESLint files. Docker and CI run the CLI lint gate separately from the Next.js build. [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)

## 5. Breaking changes and regression coverage

| Finding | Evidence | Resolution and coverage |
|---|---|---|
| Route params are asynchronous in Next.js | Customer tracking previously read `params.id` directly in a Client Component | `useParams` with a route- and account-keyed view. The deep-link regression runs in Chromium and WebKit. Real navigation from the brief also exercises the route. |
| Fallback prerender loaded incompatible React copies | First Next.js 15 build failed on `/404`. The npm graph had both React 18 and 19. | Root and workspace versions match. The lockfile and installed npm tree were checked at both checkpoints. |
| Next.js 16 removes `next lint` and the lint step in `next build` | Old portal scripts invoked the removed command. The first flat-config run found 21 Hooks diagnostics across the portals. | Flat Core Web Vitals and the ESLint CLI, with no rule suppressions. Effects perform the initial fetch, explicit reload actions own their loading state, and account-bound views reset with identity. Icon lookups still resolve the shared static registry. |
| Online status must subscribe to the browser state | The partner status pill synchronously set state during setup and also attached events. | `useSyncExternalStore` reads a stable server snapshot and subscribes to the same online and offline events. Real technician and branch pages rendered after hydration. |
| Optimized image and caching behavior need upgrade checks | Both portals serve unoptimized images, explicit static offline handlers and App Router metadata. The shared HTTP client requests fresh API responses. | Browser tests check the optimizer stays disabled, plus manifests, icon serving, cache activation and authenticated API bypass. |

The route audit found the order detail route as the app's request-bound dynamic segment. The portals use App Router. The source review found no other page-bound cookies, headers, search params, Server Actions, middleware or proxy call sites to migrate. Metadata and offline handlers remain in App Router. Production builds list the other application pages as static shells, with private data fetched after client auth hydration. Snapshot and API tests cover the supported shell and runtime behavior. The review also checked hooks, ref and form usage, Zustand subscriptions, and Socket.io listener cleanup. Existing browser session persistence and native port architecture were preserved.

## 6. Security comparison

| npm inventory | Phase 13A replay | Phase 13B.1 |
|---|---:|---:|
| All dependency classes | 10 packages · 1 critical, 7 high, 2 moderate | 7 packages · 0 critical, 4 high, 3 moderate |
| `--omit=dev` | 5 packages · 1 critical, 4 high | 4 packages · 0 critical, 4 high |

The unit of count is flagged package names, which includes transitive parents. Both audit commands return exit 1 when findings remain. The new Next.js version clears the prior Next.js findings in the same registry audit. The old Next ESLint stack's vulnerable `glob` CLI path was removed, clearing the `eslint-config-next` and `@next/eslint-plugin-next` flags and leaving `glob` at moderate on the Nest CLI path. The earlier narrow PostCSS, Engine.IO `ws`, Effect and cross-spawn overrides still resolve to their Phase 13A versions. The vendor advisories distinguish App Router RSC exposure from features such as remote image optimization. Both portals ship unoptimized images and use API-side authorization. [Next.js release](https://github.com/vercel/next.js/releases/tag/v16.5.0) · [React RSC advisory](https://react.dev/blog/2025/12/11/denial-of-service-and-source-code-exposure-in-react-server-components) · [Next.js image advisory](https://github.com/advisories/GHSA-9g9p-9gw9-jx7f) · [Glob CLI advisory](https://github.com/advisories/GHSA-5j98-mcp5-4vw2)

| Remaining package(s) | Production impact and follow-up |
|---|---|
| `zod` 3.25.76 | High. The API runner contains it. Constrained collection validation can exhaust resources. The current HTTP body limit and authenticated or admin-only collection inputs reduce exposure. Environment schemas consume strings. The first patched branch is Zod 4.6.6. A separate API schema compatibility pass is required before release. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| `deepmerge-ts` 7.1.5, `@prisma/config`, `prisma` | High. One underlying finding is propagated to two parents. Recursive object graphs can exhaust the stack in the merge library. The path is Prisma CLI/configuration in the builder and migrations. The API runner omits the CLI and its merge library. Restrict migration inputs to committed configuration. [deepmerge-ts advisory](https://github.com/RebeccaStevens/deepmerge-ts/security/advisories/GHSA-ggr8-5vv4-36mx) |
| `@nestjs/cli`, `glob` 13.0.6, `minimatch` 10.2.6 under Glob | Moderate. Build tooling processes repository paths and patterns, with no corresponding API runtime dependency in the tested image. The remaining issues concern traversal and escaped patterns. Upgrade the Nest CLI dependency chain separately when its compatible resolution includes the fixes. [Glob cancellation advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [Glob advisory](https://github.com/advisories/GHSA-qxr8-q827-836c) · [Minimatch advisories](https://github.com/isaacs/minimatch/security/advisories) |

Both frontend service workers use `updateViaCache: 'none'` and send `Cache-Control: no-cache, no-store, must-revalidate` for the worker script. Both restrict Cache Storage to public static assets and the offline shell. The API uses Helmet and its configured CORS allowlist. The frontend server does not define a CSP. Browser-local bearer tokens remain accessible to scripts on their origin. An enforced CSP and the browser/native session-storage redesign require separate validation. The change does not add cookie-based auth or change the current CSRF assumptions.

Node has announced a high-severity security release for the 24 and 26 lines on or shortly after December 9. As of December 4, the fixed release and applicability details were pending. The newest published Node 24 LTS build is used here. Production approval requires reviewing and retesting the announced update. [Node.js December security announcement](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

## 7. Changed-file inventory

Paths in braces denote each named file in the group. The inventory includes both migration commits.

| Files | Purpose |
|---|---|
| `package.json`, `package-lock.json` | Root Node and npm contract, React hoisting pins and reproducible workspace resolution |
| `packages/api-client/package.json` | React 19 peer range and matching package development versions |
| `apps/api/package.json`, `apps/api/Dockerfile` | Align API engine metadata and all Alpine stages on the selected Node 24 release |
| `apps/{customer,partners}/package.json` | Coordinated Next.js, React, types and ESLint. Explicit Webpack for dev and build. |
| `apps/{customer,partners}/next.config.mjs` | Supported standalone trace root option |
| `apps/{customer,partners}/tsconfig.json` | Supported target, modern JSX transform, production and dev route types |
| `apps/{customer,partners}/.eslintrc.json` | Remove legacy Next lint configuration |
| `apps/{customer,partners}/eslint.config.mjs` | Adopt flat Core Web Vitals config and ignore generated native Android output |
| `apps/{customer,partners}/Dockerfile` | Node 24.23.0 in dependency and runner stages, with builder ESLint CLI checks |
| `apps/customer/src/app/order/[id]/page.tsx` | Async-compatible route ID, keyed tracking state and fetch handling |
| `apps/customer/src/app/{orders,properties,warranties}/page.tsx` | Scope views to the account and separate initial requests from manual reloads |
| `apps/{customer,partners}/src/app/wallet/page.tsx` | Use initial request state without synchronous effect resets |
| `apps/customer/src/app/configure/page.tsx`, `apps/customer/src/components/configurator/DynamicServiceConfigurator.tsx` | Render elements from the shared icon registry |
| `apps/customer/src/components/home/HomeCatalog.tsx`, `apps/customer/src/lib/use-saved-locations.ts` | Key responses to the active search location or property owner |
| `apps/partners/src/app/{branch,seller,technician/supply}/page.tsx` | Separate initial data loads from manual refresh, with the branch dashboard scoped to the account |
| `apps/partners/src/components/admin/{AdvisoryRulesTab,CitiesBranchesTab,FinanceTab}.tsx` | Preserve admin actions and refresh states with lint-compatible request effects |
| `apps/partners/src/components/layout/ConnectionStatusPill.tsx` | Subscribe to the browser's online state through React |
| `playwright.config.ts`, `tests/frontend/start-standalone.cjs` | Run actual packaged standalone servers and select targeted WebKit tests |
| `tests/frontend/order-route.spec.ts` | Protect direct order-link resolution after auth hydration |
| `tests/frontend/pwa.spec.ts`, `tests/frontend/pwa-origin.ts` | Check manifests, cache update and cleanup, authenticated API bypass, offline fallback and the Capacitor back event |
| `.github/workflows/ci.yml` | Verify npm and Node identity in logs and run both browser engines |
| `README.md`, `ARCHITECTURE.md`, this audit | Document the supported stack, reproducible commands and verification evidence |

## 8. Quality gates

Windows used the `npm.cmd` shim. Test numbers are passed / failed / skipped. A dash marks commands that build, check or inspect without counting tests. Times are local wall times.

| Command | Baseline exit · tests | Final exit · tests | Evidence |
|---|---|---|---|
| `npm.cmd ci` | 0 · — | 0 · — | 35.32 s baseline, 33.44 s final |
| `npm.cmd run prisma:validate` | 0 · — | 0 · — | Schema valid |
| `npm.cmd run prisma:generate` | 0 · — | 0 · — | Prisma Client 6.19.3 generated |
| `npm.cmd run typecheck:packages` | 0 · — | 0 · — | All three shared packages |
| `npm.cmd run lint:all` | 0 · — | 0 · — | API and both portals, with zero final diagnostics |
| `npm.cmd run build:all` | 0 · — | 0 · — | Nest and both strict-TypeScript Next.js builds |
| `npm.cmd run test:api:unit` | 0 · 321/0/0 | 0 · 321/0/0 | 32 suites |
| `npm.cmd run test:api:integration` | 0 · 67/0/0 | 0 · 67/0/0 | 10 suites with live PostGIS and Redis |
| `npm.cmd run test:api` | 0 · 388/0/0 | 0 · 388/0/0 | 42 suites total |
| `npm.cmd run test:frontend` | 0 · 13/0/0 | 0 · 23/0/0 | 18 Chromium project tests and 5 WebKit tests, including all 13 baseline cases |
| `npm.cmd run prisma:deploy` and `npm.cmd run prisma:seed` | 0 · — | 0 · — | Five migrations on each of six isolated suite databases per pass, and seller fixture seed |
| `npm.cmd audit --json` | 1 · — | 1 · — | 10 to 7 flagged packages |
| `npm.cmd audit --omit=dev --json` | 1 · — | 1 · — | 5 to 4 flagged packages |
| `npm.cmd ls next react react-dom typescript eslint eslint-config-next zustand tailwindcss lucide-react @playwright/test @types/react @types/react-dom use-sync-external-store --all` | 0 · — | — | Baseline dependency tree |
| `npm.cmd ls next react react-dom @types/react @types/react-dom eslint eslint-config-next typescript zustand tailwindcss lucide-react @playwright/test ws effect cross-spawn postcss --all` | — | 0 · — | Final npm tree and lock agree, with one React and one React DOM installation |
| `npx.cmd --no-install playwright install webkit` | 0 · — | — | Windows WebKit installed for the final suite |
| `npm.cmd exec --yes --workspace=apps/customer --package=@capacitor/cli@9.0.0 -- cap config --json` | — | 0 · — | Customer live-URL configuration loaded |
| `npm.cmd exec --yes --workspace=apps/partners --package=@capacitor/cli@9.0.0 -- cap config --json` | — | 0 · — | Partners live-URL configuration loaded |
| `docker run --rm --volume D:\project\homental:/workspace:ro --workdir /workspace golang:1.26 go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 .github/workflows/ci.yml` | — | 0 · — | Valid workflow syntax with read-only repo mount |

The successful Next.js 15 checkpoint used `npm.cmd ci`, generator, shared type checks, root lint, all three production builds and 14 frontend tests. Its initial build failed with the duplicate React issue described earlier. Next.js 16's first ESLint run failed on Hooks diagnostics. The first run of the expanded frontend suite passed 20 tests and failed three because the test used interception behind a service worker and a mismatched expected offline heading. A real loopback HTTP fixture and the verified heading resolved all three. The first parallel image build attempt failed during npm downloads with `ECONNRESET`. Subsequent builds passed. The first real browser workflow replay raced the brief's automatic navigation against its fallback link. The rerun waited for the route transition and passed the complete workflow.

## 9. Docker and fullstack verification

All build commands used `docker build --progress=plain -t homental-phase13b1-APP:TAG -f apps/APP/Dockerfile .` with `APP` equal to `api`, `customer` or `partners`. The `baseline` and `final` builds exited 0 for all three. The API migration target also built with `docker build --progress=plain --target builder -t homental-phase13b1-migrate:final -f apps/api/Dockerfile .`.

The Compose smoke used `docker compose -p homental-phase13b1-compose-smoke --env-file .env.production.example -f docker-compose.prod.yml -f <audit-temp>/compose-smoke.yml` followed by `config --quiet`, `up -d --no-build --wait --wait-timeout 150`, and `down --timeout 10`. Each returned 0. The temporary override selected the verified image tags and temporary filesystems with randomly assigned loopback app ports. The production data network stayed internal, with no published database or Redis ports. The migration service applied five migrations before API startup.

All three apps reported non-root UID 100 and Node.js 24.23.0. The API returned 200 for health and the catalog with an allowed HTTPS Origin. Health verified PostGIS and Redis. Each portal returned 200 for `/`, `/offline`, `/manifest.webmanifest` and `/sw.js` from the standalone runner. Production environment and provider-boundary tests retained their existing database, Redis, signing-key and development-provider protections. The service images used disposable test settings and Compose data was removed when the smoke ended.

## 10. Visual and PWA verification

The baseline and final Chromium runs used 17 cases at 320, 360, 390, 430, 768 and 1366 px. Each of the 204 observations preserved Persian RTL, loaded local Vazirmatn and fit the viewport. Each run saved a 390 px and 1366 px screenshot per case. Of 34 paired comparisons, 24 were exactly pixel-identical. The other 10 differed by at most 69 pixels per image and 0.021% of the image area. The visual review included both customer home and technician captures with the largest computed differences. No layout, palette, navigation or theme regression was found in the measured fixtures.

| Portal | Browser cases |
|---|---|
| Customer | `/` including wallet status, active orders and warranties. Persian search and login modal on `/`. `/properties`, `/configure`, `/brief`, `/orders`, `/order/[id]`, `/wallet` and `/warranties`. |
| Partners | `/`, `/technician`, `/technician/supply`, `/seller`, `/branch`, `/admin` and branch-role `/wallet`. |
| Both | Playwright verifies manifests and icons, the offline route, service worker activation, current-cache selection and cache ownership. |

The browser suite used Chromium 159.0.8154.6 and Playwright WebKit 27.2. The service worker tests check a network update with the current script, removal of an older owned cache, preservation of an unrelated cache, offline navigation and two distinct authenticated responses through the same fixture URL. Both responses bypass Cache Storage. The Capacitor back event was exercised with the browser bridge and a simulated native plugin. The existing HTTPS live-URL settings, safe-area CSS, SSR guards and fallback paths were reviewed. Neither a real Safari/iOS run nor an Android build or field test was possible in this Windows environment.

The companion `phase-13b1-evidence.zip` contains the 68 screenshots, browser metrics, pixel comparisons, chunk measurements, npm audit JSON and command results. The screenshots use seeded test data.

## 11. Functional regression coverage

The seeded-browser workflow exercised customer OTP, wallet-status hydration, selecting a saved property, live advisory and pricing, funded order registration and the dynamic tracking page. The partner workflow exercised technician OTP and receipt of a permitted notification from the real Redis-to-Socket.io path. The test used the existing development providers exclusively inside the disposable environment. No fixture phone, OTP, JWT or private response was recorded in the audit evidence.

All 388 API tests passed. Their existing coverage includes BigInt wallet and escrow transitions, pricing, dispatch single-winner behavior, order and warranty lifecycles, B2B procurement, seller cases, property access and production-provider boundaries. Browser evidence covers representative role pages and access boundaries, including a branch wallet session denied access to super administration. Live gateway delivery, production payments, uploads, and native hardware were outside these fixtures.

## 12. Local performance comparison

Production Docker images were measured on the same workstation. The visual runs used the same Chromium build, fixtures, localhost networking and fresh browser contexts. JavaScript includes scripts fetched through initial hydration and route prefetch. Image sizes are from Docker inspection. Build timings and the one startup sample per image are sensitive to cache state, I/O and concurrent workload.

| Measurement | Before | After |
|---|---:|---:|
| Windows `npm run build:all` | 55.91 s | 41.75 s |
| Docker customer Next build step | 26.6 s | 28.5 s |
| Docker partners Next build step | 28.0 s | 21.9 s |
| Initial document response median, 102 observations per phase | 4 ms | 3 ms |
| JavaScript transfer median, 102 observations per phase | 159,657 B | 199,088 B |
| Customer home JavaScript transfer median | 165,921 B | 203,325 B |
| Order tracking JavaScript transfer median | 175,754 B | 217,296 B |
| Partners home JavaScript transfer median | 132,347 B | 173,228 B |
| Seller JavaScript transfer median | 141,699 B | 182,255 B |
| Customer startup to first HTTP 200 | 1,404 ms | 696 ms |
| Partners startup to first HTTP 200 | 874 ms | 686 ms |
| API Docker image size | 341,421,441 B | 341,690,719 B |
| Customer Docker image size | 191,420,250 B | 216,018,227 B |
| Partners Docker image size | 191,444,199 B | 216,027,082 B |
| Browser console errors, page exceptions or hydration warnings | 0 | 0 |

Median JavaScript transfer rose 24.7%. A separate homepage chunk probe found that the largest two scripts shared by both apps rose from 85,558 to 132,600 encoded bytes combined. Dedicated homepage chunks went from 8,293 to 8,192 encoded bytes for customer and from 2,399 to 2,349 bytes for partners. The shared runtime growth accounts for the increase. The frontend images both gained about 24.6 MB. The response and startup samples have no CDN, mobile CPU, network throttling or real-user timing data, so they establish local reference points.

## 13. Remaining limitations

GitHub Actions syntax and the workflow commands were verified locally. A hosted run awaits publication of the branch. Native configuration was loaded with Capacitor CLI 9.0.0 and the device bridge was exercised in browsers. Android packaging, WebView hardware behavior, iOS/Safari and field compatibility remain unverified. The live smoke used local fixtures and public asset snapshots. It supplies no commercial traffic, availability or capacity evidence.

## 14. Production deployment blockers and phase status

**PARTIAL.** The frontend migration and all mandatory executable checks succeeded. Security closure is pending because the Node project announced a high-severity update for the selected LTS line and had not published affected configuration details or a fixed version at audit time. The API's remaining Zod advisory and external SMS, payment and private media storage integrations also block a commercial release. Validate the production TLS edge and CSP with the eventual deployment environment. No remote branch or production deployment was changed.

## 15. Recommended Phase 13B.2 scope

1. Close the pending Node security review and rerun the runtime, isolated integration and browser gates before approving the foundation for release.
2. Inventory overlapping customer and partner primitives and use the existing shared Tailwind preset as the source for semantic color, typography, spacing, focus, radius, elevation and safe-area tokens.
3. Verify the locked palette and Vazirmatn in Persian RTL across the six measured widths. Use the existing home, wallet, order, partner, branch and admin snapshots for visual acceptance. Exercise light and field-dark states, loading, empty, error, offline and keyboard focus behavior.
4. Adopt shared tokens and primitives incrementally through the existing shells and role navigation. Preserve screen hierarchy, permissions, localization and existing service flows.
5. Use the measured JavaScript transfer as the next phase's reference for bundle budgets. Keep API policies, provider integration, session storage and native packaging as separately reviewed work.
