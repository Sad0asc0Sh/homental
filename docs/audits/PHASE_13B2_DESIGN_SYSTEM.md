# Phase 13B.2 · Unified design system

## Baseline and security preflight

On December 4, 2026, local and remote `main` were clean at `334edac760f74c175c10d2fd6df0aad1c2281e3a`. Phase 13A and `cd9a852fa4a58e5fea3afc18117dbf4278133836` are ancestors. The GitHub API returned success at the expected SHA for runs [47372467426](https://github.com/Sad0asc0Sh/homental/actions/runs/47372467426), [47436986878](https://github.com/Sad0asc0Sh/homental/actions/runs/47436986878) and [47475812218](https://github.com/Sad0asc0Sh/homental/actions/runs/47475812218). The local feature branch starts at that remote tip.

The lock and installed packages agreed on Next 16.5.0, React/DOM 19.3.1, API Zod 4.6.7 and Prisma 6.19.3. The system shell initially resolved Node 24.22.1 and npm 11.19.1. The gates use the pinned standalone Node 24.23.0 and npm 11.21.3. The regression reference is 407 API and 23 frontend tests.

| Component | Evidence and disposition |
|---|---|
| API Zod | Application imports resolve to 4.6.7, above the advisory's 4.6.6 fix. [Upstream advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| Next private Zod | Stable npm dist-tag 16.5.0. Both standalone trees contain `next/dist/compiled/zod/index.cjs`, SHA-256 `af7deaaff50a14c7d8b52f518e10dac800a350bf8eef43f8454006fa7a44e4da`. The bundled manifest omits a version. The framework tag declares 3.25.76. Its server config imports the shared Zod error formatter, which loads the private module. The generated standalone entry sets a build-time JSON config. The standalone branch in `dist/server/config.js` returns it before the config-schema validation path. Other traced consumers include build-time segment schemas, metadata analysis and development tooling. Both portal source trees have zero Zod imports, use unoptimized images, and get application data through the Nest API. Static review found no request-controlled collection flowing into this validator on the reviewed production routes. This is a bounded reachability finding. The component remains present in both images and requires an upstream stable fix. [Next package](https://github.com/vercel/next.js/blob/v16.5.0/packages/next/package.json) · [Stable registry entry](https://registry.npmjs.org/next/latest) |
| Node 24 | Official distribution index returned 24.23.0 dated Nov 30. The high-severity December security release was announced for Dec 9 or shortly thereafter. Patched version and impact details are pending. [Node announcement](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) · [Release index](https://nodejs.org/dist/index.json) |
| Prisma CLI | Latest stable 6.x is 6.19.3. Its config pins deepmerge-ts 7.1.5. Stable Prisma 7.10.1 config uses 8.0.2. That major migration needs separate schema, driver and migration verification. Exposure here is trusted CLI/build/migration configuration. [Prisma 6 config](https://registry.npmjs.org/@prisma/config/6.19.3) · [Prisma 7 config](https://registry.npmjs.org/@prisma/config/7.10.1) · [Advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) |
| npm audit | Before edits, full audit reported 3 high, 19 moderate and 1 low flagged package names. Omit-dev reported the same three high Prisma-chain flags as 13B.1R. Since the prior report, advisories on Glob and Minimatch have propagated through the Jest/test tooling tree. The advisory count is distinct from deployed package inventory. [Glob](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) · [Minimatch](https://github.com/advisories/GHSA-3924-r96c-gp9w) |

Isolated non-production work was explicitly authorized after this review. Services and browser fixtures use loopback, disposable data and synthetic accounts. The production release remains **BLOCKED**.

## Inventory recorded before implementation

| Inspected surface | Finding and decision |
|---|---|
| Shared preset, shell CSS and both global styles | Brand values live in both the preset and CSS. Field mode duplicates status colors in utility selectors. Move theme values to one token definition, retain compatibility mappings for existing pages. |
| Vazirmatn and formatter package | Local variable subsets have unicode ranges, swap and an OFL license. Keep these assets and the exact BigInt Toman path. Isolate mixed-direction IDs, signed amounts and phone numbers. |
| Both layouts, headers, navs and gates | Routes, active matching, customer center action and role guards are product-specific. Spacing, selected state, touch size, content clearance and keyboard entry are shared. Partner status uses several nearly identical pills. The hydration spinner has no readable label. |
| Field mode | The per-account override and technician default work after mounting. An effect applies the theme too late for first paint. Retain the storage contract and resolve it before paint. |
| PWA and wallet | Both PWA runtime files, both wallet balance/ledger files and the order status presentation are duplicated. Preserve the origin-scoped service worker, native Back, pagination, signs and role checks. |
| Customer home modules | Search/location/account, personalized status, advisory hero, live catalog and shortcuts already implement the intended information architecture. Utility stacks repeat titles, cards and state messages. The clear button is 32px wide. The home page includes static modules in its client import graph. |
| Authentication and supply | Both OTP overlays are identical. The phone and code rely on placeholders. The overlay lacks native focus containment, Escape and error association. Supply already has a native dialog, but its close target is small. Reuse that pattern for sheets and dialogs. Retain API calls, normalization and store ownership. |
| Configurator and sticky controls | Stepper targets are 36px. Selected chips need a programmatic state. The readiness drawer is a fixed div. Sticky clearance, label truncation and safe insets need testing on narrow/short viewports. |
| Actions, cards and forms | Primary buttons force 19px bold white to reach large-text contrast. Several inputs remove outlines. Card radii, shadows, section spacing and text sizes vary. Adopt tested text/action pairs, consistent focus, 48px shell targets and shared readable form geometry. |
| App-specific logic | Auth stores, route policies, field-mode preferences, schema interpretation, data requests, order state transitions, financial calculations and technician/seller workflows remain with their owners. |

## Release decision

| Status | Phase 13B.2 result | Basis |
|---|---|---|
| DESIGN_SYSTEM_STATUS | **PASS** | Both shipped shells use one brand definition and themeable semantic foundation. |
| ENGINEERING_STATUS | **PASS** | The isolated build, test, image, migration and smoke gates below passed. |
| ACCESSIBILITY_STATUS | **PASS — reviewed scope** | Component and route checks, contrast measurements, keyboard scenarios and visual review below. |
| PERFORMANCE_STATUS | **PASS** | The largest matched route JS increase was 0.72%, within the 5% investigation threshold. |
| RUNTIME_SECURITY_STATUS | **PENDING_EXTERNAL_RELEASE** | The Node 24 security update and a framework fix for the vendored component are outstanding. Trusted migration tooling has a separate open advisory. |
| PRODUCTION_RELEASE_STATUS | **BLOCKED** | Upstream, provider and operational release gates remain open. |
| HOSTED_CI_STATUS | **PENDING** | The successful hosted runs above apply to earlier commits. This phase was committed locally. |

### Upstream recheck and runtime reachability

On December 7 the stable Next.js tag moved to **16.5.1**. The published tarball passed the registry SHA-512 integrity check. Its compiled Zod file has the **same SHA-256** as both measured 16.5.0 portal images, and its tagged source still specifies **3.25.76**. The phase therefore retains the tested 16.5.0 pin. Node 24 remained at 24.23.0. Prisma 6.19.3 remained the latest stable 6.x. The latest stable Prisma major release was 7.10.1. The Prisma registry also returned a separately tagged 8.x release candidate, which is outside the stable-fix assessment. [Next 16.5.1 package](https://registry.npmjs.org/next/16.5.1) · [Tagged dependency](https://github.com/vercel/next.js/blob/v16.5.1/packages/next/package.json) · [Node security announcement](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

In each final image a loopback server in a network-disabled container reported the Node module cache before its first HTTP request and after three ordinary route requests. Zod was already loaded at startup. The direct parents were `next/dist/shared/lib/zod.js`, `next/dist/compiled/zod-validation-error/index.js` and `next/dist/server/config-schema.js`. Customer home, an order deep link and offline returned 200. Partner home, wallet and offline returned 200. The parent sets matched before and after. Loading the schema module constructs framework schemas. The standalone path reads the embedded build configuration before the validation call. The code and request-path review identified no application input flowing to the vulnerable constrained-collection parser. This finding covers the reviewed entry points and supplied configuration. Re-evaluate on changes to Next, routing, metadata, image optimization, middleware or server-side validation.

The December 7 npm audits again returned 23 flagged package names in the full lock and three when omitting development dependencies. The three high names are `prisma`, `@prisma/config` and `deepmerge-ts` on the same tooling chain. Phase 13B.1R had recorded three in each audit. The 20 additional full-lock flags were already present in this phase's pre-edit audit. A name/version comparison with the starting lock shows that the new UI workspace is the only new package identity. The final API runner has one Zod 4.6.7 installation and excludes the Prisma CLI/config/merge packages. npm's count does not include the framework-private copy. All development servers, image probes and synthetic auth sessions used isolated infrastructure.

## Token and component architecture

The source palette in `packages/shared/src/brand.ts` supplies the preset, metadata and offline response. The preset emits primitive RGB channels. `styles/tokens.css` defines their semantic aliases, typography, 4px spacing, radius, shadows, motion, safe insets, navigation and dialog bounds. The dark root overrides roles once. Existing utility names resolve to the relevant role for text, surfaces and edges. Both app styles import the same shell and local Vazirmatn subsets. The typography and interaction reference includes complete token roles, variants, usage and service-extension rules. [Homental design system](../design-system/HOMENTAL_DESIGN_SYSTEM.md)

| Family | Shared implementation | Existing applications |
|---|---|---|
| Foundation and layout | `Button`, `IconButton`, `Field`, `Checkbox`, `Switch`, `SectionHeader` and tokenized card, chip, input, stack and container classes | OTP, customer catalog and configurator, partner entry, field toggle, seller and admin forms |
| Feedback | `Feedback`, `InlineAlert`, `LoadingSpinner`, `StatusBadge` and order `StateBadge` | Catalog loading, empty results and retry, hydration gates, inline errors, connection and order state |
| Operational | `MoneyDisplay`, `WalletBalance`, `WalletLedger`, `Dialog` with confirmation and sheet modes | Customer and partner wallets, supply, cancellation, warranty, readiness breakdown and admin dialogs |
| Interaction | `OtpDialog` and `PwaRuntime` | Each portal retains its own store callbacks, origin-scoped service worker and Capacitor Back behavior |
| Shell | Shared focus, header row, targets, floating navigation and sticky clearance | Existing desktop/mobile destinations, customer consultation center action and partner role registry |

A private frontend-only `@homental/ui` workspace keeps React out of the shared domain and formatter package. It peers on React 19, reuses the installed Lucide library and exposes explicit dialog, OTP, wallet, order-state and PWA subpaths. Rendering a static primitive requires no additional global provider. The shared controls use native semantics. Actual state, routes, permissions, requests and mutations stay in each app. Both standalone runners contain one React installation. Both apps scan the UI source when compiling Tailwind. The build and lint gates include the new workspace.

The portal PWA runtime, wallet and order-badge implementations were consolidated. Both OTP entry components now supply their own auth actions to the same dialog. Shared HTML/CSS handles the existing card, chip, grid, divider and safe-area uses. A sheet is justified by the existing readiness breakdown. The gallery is a local screenshot index in the evidence folder. Static home modules render on the server and pass through slots into the interactive search/catalog shell. Existing service modules, navigation, financial formatters, five migrations and backend contracts retain their owners.

## Visual and interaction verification

Each build was exercised at **320, 360, 390, 430, 768 and 1366 CSS px**, height 850. Chromium 159.0.8154.6 visited every case in a fresh Persian-locale context. State came from a seeded API, disposable accounts with the real role types, a configured CCTV selection, an estimated order, a warranty and wallets. The baseline used the saved Phase 13B.1R images whose portal image sizes match its published report. The final capture used the Phase 13B.2 image IDs in `artifact-sizes.json`. The original temporary folder was cleared between sessions. These paired captures were regenerated on the same fixture and saved outside the repository.

| Experience | Screenshot cases at both 390px and 1366px |
|---|---|
| Customer light | Home, search results, OTP authentication, properties, service configuration, brief, orders, order tracking, wallet and warranties |
| Partner light | Guest home, seller, branch administration, super admin and branch wallet |
| Partner field dark | Technician and technician supply. The keyboard and contrast checks additionally switch the same guest shell between light and dark. |

The **68 PNGs** form 34 before/after pairs. The local gallery links each original at full resolution. Side-by-side inspection shows the OTP label, larger close target and focus ring, centered bottom action, explicit word-and-icon connection status, and distinct surfaces on the dark technician screens. The customer catalog, location, account and advisor stayed in their established order. The desktop screens retain their reading and operations widths. All 102 final route/width observations returned the expected RTL document width, loaded the local font and reported zero browser errors, hydration warnings or failed API responses.

### Accessibility and Persian typography

- axe-core 4.14.1 checked all 17 filled or empty fixture screens at 390px for WCAG A/AA rules through 2.2. It returned **zero violations**. The browser suite also exercised both OTP error dialogs, a long Persian search result and both themes on the partner shell.
- Browser keyboard scenarios covered skip-to-content, native Enter/Tab activation, disabled and pending submit, visible focus, error association, modal containment, Escape and return to the opener. Long text, 200% root font size at 320px, a simulated 24px bottom inset, reduced motion and shortened landscape modal height were exercised. The existing PWA tests kept their separate worker-enabled contexts.
- Fixed defects included quick links widening the 320px page at enlarged text, a finance table lacking keyboard scroll access, and a momentary contrast failure when secondary controls animated their background during a theme change. Secondary control ink and surface now switch together. The final frontend suite passed with this change.
- The account-scoped field preference and technician default were checked with hydration scripts withheld. Seller and saved overrides resolve correctly before paint. The font test loaded the local Persian subset before releasing application scripts, then verified the same family in the interactive OTP input. All screen fixtures used local WOFF2 resources. The font license and existing monetary formatting utilities are retained. A debit larger than JavaScript's safe integer range was checked on both portals with its original magnitude and isolated sign.
- The following ratios use browser-computed RGB values and WCAG relative luminance. All 17 pairs passed in both themes. See `contrast.json` for all 34 measurements. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

| Foreground and surface | Light | Field dark | Minimum |
|---|---:|---:|---:|
| Page text / canvas | 15.53 | 17.42 | 4.5 |
| Action ink / blue | 6.28 | 6.28 | 4.5 |
| Action ink / hover blue | 4.74 | 4.74 | 4.5 |
| Navy / gold | 10.88 | 10.88 | 4.5 |
| Active navigation / selected | 7.16 | 7.99 | 4.5 |
| Input or button edge / surface | 4.34 | 5.78 | 3.0 |
| Focus ring / canvas | 6.96 | 11.67 | 3.0 |
| Lowest of the five status text/soft pairs | 6.85 | 8.83 | 4.5 |

The screenshot review and scenario checks are browser-based. Physical Android/iOS devices, TalkBack/VoiceOver speech and gestures, real IME occlusion, system text scaling, high-glare field use and live Persian-reader usability remain manual validation items. The six-width grid was Chromium. WebKit coverage comprised the existing order deep-link and PWA scenarios. The results support a scoped accessibility assessment.

## Performance and build sizes

Measurements used the same Chromium build, synthetic role, route actions, fresh browser context, service workers blocked, network-idle observation and Next resource-timing filter in both builds. Values include observed hydration and route prefetch. The table uses medians over six widths and over all 102 observations for the portfolio. The half-byte home median is the arithmetic midpoint of two integer observations.

| Unthrottled JS transfer | Published 13B.1R | Baseline replay | 13B.2 | Change vs replay |
|---|---:|---:|---:|---:|
| All cases | 199,088 B | 199,088 B | 199,336 B | +0.12% |
| Customer home | 207,562 B | 203,325 B | 203,586.5 B | +0.13% |
| Partners home | 173,228 B | 173,228 B | 173,690 B | +0.27% |
| Order tracking | 217,296 B | 217,296 B | 217,655 B | +0.17% |

The customer home replay observed two prefetch totals across the widths. Its matched delta was 261.5 bytes, while the final median was 1.92% below the previously published figure. The largest of the 17 matched route increases was super admin, from 190,666 to 192,046 bytes (+0.72%). No route crossed 5%. Median unthrottled document TTFB was 4 ms in both runs. `comparison.json` retains every route and its denominator.

The throttled profile was **390 × 850 CSS px, 150 ms latency, 1.6 Mbit/s down, 750 kbit/s up, 4× CPU**, three cold contexts per route per build. DOM ready is `domContentLoadedEventEnd` from navigation start. The timing is a local measurement.

| Route | Published JS / DOM ready | Replayed JS / DOM ready | Final JS / DOM ready |
|---|---:|---:|---:|
| Customer home | 199,088 B / 636 ms | 199,088 B / 625 ms | 199,336 B / 682 ms |
| Partners home | 173,228 B / 572 ms | 173,228 B / 577 ms | 173,690 B / 486 ms |
| Order tracking | 217,296 B / 581 ms | 217,296 B / 574 ms | 217,655 B / 625 ms |

Customer home and tracking reached DOM ready 57 ms and 51 ms later in the first comparison. To investigate, a second three-sample run reversed build order and captured resource timings. Customer home medians were 637 → 682 ms, tracking 594 → 618 ms and partners home 574 → 476 ms. The customer stylesheet transfer before DOM ready grew from 8,218 to 10,169 B. The number of completed JS requests by that event remained three on home and two on tracking. This supports a small, repeatable customer timing cost. Stylesheet growth explains part of the byte cost. These measurements do not isolate the cause of the remaining milliseconds. The two `*-resource-metrics.json` files include the underlying timings. Retain the cold customer routes as timing baselines for the next phase.

| Artifact | Baseline | Final |
|---|---:|---:|
| Customer static JS, 31 files | 1,188,443 B | 1,177,645 B |
| Customer static CSS, 1 file | 37,293 B | 44,401 B |
| Partners static JS, 29 files | 1,220,160 B | 1,215,970 B |
| Partners static CSS, 1 file | 33,866 B | 38,342 B |
| Customer image | 216,018,227 B | 216,057,770 B |
| Partners image | 216,027,082 B | 216,071,492 B |
| API image | 344,246,615 B | 344,244,391 B |
| Migration builder image | 737,983,320 B | 737,970,709 B |

Static asset totals are uncompressed file bytes for all portal routes including static manifests. Image sizes are Docker inspect values. The compressed route transfer above measures a separate quantity. The extra CSS supports tokens, field-mode surfaces, form geometry, dialog bounds, responsive navigation and focus. The new UI workspace adds no external runtime package identity.

## Quality gates

The commands ran from the repository root with the pinned Node 24.23.0 and npm 11.21.3 on Windows. The seven PostGIS fixture databases and Redis were disposable. The local evidence contains the exact command, exit and output for each gate. Test counts below are passed / failed / skipped.

| Command | Exit | Result |
|---|---:|---|
| `npm.cmd ci` | 0 | Clean lockfile install. npm emitted existing install-script review and deprecation warnings. |
| `npm.cmd run prisma:validate` | 0 | Schema valid. |
| `npm.cmd run prisma:generate` | 0 | Prisma 6.19.3 client generated. |
| `npm.cmd run typecheck:packages` | 0 | Shared, API client, device bridge and UI. |
| `npm.cmd run lint:all` | 0 | API, customer, partners and UI. |
| `npm.cmd run build:all` | 0 | Nest API and both Next 16.5.0 standalone builds. |
| `npm.cmd run test:api:unit` | 0 | **335 / 0 / 0**, 34 suites. |
| `npm.cmd run test:api:integration` | 0 | **72 / 0 / 0**, 10 suites with real PostGIS and Redis. |
| `npm.cmd run test:api` | 0 | **407 / 0 / 0**, 44 suites. The separate invocations above cover the same 407 tests. |
| `npm.cmd run test:frontend` | 0 | **34 / 0 / 0**, 29 Chromium and 5 WebKit. All 23 prior cases plus 11 new Chromium cases. |
| `npm.cmd ls react react-dom next prisma zod @homental/ui --all` | 0 | Workspace and peer resolution valid. |
| `npm.cmd run prisma:deploy` and `npm.cmd run prisma:seed` via `prepare-fixtures.ps1` | 0 | Five migrations in each of seven fixture databases. Seller and visual seeds completed. |
| `docker build -f apps/api/Dockerfile -t homental-phase13b2-api:final .` | 0 | API runtime image. |
| `docker build -f apps/customer/Dockerfile -t homental-phase13b2-customer:final .` | 0 | Customer runtime image. |
| `docker build -f apps/partners/Dockerfile -t homental-phase13b2-partners:final .` | 0 | Partners runtime image. |
| `docker build -f apps/api/Dockerfile --target builder -t homental-phase13b2-migrate:final .` | 0 | Migration image. |
| `node <evidence>/smoke.cjs` | 0 | Isolated Compose config, startup, migration, ten HTTP probes and teardown. |
| `docker run --rm --volume D:\project\homental:/workspace:ro --workdir /workspace golang:1.26 go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 .github/workflows/ci.yml` | 0 | Workflow lint clean. |
| `npm.cmd audit --json` | **1** | 3 high, 19 moderate, 1 low, 0 critical. |
| `npm.cmd audit --omit=dev --json` | **1** | 3 high on the Prisma tooling chain, 0 critical. |

The coordinated Compose command used `docker compose -p homental-phase13b2-smoke --env-file .env.production.example -f docker-compose.prod.yml -f <evidence>/compose-smoke.yml` with `config --quiet`, `up -d --no-build --wait --wait-timeout 150` and `down --timeout 10`. Each returned 0. The data network was internal with zero published DB/cache ports. The app endpoints used random loopback ports. The migration container exited 0 and the database recorded all five completed migrations. API health reported PostGIS 3.6 and a Redis PONG. The catalog, both home pages, manifests, offline responses and workers also returned 200. The API runtime accepted the synthetic production configuration and rejected six unsafe variants in a network-disabled container. The integration tests exercised the existing production provider and auth safeguards. The smoke project and temporary suite containers were removed.

The runner package manifests counted 175 for the API and 19 for each portal, all running as UID 100. The trusted migration inspection used the deployment's `node` user, UID 1000, and counted 739. The dependencies retained inside compiled framework code are examined separately above. `inventory-*.json`, `artifact-sizes.json` and `vendor-trace.log` retain the detailed inventories, image IDs and initialization trace.

## Evidence and reproduction

The durable folder is `D:\project\homental-evidence\phase-13b2`. Open `index.html` for the 34 paired comparisons or `README.md` for the fixture and rerun instructions. `baseline-screens/` and `final-screens/` contain the originals. `comparison.json`, `contrast.json`, the resource-timing files and the individual result/log files contain the measurements. `git-verification.txt` records the final local commit and clean worktree. The sibling `Homental-Phase-13B2-evidence.zip` is a portable copy. The gallery, screenshots, fixture identities and test evidence are outside production bundles.

## Remaining debt and next phase

Existing operational interiors still use some legacy utility names mapped by the preset. Migrate them as those workflows are touched. Recheck the narrow layout with a physical Android keyboard, assistive technology and the largest system font on low-resolution devices. Track customer DOM-ready timing alongside transfer as the home UI evolves. Include the constant pre-paint theme script in the production CSP review.

Production requires assessment and a verified stable Node security update, remediation and reinspection of the vendored Next.js component, and disposition of the trusted Prisma tooling advisory. The provider, authentication/session, CSP and TLS edge requirements from 13A/13B.1R remain open. Hosted CI must run against this exact feature commit independently. [Phase 13A audit](PHASE_13A_AUDIT.md) · [Phase 13B.1R closure](PHASE_13B1R_SECURITY_CLOSURE.md)

**Recommended Phase 13B.3 — Customer Super-App Experience.** Refine the existing customer home composition, search and saved-location entry, advisor and catalog discovery, signed-in order/wallet/warranty summaries, quick access and the hierarchy of the existing five navigation destinations. Carry their loading, empty, offline and signed-out states through Persian usability and physical Android testing. Measure discovery, task entry, focus order and the three cold-route budgets. Partner dispatch, new services and production integrations belong to their existing workstreams.

## Changed files

All 78 paths relative to the starting commit are listed below. Git recognizes three moves when rename detection is enabled, producing a 75-file diffstat.

| Change | Path |
|---|---|
| Modify | `ARCHITECTURE.md` |
| Modify | `README.md` |
| Modify | `apps/api/Dockerfile` |
| Modify | `apps/customer/Dockerfile` |
| Modify | `apps/customer/eslint.config.mjs` |
| Modify | `apps/customer/next.config.mjs` |
| Modify | `apps/customer/package.json` |
| Modify | `apps/customer/src/app/brief/page.tsx` |
| Modify | `apps/customer/src/app/configure/page.tsx` |
| Modify | `apps/customer/src/app/globals.css` |
| Modify | `apps/customer/src/app/layout.tsx` |
| Modify | `apps/customer/src/app/order/[id]/page.tsx` |
| Modify | `apps/customer/src/app/orders/page.tsx` |
| Modify | `apps/customer/src/app/page.tsx` |
| Modify | `apps/customer/src/app/wallet/page.tsx` |
| Modify | `apps/customer/src/app/warranties/page.tsx` |
| Modify | `apps/customer/src/components/advisor/StickyLiveBar.tsx` |
| Modify | `apps/customer/src/components/brief/AuthModal.tsx` |
| Modify | `apps/customer/src/components/configurator/FieldFactory.tsx` |
| Modify | `apps/customer/src/components/home/CustomerStatusStrip.tsx` |
| Modify | `apps/customer/src/components/home/HomeCatalog.tsx` |
| Add | `apps/customer/src/components/home/HomeContent.tsx` |
| Modify | `apps/customer/src/components/home/HomeSearchBar.tsx` |
| Modify | `apps/customer/src/components/home/home-modules.tsx` |
| Modify | `apps/customer/src/components/layout/AccountButton.tsx` |
| Modify | `apps/customer/src/components/layout/CustomerBottomNav.tsx` |
| Modify | `apps/customer/src/components/layout/CustomerHeader.tsx` |
| Modify | `apps/customer/src/components/layout/CustomerRoleGate.tsx` |
| Remove | `apps/customer/src/components/layout/PwaRuntime.tsx` |
| Remove | `apps/customer/src/components/orders/order-state.tsx` |
| Remove | `apps/customer/src/components/wallet/WalletLedger.tsx` |
| Modify | `apps/customer/tailwind.config.ts` |
| Modify | `apps/partners/Dockerfile` |
| Modify | `apps/partners/next.config.mjs` |
| Modify | `apps/partners/package.json` |
| Modify | `apps/partners/src/app/branch/page.tsx` |
| Modify | `apps/partners/src/app/globals.css` |
| Modify | `apps/partners/src/app/layout.tsx` |
| Modify | `apps/partners/src/app/page.tsx` |
| Modify | `apps/partners/src/app/seller/page.tsx` |
| Modify | `apps/partners/src/app/technician/page.tsx` |
| Modify | `apps/partners/src/app/wallet/page.tsx` |
| Modify | `apps/partners/src/components/admin/AdvisoryRulesTab.tsx` |
| Modify | `apps/partners/src/components/admin/CitiesBranchesTab.tsx` |
| Modify | `apps/partners/src/components/admin/FinanceTab.tsx` |
| Modify | `apps/partners/src/components/auth/AuthModal.tsx` |
| Modify | `apps/partners/src/components/layout/ConnectionStatusPill.tsx` |
| Modify | `apps/partners/src/components/layout/FieldModeToggle.tsx` |
| Modify | `apps/partners/src/components/layout/PartnerRoleGate.tsx` |
| Modify | `apps/partners/src/components/layout/PartnersBottomNav.tsx` |
| Modify | `apps/partners/src/components/layout/PartnersHeader.tsx` |
| Remove | `apps/partners/src/components/layout/PwaRuntime.tsx` |
| Remove | `apps/partners/src/components/orders/order-state.tsx` |
| Modify | `apps/partners/src/components/partner-supply/SellerOfferForms.tsx` |
| Modify | `apps/partners/src/components/partner-supply/portal-ui.tsx` |
| Remove | `apps/partners/src/components/wallet/WalletLedger.tsx` |
| Add | `apps/partners/src/lib/field-mode.ts` |
| Modify | `apps/partners/src/store/auth.store.ts` |
| Modify | `apps/partners/tailwind.config.ts` |
| Add | `docs/audits/PHASE_13B2_DESIGN_SYSTEM.md` |
| Add | `docs/design-system/HOMENTAL_DESIGN_SYSTEM.md` |
| Modify | `package-lock.json` |
| Modify | `package.json` |
| Add | `packages/shared/src/brand.ts` |
| Modify | `packages/shared/src/index.ts` |
| Modify | `packages/shared/src/offline.ts` |
| Modify | `packages/shared/styles/brand-preset.ts` |
| Modify | `packages/shared/styles/shell.css` |
| Add | `packages/shared/styles/tokens.css` |
| Add | `packages/ui/package.json` |
| Add | `packages/ui/src/Dialog.tsx` |
| Add | `packages/ui/src/OtpDialog.tsx` |
| Add | `packages/ui/src/PwaRuntime.tsx` |
| Add | `packages/ui/src/WalletLedger.tsx` |
| Add | `packages/ui/src/order-state.tsx` |
| Add | `packages/ui/src/primitives.tsx` |
| Add | `packages/ui/tsconfig.json` |
| Add | `tests/frontend/design-system.spec.ts` |
