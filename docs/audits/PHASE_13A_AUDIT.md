# Homental Phase 13A audit

## A. Executive summary

| Item | Result |
| --- | --- |
| Audit date | December 4, 2026 |
| Repository and version | `Sad0asc0Sh/homental`, `0.1.0` |
| Starting state | Clean local `main` at `7e68cef9ac8ec486bfdd1041675041fafe687661`. Remote `main` reported the same commit. |
| Architectural milestone | `908c81d` (Phase 12C). The complete diff to the starting commit changed 59 files. |
| Working branch | `feat/phase-13a-stabilization` |
| Phase status | PASS for the engineering foundation described below |
| Production readiness | Blocked by the supported framework upgrade, external provider integrations, production data provisioning and release verification |

The six npm workspaces retain the NestJS modular monolith, Prisma and PostgreSQL/PostGIS, Redis and Socket.IO, two Next.js App Router portals, shared domain/API contracts and a Capacitor-compatible device bridge. The milestone diff added the shared brand shell and self-hosted Vazirmatn, reorganized customer entry points and partner navigation, switched both offline routes to self-contained HTML, and copied the Prisma wrapper into the API container. It included no database schema or migration edits. Phase 13A preserves the brand palette, schema-driven catalog and pricing, account roles, escrow buckets and order lifecycle.

Baseline tests and final checks used Windows with Node.js `24.22.1`, npm `11.19.1`, Docker Desktop Linux engine `29.9.3`, and Compose `5.7.0`. The baseline and first final pass used PostgreSQL 16.4 with PostGIS 3.4. The production template and CI use the newer PostGIS image. The verification pull supplied PostgreSQL 16.15 with PostGIS 3.6.4. Redis reported 7.4.12. All database modifications, seed runs and service probes used isolated local fixtures.

## B. Findings

File references in this table are from the starting commit unless a test or final artifact is named.

| Severity | Issue and affected capability | Evidence | Root cause | Resolution | Status |
| --- | --- | --- | --- | --- | --- |
| P0 | Unfunded wallet credits were available through the production payment stub | `apps/api/src/modules/wallet-escrow/wallet.controller.ts:35–55` and `wallet-escrow.service.ts:94–132`. An accepted request called the settled posting path directly. The production HTTP test now receives 503 and verifies both ledger and balance. | The demonstration handler had no environment boundary or provider proof. | Block all production callers of this stub, including the super-admin path. Guard the demonstration seed separately. | Fixed |
| P0 | Development signing and database defaults reached production-mode Compose | `docker-compose.yml:5–25,45–54` and `apps/api/src/config/env.schema.ts:20–56`. The baseline published database/cache ports and passed known fallback values. The new production config rejects blank credentials and Zod rejects known defaults and shared keys. | One Compose configuration served both development and production. Secret validation checked minimum length. | Use a dedicated Compose file, explicit production credentials, distinct signing keys, HTTPS CORS allowlist and a private data network. | Fixed |
| P1 | Login and handover returned apparent SMS success without delivery, with OTPs in logs and stored notification text | `apps/api/src/modules/notifications/notifications.module.ts:11`, `dev-console-sms.provider.ts:10`, `notifications.service.ts:43–70`, `apps/api/src/modules/security-services/warranty/warranty.service.ts:159–215`. Production E2E asserts 503, no OTP row and no handover state change. | The console transport was unconditional. Handover reused one string for transport, inbox and Redis events. | Select an unavailable production transport. Check availability before writing OTP or order state. Pass private text separately and redact historical OTP inbox content on reads. | Fixed for new writes and reads. Legacy data requires retention review |
| P1 | Sequentially consumed refresh tokens could also be rotated concurrently | `apps/api/src/modules/auth/tokens.service.ts:78–119`. Read preceded an unconditional session update. PostgreSQL concurrency test verifies a single rotation and zero active sessions after reuse detection. | The write lacked the active-session predicate from the preceding read. | Use an atomic conditional update and create the replacement in the same transaction. Revoke active sessions on a losing rotation. | Fixed |
| P1 | OTP verification could lose concurrent attempt increments or fall back to a superseded code | `apps/api/src/modules/auth/otp.service.ts:93–145`. Four parallel incorrect verifications now add four attempts. The older valid fixture code is refused. | Read-modify-write attempts and a query that skipped used records. | Atomic guarded increments and consumption, and verification of the latest issued code. | Fixed |
| P1 | Mock media could report a successful file and finalize an asset without object verification | `apps/api/src/modules/properties/properties.module.ts:18`, `media-storage.provider.ts:25–52`, `properties.service.ts:315–393`, `apps/customer/src/app/properties/page.tsx:262–275`. The client performed presign and complete without a file transfer. | The mock provider was unconditional and the service finalizer trusted metadata. | Production provider returns 503 for both operations. Completion calls the provider with the expected object metadata and checks uploader ownership. The development UI labels the metadata record as a demo. | Fixed boundary. Real upload remains blocked |
| P1 | Next.js 14.2.15 vulnerabilities and end of support | Both frontend manifests, lockfile, npm audit and vendor advisories. Critical remaining image advisories require the optimizer path, which now responds 404 in both smoke tests. A Windows-hosted RCE also affects the installed range. | Both applications pinned an early patch of an unsupported major. | Update to 14.2.35, disable the unused optimizer, bind Windows workspace scripts to loopback and keep the production template on Alpine. | Mitigations verified. Supported major upgrade is a deployment blocker |
| P1 | Socket.IO accepted every web origin and joined via an asynchronous post-connect auth check | `apps/api/src/infrastructure/realtime/realtime.gateway.ts:20–91`. Real socket checks now cover allowed/rejected origins, access versus refresh JWTs, owner and outsider rooms, and event delivery. | The namespace opted into reflected CORS and authenticated after the connection event. | Use the API allowlist for polling and upgrade, authorize before connection and validate room identifiers. | Fixed for handshake and joins |
| P1 | Concurrent retries of the same top-up could return a unique-key failure despite the original posting succeeding | `apps/api/src/modules/wallet-escrow/wallet-escrow.service.ts:105–128`. Two concurrent legitimate calls now return the same posting and apply one balance increment. | Two transactions could both read an empty idempotency record before the balance write serialized them. | Lock the wallet before reading the idempotency record. Preserve unique-key collision and overdraft rules. | Fixed |
| P1 | Property updates could store whitespace-only addresses or turn malformed fields into Prisma 500s | `apps/api/src/modules/properties/dto/properties.dto.ts:17–91` and `properties.service.ts:266–298`. HTTP fixtures cover whitespace, null, boolean and out-of-range coordinates, plus a valid numeric string. | Validation preceded trimming. Optional decorators skipped null, and numeric coercion accepted booleans and empty strings. | Trim text before length checks and validate coordinates without coercing booleans or blanks. | Fixed |
| P1 | Failure telemetry could expose request URLs, data values and driver exception contents | `apps/api/src/common/filters/all-exceptions.filter.ts:87–94`, `prisma-exception.filter.ts:38–45`, `apps/api/src/infrastructure/redis/redis.service.ts:277–314`, `apps/api/src/modules/health/health.service.ts:46–54`. | Error paths printed unstructured driver errors, stack traces and parsed payload messages. | Keep status, safe error codes and operation labels. Replace dependency errors in the public health payload with a generic failure message. | Fixed for audited application paths |
| P2 | Docker builds and npm workspace checks differed | `apps/{customer,partners}/Dockerfile:14–17`. Both baseline images exited 0 while printing ESLint invalid-option errors. The baseline API image exited 1 in Prisma's engine download. `apps/api/Dockerfile:34–38` mixed locked installation with an ad hoc Prisma CLI/tooling install. | Standalone builder stages lost workspace-nested ESLint 8. The API installed and generated Prisma twice with different version inputs. | Preserve workspace dependency layers, use a supported Node base and one locked Prisma generation, and run deployment migrations in a separate stage. | Fixed |
| P2 | Core admin configuration imported a vertical policy | `apps/api/src/modules/admin-config/platform-config.schemas.ts:3`. | Dispatch configuration validation lived under the dispatch vertical. | Move the shared config policy to admin-config and expand the existing boundary test. | Fixed |
| P2 | Legacy labor complexity repricing could lose Toman at large totals | `apps/api/src/modules/security-services/pricing/pricing-schema.interpreter.ts:273`. Unit regression covers a half-Toman tie above JavaScript's safe integer range. | BigInt subtotal was converted to a floating-point number before a multiplier. | Use decimal rates with the existing round-to-nearest policy and return BigInt. | Fixed |
| P2 | Branch admins lost their read-only wallet route | `apps/partners/src/lib/role-registry.ts:94` compared with `908c81d` and `apps/api/src/modules/wallet-escrow/wallet.controller.ts:26–29`. Baseline Chromium displayed the role denial screen. | Phase 13 navigation removed the prior `/wallet` prefix while the API and page still support the branch account. | Restore the route allowance and verify read-only access and admin denial in Chromium. | Fixed |
| P2 | A late HTTP refresh could revive an old session or retry under a new user | `packages/api-client/src/api.ts:89–158`. A regression fixture changes the session while a refresh is pending. | The single-flight request checked only whether any refresh token was present. | Scope retry and refresh results to the initiating session and bound the refresh timeout. | Fixed for same-runtime session changes |
| P2 | Tests were easy to under-run or fail on a reused disposable fixture | `apps/api/jest.config.js:4`, five PostgreSQL E2E fixtures and one Redis E2E fixture conditional on environment, `apps/api/test/phase12c-properties.e2e.spec.ts:95`. The repeated baseline fixture produced a unique-key error. No baseline action workflow existed. | Test discovery and live service requirements shared one command, and the property fixture recreated a singleton definition. | Add explicit unit and required-infrastructure commands, seed only the seller database and reuse the catalog fixture on reruns. | Fixed |
| P3 | Stale setup documentation and leftover presentation metadata | `README.md:31–58,124–148` described four migrations and production-mode local Compose. `apps/partners/src/lib/role-registry.ts:18–27` still holds descriptive data from the previous landing page. | Docs and unused role metadata lagged the prior changes. | Correct the verified setup and commands. Review unused copy during the portal pass. | Docs fixed. Metadata deferred |

The application builds found no broken imports or shared type-check failures at the baseline. The Docker-specific ESLint resolution problem and the core dependency violation were independently confirmed. The shared Tailwind preset is loaded and checked by both frontend builds through a relative path. Its style files sit outside the shared package's source-only type-check glob. That is a packaging debt item for any future standalone consumption of the styles.

## C. Changed files

Paths below list the work on this branch, including configuration, focused tests and this report.

| Path | Change |
| --- | --- |
| `.dockerignore` | Exclude local environment files at every workspace depth and omit browser test output. |
| `.env.production.example` | Add blank secret/DB placeholders and public HTTPS example origins. |
| `.github/workflows/ci.yml` | Add locked install, builds, lint, two API test gates and Chromium. |
| `.gitignore` | Ignore private production environment and browser test output. |
| `ARCHITECTURE.md` | Reflect separate Compose files and verified gates. |
| `README.md` | Update the development, production and test commands. |
| `docker-compose.yml` | Preserve the development demo with loopback publishing. |
| `docker-compose.prod.yml` | Add private data services and a validated migration step. |
| `package.json` | Add gate scripts, Playwright and narrow dependency overrides. |
| `package-lock.json` | Lock resolved patches and Chromium test tooling. |
| `playwright.config.ts` | Start both built portals on disposable loopback test ports. |
| `tests/frontend/auth-refresh.spec.ts` | Exercise stale refresh using synthetic HTTP responses. |
| `tests/frontend/portals.spec.ts` | Exercise layout, search, role gates, wallet and offline behavior. |
| `apps/api/Dockerfile` | Install from the lockfile, split migration and runtime, and copy the generated client. |
| `apps/api/package.json` | Add unit/integration entry points and declare the socket test client. |
| `apps/api/prisma/seed.ts` | Prevent demo provisioning and credits in production. |
| `apps/api/scripts/require-integration-env.cjs` | Fail integration launch when fixtures are missing. |
| `apps/api/src/bootstrap/bootstrap.ts` | Apply the realtime origin adapter and permit controlled startup failure. |
| `apps/api/src/main.ts` | Validate before startup and emit safe boot failures. |
| `apps/api/src/common/filters/all-exceptions.filter.ts` | Omit query text from the HTTP path and log safe failure fields. |
| `apps/api/src/common/filters/prisma-exception.filter.ts` | Log safe Prisma error codes and status. |
| `apps/api/src/common/filters/prisma-exception.filter.spec.ts` | Exercise the request-path contract. |
| `apps/api/src/config/env.schema.ts` | Enforce production origins, signing secrets and Postgres credentials. |
| `apps/api/src/config/env.schema.spec.ts` | Cover valid production settings and rejected defaults. |
| `apps/api/src/infrastructure/realtime/realtime-io.adapter.ts` | Apply the HTTP origin policy to Socket.IO polling and upgrades. |
| `apps/api/src/infrastructure/realtime/realtime.gateway.ts` | Authenticate before subscribing and guard order rooms. |
| `apps/api/src/infrastructure/realtime/realtime.service.ts` | Use the Socket.IO namespace type for room delivery. |
| `apps/api/src/infrastructure/redis/redis.service.ts` | Avoid logging backend errors or pub/sub contents. |
| `apps/api/src/modules/admin-config/dispatch-priority-policy.ts` | Own the existing dispatch configuration schema in core. |
| `apps/api/src/modules/admin-config/platform-config.schemas.ts` | Import the relocated settings in core. |
| `apps/api/src/modules/auth/jwt-config.module.ts` | Restrict access JWT verification to HS256. |
| `apps/api/src/modules/auth/otp.service.ts` | Guard OTP generation, attempts, latest selection and consumption. |
| `apps/api/src/modules/auth/otp.service.spec.ts` | Verify attempt guards and latest-code selection. |
| `apps/api/src/modules/auth/tokens.service.ts` | Serialize refresh rotation and conditionally revoke sessions. |
| `apps/api/src/modules/auth/tokens.service.spec.ts` | Cover updated refresh and logout predicates. |
| `apps/api/src/modules/health/health.service.ts` | Return a generic dependency failure. |
| `apps/api/src/modules/notifications/notifications.module.ts` | Select an unavailable SMS transport in production. |
| `apps/api/src/modules/notifications/notifications.service.ts` | Keep SMS-only text out of inbox and realtime events. |
| `apps/api/src/modules/notifications/notifications.service.spec.ts` | Verify private text goes only to the SMS transport fixture. |
| `apps/api/src/modules/notifications/sms-provider.interface.ts` | Add the provider availability contract. |
| `apps/api/src/modules/partner-supply/supplier-cases.service.ts` | Remove raw notification errors from logging. |
| `apps/api/src/modules/properties/dto/properties.dto.ts` | Validate trimmed text and coordinate values. |
| `apps/api/src/modules/properties/media-storage.provider.ts` | Add the unavailable production provider and completion method. |
| `apps/api/src/modules/properties/properties.module.ts` | Select the provider by runtime. |
| `apps/api/src/modules/properties/properties.service.ts` | Check uploader ownership and delegate media verification. |
| `apps/api/src/modules/security-services/dispatch/dispatch-priority-policy.ts` | Move this file to admin-config. |
| `apps/api/src/modules/security-services/dispatch/dispatch-sweeper.service.ts` | Log a safe sweep failure message. |
| `apps/api/src/modules/security-services/dispatch/dispatch.service.ts` | Import core dispatch settings and avoid raw failure logs. |
| `apps/api/src/modules/security-services/orders/managed-order-economics.ts` | Import the relocated dispatch policy. |
| `apps/api/src/modules/security-services/orders/metered-adjustments.service.ts` | Avoid raw notification failure logs. |
| `apps/api/src/modules/security-services/orders/orders.service.ts` | Avoid raw notification failure logs. |
| `apps/api/src/modules/security-services/pricing/dynamic-factors.service.ts` | Retain the Redis fallback and log a safe reason. |
| `apps/api/src/modules/security-services/pricing/pricing-schema.interpreter.ts` | Keep BigInt labor repricing exact. |
| `apps/api/src/modules/security-services/pricing/pricing-schema.interpreter.spec.ts` | Cover a Toman rounding boundary. |
| `apps/api/src/modules/security-services/pricing/pricing.service.ts` | Import the relocated core policy. |
| `apps/api/src/modules/security-services/warranty/warranty.service.ts` | Check SMS availability before issuing or replacing a handover code. |
| `apps/api/src/modules/security-services/warranty/warranty.service.spec.ts` | Update the transport fixture contract. |
| `apps/api/src/modules/wallet-escrow/wallet.controller.ts` | Guard simulated credits behind development/test configuration. |
| `apps/api/src/modules/wallet-escrow/wallet-escrow.service.ts` | Serialize retries before posting a credit. |
| `apps/api/src/modules/wallet-escrow/wallet-escrow.service.spec.ts` | Adapt the wallet fixture to the row lock. |
| `apps/api/test/phase1-lifecycle.e2e.spec.ts` | Adapt the notification fixture. |
| `apps/api/test/phase11a-transactions.e2e.spec.ts` | Adapt the handover delivery fixture. |
| `apps/api/test/phase11c-b2b.e2e.spec.ts` | Supply the development wallet configuration in the HTTP fixture. |
| `apps/api/test/phase11c-boundaries.spec.ts` | Guard core module dependencies as well as vertical independence. |
| `apps/api/test/phase11c-seller.e2e.spec.ts` | Supply wallet configuration in the seller fixture. |
| `apps/api/test/phase12c-properties.e2e.spec.ts` | Make catalog fixture setup repeatable. |
| `apps/api/test/phase13a-production.e2e.spec.ts` | Verify provider boundaries, finance, auth, Socket.IO and PostGIS health. |
| `apps/customer/Dockerfile` | Preserve workspace-local lint dependencies and use Node 24. |
| `apps/customer/next.config.mjs` | Disable the unused image optimizer. |
| `apps/customer/package.json` | Apply the Next.js patch and bind development commands to loopback. |
| `apps/customer/src/app/properties/page.tsx` | Identify development media records accurately. |
| `apps/customer/src/components/brief/SmartBriefView.tsx` | Report saved-property loading failure while retaining manual address entry. |
| `apps/partners/Dockerfile` | Preserve workspace-local lint dependencies and use Node 24. |
| `apps/partners/next.config.mjs` | Disable the unused image optimizer. |
| `apps/partners/package.json` | Apply the Next.js patch and bind development commands to loopback. |
| `apps/partners/src/lib/role-registry.ts` | Restore read-only branch wallet access. |
| `packages/api-client/src/api.ts` | Keep refresh/retry scoped to the initiating browser session. |
| `docs/audits/PHASE_13A_AUDIT.md` | Record Phase 13A evidence and boundaries. |

## D. Verification

The counts refer to tests executed by each command. A dash marks a command without test cases. Successful runs had zero skipped tests. The Docker, database and browser checks ran against local fixtures. GitHub Actions workflow execution on a hosted runner awaits branch publication.

### Recorded baseline

| Command | Exit | Passed / failed / skipped | Evidence |
| --- | ---: | --- | --- |
| `node --version` and `npm --version` | 0 each | — | `v24.22.1` and `11.19.1` |
| `git status --short`, `git log -5 --oneline`, `git rev-parse HEAD` | 0 each | — | Clean worktree, starting SHA recorded above |
| `git ls-remote origin refs/heads/main refs/heads/feat/phase-13a-stabilization` | 0 | — | Remote main matched. The stabilization branch name was unused |
| `git diff --no-ext-diff 908c81d HEAD` | 0 | — | Inspected the 59-file diff, including binary asset paths and metadata |
| `npm ci` | 0 | — | Baseline tree installed, Next.js security deprecation and npm install-script warnings |
| `npm run prisma:validate` | 0 | — | Schema valid |
| `npm run prisma:generate` | 0 | — | Prisma 6.19.3 client generated |
| `npm run typecheck:packages` | 0 | — | Shared, API client and device bridge passed |
| `npm run lint:all` | 0 | — | API, customer and partners lint passed on host |
| `npm run build:all` | 0 | — | API, customer and partners production builds passed on host |
| `npm run prisma:deploy` | 0 × 5 | — | Five migrations applied on each of the five empty baseline databases |
| `npm run prisma:seed` | 0 | — | Seller fixture seeded on its dedicated database |
| `npm run test:api -- --listTests` | 0 | — | 40 paths including E2E suites |
| `npm run test:api` | 0 | 364 / 0 / 0 | 40 suites with the six database/Redis variables set |
| `docker build -f apps/api/Dockerfile -t homental-phase13a-api:baseline .` | 1 | — | Prisma engine install returned `ECONNRESET` |
| `docker build -f apps/customer/Dockerfile -t homental-phase13a-customer:baseline .` | 0 | — | Image built with an ESLint invalid-options error |
| `docker build -f apps/partners/Dockerfile -t homental-phase13a-partners:baseline .` | 0 | — | Same ESLint diagnostic |
| `npm audit --json` | 1 | — | 16 package findings. 2 critical, 12 high, 2 moderate |
| `node <audit-temp>/baseline-browser.cjs` | 0 | — | Windows Chrome with seeded API fixture. RTL and shell geometry at six widths, Persian search, branch wallet denial and offline pages observed |

### Final gates and negative checks

| Command | Exit | Passed / failed / skipped | Evidence |
| --- | ---: | --- | --- |
| `npm ci` | 0 | — | Final lockfile installed. npm still flags legacy packages and lifecycle scripts for review |
| `npm run prisma:validate` | 0 | — | Prisma schema valid |
| `npm run prisma:generate` | 0 | — | Prisma 6.19.3 generated |
| `npm run typecheck:packages` | 0 | — | All three packages |
| `npm run lint:all` | 0 | — | All three applications |
| `npm run build:all` | 0 | — | Nest API and both Next.js 14.2.35 production builds |
| `npm run prisma:deploy` | 0 × 6 | — | All five migrations applied to each fresh database for the final CI fixture layout |
| `npm run prisma:seed` | 0 × 2 | — | Disposable seller database seed and replay succeeded |
| `npm run prisma:seed` with `NODE_ENV=production` | 1 expected | — | Production seed refused before writes |
| `npm run test:api:unit` | 0 | 321 / 0 / 0 | 32 suites |
| `npm run test:api:integration` | 0 | 67 / 0 / 0 | 10 suites, including true PostgreSQL/PostGIS, Redis, REST and Socket.IO checks |
| `npm run test:api:integration` with test URLs absent | 1 expected | — | Missing URLs reported before Jest starts |
| `npm run test:api` | 0 | 388 / 0 / 0 | 42 suites, with the same fixture preconditions |
| `npx --no-install playwright install chromium` | 0 | — | Installed the lockfile's Chromium build |
| `npm run test:frontend` | 0 | 13 / 0 / 0 | Both portals, RTL, local fonts, navigation, auth boundaries, wallet strip, search/failure and offline fallback |
| `docker build -f apps/api/Dockerfile -t homental-phase13a-api:verified .` | 0 | — | Locked API runtime build. A runtime module check verified removal of the Prisma CLI optional peer chain |
| `docker build --target builder -f apps/api/Dockerfile -t homental-phase13a-api:migrate .` | 0 | — | Isolated migration target |
| `docker build -f apps/customer/Dockerfile -t homental-phase13a-customer:verified .` | 0 | — | Standalone image, without the baseline ESLint option diagnostic |
| `docker build -f apps/partners/Dockerfile -t homental-phase13a-partners:verified .` | 0 | — | Standalone image, without the baseline ESLint option diagnostic |
| `docker build -t homental-phase13a-ignore:verified <audit-temp>/ignore-probe` | 0 | — | Synthetic Docker context confirmed exclusion of root and workspace-local environment files |
| `docker compose --env-file .env.example --profile fullstack config --quiet` | 0 | — | Development Compose parsed |
| `docker compose --env-file .env.production.example -f docker-compose.prod.yml config --quiet` | 1 expected | — | Placeholder credentials failed interpolation |
| `docker compose --env-file .env.production.example -f docker-compose.prod.yml config --format json` with disposable variables | 0 | — | Verified internal data network and zero published PostgreSQL/Redis ports. Values withheld |
| `docker compose -p homental-phase13a-compose-check --env-file .env.production.example -f docker-compose.prod.yml -f <audit-temp>/production-smoke.yml up -d --no-build --wait --wait-timeout 120` | 0 | — | Local Compose smoke used temporary data, random loopback ports and the verified images. Migration finished and all three app probes returned HTTP 200 |
| `node <audit-temp>/container-browser.cjs <customer-loopback-url> <partners-loopback-url>` | 0 | 4 / 0 / 0 | Captured the standalone Docker portals at 320 and 1366 pixels. Verified fonts and RTL and inspected both sizes |
| `go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 .github/workflows/ci.yml` | 0 | — | Ran from the Go 1.26 Docker image with a read-only repo mount |
| `npm ls ws effect cross-spawn postcss --all` | 0 | — | Confirmed patched versions in the installed dependency graph |
| `npm audit --json` | 1 | — | 10 package findings. 1 critical, 7 high, 2 moderate |
| `npm audit --omit=dev --json` | 1 | — | 5 package findings. 1 critical, 4 high. Includes the optional Prisma CLI peer chain in the npm graph |
| `git diff --check` | 0 | — | Whitespace verification |

| Earlier repair verification | Exit | Passed / failed / skipped | Evidence |
| --- | ---: | --- | --- |
| `npm run build:all` | 1 | — | Missing contextual callback types in the new realtime adapter |
| `docker build -f apps/api/Dockerfile -t homental-phase13a-api:verified .` | 1 | — | Same realtime adapter compilation error before correction |
| `npm run test:api:integration` | 1 | 53 / 4 / 0 | Three failed suites. Strict typing prevented the new suite from loading, the seller fixture lacked a configured controller dependency, and a property fixture conflicted on rerun |
| `npm run test:api:unit` and `npm run test:api:integration` | 0 each | 320 / 0 / 0 and 66 / 0 / 0 | Rechecked after fixes and before adding the SMS privacy and concurrent-wallet-spend cases |
| `npm run test:frontend` | 1 | 10 / 2 / 0 | Unscoped alert selector and wallet fixture using an incorrect response field |
| `npm run test:frontend` | 1 | 12 / 1 / 0 | Wallet status assertion expected a different number separator |

The baseline browser probe used a seeded API. The committed Playwright portal checks use synthetic API responses. Prisma 6 warns about `package.json#prisma`, and Next.js warns when its standard server launches a standalone build during host smoke tests. The Compose run exercised the packaged standalone servers.

## E. Security and providers

### Dependency status

- Both frontends moved from Next.js 14.2.15 to 14.2.35 and aligned `eslint-config-next`. This applies the 14.x fixes for the 2025 middleware authorization bypass and React Server Components denial-of-service advisories. The app-level JWT checks do not depend on Next middleware. Next.js 14 is outside LTS. [Next.js security update](https://nextjs.org/blog/security-update-2025-12-11) · [Middleware advisory](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) · [Next.js support policy](https://nextjs.org/support-policy)
- Remaining critical Next findings include Windows-hosted RCE and AVIF/SVG optimizer bugs. Workspace listeners bind to loopback and the production images run on Alpine. Both apps disable the unused optimizer and verify the disabled route over HTTP. The versions remain flagged by npm. [Windows advisory](https://github.com/vercel/next.js/security/advisories/GHSA-p293-qw3h-jr36) · [AVIF advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2xp9-vwfh-vxw4) · [SVG advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw)
- Both generated frontend manifests contained zero Server Actions. Server-Action-specific advisories therefore lack their documented prerequisite. The App Router still uses React Server Components, so remaining RSC advisories and built-in server issues remain relevant to a public release. The browser connects directly to Nest's Socket.IO endpoint. A release proxy should reject frontend upgrade requests and route approved upgrades to the API. [Server Actions advisory](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r) · [RSC advisory](https://github.com/vercel/next.js/security/advisories/GHSA-h25m-26qc-wcjf) · [WebSocket upgrade advisory](https://github.com/vercel/next.js/security/advisories/GHSA-c4j6-fc7j-m34r)
- Installed `cross-spawn` 7.1.2, `ws` 8.23.1, `postcss` 8.5.34 and Prisma's transitive `effect` 3.22.6 removed their prior npm findings. `cross-spawn` affects Windows tooling. The vulnerable `ws` entry came from the Engine.IO Node client path. PostCSS was primarily exercised during builds, and the Effect instance came from Prisma CLI configuration. [cross-spawn release notes](https://github.com/moxystudio/node-cross-spawn/releases) · [ws advisory](https://github.com/websockets/ws/security/advisories/GHSA-37g9-w4hg-h9qr) · [PostCSS advisories](https://github.com/postcss/postcss/security/advisories) · [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
- Remaining `glob` and `minimatch` findings affect Nest CLI and lint tooling. CI uses a read-only checkout token, public package resolution and disposable service credentials. `deepmerge-ts` 7.1.5 is part of Prisma CLI configuration, where the advisory requires recursive object inputs. The API runtime image omits the CLI and its optional peers. Migration and development commands still use that toolchain. `zod` 3.25.76 remains direct in the API. Environment validation consumes strings. Collection validation can still consume resources on oversized inputs, so the existing HTTP body-size limit and admin-only catalog editing limit exposure. Stage Zod 4 and validate schema compatibility before a release. [deepmerge-ts advisory](https://github.com/RebeccaStevens/deepmerge-ts/security/advisories/GHSA-ggr8-5vv4-36mx) · [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
- The pulled PostgreSQL 16.15 image improves on the 16.4 development fixture. Upstream published 16.16 security fixes. A release requires an approved current PostgreSQL/PostGIS image, Redis image, base OS and restore rehearsal. [PostgreSQL security release](https://www.postgresql.org/about/news/postgresql-187-1712-1616-1520-1425-and-19-rc-2-released-3442/)

### Auth, authorization and data handling

Login uses a cryptographic OTP, salted scrypt hashing, Redis per-phone minute and hourly quotas, bounded verification attempts and a transactional consume. Access and refresh signing use separate secrets. Access checks load current user status and server-owned role and branch. Refresh records retain SHA-256 hashes and rotate once. The logout route revokes matching refresh state when the access JWT is valid. Browser logout clears local state even if the revocation request fails or the access JWT has expired. Access JWTs remain valid for their configured TTL, and already connected sockets can outlive revocation. The auth milestone should cover reliable logout delivery, access expiry and session-aware socket reauthorization. HTTP and Socket.IO enforce explicit origins in production. Clients without an Origin still require valid access authentication.

Both portals store bearer tokens and user identifiers in per-app Zustand local storage. A successful same-origin XSS could read them. Current bearer headers reduce ambient-cookie CSRF exposure, but CORS alone cannot address XSS. The browser migration should use a memory-only access token and a rotating HttpOnly, Secure refresh cookie behind a same-site API boundary, with an explicit SameSite policy, Origin and CSRF checks for unsafe requests, and a cross-tab refresh coordinator. Coordinate token expiry and logout with sockets. On native, keep access state in memory and hold refresh state in OS Keychain/Keystore using a reviewed Capacitor plugin or native session exchange. Bind that exchange to trusted origins and avoid handing stored refresh material to arbitrary WebView pages. Plan a dual-client rollout, logout/revocation tests, and old-session expiry before removing legacy storage.

The audit covered API ownership and branch checks, role-specific portals, and Socket.IO admission. Full on-device storage, account-switch isolation across tabs, OTP abuse controls across phones, and multi-replica realtime revocation need later validation. Historical demo sessions, balances and notification bodies need review before adopting any previously used dataset.

### Development provider inventory

| Capability | Current behavior | Production contract |
| --- | --- | --- |
| Login OTP and warranty handover | The dev/test console transport delivers a local demonstration. `OTP_DEV_ECHO` can expose the demonstration code outside production. | Requests that need SMS receive 503 before OTP/order changes. A real provider needs delivery reporting, retry semantics, sender configuration and a private error channel. |
| Property media | The local provider returns a placeholder URL and records metadata. The page identifies the result as a test record. | Presign and finalize fail clearly. An S3-compatible implementation needs a private bucket, object-key authorization, short-lived signed PUTs, server verification of size, type, checksum and object identity, scanning and processing status, cleanup of incomplete uploads and authorized short-lived read URLs. The client needs an actual PUT flow and retry behavior. |
| Wallet top-up | The demo directly posts a settled BigInt credit, including approved technician/customer demo flows. The seed credits the pilot customer. | Wallet balances, ledger, refunds, escrow, warranty reserves and fulfillment operate as database-backed domain flows. External payment collection requires signed provider events, replay-safe provider transaction IDs, amount/currency verification, reconciliation, refunds and exception handling before a spendable credit is posted. |
| Device bridge | Web capability detection, live-URL Capacitor configs, and plugin interfaces are present. Android project generation, push and background tracking require native tooling and plugins. | Test real native capabilities, secure storage, managed signing and release artifact verification. The packaging guide overstates the existing shipped native artifacts. |

## F. Business and frontend verification

| Area | Final evidence | Scope and limits |
| --- | --- | --- |
| Wallet and escrow | Ledger metrics, BigInt posting, same-key concurrency, one-winner concurrent spend, wallet shortfall, refund/settlement and rollback coverage. | Existing transaction suites check restricted warranty and fulfillment buckets and role-specific financial projections. External funding remains unavailable. |
| Pricing | Interpreter, surge, managed pricing and HTTP slider suites plus exact legacy rounding. | Covered schema interpretation, hardware isolation, 1.25 cap, configured urgency, 6%/10% default bundle tiers, funded slider bounds, centimetre reconciliation and rollback. |
| Dispatch | PostgreSQL winner/expiry tests, real Redis lock ownership and Lua release, real Socket.IO CORS and room tests, and mocked GEO/priority waves. | City-specific Redis origin, eligible technician filters and branch invitations reviewed. Mixed-city and multi-replica field scenarios need deployment-level testing. |
| Orders and warranties | Legal/illegal transition tests, audit history, ownership, mandatory serial/privacy/OTP gate, atomic warranty and escrow settlement, and 13-step legacy lifecycle. | Legacy lifecycle uses in-memory doubles. Managed transaction suites verify actual PostgreSQL behavior. SMS delivery remains a commercial dependency. |
| B2B supply | Shared last unit under B2C/B2B concurrency, technician eligibility, seller data boundaries, settlement after final shipment, partial return, exchange and repair resolution. | Existing real PostgreSQL fixtures verify reserve settlement and short-wallet rollback. The sandbox exercises modeled shipment state instead of a carrier. |
| Customer properties | Real authorization, CRUD, PostGIS trigger sync, request validation, media ownership and provider-unavailable behavior. | Technician and branch visibility follow the current authorized order relationship. Production object-level privacy and retention require the real storage integration. |
| Frontend | Both shells and customer configurator checked at 320, 360, 390, 430, 768 and 1366 pixels. Verified Persian RTL, loaded Vazirmatn, expected navigation, guest gates, branch read-only wallet, field theme persistence, customer wallet hydration, search/error recovery and both offline fallbacks. | Chromium fixtures cover tested flows. Native insets, on-device fullscreen, Safari/iOS, live field-mode task screens and accessibility across all admin pages need follow-up. |

## G. Remaining work and verification limits

**Immediate production requirements**

1. Move both frontends to the same supported Next.js release, with its React and lint requirements verified and applicable advisories cleared. Recheck Zod 4, Prisma CLI tooling, release PostgreSQL/PostGIS and container image versions.
2. Integrate verified SMS, payment and private media providers. Provision real city, catalog, admin, seller and platform wallet records through a controlled process. Conduct reconciliation and recovery checks on representative fixture data.
3. Verify production reverse proxy/TLS and traffic routing, secrets injection and rotation, data retention, backups and restore, observability and operational load. Keep frontend traffic separate from API upgrade traffic.

**Deferred functional and visual work**

- The pre-existing home catalog uses a local filter over one fetched catalog. Home active-order status pages through the order API. A dedicated lightweight active-order projection and shared request caching may be worth measuring before changing behavior.
- The saved location selector defaults to Mashhad when empty. The brief's manual address fallback uses pilot coordinates. Validate city assignment and geolocation requirements before a multi-city UX release.
- Inventory the remaining duplicate auth modal and PWA shell implementations, unused partner role copy and utility classes, stale comments and presentation fallbacks. Prioritize measured maintenance or usability issues.
- Add role-shell regression coverage for seller and technician subroutes, longer Persian names, loading/empty/error states, actual offer screens, keyboard/focus and field-mode contrast. Validate native UI and capabilities separately.

**Environment and evidence limits**

- GitHub Actions hosted execution awaits publishing the branch. The workflow was parsed by actionlint and its mandatory commands were executed locally with disposable services. This audit does not claim a hosted check run.
- The Linux Docker smoke test used a temporary Compose override, dedicated data and loopback ports. Runtime web pages and API health were exercised. External traffic, reverse proxy, SMS, payment, object storage, native packaging and device behavior remain deployment validation items.
- The clean build is a reproducibility result. Device availability, production load, recovery and regional connectivity require independent evidence.

## H. Git status

The baseline was clean and work took place on `feat/phase-13a-stabilization`. Release deployment, merge and push were outside this execution. The final response records the worktree status, diff and five-commit log after verification.

## I. Recommended Phase 13B

1. Begin with a controlled dependency upgrade for both web portals. Pin a current supported Next.js and React combination, update lint integration, replay all Phase 13A quality gates, and check offline service-worker upgrades across builds.
2. Finish the current customer flow within the existing home modules. Verify search and saved locations through configuration, brief and order, with stable loading, retry, empty and offline behavior. Address the active-order query only if instrumentation shows a material problem. Preserve the palette, route structure and working financial paths.
3. Validate customer keyboard/focus, RTL text wrapping, touch targets and safe areas on the established mobile widths plus Safari/iOS. Carry forward the partner field-mode, role-screen polish and native checks to Phase 13C. Track provider onboarding and the browser/native auth migration as dedicated engineering work with their own release criteria.
