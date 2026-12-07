# Homental design system

«هومنتال» and «هومنتال همکاران» share a Persian-first visual language. Customer screens use a light canvas, spacious sections and a single prominent action. Partner screens use the same controls, tighter groups of operational data, clear statuses and a per-account field theme.

## Brand and tokens

| Primitive | Base | Hover | Soft |
|---|---|---|---|
| Trust Blue | `#3396FF` | `#1B7FE8` | `#EDF6FF` |
| Action Gold | `#FFCB30` | `#E5AE0B` | `#FFFBEA` |

Navy ink is `#0B1F3A`, light canvas is `#F6F8FB` and elevated white is `#FFFFFF`. The locked palette lives in `packages/shared/src/brand.ts`. The Tailwind preset emits its RGB channels at build time. The metadata and self-contained offline document can also use the palette directly.

`packages/shared/styles/tokens.css` defines semantic roles. The shared preset exposes the same roles to Tailwind. `shell.css` applies them to native elements. New themes override roles on their root. The two apps scan the shared UI source for utility classes.

| Role | Tokens and use |
|---|---|
| Surfaces | `--canvas` for the screen, `--surface` for content, `--elevated` for menus and dialogs, `--well` and `--well-strong` for inset groups |
| Ink | `--heading`, `--secondary`, `--muted` and `--disabled` maintain contrast against the surfaces in each theme |
| Actions | Pair `--action` and `--action-hover` with `--on-action`. Pair `--accent` and `--accent-hover` with `--on-accent`. Gold marks a high-value action such as starting consultation. `--action-secondary` supports quieter alternatives |
| Selection | `--selected` and `--nav-active` style the active destination. The current link has `aria-current="page"`. Pressable choices carry `aria-pressed` |
| Boundaries | `--edge` and `--edge-soft` divide content. `--control-edge` outlines inputs and secondary buttons. `--focus` provides the keyboard ring. `--overlay` dims the background of a modal |
| Feedback | Pair each of `success`, `warning`, `danger`, `info` and `offline` with its `-soft` surface. Give each state a visible name or icon and text |
| Geometry | Button 16px, input 12px, card 20px and dialog 24px at the default text size. Navigation and chips use their own pill radii |
| Elevation | `--shadow-flat`, `--shadow-card`, `--shadow-raised`, `--shadow-nav` and `--shadow-modal`. Field cards use a visible edge in low light |
| Motion | `--motion-fast` is 120ms and `--motion-normal` is 180ms. Secondary controls switch ink and surface together on theme change. Respect reduced motion for both Tailwind animations and CSS transitions |

## Persian reading and layout

The local Vazirmatn variable font covers weights 100–900. The licensed Arabic, Latin and extended Latin WOFF2 subsets use unicode ranges and `font-display: swap`. Both root documents set `lang="fa"` and `dir="rtl"`. The base stylesheet sets the family before hydration. Keep font assets and `OFL.txt` together. Add a preload only after measuring a real critical-path need.

| Text utility | Use |
|---|---|
| `text-display`, `text-page` | Fluid hero heading and page title |
| `text-section`, `text-card` | Section and card headings |
| `text-body`, `text-small`, `text-caption` | Reading text, controls and supplemental labels |
| `text-money`, `.tabular-fa` | Financial metrics and aligned numeral columns |

Body text uses 1.75 line height and headings use 1.55. Use logical start/end alignment and allow Persian labels to wrap. Preserve ZWNJ in supplied copy. Technical identifiers, serials, phone input and OTP input use LTR isolation. Use `toPersianDigits` for local numeric displays and `toLatinDigits` at existing input boundaries. `MoneyDisplay` delegates full and compact amounts to `formatToman` and isolates the displayed number and sign. Pass the original Toman string to preserve integer precision.

The spacing scale is based on 4px. Use `--screen-pad`, `--card-pad`, `--section-gap` and `--form-gap` to group content. Reading, customer and operations containers have maximum widths of 48rem, 64rem and 72rem. Grid and flex children that contain long text need `min-w-0`. Financial tables can scroll within a named, keyboard-focusable region.

## Components and consumers

`@homental/ui` is a private frontend workspace with a React 19 peer. Primitives render native HTML and can be imported from Server Components. An event handler belongs in the client component that owns its state. The OTP dialog, native dialog lifecycle and PWA registration have explicit subpath imports. Shared domain types, formatters and the API client keep their existing boundaries.

| Component or CSS primitive | Current consumer and behavior |
|---|---|
| `Button`, `IconButton` | OTP submission, catalog retry, partner entry, field toggle, dialog close and stepper. Buttons default to `type="button"`. Primary, secondary and accent variants share minimum target size. Loading disables activation and retains a readable label |
| `.card`, `.chip`, `.choice-chip`, `.status-badge` | Content panels, short labels, schema choices, supply tabs and order states. Use a link for a destination, a button for an action and a span for a label |
| `Field`, `.form-field`, `Checkbox`, `Switch` | Visible labels wrap native input, textarea or select elements. The configurator owns switch values and min/max constraints. Seller availability checkboxes retain native behavior |
| `.page-container`, `.shell-row`, `.form-stack`, `SectionHeader` | Reading width, aligned shell controls, form spacing and section hierarchy. Use native section, header, list and grid markup for content layout |
| `Feedback`, `LoadingSpinner`, `InlineAlert` | Catalog and role-gate loading, empty and retry states. A visible status labels a decorative spinner. Errors can reference a field with `aria-describedby` and `aria-invalid` |
| `StatusBadge`, `StateBadge` | Network and delivery states include text and an icon. Order badges retain all existing state labels. The connection component subscribes to the browser and dispatch socket |
| `MoneyDisplay`, `WalletBalance`, `WalletLedger` | Exact balance, escrow, signed debit/credit, date, description, pagination and empty state in both wallets. Portal-owned pages retain permission and fetch logic |
| `Dialog`, `OtpDialog` | Both sign-in flows, supply forms, cancellation confirmation, warranty claims and existing administration dialogs. The readiness breakdown uses `size="sheet"` |
| `.sticky-action-bar`, `.floating-nav`, `.nav-tab` | Live estimate and bottom destinations. Desktop navigation uses the same active-state tokens. The customer consultation action retains its central position |
| `PwaRuntime` | Each portal registers its own worker at its own origin and subscribes to its device bridge. Root layouts mount it once |

Cards, metric groups, list rows, responsive grids, separators and safe-area wrappers can use CSS on their existing semantic elements. The static offline response also works before application scripts are cached. A new wrapper, skeleton or banner needs a real consumer with a distinct interaction or layout need.

### Usage

```tsx
import { Button, Field, InlineAlert, MoneyDisplay } from '@homental/ui';

<Field label="شناسه کالا">
  <input className="form-field" dir="ltr" aria-invalid={!!error}
    aria-describedby={error ? 'sku-error' : undefined} />
</Field>
{error && <InlineAlert id="sku-error">{error}</InlineAlert>}
<Button type="submit" loading={saving}>ذخیره</Button>
<MoneyDisplay value={balanceInToman} />
```

Mount a dialog only while its interaction is open. Supply a meaningful title and a close handler. Native modality keeps focus inside and makes the background inert. Escape and the close button dismiss it. The opener regains focus when it still exists. Use `dismissible={false}` during an existing non-cancellable operation. The dialog body scrolls inside its dynamic viewport bound.

## Android and field mode

Important mobile controls target at least 48 × 48 CSS px. Native safe insets feed screen padding, top padding, bottom navigation and sticky clearance. The interactive viewport can resize for the keyboard. Short viewports return the estimate bar to normal flow. At large reading sizes relative to the viewport, navigation can wrap below content. Verify scroll position as well as screenshots when changing fixed controls.

The partner head script resolves the existing account-scoped preference before hydration. The role registry supplies the default. Technicians start dark and other current roles start light. The toggle follows the same storage key, supports an in-memory override when storage writes fail, and updates browser chrome. The customer shell stays light. The offline document has a self-contained system-scheme fallback for partners.

## Extending the portals

1. Start with the existing catalog schema or partner role registry. Keep authorization, data loading, retries and mutations with the owning feature. Use an established destination and meaningful Persian labels.
2. Select semantic roles and existing components. A new state needs a text label, a tested foreground/background pair in both themes and a keyboard interaction where applicable.
3. Exercise the route at 320, 360, 390, 430, 768 and 1366 CSS px. Check enlarged text, long labels, landscape, focus return, offline and reduced motion. Check form errors, empty results and permission boundaries with deterministic fixtures.
4. Run the established type, lint, build and browser gates. Compare cold-context JavaScript including hydration and prefetch against the same route. Investigate growth above 5%. Repeat the 390px, 150ms latency, 1.6 Mbit/s down, 750 kbit/s up, 4× CPU profile.

The accessibility target for reviewed components is WCAG 2.2 AA. Check normal text at 4.5:1 and large text and meaningful control boundaries at 3:1. Automated checks complement keyboard, assistive-technology and device review. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
