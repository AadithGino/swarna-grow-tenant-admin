# Guided tours (on-screen walkthroughs)

Spotlight + tooltip walkthroughs that move a user through a real task on the real
screens: 79 guides (80 before the reminder-schedule screen was retired) covering customers, KYC, schemes (fixed, gold-weight, flexible),
enrolments, payments, dues, redemption, cash, gold rates, the online store, COD,
Digi Gold, manual push messages, reports, support, staff, branches and settings.

They start from:

- **Sidekick**: "how do I accept a COD order?" returns an answer with a
  *Show me step by step* button (`bundle.guide`).
- **Guides** (graduation-cap button in the top bar): a searchable panel of every guide.
- **Dashboard**: the first-login welcome prompt, and *Show me* on setup-checklist tasks.

Keyboard: → next / do it, ← back, Esc ends the guide.

## Files

| Where | What |
|---|---|
| `src/lib/tours/tours/*.ts` | The guides, one file per area |
| `src/lib/tours/tours/helpers.ts` | Step builders (`nav`, `opener`, `field`, `submit`, `pickRow`, `tab`, `section`) |
| `src/lib/tours/types.ts` | Step options |
| `src/lib/tours/dom.ts` | How steps find elements on screen |
| `src/components/tour/tour-provider.tsx` | Engine: navigation, finding elements, advancing, keyboard |
| `src/components/tour/tour-overlay.tsx` | Spotlight and card, positioned every frame on the GPU |
| `src/components/tour/guides-menu.tsx` | The searchable Guides panel |
| `backend/.../agent/guide-catalog.js` | Generated copy for Sidekick (`pnpm guides:export`) |

## Pointing a step at something

Most steps need no new markup:

| Step option | Finds |
|---|---|
| `text: "Create customer"` | the button / link / tab with that visible text (exact match wins, else "starts with") |
| `field: "Mobile number"` | the form field whose `<FieldLabel>` starts with that text |
| `section: "Customer tools"` | the card / section with that heading (combine with `text` or `field` to look inside it) |
| `selector: "table"` | a CSS selector (with `text`, the matching element with that text) |
| `target: "@dialog"` | the open dialog or side sheet (dialogs are outside `<main>`) |
| `target: "@header"`, `"@main"`, `"@tabs"`, `"@sidekick"` | page title bar, page content, first tab row, Sidekick panel (a modal; open it in an earlier step) |
| `target: "my-id"` | an element with `data-tour="my-id"`: use for things with no stable text |

How a step moves on:

| `advance` | Moves on when… | "Do it for me" |
|---|---|---|
| (none) | the user presses Next | — |
| `"click"` | the user clicks the element | clicks it |
| `"selected"` | the tab / wizard step is clicked or becomes current another way | clicks it |
| `{ route: "^/customers/[^/]+$" }` | the URL matches (user opened a row) | opens the first row |

`route: "/customers"` makes the guide navigate there first. `optional: true` skips the step
silently when it isn't on screen (plan, role, phone layout). `backTo: "open"` returns to the
"open the form" step when the user closes the dialog. Steps that only get the user to a page
(menu clicks, "open the customer") are skipped when they're already there.

## Adding or changing a guide

1. Add it to the right file in `src/lib/tours/tours/`. Examples are only shown, never typed
   in, and the last step points at Save without clicking it.
2. `pnpm guides:export` regenerates Sidekick's catalogue (`registry.test.ts` fails if you forget).
3. Check it on screen: start the app in mock mode (`NEXT_PUBLIC_USE_MOCKS=true pnpm dev --port 3123`),
   then `pnpm guides:check` (all guides) or `node scripts/check-guides.cjs add-customer`. It walks
   each guide like a user and lists any step whose element wasn't found.

Progress (welcome tour seen, guides finished) is stored per tenant + user in the browser
(`localStorage`). Moving it to the user profile on the API would make it follow the user
across devices.

## Admin redo notes (Dec 2026)

- **Sidekick is a modal.** Starting any guide closes it, so the spotlight is never behind it. A step
  that needs Sidekick open (the welcome tour's *Ask anything*) must click *Ask Sidekick* first.
- **Section overviews** (Enrollments, Collections, Dues, Maturity, Schemes, both store and digital
  gold overviews) expose their number strip as `target: "section-stats"`.
- **Tables on phones** render as stacked cards (`DataTable`, `AdminTable`), so a phone-width step
  should point at the card list or a `data-tour` id, not `selector: "table"`.
- `reminder-schedule` was removed: there is no automatic-reminder screen in the admin panel.
  `manual-push` now runs in Settings → Operations → *Send manual push*.
- Run the checker against the dev server with `GUIDES_BASE_URL=http://localhost:5173 node scripts/check-guides.cjs`.
- **Product form is a page** (`/ecommerce/products/new`, `/ecommerce/products/:id`), not a dialog.
  Product steps use plain `field:` steps (no `target: "@dialog"`) and the ids `product:price`,
  `product:save`, `product:publish`.
- **Rates** live on one page, `/rates` (menu item *Rates*). Cards expose `rates-card-scheme`,
  `rates-card-store` and `rates-card-digital`. `/gold-rates?publish=1` and
  `/ecommerce/gold-rates?publish=1` open the publish form straight away; `/digital-metals/rates#publish`
  scrolls to the digital gold form.
- **Business & GST** is a Settings tab (`/settings/business-gst`, `data-tour="business-gst"`, save
  button `business-gst-save`). The profile GSTIN is read-only and links there.
- **Setup flows**: the store overview shows `data-tour="store-setup"` and the digital gold overview
  `data-tour="dm-setup"` only while setup is unfinished, so steps that point at them are optional.
- New guides: `todays-rates`, `business-gst`, `store-setup`, `advance-bookings`, `bill-booking`,
  `booking-policies`, `dm-setup`, `gold-lease`.
- `pnpm guides:export` writes into the backend repo. For a UI-only drop, generate the file
  elsewhere and copy `guide-catalog.js` over when the backend is next deployed.
