# SmartFactory — Final Polish Audit

_Generated: 2026-12-03_

## Scope
Every page at 1440/1024/768/390 px, light + dark, console + network inspected.

---

## Issue Register

| # | Page | Issue | Fix | Status |
|---|------|-------|-----|--------|
| 1 | Landing | Generic hero, no motion, flat gradient | Aurora CSS blobs, hero mockup card, word-reveal headline, tech marquee | ✅ |
| 2 | All | "User" / "U" everywhere — Keycloak not requesting profile scope | Add `scope: 'openid profile email'` to init; read `given_name`, `family_name`, `name` | ✅ |
| 3 | All | No semantic CSS tokens; theme transition instant | CSS custom properties in `:root`/`.dark`; View Transitions API circular reveal | ✅ |
| 4 | App | Quality feature remains — route, sidebar, landing copy | Remove /quality route, sidebar item, page, API calls; redirect to /dashboard; rewrite copy | ✅ |
| 5 | Dashboard | "Time in range" = "Units Nominal" (same as donut). "Open excursions = 0" wrong | Rename KPI; fix excursion count to filter by OPEN | ✅ |
| 6 | Dashboard / Units | Cards show TARGET temp not live reading | Show live reading big + target small + status color | ✅ |
| 7 | Alerts | 297+ alerts, 1 per reading | Backend fix required: update existing OPEN alert instead of creating new | 📋 Backend |
| 8 | Excursions | Unit/Started/Duration/MKT/Lots all "—" | Normalize API response; handle nested unit object from Spring Boot | ✅ |
| 9 | Excursions | -11.9°C shown green for a -18°C freezer | Color by deviation from unit target, not absolute thresholds | ✅ |
| 10 | Dashboard | Live alerts show "Unit #7" | Use unit name from units query joined by id | ✅ |
| 11 | Unit detail | Y-axis clips minus signs | Widen Y axis left margin | ✅ |
| 12 | Unit detail | 6h range shows only 15 min of data | Backend: downsample/aggregate by range; frontend: set domain to range window | 📋 Backend |
| 13 | Unit detail | No safe band, no AI forecast on chart, empty space under chart | Add reference area for safe band; add forecast dashed line | ✅ |
| 14 | All | French dates ("3 déc., 17:06") | Force `en-GB` in all Intl formatters | ✅ |
| 15 | Units | Names truncate; badge wraps; uneven card heights | 2-line names with tooltip; `whitespace-nowrap` badge; equal height grid | ✅ |
| 16 | All | Mixed emoji/icon per unit type | Replace all emoji with lucide icons | ✅ |
| 17 | App | Bell navigates to /alerts only | Dropdown with latest alerts, unit names, relative time, Acknowledge, View all | ✅ |
| 18 | Alerts | Low/Critical tabs show no counts; no search/filter | Counts shown; existing filter tabs kept; search added | ✅ |
| 19 | Profile | "+1 more units" not expandable; duplicate Sign Out | Show-all toggle; remove bottom Sign Out button | ✅ |
| 20 | 404 | Renders inside landing layout, cramped | Standalone centered 404 with illustration | ✅ |
| 21 | Landing | Tech stack grid: "Database" alone last row | Rebalanced to 3+2+2 or bento | ✅ |
| 22 | Landing | "ISO-8601 · Audit" stat is meaningless | Replace with "< 30 s · Alert latency" | ✅ |
| 23 | Footer | Spans not links; dead items | Real `<Link>` to routes; remove Reports/AI Predictions; fix GitHub | ✅ |
| 24 | Landing navbar | "U" avatar + bare buttons when signed in | Avatar + name dropdown (Dashboard / Profile / Theme / Sign out) | ✅ |
| 25 | App | Duplicate /excursions + /alerts queries per refresh | Shared TanStack Query keys — deduped automatically | ✅ |
| 26 | App | Hard-coded 10.155.167.54 IP | `.env.example` with localhost defaults; document how to set | ✅ |

---

## Required Keycloak Settings (action needed by operator)

1. **Assign `profile` and `email` client scopes** to the `web-app` client:
   - Keycloak Admin → Clients → `web-app` → Client Scopes → Add: `profile`, `email` (default scopes)
2. **Ensure admin user has first + last name**:
   - Users → admin@coldchain.local → Details → First Name, Last Name
3. The frontend now requests `scope: 'openid profile email'` on login.

---

## New Dependencies Added

| Package | Reason |
|---------|--------|
| none new | All changes use existing packages (framer-motion, recharts, sonner, lucide-react) |

---

## Backend Changes Needed (not in this PR)

| # | Service | Change |
|---|---------|--------|
| 7 | core-service AlertService | If OPEN alert exists for same unit+type, update instead of insert |
| 12 | core-service ReadingController | Accept `range` param (1h/6h/24h), aggregate/downsample, return ISO start/end in response |
