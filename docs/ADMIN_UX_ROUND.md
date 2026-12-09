# Admin UX round: alerts, saved views, quick actions, PWA

## Notifications bell
- Topbar bell (`src/components/layout/notification-bell.tsx`) lists staff alerts from
  `GET /admin/notifications`, grouped Today / Earlier, with mark one / mark all read.
- Live alerts come over Socket.IO (`src/lib/staff-realtime.ts`, namespace `/staff`, path `/realtime`).
  New support tickets and replies show a toast and play a short chime. Online payments can also
  pop up if the user ticks "Also pop up online payments". The sound toggle is remembered per browser.
- If the socket is down it polls every 60 seconds. In mock mode no socket is opened.
- Clicking an alert opens the right page; `/support?ticket=<id>` opens that ticket directly.

## Saved views (Customers, Enrollments, Dues, Collections, Support)
- The last filters on each list are remembered per user and restored on return
  (the search box is not restored). "Views" lets staff name and reuse filter sets (up to 12)
  and reset to defaults. Stored in the browser (`localStorage`, key `sg-views:<tenant>:<user>:<page>`).

## ⌘K / Ctrl K
- Quick actions (Collect payment, Create customer, New enrollment, Send payment link, Dues,
  Reports…), shown only when the user has the permission.
- "Recently opened" customers (last 6) when the box is empty, and a Collect button on customer
  results that opens the payment dialog on that customer.
- Deep links: `/?action=collect`, `/customers?action=create`, `/enrollments?action=create`,
  `/customers/<id>?action=collect`.

## Customer page
- Deactivate and Block moved under "More" in Customer tools; they still require a reason
  before anything changes. Unblock / Reactivate shows directly when it applies.

## Dues table
- Actions column is pinned to the right so Collect / Link stay visible on 1366px laptops.

## Install as an app (PWA)
- `public/manifest.webmanifest`, `public/sw.js`, `public/offline.html`, `src/lib/pwa.ts`.
- The service worker only registers in production builds. It never caches API calls or app data;
  page loads always go to the network and the offline page shows only when there is no connection.
- "Install app" appears in the user menu when the browser offers it (Chrome / Edge on desktop and
  Android). On iPhone, use Share → Add to Home Screen.

### Deploy note (important)
Serve `/sw.js` and `/manifest.webmanifest` with `Cache-Control: no-cache` (in CloudFront, add a
behaviour for `/sw.js` with caching disabled, or set the header on upload:
`aws s3 cp out/sw.js s3://<bucket>/sw.js --cache-control no-cache`). Otherwise staff may keep an old
service worker for up to a day after a release.
