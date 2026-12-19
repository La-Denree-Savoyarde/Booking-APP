# Backend handoff for the public site and staff PWA

**Booking-APP · Public website and staff PWA · Frontend only**

**No backend rollout is required.** Both clients keep the existing `/api/v1` routes, request bodies, response formats and authentication. This release adds no migrations, secrets or deployment steps. Local checks used simulated HTTP responses. The deployed API still needs independent verification.

## Android PWA performance changes since `75113ee`

### What to expect in API logs

The staff app changes when it reads data. All paths below are relative to `/api/v1`. The timing rules apply independently to the menu, the calendar and the session.

| Staff action | Expected traffic |
| --- | --- |
| Return to Carte with a fresh list | For 30 seconds after the last successful full list load, the PWA normally reuses that list. A session check may still issue `GET /auth/me`. |
| Return to Carte with an older list or retry after a failed refresh | The PWA displays the existing list and issues `GET /admin/menu` in the background when online and idle. An explicit refresh reads the list even within 30 seconds. |
| Switch two dishes while a validation read is pending | Expect one shared `GET /admin/menu` and up to two separate `PUT /admin/menu/{id}` requests. Each dish must pass its own conflict check. A read for display cannot authorize a write. |
| Switch tabs while the session is being checked | Concurrent checks for the same session share the pending `GET /auth/me`. A later check can issue another request as soon as the first one completes. |
| Open an uncached month | The selected date gets the first `GET /staff/bookings?date=YYYY-MM-DD`. The client schedules nearby dates after a 45 ms head start, with up to four concurrent reads in total. A full uncached month still takes 28–31 successful day reads. |
| Change dates or refresh during a background load | The calendar can cancel reads for dates that lose priority. Manual refresh during loading invalidates the selected day. Once loading finishes, manual refresh requests the entire displayed period again. |
| Type a search or show more matches | No search endpoint is called. The PWA indexes names, phone numbers, tables and dish text locally. Calendar search renders 30 matches at a time. Previously queued day reads may still arrive while the user types. |

The 30-second menu window applies to navigation. A change from another device can remain invisible until the next refresh. There is no periodic menu poll. For bookings, the [day cache](../apps/pwa/src/dayCache.ts) retains at most 93 days and treats a successful read as fresh for 60 seconds. A booking write invalidates the affected date. In the [calendar loader](../apps/pwa/src/useReservationCalendar.ts), HTTP 401, 403 or 429 stops the remaining queue for that load. Requests that already started can still reach the API.

### Dish visibility and expected API traffic

The switch moves as soon as the user taps it. “Envoi…” marks the change as pending. The rest of the menu stays interactive, with the current scroll position, photos and search filters intact. Counts and filtered rows change only after confirmation. A dish can therefore leave the “Visibles” filter once the server confirms it is hidden.

The switch still needs a fresh menu read because the existing endpoint accepts a full dish update. The PWA now checks the response without replacing the displayed list. Paths below are relative to `/api/v1` and exclude the initial screen load.

| Scenario | Expected requests and result |
| --- | --- |
| Hide a dish | One `GET /admin/menu` followed by one `PUT /admin/menu/{id}`. A valid reply for the same ID with the requested `is_visible` value updates that row. |
| Tap the same switch again during a save | The pending operation absorbs repeated taps. No second write is sent. |
| Toggle a second dish after the validation GET completes | The next switch requires a new GET even while the first PUT is pending. Operations that reload or reorder the list wait for pending saves. |
| Another editor changed the price, text, photo, rank, section or visibility, or removed the dish | The initial GET detects the conflict. The PWA updates or removes the affected row, warns the operator and skips the PUT. |
| The initial read fails or the server refuses the write | The switch returns to its last known state. A failed initial read sends no PUT. The normal session expiry flow still applies to HTTP 401. |
| The PUT response is lost, returns HTTP 5xx, fails dish validation or reports an unexpected visibility value | The PWA makes one additional `GET /admin/menu` and never replays the PUT automatically. It uses the returned row if available. If the read fails, it keeps the last known state and warns the operator. A reply with a different dish ID raises a separate error and asks for a refresh. |
| The public preview is open | A final `GET /menu` refreshes the preview after pending switches settle. The previous preview stays visible during the read. |

For example, hiding `dish-7` uses `PUT /admin/menu/dish-7` with the following JSON body.

```json
{
  "title": "Fondue",
  "description": "Au fromage",
  "price_cents": 2450,
  "display_order": 104000001,
  "is_visible": false
}
```

Return the saved dish object with `"id": "dish-7"` and the saved fields. A bare `204` cannot confirm this write. A visibility change sends no photo data. Preserve any existing photo and the [custom section encoding](../packages/shared/menuSections.ts).

**Concurrency limit.** The read and write are separate requests. An edit committed between them can still race with the PUT. A future conditional write or a visibility-only endpoint could address this. Neither is required for this release.

### Navigation, photos and rendering

The PWA keeps tab positions, filters and searches in memory for the staff session. A later menu action takes precedence over a delayed background response. A failed refresh leaves the previous list in place with a warning. The [dish list](../apps/pwa/src/components/DishList.vue) reuses unchanged rows so one pending switch leaves the other buttons responsive.

The app preloads permitted view code during idle time without requesting staff data. It skips this work while offline, when the browser reports data saver mode or a 2G connection, and while the document is hidden. Changing account or role discards the old staff views.

Large photos still use the original URL on first load. The [thumbnail component](../apps/pwa/src/components/DishThumbnail.vue) draws a 162 × 174 px copy in memory for photos whose longest edge exceeds 384 px. Filtering the list can reuse it without another download. Editing and public preview keep the original URL. The [crop tool](../apps/pwa/src/useDishPhoto.ts) reduces oversized images locally when supported. Uploads keep the same multipart field and JPEG format.

The bottom navigation now slides one green highlight between the existing routes, using the same timing as the service selector. It follows the two employee tabs or three admin tabs. The PWA suppresses the native blue touch highlight and keeps keyboard focus and reduced-motion behavior. These changes add no API requests or permissions.

### Staging checks for the backend developer

Use the [mobile performance scenarios](../tests/performance.spec.mjs) for automated coverage with local fixtures. For staging, delay a nearby day in a month view and verify that the selected day can be used before the grid finishes. Switch months while reads are pending. Confirm that late results do not replace the new selection. Check that typing a guest name adds no requests and that a session change clears cached staff views.

Open the menu, scroll to a dish, switch to hours and return within 30 seconds. Expect the same scroll position, usable controls, and no new list read. Repeat after 30 seconds with a delayed list read. Change a dish while it is pending and let the old list arrive last. The confirmed switch must keep its new state. Fail a background read and verify that the cached list remains usable and manual refresh clears the warning.

Use disposable dishes in an isolated environment. Delay the first PUT, tap its switch twice, then change a second dish. Confirm one write per ID, stable scroll position and correct final values after a refresh. Next, save a price change from another session before tapping the first switch. Verify that no stale PUT overwrites the new price. Finally, commit a PUT and drop its response. Verify one follow-up GET and no duplicate write.

See [per-dish state and recovery](../apps/pwa/src/useDishVisibility.ts), [the menu editor](../apps/pwa/src/views/MenuAdmin.vue), [API serialization](../apps/pwa/src/menuApi.ts) and [the navigation shell](../apps/pwa/src/App.vue).

## Booking and service changes in `495f607`

### Recovering a phone booking after a lost response

1. An admin submits `POST /staff/bookings` with `auto_confirm: true`. The PWA expects an ID, the submitted date and `status: "confirmed"`. A timeout, lost response, server error or invalid acknowledgement can leave the outcome unknown even when the database write succeeded.
2. The open form retains the draft and a copy of the submitted values. It calls `GET /staff/bookings?date=YYYY-MM-DD` directly for the **submitted date**, bypassing the calendar's in-memory cache. This is a read. The PWA never automatically repeats the POST.
3. The PWA flags rows on the same date and exact service time when either the normalized name or a nonempty normalized phone number matches. It ignores cancelled and rejected rows. Name matching ignores case, accents and punctuation. French numbers can match across local, `+33` and `0033` formats. Party size is shown for review and is not a matching criterion.
4. If the read fails, the form keeps the input and blocks resubmission until verification succeeds. Staff can inspect a possible match in the calendar. A manual retry triggers another read and requires explicit confirmation, even when the result contains no matches.

**Consistency matters.** A delayed replica can hide a successful write. Two distinct guests can also share a name. The warning cannot establish whether the original request succeeded. If duplicate prevention needs a server guarantee, a future API change could accept an idempotency key and return the original result on replay. This release sends no such key. The recovery read applies only to staff creation. Public bookings and staff status changes keep their existing error paths.

See the [form](../apps/pwa/src/components/ManualReservationForm.vue), [matching rules](../apps/pwa/src/bookingSearch.ts) and [acknowledgement checks](../apps/pwa/src/reservations.ts).

### Calendar and live service

| What staff see | Data and request behavior |
| --- | --- |
| Search by guest, phone or table | Calendar search uses up to 93 days already in memory for the signed-in session. Results may include earlier successful reads after a failed refresh. Typing sends no search terms or additional day requests. An empty result only covers the cached days. Service search covers the current Paris day. |
| Journée, Midi and Soir | The calendar combines published times with existing bookings, including historical times removed from the schedule. Times before `19:00` fall under Midi. Later times, including `19:00`, fall under Soir. Staff can narrow a period to a specific sitting. Only bookable times can be submitted. These labels never appear in the API payload. |
| Current and next sitting | The PWA uses Paris time, opening intervals and sitting times. Without intervals, it labels the latest started sitting “Dernier créneau” and makes no assumption about closing time. The next sitting is limited to the same day. |
| Covers and pending requests | Each sitting card sums `party_size` for `confirmed` and `seated`. Pending counts are **booking counts**. Daily calendar totals still include held and completed covers. The status table below describes the daily totals. |
| By time or by table | Service mode groups existing rows by `service_time` or trimmed `table_label`. Missing or blank labels appear under “Sans table”. Grouping never assigns a table or updates a booking. |

For example, one confirmed party of four, one pending party of three and one completed party of two at noon produce **nine daily covers**, **four confirmed covers** on the noon card and **one pending request**. Rejected and cancelled bookings remain available in calendar history.

See [calendar search](../apps/pwa/src/components/CalendarSearch.vue), [service summaries](../apps/pwa/src/serviceOverview.ts) and [calendar filtering](../apps/pwa/src/views/ReservationCalendar.vue).

### Menu actions, booking feedback and app updates

- The action menu opens editing, ordering or deletion review. Reordering can still send multiple full-item PUTs.
- Selecting delete opens the dish editor. Holding for 1.1 seconds and releasing on the button confirms deletion. A short click or keyboard activation asks for confirmation. An interrupted hold cancels the gesture. Both confirmation paths use the same `DELETE /admin/menu/{id}`. Removing only a photo uses the separate photo route.
- The public receipt reserves the confirmation mark for `confirmed`. A `pending` response still tells the guest that the restaurant must confirm. Loading placeholders, progress indicators and reduced-motion styles are local UI changes. Public conflicts keep the existing date-selection flow.
- A background tab rechecks the service worker when it becomes visible. Automatic reloads are limited to untouched launches that are visible, online and free of open dialogs. A worker activated in another tab should leave an open dish editor and its selected photo intact.

### Suggested staging checks

Use synthetic bookings and a disposable dish in an isolated environment. The following checks are for integration review.

| Scenario | Expected observation |
| --- | --- |
| Commit a phone booking, then drop the response before the browser receives it. | One create request followed by a read of the original date. A matching row produces a warning. Opening that day sends no second POST. |
| Fail the verification read, then restore it. | The retry action stays disabled until a successful read. Rechecking alone never writes a booking. |
| Publish two lunch sittings and one evening sitting. Remove a time that already has a booking. | The historical booking remains visible. The new-booking form lists only valid future sittings. Switching filters does not mutate bookings. |
| Return an unassigned table and a mix of statuses. | The table view keeps unassigned guests. Card counts and daily totals follow the different rules above. |
| Change a dish in a second session before confirming deletion in the first. | A stale editor stops before DELETE. For an unchanged test dish, a completed confirmation issues one DELETE. |

## What to check first

| Check against a staging response or a redacted fixture | What a mismatch looks like in the UI |
| --- | --- |
| Booking IDs are nonblank strings. Staff writes return the saved ID, calendar date and resulting status. | A successful HTTP response can still produce an “unconfirmed” warning. Check the existing booking before retrying. |
| Schedule times and booking times use zero-padded `HH:mm` in `Europe/Paris`. Dates use real calendar days in `YYYY-MM-DD`. | A value such as `12:00:00`, `9:00`, `24:00` or `2027-02-29` can invalidate the entire schedule or day. |
| The staff list contains only the requested date, unique IDs, positive integer party sizes and known statuses. | The calendar marks the read as failed. It retains the previous successful result if available and hides totals otherwise. |
| A published `services_by_day` includes every weekday that should accept bookings. | Once this field is present, an omitted weekday has no bookable sittings, even when the restaurant is open. |
| Menu reads return an object whose values are arrays of dishes, with integer cents and unique IDs across all groups. | A bare array, a metadata field alongside the arrays, a duplicate ID or a malformed dish rejects the menu response. |

## 1. Booking requests and acknowledgements

Paths below are relative to the configured API base. Public requests omit credentials. Staff and admin requests include the session cookie. The browser sends JSON except for photo uploads.

| Request | Payload or query | Success path used by the frontend |
| --- | --- | --- |
| `POST /bookings` | Public payload below | JSON with a nonblank string `id` and `status` equal to `pending` or `confirmed`. Only a confirmed receipt offers a calendar download. |
| `DELETE /bookings/{token}` | URL-encoded cancellation token, no body | `204` is sufficient. The UI treats 400, 404 and 410 as an expired or previously used link. |
| `GET /staff/bookings?date=2026-12-19` | One Paris calendar day per request | An object with `bookings` set to an array or `null`. Both `[]` and `null` represent a successful empty day. |
| `POST /staff/bookings` | Phone payload below | JSON with a nonblank string `id`, the submitted `booking_date` and `status` set to `confirmed`. |
| `PATCH /staff/bookings/{id}` | `{"status":"confirmed"}` or `{"status":"cancelled"}` | JSON with the requested string `id`, a valid `booking_date` and the requested resulting `status`. The date determines which cache entry to invalidate. |

**Public booking example**

```json
{
  "booking_date": "2026-12-19",
  "service_time": "12:00",
  "customer_name": "Example Guest",
  "customer_email": "guest@example.test",
  "customer_phone": "",
  "party_size": 4,
  "turnstile_token": "example-only"
}
```

**Staff phone booking example**

```json
{
  "booking_date": "2026-12-19",
  "service_time": "12:00",
  "customer_name": "Example Guest",
  "customer_email": "",
  "customer_phone": "",
  "party_size": 4,
  "notes": "Window table if available",
  "auto_confirm": true
}
```

**Staff day response example**

```json
{
  "bookings": [
    {
      "id": "booking-42",
      "booking_date": "2026-12-19",
      "service_time": "12:00",
      "customer_name": "Example Guest",
      "customer_email": "",
      "customer_phone": "",
      "party_size": 4,
      "notes": "Window table if available",
      "status": "confirmed",
      "source": "phone",
      "table_label": "S03"
    }
  ]
}
```

For the same record, a sufficient cancellation acknowledgement is `{"id":"booking-42","booking_date":"2026-12-19","status":"cancelled"}`. A bare `204` cannot confirm a booking creation or staff status change.

### Status policy

The staff list accepts the six statuses below. All six remain visible in calendar history. The employee role is read-only. The admin dialog rechecks actions against the latest status if a refresh arrives while the dialog is open.

| Current status | Counts towards daily covers | Included in service list | Admin actions offered |
| --- | --- | --- | --- |
| `pending` | Yes, held | Yes | Confirm or cancel |
| `confirmed` | Yes | Yes | Cancel |
| `seated` | Yes | Yes | Cancel |
| `completed` | Yes | Yes | None |
| `rejected` | No | No | None |
| `cancelled` | No | No | None |

The UI sends only the two PATCH values above. The server remains responsible for authorizing the caller and validating the transition against the current stored record. A competing update can arrive after the last browser refresh.

The calendar reads the selected day first and loads nearby dates with up to four concurrent reads. It shares in-flight reads and reuses results for one minute in session memory. A failed refresh keeps the timestamp and last successful rows but marks them stale for the next visit. Service mode refreshes the current Paris day every minute while visible. Saving a booking invalidates the returned day.

See [public requests](../apps/site/src/reservations.ts), [staff requests](../apps/pwa/src/reservations.ts), [status policy](../apps/pwa/src/reservationSummary.ts) and [calendar cache](../apps/pwa/src/dayCache.ts).

## 2. Opening hours, bookable sittings and seasons

**Example response to `GET /schedule/status`**

```json
{
  "weekly_hours": [
    { "day_of_week": 6, "open_time": "11:00", "close_time": "15:00" },
    { "day_of_week": 0, "open_time": "11:00", "close_time": "15:00" }
  ],
  "services_by_day": { "6": ["12:00", "13:30"], "0": [] },
  "upcoming_closures": [
    { "id": "closure-1", "start_date": "2026-12-26", "end_date": "2026-12-27", "reason": "Holiday" }
  ]
}
```

In this example, Saturday 19 December offers two sittings before noon. Sunday 20 December has opening hours and no online or phone slots. Both 26 and 27 December are closed.

1. Inclusive closure dates take precedence. Each start date must be on or before its end date. A public closure may omit its ID. Removing one in the PWA requires an ID.
2. The weekday numbering is Sunday `0` through Saturday `6`. The client sorts and deduplicates each day's times. A missing key, `null` day or empty array inside a published map gives no sittings. A published sitting can be displayed even without weekly hours.
3. If `services_by_day` is absent or null, the legacy client matches weekly opening times against `12:00` and `13:30`. Interval mode also considers `19:00` and uses `open_time <= start < close_time`. It is enabled by `VITE_INTERVAL_SERVICES=true` or the local preview development mode. Each weekly interval must open and close on the same day with a strictly later closing time.
4. Both new-booking forms exclude dates in the past and times at or before the current Paris minute. The clock advances locally while visible and refreshes on return. This does not poll the schedule each minute. An expired choice requires explicit reselection and preserves entered details. Historical reservations retain their original time.

Capacity, closures and the cutoff still need enforcement when the API receives the booking. A browser can have an old schedule or an inaccurate clock.

| Admin operation | Frontend behavior |
| --- | --- |
| `PUT /admin/schedule/hours` | Sends `{"slots":[...]}` for the **whole week** and expects a validated `slots` array in the response. An empty array closes the week. The editor rereads the schedule, preserves unrelated weekdays and checks the edited days for conflicts. |
| `POST /admin/schedule/closures` | Sends `start_date`, `end_date` and `reason`. The response must include a nonblank string ID and a valid date range. |
| `DELETE /admin/schedule/closures/{id}` | Removes the specified closure. A `204` response is sufficient. |

Season publication creates the end marker first, starting the day after the season ends and running through `9999-12-31`, with reason `Fin de saison`. A future opening also creates a closure from today through the preceding day with reason `Avant ouverture de saison · {endMarkerId}`. The weekly PUT runs last. Removal clears the week first, then removes the matching pre-season closure and finally the end marker. Other closures are preserved. Preserve these reason strings and IDs when returning the schedule.

These are separate HTTP operations. After an uncertain write the client reloads the schedule and avoids a blind rollback. Inspect the saved intervals and both boundaries before retrying. Concurrent writes can still race between a read and the full-week PUT.

See [schedule validation](../packages/shared/api.ts), [sitting rules](../packages/shared/booking.ts), [season markers](../packages/shared/season.ts) and [publication order](../apps/pwa/src/useSchedulePublication.ts).

## 3. Menu and photo compatibility

The site, prerenderer and staff public preview consume `GET /menu`. The admin editor reads `GET /admin/menu`. A minimal response is shown below.

```json
{
  "items": [
    {
      "id": "dish-7",
      "title": "Fondue",
      "price_cents": 2450,
      "is_visible": true,
      "display_order": 104000001,
      "photo_url": "/uploads/dish-7.jpg"
    }
  ]
}
```

- An item requires a nonblank string ID and title, nonnegative safe integer `price_cents` and boolean `is_visible`. If provided, `description` must be a string and `display_order` a safe integer. `photo_url` can be omitted, null or a string. IDs must be unique across groups.
- The client preserves response order for equal ranks. It sorts dishes by `display_order`, then presents sections in the same order in the website and staff preview. Hidden items and section records are excluded from public display.
- The admin editor uses `POST /admin/menu`, full-item `PUT /admin/menu/{id}` and `DELETE /admin/menu/{id}`. Create and update return a dish object. An update must return the same ID. Moving several dishes can require multiple PUTs. A partial failure triggers a reread.
- Preserve the numeric bands in [menu order](../packages/shared/menuOrder.ts) and the exact [custom section encoding](../packages/shared/menuSections.ts). A hidden section record uses rank `-2147483648`, price `1` and description `[LDS:menu-section:v1]`. For a custom dish the description starts with that marker, a space, the section name and a newline. The client strips the prefix for display. The API receives the encoded description, without a separate `customSection` field.
- `POST /admin/menu/{id}/photo` sends a multipart field named `photo` with JPEG filename `plat.jpg`. A usable `photo_url` updates the thumbnail immediately. Otherwise the client rereads the menu. The saved dish ID survives an upload failure so retrying the photo does not recreate the dish. `DELETE /admin/menu/{id}/photo` removes the photo and keeps the dish.

See [public menu parsing](../packages/shared/menuApi.ts) and [admin writes](../apps/pwa/src/menuApi.ts).

## 4. Sessions, errors and verification

The PWA posts `username` and `password` to `/auth/login`. It expects a boolean `mfa_required` and, when true, a `challenge_id`. It posts that ID with `code` to `/auth/mfa/verify`. After sign-in, `GET /auth/me` supplies `user_id` and a role of `admin` or `employee`. Changing the user or role invalidates the previous staff view and its calendar cache. Logout uses `POST /auth/logout`. The [session handler](../apps/pwa/src/useStaffSession.ts) and [HTTP client](../packages/shared/api.ts) retain the existing authentication flow.

| Condition | Client behavior |
| --- | --- |
| Public booking conflict | HTTP 409 or an error string containing `closed`, `past` or `fully booked` returns the guest to date selection and reloads the schedule. Error text is read from the JSON `error` field. |
| Staff or admin HTTP 401 | Clears the active session and returns to sign-in. HTTP 403 and 429 also stop scheduling further queued calendar reads. A positive numeric `Retry-After` is interpreted as seconds. |
| Lost response, HTTP 5xx or unreadable JSON after a non-auth write | The outcome may be uncertain. Writes are never retried automatically. Verify the stored result before repeating a create or a multi-step operation. |
| Deadlines | 15 seconds for reads, 30 seconds for standard writes and 60 seconds for photo uploads, including response body consumption. |

### Reproduce without a live API

Use Node 24 and the workspace pnpm version with dependencies and Playwright browsers installed. Run from the root of Booking-APP in PowerShell.

```powershell
pnpm check
$env:PRERENDER_OFFLINE = '1'
try { pnpm build } finally { Remove-Item Env:PRERENDER_OFFLINE }
pnpm test:e2e
```

Local verification passed 36 unit tests, both application builds and 12 generated page checks. A full Playwright run passed 175 cases across Chromium, Firefox and WebKit. The offline cache inspection runs only on Chromium, accounting for two skips. These runs used [simulated responses](../tests/fixture.mjs). The search stress test covers 200 dishes and 700 reservations with 300 ms of added latency on menu and day reads. Chromium also uses 4× CPU throttling for this case. A physical Android device still needs a smoke test.

In a local Chromium comparison against `75113ee`, the median time from touching the menu tab to the frame after switches became enabled fell from 343 ms to 22 ms. Both builds used Pixel 7 emulation, 52 dishes with photo fixtures, 300 ms of added latency per API call, five trials each and a warm return from hours within 30 seconds. The new build restored the original scroll offset on all five returns and sent zero additional menu reads. This measurement excludes first load and the time to confirm a PUT.

For targeted regression checks, see [service and search tests](../apps/pwa/tests/service.test.mjs), [multi-tab updates](../tests/pwa-update.spec.mjs) and the [browser scenarios](../tests/restaurant.spec.mjs). After the offline build, run the relevant group.

```powershell
pnpm exec playwright test tests/performance.spec.mjs
pnpm exec playwright test -g "staff touch controls|visibility rolls back|motion preferences|stale menu edit|employee cannot"
pnpm exec playwright test -g "lost phone response|calendar search|calendar skeleton|service overview|dish actions|motion preferences|background checks"
```

For review, start with the [booking contract tests](../apps/pwa/tests/bookings.test.mjs), [season failure test](../apps/pwa/tests/season.test.mjs), [menu tests](../apps/pwa/tests/menu.test.mjs) and [browser scenarios](../tests/restaurant.spec.mjs). The [frontend map](../AGENTS.md) links the remaining modules and tests. `pnpm graph booking.ts` shows direct callers and dependencies. `pnpm check` now checks both applications' types, Vue templates, formatting, lint, unused code, map references, runtime import cycles and unit tests.
