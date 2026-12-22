# SwarnaGrow demo credentials

Local development logins after seeding the backend. **Not for production.**

## Setup

```bash
# Backend (swarnagrow-backend)
npm run seed        # platform super-admin + subscription plans
npm run seed:demo   # KAIRALI tenant, staff, customers, schemes

# Frontend (SwarnaGrow-Tenant-Admin)
# .env.local
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_USE_MOCKS=false
NEXT_PUBLIC_AGENT_TENANT_CODE=KAIRALI
```

Re-running `npm run seed:demo` **replaces** all KAIRALI demo data. Existing refresh tokens stop working — sign in again in every open portal tab.

---

## Platform (super admin)

| Field        | Value              |
| ------------ | ------------------ |
| **URL**      | `/platform/login`  |
| **Email**    | `ops@platform.com` |
| **Password** | `1234`             |

From `SEED_PLATFORM_EMAIL` / `SEED_PLATFORM_PASSWORD` in backend `.env` (defaults above).

---

## Tenant admin (jeweller back office)

| Field                          | Value     |
| ------------------------------ | --------- |
| **URL**                        | `/login`  |
| **Tenant code**                | `KAIRALI` |
| **Password (all staff below)** | `2026`    |

| Role           | Name        | Mobile       | Branch               |
| -------------- | ----------- | ------------ | -------------------- |
| Tenant owner   | Rahul Nair  | `image.png`  | All branches         |
| Tenant admin   | Divya Admin | `9847012347` | All branches         |
| Branch manager | Anu Menon   | `9847012346` | Kochi (`KOC`)        |
| Branch staff   | Priya K     | `9847012350` | Mangalore HQ (`MGR`) |
| Branch staff   | Sanjay M    | `9847012351` | Mangalore HQ (`MGR`) |
| Branch staff   | Reena K     | `9847012353` | Kochi (`KOC`)        |

**Branches:** `MGR` — MG Road Mangalore (HQ) · `KOC` — Kochi Showroom

---

## Collection agent (field portal)

| Field           | Value                                                           |
| --------------- | --------------------------------------------------------------- |
| **URL**         | `/agent/login`                                                  |
| **Tenant code** | `KAIRALI` (optional if `NEXT_PUBLIC_AGENT_TENANT_CODE=KAIRALI`) |
| **Mobile**      | `9847012352`                                                    |
| **Password**    | `2026`                                                          |
| **User**        | Vijay Field — collection agent, Kochi (`KOC`)                   |

Only users with role `COLLECTION_AGENT` and an assigned `branchId` can use this portal.

**Flutter / staff API integration:** [`FLUTTER_STAFF_AGENT_API_GUIDE.md`](./FLUTTER_STAFF_AGENT_API_GUIDE.md)

---

## Digital gold & silver (KAIRALI)

After `npm run seed:demo`, enable trading on the **same MongoDB as your API**:

```bash
cd swarnagrow-backend
npm run seed:kairali-digital-metals          # first-time setup
npm run patch:kairali-digital-metals         # refresh rates + tax approval (stale rate / tax mismatch)
```

Customer path: `/customer/kairali/digital-metals`. If you see tax or stale-rate blockers, run the patch again.

---

## Customer portal

| Field           | Value                      |
| --------------- | -------------------------- |
| **URL**         | `/customer/kairali/login`  |
| **Tenant slug** | `kairali` → code `KAIRALI` |
| **Auth**        | OTP (mock provider in dev) |
| **Mock OTP**    | `123456`                   |

### Example customers (after `seed:demo`)

Use **Sign in** → enter mobile → request OTP → enter `123456`.

| Name          | Mobile       | Notes                 |
| ------------- | ------------ | --------------------- |
| Lakshmi Nair  | `9847123456` | Fixed schemes, HQ     |
| Arjun Pillai  | `9847234567` | Kochi                 |
| Flexi Amal    | `9847901234` | Flexible scheme       |
| Gold Hari     | `9847934567` | Gold-weight scheme    |
| Sachu Sudhish | `7907753163` | Primary demo customer |

Customers do **not** use the staff password `2026`. Registration is OTP-only unless the tenant enables password login in settings.

---

## Aswin Gold (`ASWIN`)

Same shape as LUMA: scheme only, home banners, Nakshatra sandbox PhonePe, test OTP `123456`.

```bash
cd swarnagrow-backend
npm run seed:aswin-gold
```

| Field | Value |
| ----- | ----- |
| **Tenant code** | `ASWIN` |
| **Owner mobile** | `9847099911` |
| **Password** | `2026` |
| **Customer URL** | `/customer/aswin/login` |
| **Demo customer** | Aswin Demo · `9847099920` · passbook `ASWIN-PB-0001` |
| **Test OTP** | `123456` after Send OTP |
| **Scheme** | `ASWIN5K` ₹5,000 — 5 of 12 instalments (42%), started five months ago |
| **Theme** | Navy `#0A1E39`, gold `#C9A35A` |
| **Plans** | `ASWIN5K` ₹5,000 and `ASWIN10K` ₹10,000 — fixed 11+1 |

Shop stays off.

---

## ZG Gold & Diamonds (`ZG`)

Same shape as LUMA: scheme only, home banners, Nakshatra sandbox PhonePe, test OTP `123456`.

```bash
cd swarnagrow-backend
npm run seed:zg-gold
```

| Field | Value |
| ----- | ----- |
| **Tenant code** | `ZG` |
| **Owner mobile** | `9847099841` |
| **Password** | `2026` |
| **Customer URL** | `/customer/zg/login` |
| **Demo customer** | ZG Demo · `9847099850` · passbook `ZG-PB-0001` |
| **Test OTP** | `123456` after Send OTP |
| **Scheme** | `ZG5K` ₹5,000 — 5 of 12 instalments (42%), started five months ago |
| **Theme** | Deep gold `#6B4E16`, bright gold `#E8C56A` |
| **Plans** | `ZG5K` ₹5,000 and `ZG10K` ₹10,000 — fixed 11+1 |

Owner mobile is printed when the seed finishes. Shop stays off.

---

## LUMA Gold & Diamonds (`LUMA`)

Scheme-only demo. Shop and digital metals stay off. Home banners open the fixed schemes. PhonePe sandbox and customer OTP are copied from Nakshatra.

```bash
cd swarnagrow-backend
npm run seed:luma-gold
```

| Field | Value |
| ----- | ----- |
| **Tenant code** | `LUMA` |
| **Owner mobile** | `9847099802` |
| **Password** | `2026` |
| **Customer URL** | `/customer/luma/login` |
| **Demo customer** | Luma Demo · `9847099810` · passbook `LUMA-PB-0001` |
| **Test OTP** | `123456` after Send OTP |
| **Scheme** | `LUMA5K` ₹5,000 — 5 of 12 instalments paid (42%, the nearest step to 40%), started five months ago |
| **Theme** | Burgundy `#5C1845`, gold `#C6A15B` |
| **Plans** | `LUMA5K` ₹5,000 and `LUMA10K` ₹10,000 — fixed 11+1 |

Owner mobile is printed when the seed finishes. Customers sign in with OTP. `123456` works after tapping Send OTP. The real Message Central code also works.

---

## Noble Jewellery (fixed gold schemes demo)

Full client-demo dataset (48 customers, all scheme states, today’s collections):

```bash
cd swarnagrow-backend
npm run seed:noble-jewellery   # replaces tenant NOBLE if it exists
```

| Field                          | Value    |
| ------------------------------ | -------- |
| **URL**                        | `/login` |
| **Tenant code**                | `NOBLE`  |
| **Password (all staff below)** | `2026`   |

| Role           | Name         | Mobile       | Branch                 |
| -------------- | ------------ | ------------ | ---------------------- |
| Tenant owner   | Rajesh Noble | `9847020100` | All branches           |
| Branch manager | Anu Noble    | `9847020101` | Thrissur Main (`MAIN`) |
| Branch staff   | Priya Noble  | `9847020102` | Thrissur Main (`MAIN`) |
| Branch staff   | Sanjay K     | `9847020103` | Kochi (`KOC`)          |

**Plans:** Swarna (3m), Akshaya (6m), Tritiya (12m) — fixed gold weight only (STARTER tier; no flex / ecommerce / digital metals).

---

## EVO LUXE (cash scheme + ecommerce + digital metals)

Full jeweller demo with fixed cash 11+1 (₹5,000), online shop, and Digital Gold & Silver:

```bash
cd swarnagrow-backend-prod-verify-2026-11-03
npm run configure:evoluxe-phonepe   # PhonePe sandbox keys → tenant EVOLUXE in MongoDB
npm run patch:all-jewellers-phonepe-uat   # copy EVOLUXE UAT PG → every active jeweller
npm run patch:evoluxe-rates         # today's scheme + shop + digital gold/silver rates
```

**PhonePe (local):** Keys live on the tenant (`integrationSecrets.phonepe`), not `.env`. **Flutter does not store PG credentials** — it opens `paymentUrl` / `gatewayUrl` from the API (`mercury-uat.phonepe.com` for sandbox). Backend needs `PROVIDER_MODE=live`, `PHONEPE_ENV=SANDBOX`. Frontend `.env.local`: `NEXT_PUBLIC_USE_MOCKS=false`, `NEXT_PUBLIC_PHONEPE_ENV=SANDBOX`, API `http://localhost:4050/api/v1`. If PhonePe returns `401 Unauthorized`, regenerate **Test credentials** in the PhonePe developer dashboard and re-run configure with:

`PHONEPE_BOOTSTRAP_CLIENT_ID=... PHONEPE_BOOTSTRAP_CLIENT_SECRET=... npm run configure:evoluxe-phonepe`

Then: `npm run patch:all-jewellers-phonepe-uat`

| Field                          | Value                     |
| ------------------------------ | ------------------------- |
| **Tenant code**                | `EVOLUXE`                 |
| **Password (all staff below)** | `2026`                    |
| **Admin URL**                  | `/login`                  |
| **Customer URL**               | `/customer/evoluxe/login` |

| Role           | Name         | Mobile       |
| -------------- | ------------ | ------------ |
| Tenant owner   | Arjun Evo    | `9847030100` |
| Branch manager | Neha Luxe    | `9847030101` |
| Branch staff   | Ravi Counter | `9847030102` |

**Hero customer (OTP `123456` in mock):** Meera Evo · `9847030200` · passbook `EVO-PB-0001`

Includes: active cash scheme (5/11 paid), matured + redeemed scheme, shop orders (PAID / DELIVERED / COD), digital gold+silver wallets, buy CREDITED, sell PENDING_APPROVAL, redemption CHARGE_PAID.

---

## My Dream Diamond (`MYDREAM`)

Seeded with `npm run seed:my-dream-diamond` (backend).

| Field             | Value                                                    |
| ----------------- | -------------------------------------------------------- |
| **Tenant code**   | `MYDREAM`                                                |
| **Owner mobile**  | `9847033300`                                             |
| **Password**      | `2026`                                                   |
| **Scheme plan**   | `MDD5K11P1` — fixed **₹5,000/month** × 11 + 1 free month |
| **Customer shop** | `/customer/mydream/shop`                                 |

**Demo customers (OTP in dev):** `9847033301`–`9847033312` — each models a different scheme lifecycle (pending, active, overdue, matured, redeemed, etc.).

**Ecommerce:** 9 jewellery products with real JPEG catalog images, 3 categories. **Promo banners:** 6 AI hero images on home “Offers for you” + shop carousel (`npm run seed:mydream-banners` to refresh).

**PhonePe + customer OTP:** Same as EVOLUXE — copied via `npm run patch:mydream-integrations-from-evoluxe` (re-run after re-seeding MYDREAM). Customer login `/customer/mydream/login`; use Message Central live OTP or mock `123456` per backend `OTP_PROVIDER` / `PROVIDER_MODE`.

---

## Quick reference

| Portal   | Login URL                                              | Identifier                             | Secret       |
| -------- | ------------------------------------------------------ | -------------------------------------- | ------------ |
| Platform | `/platform/login`                                      | `ops@platform.com`                     | `1234`       |
| Tenant   | `/login`                                               | Tenant `KAIRALI` or `EVOLUXE` + mobile | `2026`       |
| Agent    | `/agent/login`                                         | `9847012352`                           | `2026`       |
| Customer | `/customer/kairali/login` or `/customer/evoluxe/login` | Mobile (see tables)                    | OTP `123456` |

---

## API base

| Service     | Default                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------ |
| Backend API | `http://localhost:4050/api/v1` (local) · `https://swarnagrow-backend.vercel.app/api/v1` (Vercel) |
| Frontend    | `http://localhost:5173` (local vinext) · `https://swarnagrow-tenant-admin.vercel.app` (Vercel)   |

**Vercel frontend redeploy tip:** this app uses vinext + Nitro. Prefer local `pnpm run build:vercel` then `vercel deploy --prebuilt --prod` if a remote Vercel build returns 500.

## Notes

- **Play Store app review (jewellery customer apps):** Platform → jeweller → **Provisioning** → **Play Store app review OTP** toggle (or Mongo `operations.playStoreReviewOtpEnabled`). Customer apps unchanged; testers use **`123456`** on normal OTP verify. After **go-live**, the toggle is blocked unless backend has **`PLAYSTORE_REVIEW_OTP_ALLOW_AFTER_GO_LIVE=true`** (staging/dev only; production boot rejects it). Go-live still clears the tenant flag.
- **Shop / booking / scheme checkout / digital metals:** Platform → jeweller → **Provisioning** → **Customer product modules** (or **Enable all**). Still needs PhonePe + env rollout where applicable.
- Staff/agent passwords are **4-digit PINs** (`2026`), not `Swarna@2026` (outdated in some contract docs).
- Platform password defaults to `1234` (min 4 chars in seed); override via `SEED_PLATFORM_PASSWORD`.
- PhonePe and WhatsApp run in **mock mode** until configured per tenant / env.
- All four portals can stay signed in in the **same browser** (separate `localStorage` keys per portal).
