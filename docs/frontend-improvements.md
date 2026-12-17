# Frontend improvements

For the 17 December update, see the [backend handoff and compatibility checklist](./backend-handoff.md). The results below describe the earlier release.

**14 December 2026 · Public website and staff PWA**

This update keeps the public URLs, French and English journeys, staff roles and existing OVH deployment targets. All application changes are in the frontend repository. The local checks used simulated API responses and test data.

## 1. Booking times and service refresh

Previously, a guest could select noon, leave the tab open and come back after noon to find that the form had selected a later sitting. The booking form now checks the selected time when the tab becomes visible, when the guest advances and immediately before submission. If the sitting has passed, the guest must choose another time. When the day has no remaining sittings, the form returns to the date picker. It keeps the guest count and contact details.

Service mode can use a recent calendar result when it first opens. Each subsequent minute boundary forces a read, even when the previous response arrived a few seconds late and is still in the cache. Returning to the foreground or reconnecting also triggers a refresh. The last successful read remains visible during a connection failure.

## 2. Network failures and conflicting edits

| Operation | Deadline | Recovery |
| --- | ---: | --- |
| Read | 15 seconds | Show an error and allow a refresh. Cancel requests for views that are no longer active. |
| Write | 30 seconds | Distinguish an explicit rejection from a request whose outcome is unknown. |
| Photo upload | 60 seconds | Keep the saved dish ID and crop available for a retry. |

The shared request helper keeps the deadline active while reading the response body, then clears its timer and abort listener. It checks responses for booking, schedule, session and menu operations before using them. A lost response can mean the server accepted a request. The client never retries writes automatically. Public and manual reservations and new dishes ask for confirmation before a repeat attempt after an uncertain result.

The menu editor reloads the current entry before changing an existing dish, its visibility, order or photo. It compares the saved fields against the version the administrator opened. If another person has changed or removed the dish, the editor stops the operation and reports the conflict.

**Limit** — Another write can still arrive between the check and the save. Only server-side version checks and idempotency guarantees could close that gap or guarantee that a repeated request never creates a duplicate.

## 3. Calendar and photo performance

The calendar requests the selected date first, then works outward through nearby dates with up to four workers per load. It reuses fresh results for one minute, shares in-flight reads for the same day and invalidates the affected day after a reservation changes. Weekly and monthly views share the same grid. The calendar calculates date labels and closures independently from booking counts, so each incoming response no longer forces a full round of date formatting.

The staff menu loads thumbnails on demand. The photo editor schedules preview updates on animation frames, downsizes large images where the browser supports it and releases image bitmaps and temporary URLs. The preview retains a 3:2 crop with drag, keyboard and zoom controls. A successful upload can update the displayed photo directly from the returned URL. If the response has no usable URL, the editor reloads the menu.

The photo removal action asks for confirmation and calls the documented `DELETE /admin/menu/{id}/photo` endpoint under the configured API base URL. The API contract removes the image file and clears the photo association while keeping the dish. The editor updates the thumbnail and public preview after success. If the request fails, the editor keeps the photo visible and allows a retry. Browser tests simulated cancellation, failure, retry and successful removal. No live photos were deleted during testing.

## 4. Removing unused code

The old standalone month and week calendars, the unused published schedule editor, dashboard and demo modules, unused icon mappings and an unused API helper were removed. Reservation counts and labels live in `reservationSummary.ts`. Sample reservations now live under `apps/pwa/tests` and stay out of the application bundle.

The repository review found no remaining Vercel references in the tracked frontend. The deployment workflow continues to target OVH. This change makes no hosting or DNS changes.

## 5. Smaller components with clear responsibilities

| Area | Responsibility after the split |
| --- | --- |
| Public booking | The parent coordinates navigation, availability and submission. Child components render guest count, date, time, contact details and receipt. |
| Restaurant website | The page shell owns navigation and data loading. Home, menu and FAQ views own their content and interactions. Shared helpers handle focus and scrolling. |
| Staff application | Session restoration, sign-in, second-factor verification and logout are separate from installation and service worker updates. |
| Staff calendar | A Vue composable handles date ranges, loading, cache lifetime, reconnects and the Paris day boundary. |
| Menu editor | Separate composables manage form state, photo preparation and crop controls, section filtering and grouping. |

## 6. Layout and accessibility

Shared staff buttons and dialogs standardize button types, busy and disabled states, accessible headings and close behavior. Common control sizes, colors and focus styles reduce differences between screens. The layout keeps the add and refresh buttons aligned on small phones, aligns the remove-service action with its time inputs and lets date ranges wrap when space runs out.

The public site centers guest-count controls, separates recovery actions, aligns information-page headers and lets map actions wrap. The restaurant styles are scoped to the restaurant page so the extracted views inherit the same layout. Keyboard flows cover calendar navigation, dialog dismissal and focus restoration.

## 7. Verification and maintenance

- `pnpm check` runs ESLint, Knip, a Prettier check for the listed modules and 23 unit tests. Coverage includes the two Paris daylight-saving transitions, midnight, leap years, seasonal boundaries, request deadlines and schedule conflicts.
- `PRERENDER_OFFLINE=1` allows local builds without fetching live schedule or menu data during prerendering. Both applications compiled locally and the build verified 12 public pages, their assets, sitemap and language links. The normal release build still uses its configured API.
- `pnpm test:e2e` ran 81 cases across Chromium, Firefox and WebKit. **79 passed and two were intentionally skipped** because the service worker inspection runs only on Chromium. Scenarios include expired sittings, lost responses, concurrent menu edits, large photos, second-factor login, logout and offline startup.
- `pnpm test:visual` compares booking controls between development and production builds and checks staff actions before and after navigation on the same browser. An additional local review covered 19 screens at 320, 390, 768 and 1440 pixels. The browser suite also checks overflow, zoom and accessibility.
- Local transfer checks measured 62,202 bytes of compressed JavaScript on the public home page and 62,735 bytes for the staff app. Home images totaled 278,756 bytes at 390 pixels and 308,112 bytes at 1440 pixels. All were within the repository's budgets.
- CI runs the code checks before building. Knip checks the source entry point `apps/site/render.mjs` and allows its generated bundle to be absent on a fresh checkout. The build generates that bundle and verifies it by rendering sample pages. Dependabot is configured to review frontend dependencies and GitHub Actions weekly. The deployment workflow retains its browser, Lighthouse and published-page checks.
