# Backend handoff for the public site and staff PWA

**17 December 2026 · Booking-APP · Frontend only**

The public website and staff PWA still use the existing routes under `/api/v1`. This change adds no endpoints, database migrations, secrets or deployment steps. The client now rejects more malformed responses. The examples below describe what the frontend accepts and sends. Local verification used simulated HTTP responses and an offline build. Compatibility with the deployed API remains unverified.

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

Local results for this change were 32 passing unit tests, two successful application builds, 12 verified public pages and 121 passing browser cases across Chromium, Firefox and WebKit. The service worker cache inspection runs only on Chromium, accounting for the two skips. Playwright used [simulated responses](../tests/fixture.mjs). The browser suite ran in two complementary groups.

For review, start with the [booking contract tests](../apps/pwa/tests/bookings.test.mjs), [season failure test](../apps/pwa/tests/season.test.mjs), [menu tests](../apps/pwa/tests/menu.test.mjs) and [browser scenarios](../tests/restaurant.spec.mjs). The [frontend map](../AGENTS.md) links the remaining modules and tests. `pnpm graph booking.ts` shows direct callers and dependencies. `pnpm check` now checks both applications' types, Vue templates, formatting, lint, unused code, map references, runtime import cycles and unit tests.
