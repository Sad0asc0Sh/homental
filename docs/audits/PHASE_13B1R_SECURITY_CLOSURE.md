# Phase 13B.1R — Security closure and runtime verification

## 1. Audited baseline

| Field | Verified value |
|---|---|
| Audit date | December 4, 2026 |
| Repository | `Sad0asc0Sh/homental` |
| Starting local and remote `main` | `cd9a852fa4a58e5fea3afc18117dbf4278133836` |
| Phase 13A ancestor | `745d5e85552f141a733d75ee0e808de052a5cb02` |
| Next.js 15 checkpoint ancestor | `6430fdfddc67708d66f104b0552af3f5c3bbdb05` |
| Remediation branch | `feat/phase-13b1r-security-closure` |

The worktree was clean at startup. `git ls-remote --exit-code origin refs/heads/main` returned the expected commit, and both milestone ancestry checks succeeded. The review followed the [architecture invariants](../../ARCHITECTURE.md), the [Phase 13A audit](PHASE_13A_AUDIT.md), and the [Phase 13B.1 audit](PHASE_13B1_MODERNIZATION.md).

## 2. Hosted CI verification

| Run | Commit | Result |
|---|---|---|
| [47372467426](https://github.com/Sad0asc0Sh/homental/actions/runs/47372467426) | `745d5e85552f141a733d75ee0e808de052a5cb02` | `quality` completed successfully |
| [47436986878](https://github.com/Sad0asc0Sh/homental/actions/runs/47436986878) | `cd9a852fa4a58e5fea3afc18117dbf4278133836` | `quality` completed successfully. Its initial status was in progress during container cleanup. |

Job 145404574384 logs confirmed 321 passing API unit tests in 32 suites, 67 passing integration tests in 10 suites, and 23 passing frontend tests. Dependency installation, type checks, lint, all builds, migrations and browser installation completed. The final job record had zero failed or skipped steps. There was an npm cache miss on the runner, followed by a successful clean install.

The [workflow](../../.github/workflows/ci.yml) uses action references pinned by SHA, checkout without persisted credentials, `contents: read` permissions, Node 24.23.0, `npm ci` and bounded job and test timeouts. The mandatory integration command checks its fixture URLs before Jest runs. The workflow uses disposable PostGIS databases, a seeded seller fixture, Redis, Chromium and WebKit. Ordinary step failures propagate to the workflow. Local actionlint passed and the existing gates were retained. Hosted verification applies to the reviewed baseline SHA. The remediation commit is local and has no hosted result.

## 3. Baseline security inventory

The baseline clean install reproduced Zod 3.25.76, Prisma 6.19.3, Glob 13.0.6 on the Nest CLI path and Minimatch 10.2.6 beneath that Glob instance. It also reproduced all 321 API unit tests and the previous npm audit counts.

| Scope | Baseline findings |
|---|---|
| Full npm tree | 7 flagged packages, 4 high and 3 moderate |
| `--omit=dev` | 4 flagged packages, all high |
| Direct API runtime | Zod, GHSA-mrhx-c7xc-m3w5 |
| Migration tooling | `prisma → @prisma/config → deepmerge-ts`, GHSA-ggr8-5vv4-36mx |
| Build tooling | Nest CLI → Glob → Minimatch, with traversal and pattern-processing advisories |
| Node runtime | Announced December security update outside the scope of npm audit |

## 4. Zod compatibility

Reviewed **28 named schemas and schema variants across 12 files**. The count includes derived partial schemas and excludes anonymous inline element schemas and lookup tables. All Zod imports belong to the API workspace.

| File within `apps/api/src` | Named schemas | Compatibility result |
|---|---:|---|
| `config/env.schema.ts` | 4 | Preserved duration strings, environment defaults, existing number and boolean coercion, stripping of unrelated environment keys, custom paths and production cross-field checks |
| `common/utils/delivery-policy.ts` | 1 | Preserved positive integer dimensions, string-valued Toman and unknown-key stripping |
| `modules/admin-config/platform-config.schemas.ts` | 5 | Preserved strict top-level objects, nested field handling, refinements and admin error envelope |
| `modules/admin-config/dispatch-priority-policy.ts` | 2 | Preserved optional overrides and fallback defaults |
| `modules/security-services/catalog/catalog.schema.ts` | 2 | Preserved loose metadata, nested issue paths, string records, allowed multiplier targets and optional legacy quantity |
| `modules/security-services/pricing/pricing.service.ts` | 2 | Preserved Prisma enum values and managed pricing policy validation |
| `modules/security-services/orders/managed-order-economics.ts` | 5 | Replaced one-argument records with explicit string keys. Preserved monetary transforms and optional persisted terms. |
| `modules/security-services/orders/metered-adjustment-view.ts` | 1 | Preserved persisted reading ranges, zero readings and metadata stripping |
| `modules/partner-supply/b2b-supply-lines.ts` | 2 | Used `z.guid()` for historical stored UUID-shaped IDs. Preserved exact BigInt values and snapshot consistency. |
| `modules/partner-supply/b2b-supply.service.ts` | 2 | Preserved public specification whitelisting, optional attributes and managed delivery policy |
| `modules/partner-supply/seller-portal.service.ts` | 1 | Preserved seller fee extraction and exact string-to-BigInt conversion |
| `modules/partner-supply/supplier-cases.service.ts` | 1 | Preserved stored conversation validation and the existing null-to-empty handling |

Zod **4.6.7** is the current stable patch checked against the advisory's 4.6.6 floor. Eight contract tests passed against the actual Zod 3.25.76 installation and again against 4.6.7. They cover environment defaults and coercion, JSONB records, legacy identifiers and optional fields, unknown-key behavior, enum paths, metered validation and exact Toman. Zod 4's built-in validation wording can differ, and numeric schemas reject non-finite values and integers outside JavaScript's safe range when using `.int()`. The API preserves its status, message field, nested paths and custom business messages. Financial entry amounts retain their string and BigInt types.

The API runner installs Zod 4.6.7 and application imports resolve the v4 entry point. The shared design and portal application code have no Zod consumers. The two standalone Next.js images still contain Next's private compiled Zod 3.25.76. Next loads it through its startup configuration error helpers. The standalone config is generated at build time, and the reviewed portal request paths do not submit data to the old Zod validator. The public API vulnerability is resolved, while physical removal across all images remains open. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) · [Zod 4.6.7 release](https://github.com/colinhacks/zod/releases/tag/v4.6.7) · [Zod 4 migration guide](https://zod.dev/v4/changelog) · [Next.js bundled dependency declaration](https://github.com/vercel/next.js/blob/v16.5.0/packages/next/package.json)

## 5. Input resource limits

| Boundary | Limit and behavior | Business rationale |
|---|---|---|
| HTTP JSON and URL-encoded bodies | Explicit 100 KiB parser limit on each body. URL-encoded inputs retain extended parsing with 1,000 parameters and depth 32. Byte, form-depth and form-width rejection uses the 413 envelope. Malformed bodies use the 400 envelope without reflecting their raw content. | Preserves the existing parser byte allowance. Property upload endpoints consume metadata. Cloud uploads have their own data path. |
| Structured JSON | At most 32 edges of nesting, 20,000 value nodes and 1,024 entries per object or array. An iterative check runs before DTO transformation. Catalog and platform schema validators apply the same bound when called directly. | The largest seeded UI and pricing documents measured 3,166 and 2,865 bytes. The deepest pricing document was 14 edges with at most 198 nodes. B2B checkout allows up to 100 lines and fits well within this general envelope. |
| Estimate and order arrays | At most the number of `ServiceKey` values, currently four. | The existing pricing contract already permits each service once. This checks the upper bound before pricing. |
| Bundle discount tiers | At most 19. | Existing valid unique tier thresholds are integers from 2 through 20. |
| JSON Logic expressions | At most 24 edges of depth, 512 nodes and 128 entries per container. The same check runs before admin dry-runs and runtime evaluation of saved expressions. Simple collection scans are supported. Nested scans, concatenation or merging within a scan, and debug logging are rejected. | The seven seeded advisory conditions have a maximum of 31 nodes and seven edges. The seeded pricing and advisory rules use bounded conditionals and arithmetic. The guard preserves the registered `ceil` and `max` operations. |
| Validation errors | At most 12 reported issues from a schema or DTO error array. Normalized public messages are capped at 2,048 UTF-16 code units. | Preserves actionable field paths and the existing response envelope while bounding diagnostic output. Structured wallet shortfall responses keep their own contract. |
| Realtime | 16 KiB Socket.IO transport allowance for inbound messages. | Dispatch handshakes carry token metadata. The supported inbound business event carries one order ID. |

Existing field length and enum rules remain active. The HTTP byte limit bounds free-form catalog text and JSON string values in a single request. The restrictions on rule evaluation address observed operators and seeded documents. A deployment importing custom rules should validate them against the new limits before promotion. Supplier case histories are still stored as JSONB and checked when read. They grow through role-authorized, length-validated individual messages. History storage and pagination remain separate work.

## 6. Prisma tooling exposure

Prisma and Prisma Client remain on 6.19.3. The registry's latest stable Prisma 6 release still resolves `@prisma/config` to a version with `deepmerge-ts` 7.1.5. The advisory's fix starts at 8.0.0. This phase preserves Prisma 6 and its existing Effect override.

The finding is in the Prisma CLI configuration merge path. The API runner installs production dependencies with development and optional dependencies omitted. Build and migration images include Prisma CLI, and CI and local development each use it for trusted workspace commands. The production migration service uses the image's explicit, committed schema path with no bind mount for config. It validates its production environment before migration. GitHub pull requests use isolated, disposable infrastructure and a read-only GitHub token. Production migration images should be built from reviewed commits and invoked with trusted configuration only.

The finding remains open in tooling. Plan a separate Prisma upgrade that verifies generation, all five migrations, seed replay, BigInt and JSON contracts, and PostGIS behavior before switching the migration runtime. [deepmerge-ts advisory](https://github.com/RebeccaStevens/deepmerge-ts/security/advisories/GHSA-ggr8-5vv4-36mx) · [Prisma major upgrade guide](https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7)

## 7. Node.js security release status

**PENDING_EXTERNAL_RELEASE.** The official release index listed 24.23.0 as the latest published Node 24 LTS on December 4. The Node project announced a high-severity update for Node 24, 26 and 22 on or shortly after December 9. The fixed version and advisory details were unavailable at verification time. The workspace, Docker and CI keep the tested Node 24.23.0 / npm 11.21.3 pair. When the patch is published, review applicability, align the version pins and rerun the full local and hosted gates before a production release. [Node.js December announcement](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) · [Official release index](https://nodejs.org/dist/index.json)

## 8. Dependency advisory comparison

| Audit view | Before | After |
|---|---:|---:|
| `npm audit --json` | 7 packages · 4 high, 3 moderate | 3 packages · 3 high, 0 moderate |
| `npm audit --omit=dev --json` | 4 packages · 4 high | 3 packages · 3 high |
| Critical flags | 0 | 0 |

| Advisory | Before → after | Application exposure and resolution |
|---|---|---|
| GHSA-mrhx-c7xc-m3w5, Zod collection validation | 3.25.76 → 4.6.7 | API runtime fixed. Request and schema shape limits also bound input before validation. |
| GHSA-3g3m-2fjr-6pw4, Glob cancellation | 13.0.6 → 14.0.7 | Build-only Nest CLI path. The v13.0.7 backport resolves cancellation. The final scoped override also closes the separate ignore-pattern finding. |
| GHSA-qxr8-q827-836c, Glob ignore patterns | 13.0.6 → 14.0.7 | Build-only Nest CLI path. The patched line starts at 14.0.6. |
| GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4, Minimatch | 10.2.6 → 11.0.10 on the Glob path | Build-only pattern parsing. The chosen Nest CLI Glob override resolves both advisories through the supported Minimatch range of the patched Glob release. |
| GHSA-ggr8-5vv4-36mx, deepmerge-ts | 7.1.5 → 7.1.5 | One advisory accounts for the three remaining flags including Prisma and Prisma config. Their CLI and migration exposure remains as described above. |

The Glob override is limited to `@nestjs/cli`. Its asset manager uses Glob's synchronous API and its ignore and dotfile options. The patched package was checked with the actual Nest asset manager and normal application builds. Other workspace dependency chains, including Jest's older unaffected Glob path, retain their versions. [Glob cancellation advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [Glob ignore advisory](https://github.com/advisories/GHSA-qxr8-q827-836c) · [Minimatch advisories](https://github.com/isaacs/minimatch/security/advisories) · [Glob 14.0.7 release](https://github.com/isaacs/node-glob/releases/tag/v14.0.7)

The physically bundled Next.js copy is outside npm's package counts. Next.js 16.5.0 was the latest verified stable release. Its standalone entrypoint sets the compiled configuration before it loads the server. The server imports a helper that eagerly resolves the vendored Zod even when the validator is idle. I retained the framework's supported startup behavior and tracked removal through a stable upstream update. [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) · [Next.js 16.5.0 config loader](https://github.com/vercel/next.js/blob/v16.5.0/packages/next/src/server/config.ts)

## 9. Runtime and container verification

| Image | Verified result |
|---|---|
| API | Node 24.23.0, npm 11.21.3 and UID 100. Package inventory found Prisma Client 6.19.3 and a single Zod installation at 4.6.7. It found zero Prisma CLI/config, DeepmergeTS, or Nest CLI installations. |
| Customer | Node 24.23.0, npm 11.21.3 and UID 100. Standalone Next 16.5.0 and React 19.3.1. Its Next.js internals retain the bundled Zod 3.25.76 described above. |
| Partners | Node 24.23.0, npm 11.21.3 and UID 100. Same standalone dependency and bundled component findings. |
| Migration builder | Node 24.23.0 and Prisma CLI 6.19.3. Inventory confirmed `@prisma/config` 6.19.3 and `deepmerge-ts` 7.1.5. Compose specifies user `node` and a separate container probe confirmed UID 1000 for that user. |

The production Compose smoke used a distinct disposable project, fresh signing and database credentials, temporary Postgres and Redis storage, and randomly assigned app loopback ports. PostgreSQL and Redis had zero host port mappings and used an internal network. Migration completed before API startup and applied all five migrations from the image's explicit schema file. API health returned 200 with PostGIS and Redis healthy. The API catalog allowed the configured HTTPS Origin. Both portals returned 200 for home, offline, manifest and service worker. The API image accepted its explicit production environment and rejected five unsafe validation variants using the real compiled Zod configuration. Compose startup, configuration parsing and cleanup returned 0.

## 10. Added regression coverage

- **Eight Zod compatibility tests** ran on v3 and v4 using the same fixture inputs and assertions.
- **Six unit tests** cover the JSON node, width and depth boundaries, safe collection operations, stored rule limits and the removal of unbounded rule operations and debug logging.
- **Five production integration tests** exercise bounded 413 responses, malformed JSON, form nesting, bounded admin validation, an unchanged database record after invalid input, availability after rejection and the actual Socket.IO transport allowance.

The test count rose from **388 to 407 API tests**. Existing business tests for BigInt wallet and escrow, parallel spending and idempotency, confidential commission and reserve isolation, pricing and surge, state transitions, dispatch locking, role and branch scoping, property ownership, shared inventory and unavailable providers still passed. The bound on allowable services follows the existing unique-service constraint. Business calculations and Prisma model definitions retain their existing implementations.

## 11. Command results

Windows used `npm.cmd` with Node.js 24.23.0 and npm 11.21.3. Test counts read as passed / failed / skipped. Build, inspection and configuration commands have no test count.

| Command | Exit | Tests or result |
|---|---:|---|
| `npm.cmd ci` | 0 | Clean pinned install |
| `npm.cmd run prisma:validate` | 0 | Valid Prisma schema |
| `npm.cmd run prisma:generate` | 0 | Prisma Client 6.19.3 |
| `npm.cmd run typecheck:packages` | 0 | All shared workspaces |
| `npm.cmd run lint:all` | 0 | All three apps |
| `npm.cmd run build:all` | 0 | All three production builds |
| `npm.cmd run test:api:unit` | 0 | 335 / 0 / 0 |
| `npm.cmd run test:api:integration` | 0 | 72 / 0 / 0 |
| `npm.cmd run test:api` | 0 | 407 / 0 / 0 |
| `npm.cmd run test:frontend` | 0 | 23 / 0 / 0 across Chromium and WebKit |
| `npm.cmd exec --workspace=apps/api -- jest --runInBand test/zod-compatibility.spec.ts` | 0 on each Zod version | 8 / 0 / 0 on each |
| `npm.cmd exec --workspace=apps/api -- jest --runInBand test/phase13a-production.e2e.spec.ts` | 0 | 15 / 0 / 0 in targeted replay |
| `npm.cmd run prisma:deploy` | 0 | Seven separate empty fixture databases, five migrations each |
| `npm.cmd run prisma:seed` | 0 | Seller seed, browser seed and browser seed replay |
| `npm.cmd audit --json` | 1 | Three Prisma-tooling package flags |
| `npm.cmd audit --omit=dev --json` | 1 | Same three optional-peer tooling flags |
| `npm.cmd ls --all` | 0 | Full installed dependency inventory |
| `npm.cmd ls zod prisma @prisma/config deepmerge-ts glob minimatch --all` | 0 | Verified linked dependency paths and versions |
| `docker build --progress=plain -t homental-phase13b1r-api:final -f apps/api/Dockerfile .` | 0 | API image |
| `docker build --progress=plain -t homental-phase13b1r-customer:final -f apps/customer/Dockerfile .` | 0 | Customer standalone image |
| `docker build --progress=plain -t homental-phase13b1r-partners:final -f apps/partners/Dockerfile .` | 0 | Partners standalone image |
| `docker build --progress=plain --target builder -t homental-phase13b1r-migrate:final -f apps/api/Dockerfile .` | 0 | Migration builder |
| `docker compose -p homental-phase13b1r-compose-smoke --env-file .env.production.example -f docker-compose.prod.yml -f <audit-temp>/compose-smoke.yml config --quiet` | 0 | Production Compose topology |
| Same Compose prefix with `up -d --no-build --wait --wait-timeout 150` | 0 | Isolated fullstack smoke |
| Same Compose prefix with `down --timeout 10` | 0 | Disposable stack cleaned up |
| `docker run --rm --volume D:\project\homental:/workspace:ro --workdir /workspace golang:1.26 go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 .github/workflows/ci.yml` | 0 | Workflow syntax |
| `node <audit-temp>/nest-assets.cjs` | 0 | Nest CLI Glob compatibility on Windows. Same probe passed in the Linux migration builder. |
| `docker run --rm -i --entrypoint node homental-phase13b1r-APP:final -` | 0 | Inventory script on each of the three run images and the migration image |

The first Zod 3 comparison attempt and first expanded E2E run hit strict TypeScript errors in new test assertions. The fixtures were corrected and the tests reran. An initial Docker vendor-inspection command hit PowerShell quoting. A script passed over stdin verified the vendor inventory and isolated it from npm's package counts. npm audit's nonzero exits reflect the open advisories. The audit archive records command invocations, exits and counts.

## 12. Release blockers and statuses

| Status field | Result | Reason |
|---|---|---|
| ENGINEERING_STATUS | **PARTIAL** | All executable builds, tests and smoke gates passed. The requested removal of affected Zod across all runtime images remains incomplete because the stable Next.js standalone images require their vendored copy at startup. |
| RUNTIME_SECURITY_STATUS | **PENDING_EXTERNAL_RELEASE** | The official Node 24 high-severity update is pending. The API runtime Zod advisory is resolved. Track the Next.js vendored dependency in the next stable framework update. |
| PRODUCTION_RELEASE_STATUS | **BLOCKED** | Pending Node advisory, retained vendor component, migration tooling risk, external SMS/payment/private storage, session and CSP requirements, and outstanding TLS edge verification. |
| DESIGN_PHASE_ELIGIBILITY | **BLOCKED** | Hosted CI passed for the baseline commit. Eligibility requires hosted CI for the reviewed remediation commit and completion of the engineering gates. |

## 13. Authentication and CSP proposal

Today, the two portals use distinct Zustand localStorage keys, and each tab hydrates access and refresh tokens into the shared API client. The in-flight refresh mutex is per tab. Logout clears the local state immediately and sends a best-effort revocation request. The API already rotates refresh tokens transactionally and revokes active sessions on reuse. Socket authentication checks the token and user at connect time. The reviewed gateway has no session-expiry or revocation-driven disconnect.

1. Keep access tokens in memory per page context. Prefer host-only `__Host-` refresh cookies with Secure, HttpOnly and a first-party SameSite policy. Scope each refresh session to the portal and device. A same-origin authorization proxy per portal keeps cookies and portal identities distinct while the API remains cross-origin for bearer requests.
2. For approved cross-origin cookie flows, require explicit HTTPS CORS origins and credentials. Verify Origin on cookie-authenticated mutations and require a session-bound anti-CSRF token. Add browser tests for approved origins and denied cross-origin refresh and logout.
3. Preserve rotation and server-side reuse detection. Coordinate refresh and logout between tabs with a same-origin lock and a session-change broadcast that carries no tokens. Define server-confirmed logout and test failed transport, retries and cross-tab propagation.
4. Use the device bridge for native refresh storage backed by Keychain or Android Keystore. Validate separation between portals and devices, expiry, logout, reinstall and device recovery. Bind sockets to a revocable session identifier. Publish disconnects through the existing Redis realtime path after logout or revocation and close sockets at access-token expiry.
5. Start CSP in report-only mode on staging. Inventory Next.js inline hydration and styles, then allow only the measured API and WSS origins, local fonts and workers, and required media schemes. Strip data and identifiers from CSP reports. Evaluate static hashes or nonce-based rendering and its caching effects before enforcing a policy. Validate both standalone portals, offline navigation and any approved external integrations first. [Next.js CSP guide](https://nextjs.org/docs/app/guides/content-security-policy)

## 14. Frontend performance baseline and budget

The Phase 13B.1 modernization measurements are the comparison baseline. This phase repeated 102 local Chromium observations across 17 cases and six widths with the same fixture recipe, local Vazirmatn and fresh browser contexts. Timings are local and depend on cache state and workload. JavaScript values include initial hydration and observed route prefetch. Hash comparisons found the same 29 customer and 27 partners JavaScript chunk files byte for byte.

| Measurement | Phase 13B.1 | Phase 13B.1R |
|---|---:|---:|
| Median JavaScript transfer | 199,088 B | 199,088 B |
| Customer home JavaScript | 203,325 B | 207,562 B |
| Partners home JavaScript | 173,228 B | 173,228 B |
| Order tracking JavaScript | 217,296 B | 217,296 B |
| Median initial document TTFB | 3 ms | 3 ms |
| Customer image | 216,018,227 B | 216,018,227 B |
| Partners image | 216,027,082 B | 216,027,082 B |
| API image | 341,690,719 B | 344,246,615 B |
| Browser errors or hydration warnings | 0 | 0 |

Customer home transferred 4,237 extra bytes in the unthrottled sample. Identical chunk hashes and image sizes show that compiled frontend JavaScript did not grow. The transfer metric includes variable prefetch. The shared median and both other required routes matched Phase 13B.1.

The audit also ran three samples per key route in Chromium 159.0.8154.6 at **390 × 850 CSS px, 150 ms latency, 1.6 Mbit/s download, 750 kbit/s upload and 4× CPU slowdown**. Fresh contexts had service workers disabled for measurement. Throttling used the DevTools Protocol network and CPU controls. It yielded these reproducible starting measurements for future design review. [Chrome DevTools Protocol network emulation](https://chromedevtools.github.io/devtools-protocol/tot/Network/#method-emulateNetworkConditionsByRule)

| Route | Median JS transfer | Median DOM ready |
|---|---:|---:|
| Customer home | 199,088 B | 636 ms |
| Partners home | 173,228 B | 572 ms |
| Order tracking | 217,296 B | 581 ms |

`node <audit-temp>/visual.cjs final`, `node <audit-temp>/visual.cjs final --mobile` and `node <audit-temp>/compare-perf.cjs` each exited 0. Budget Phase 13B.2 against the corresponding table and repeat the same measurement profile. Explain any increase and investigate growth above 5% for a comparable route. Keep local Vazirmatn and the six viewport checks. Account for the cost of any new UI or animation dependency before adding it. Require zero browser errors and hydration warnings. Keep the perf comparisons in isolated fixtures with the same built artifacts and record any changed prerequisites.

## 15. Changed-file inventory

Paths grouped by directory enumerate every changed file.

| Files | Purpose |
|---|---|
| `apps/api/package.json` | Pin patched Zod 4.6.7 |
| `package.json`, `package-lock.json` | Scoped Nest CLI Glob override and reproducible security resolutions |
| `apps/api/src/bootstrap/bootstrap.ts`, `apps/api/src/bootstrap/request-validation.ts` | Configure explicit body parsers, bounded JSON processing and normalized parser errors |
| `apps/api/src/common/validation/json-limits.ts`, `apps/api/src/common/validation/json-limits.spec.ts` | Structured data budget and boundary regressions |
| `apps/api/src/common/filters/all-exceptions.filter.ts` | Bound public validation diagnostics |
| `apps/api/src/config/env.schema.ts` | Zod 4 custom issue path compatibility |
| `apps/api/src/infrastructure/realtime/realtime-io.adapter.ts` | Inbound transport size limit |
| `apps/api/src/modules/admin-config/platform-config.schemas.ts` | Bound admin data and issue counts, check registry keys, and preserve typed config results |
| `apps/api/src/modules/partner-supply/b2b-supply-lines.ts` | Preserve historical UUID-shaped IDs under Zod 4 |
| `apps/api/src/modules/security-services/catalog/catalog.schema.ts` | Preserve pricing data shape and bound catalog validation |
| `apps/api/src/modules/security-services/orders/dto/orders.dto.ts`, `apps/api/src/modules/security-services/pricing/dto/pricing.dto.ts` | Limit input arrays according to the existing service enum and pricing uniqueness rule |
| `apps/api/src/modules/security-services/orders/managed-order-economics.ts` | Make dynamic JSONB record keys explicit in Zod 4 |
| `apps/api/src/modules/security-services/pricing/pricing.service.ts` | Use the Zod 4 enum API for Prisma service keys |
| `apps/api/src/modules/security-services/shared/json-logic.evaluator.ts`, `apps/api/src/modules/security-services/shared/json-logic.evaluator.spec.ts` | Bound rule processing and exercise valid and disallowed expressions |
| `apps/api/test/phase13a-production.e2e.spec.ts` | Real HTTP, Socket.IO, admin validation and health regressions |
| `apps/api/test/zod-compatibility.spec.ts` | Fixtures executed against Zod 3 and Zod 4 |
| `docker-compose.prod.yml` | Explicit packaged schema for the migration service |
| `README.md`, this audit | Record the current production evaluation, verification results and remaining gates |

## 16. Recommended Phase 13B.2 scope

Close the engineering artifact check and obtain hosted CI on the remediation commit before starting design work on isolated fixtures. Track the pending external Node release separately as a production gate. Adopt shared semantic tokens and existing primitives incrementally through the customer and partner shells. Use the existing Persian RTL layouts, Vazirmatn, locked palette, responsive navigation and field-dark behavior as acceptance criteria. Validate loading, empty, error, offline and keyboard-focus states at the measured widths. Apply the documented JavaScript and throttled mobile budget. Keep financial policies, authentication/CSP migration, provider integration and native packaging in their separate review tracks.
