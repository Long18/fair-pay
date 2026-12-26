# FairPay Analytics & Event Tracking

## Overview

FairPay uses **consent-gated** analytics:

1. **Event Analytics** (`src/lib/analytics/`) — AnalyticsManager with a Vercel Analytics provider. Typed tracker classes (AuthTracker, ExpenseTracker, etc.) dispatch structured events enriched with session, user, and build info. **Requires Experience consent.**
2. **Journey Tracking** (`src/lib/journey-tracking/`) — Funnel/conversion batches to `track-client-event`. Full attribution and DOM click capture. **Requires Experience consent.**
3. **Pseudonymous telemetry** (`src/lib/analytics/anonymous-telemetry.ts`) — Same allowlist and backend when Experience is off: auth, page views, and mirrored `journeyTracking` calls without UTM or third-party cookies.

See **[CONSENT-AND-TELEMETRY.md](./CONSENT-AND-TELEMETRY.md)** for enforcement, GPC, bypass CI (`pnpm test:consent-bypass`), and privacy notes.

Layers 1–2 are wired via `trackEvent` / `useTrackEvent`. Layer 3 activates automatically when journey is gated.

---

## Quick Start

```tsx
import { useTrackEvent } from '@/hooks/use-track-event';

function MyComponent() {
  const { track } = useTrackEvent();

  const handleClick = () => {
    track('expense_create_button_clicked');
    // or with options:
    track({ eventName: 'expense_create_success', expenseId: id, resultStatus: 'success' });
  };
}
```

Events never carry a name, email, avatar or amount. The server adds who did it (`user_id` and `actor_role`) from the sign-in.

---

## Scope

### Tracked (Normal User Flows)
- Page views
- Button / CTA clicks
- Tab changes
- Modal / sheet open + close
- Filter, sort, search usage
- Form started / submitted / success / failed
- Share actions
- Expense actions (create, edit, delete, settle)
- Debt / settlement actions
- Group actions (create, invite, leave)
- Friend actions (view, remove)
- Payment / QR actions
- Profile actions (view, edit, update)
- Settings saves
- Report generation / export

### NOT Tracked
- Clicks inside `/admin` (page views and settling are tracked)
- Internal moderator tools
- Developer / debug-only pages
- Any sensitive user data (see Sensitive Data Rules below)

---

## Event Naming Convention

Format: `<area>_<object>_<action>`

All parts lowercase, separated by underscores. Minimum two segments required.

| Area | Object | Action |
|------|--------|--------|
| `expense` | `form`, `detail`, `edit`, `delete`, `settle` | `opened`, `clicked`, `submitted`, `success`, `failed` |
| `debt` | `detail`, `settle` | `opened`, `button_clicked`, `submitted`, `success`, `failed` |
| `group` | `detail`, `member`, `invite`, `leave`, `share` | `opened`, `clicked`, `success`, `failed` |
| `friend` | `detail`, `remove`, `share` | `opened`, `clicked`, `success`, `failed` |
| `profile` | `avatar`, `edit`, `update` | `opened`, `clicked`, `submitted`, `success`, `failed` |
| `payment` | `options`, `method`, `qr` | `opened`, `selected` |
| `settings` | `bank`, `payment` | `save_submitted`, `save_success`, `save_failed` |
| `report` | | `generated`, `exported` |
| `auth` | `login`, `signup` | `started`, `submitted`, `success`, `failed` |
| `dashboard` | `tab`, `balance_card`, `activity_item`, `fab`, `pond` | `changed`, `clicked`, `impression`, `mode_changed`, `feed_toggled`, `sound_toggled`, `session_end`, `interaction` |
| `share` | `method` | `clicked`, `selected`, `success`, `failed` |

### Examples

```
expense_create_button_clicked
expense_form_submitted
expense_create_success
expense_create_failed
debt_settle_button_clicked
debt_settle_success
group_member_invite_clicked
group_member_invite_success
profile_avatar_clicked
settings_bank_save_success
report_generated
```

---

## Required Common Properties

Every event automatically includes these via `AnalyticsManager.enrichEvent()` and `trackEvent()`:

| Field | Source |
|-------|--------|
| `event_name` | Caller |
| `user_id` | AnalyticsManager (`setUser`) |
| `session_id` | AnalyticsManager (generated per session) |
| `page_path` | `window.location.pathname` |
| `device_type` | `mobile` or `desktop` based on window width |
| `actor_role` | Added by the server |
| `language` | `navigator.language` |
| `platform` | `navigator.platform` |
| `timestamp` | `Date.now()` |
| `environment` | `production` or `development` |
| `app_version` | Build info |
| `commit_sha` | Build info |

---

## Who Did It

`track-client-event` reads the user from the sign-in and adds `actor_role` to every event: `admin`, `moderator`, `user`, or `guest`. The browser cannot set it. Admin use is recorded like any other use, so filter on `actor_role` when a question is only about one side.

---

## Delivery

`src/lib/journey-tracking/delivery.ts` is the one queue behind both telemetry tiers.

- **No preflight.** The body is plain text with the sign-in inside. A request that needs a CORS preflight is dropped when the page closes, which used to lose the last events of every visit, payments included. Do not add headers to this request.
- **Once each.** Every event has an `event_id`. The server ignores an id it already stored, so a retry never counts twice.
- **Retries.** Network errors, 429 and 5xx are tried four times in total. Other 4xx answers are dropped.
- **Views.** The same `*_view`, `*_viewed` or `*_opened` event on the same page within one second counts once, because a page can mount twice after Back.
- **Visits.** 30 minutes without activity ends a visit. Coming back to an open tab sends `session_started` with `start_reason: resumed` and a new session id, so returns can be counted.
- `trackEvent` never throws.

---

## Debt Viewing Flow

The core of the app: whom do I owe, who owes me, which expenses, and did I act on it. All steps use `flow_name = debt-view` unless noted.

| Step | Event | Properties |
|------|-------|------------|
| Came to the app | `session_started` | `start_reason`, `display_mode` |
| Reached a page | `page_view` | `source` (page they came from, `notification` or `direct`), `is_back` |
| Saw their balance | `balance_viewed` | `owe_count`, `owed_count`, `load_ms` |
| Filtered people | `balance_filter_changed` | `filter` |
| Opened or closed a person's row | `dashboard_balance_card_clicked` | `is_expanded` (count only `true`), `i_owe_them`, `open_count` |
| Went to a person | `debt_detail_opened` | `source` |
| Saw that person's numbers | `debt_detail_viewed` | `direction`, `open_count`, `settled_count`, `load_ms`, `source` |
| Changed the filter, unfolded paid items | `debt_filter_changed`, `debt_settled_group_toggled` | `filter`, `is_expanded` |
| Picked an expense | `debt_expense_clicked` | `source` (`balance_preview`, `breakdown`, `history`) |
| Saw the expense | `expense_detail_opened` | `source`, `viewer_role`, `context` |
| Paid (debtor) | `debt_paid_reported`, `debt_paid_undone` | `is_partial`, `split_count` |
| Reminded (creditor) | `debt_reminder_sent`, `debt_reminder_blocked` | `reason` |
| Settled for others (admin) | `settlement_completed`, `settlement_undone` | `settlement_type`, `split_count` |
| Opened a notification | `notification_panel_opened`, `notification_clicked` | `notification_type`, `destination`, `age_hours`, `source` |
| Time on a page | `page_engaged` | `active_ms`; add them up, one page can send several |
| Something did not load | `data_load_failed` | `resource`, `load_ms` |

A debtor's payment sends both `debt_paid_reported` and `settlement_completed` (`settlement_type = debtor_reported`). Count one of them.

`/admin/people/journey` replays these steps (`src/modules/admin/debt-journey/`, admins only). Its amounts come from the change log through the database function `admin_get_debt_journey`, and names and pictures from the profiles. None of them come from events. Renaming a step's event or property breaks that page: update `flow.ts` and the function too.

---

## Contextual Properties

Pass contextual IDs via `TrackEventOptions`:

```typescript
track({
  eventName: 'expense_settle_success',
  expenseId: 'uuid',
  groupId: 'uuid',
  counterpartyUserId: 'uuid',
  resultStatus: 'success',
});
```

Supported contextual fields:

| Field | When to use |
|-------|-------------|
| `groupId` | Any group-context event |
| `expenseId` | Any expense-context event |
| `debtId` | Debt detail / settle events |
| `paymentId` | Payment events |
| `counterpartyUserId` | Settlement / debt events |
| `resultStatus` | `'success' \| 'failed' \| 'pending'` |
| `errorCode` | Failed events |
| `errorMessageKey` | Failed events (i18n key, not raw message) |
| `flowName` | Journey funnel name |
| `stepName` | Current step within a funnel |

Additional contextual properties that don't fit the above can go in the `properties` bag:

```typescript
track({
  eventName: 'report_exported',
  properties: { format: 'csv', preset: 'monthly' },
});
```

---

## Sensitive Data Rules

The `trackEvent` helper automatically blocks these field names (case-insensitive):

`password`, `token`, `secret`, `key`, `auth`, `session`, `bank_account`, `phone_number`, `card_number`, `cvv`, `pin`, `private_note`, `raw_amount`, `payment_content`, `transaction_payload`, `supabase_token`, `access_token`, `refresh_token`

### Never Send
- Raw financial amounts (use `amount_range` or omit)
- Bank account numbers
- Phone numbers
- Private notes / comments content
- Full transaction payloads
- Authentication tokens
- Supabase session tokens

### Safe to Send
- `amount_range` (e.g., `'0-100k'`, `'1M+'`)
- `currency`
- `transaction_type`
- `result_status`
- `split_method`
- `participant_count`
- `has_receipt` (boolean)

---

## Key User Funnels

### A. Login / Sign-up
```
auth_login_started → auth_login_submitted → auth_login_success | auth_login_failed
auth_signup_started → auth_signup_success | auth_signup_failed
```

### B. Create Expense
```
expense_create_button_clicked
→ expense_form_started (journeyTracking.trackFormView)
→ expense_participants_selected
→ expense_split_method_selected
→ expense_form_submitted
→ expense_create_success | expense_create_failed
```

### C. Debt Settlement
```
debt_detail_opened
→ debt_settle_button_clicked
→ payment_options_opened
→ payment_method_selected
→ debt_settle_submitted
→ debt_settle_success | debt_settle_failed
```

### D. Create Group
```
group_create_button_clicked
→ group_form_started
→ group_form_submitted
→ group_create_success | group_create_failed
```

### E. Invite Group Member
```
group_member_invite_clicked
→ (member selected)
→ group_member_invite_success | group_member_invite_failed
```

### F. Share Flow
```
expense_share_clicked | debt_share_clicked | group_share_clicked
→ share_method_selected
→ share_success | share_failed
```

### G. Profile Update
```
profile_opened
→ profile_edit_clicked
→ profile_update_submitted
→ profile_update_success | profile_update_failed
```

---

## Complete Event List

### Auth Events
| Event | When |
|-------|------|
| `auth_login_started` | Login page loaded / form focused |
| `auth_login_submitted` | Login form submitted |
| `auth_login_success` | Login succeeded |
| `auth_login_failed` | Login failed |
| `auth_signup_started` | Register page loaded |
| `auth_signup_success` | Registration succeeded |
| `auth_signup_failed` | Registration failed |

### Expense Events
| Event | When |
|-------|------|
| `expense_detail_opened` | Expense show page loaded |
| `expense_create_button_clicked` | FAB or create button tapped |
| `expense_form_started` | Form view tracked (journeyTracking) |
| `expense_form_submitted` | Submit button clicked |
| `expense_create_success` | Expense created successfully |
| `expense_create_failed` | Expense creation failed |
| `expense_edit_button_clicked` | Edit button clicked on expense detail |
| `expense_edit_submitted` | Edit form submitted |
| `expense_edit_success` | Expense updated successfully |
| `expense_edit_failed` | Expense update failed |
| `expense_delete_button_clicked` | Delete action triggered |
| `expense_delete_success` | Expense deleted |
| `expense_delete_failed` | Delete failed |
| `expense_settle_button_clicked` | Individual split settle clicked |
| `expense_settle_all_button_clicked` | Settle all button clicked |
| `expense_settle_success` | Settlement succeeded |
| `expense_settle_failed` | Settlement failed |

### Debt Events
| Event | When |
|-------|------|
| `debt_detail_opened` | Debt detail page/sheet opened |
| `debt_settle_button_clicked` | Settle debt button clicked |
| `debt_settle_submitted` | Settlement submitted |
| `debt_settle_success` | Settlement completed |
| `debt_settle_failed` | Settlement failed |
| `payment_options_opened` | Payment method picker opened |
| `payment_method_selected` | User picks a payment method |
| `payment_qr_opened` | QR code shown for payment |

### Group Events
| Event | When |
|-------|------|
| `group_detail_opened` | Group show page loaded |
| `group_create_button_clicked` | Create group button clicked |
| `group_form_submitted` | Group create form submitted |
| `group_create_success` | Group created |
| `group_create_failed` | Group creation failed |
| `group_edit_clicked` | Edit group button clicked |
| `group_edit_submitted` | Edit form submitted |
| `group_edit_success` | Group updated |
| `group_edit_failed` | Group update failed |
| `group_member_invite_clicked` | Add member button clicked |
| `group_member_invite_success` | Member invited/added |
| `group_member_invite_failed` | Invite failed |
| `group_leave_clicked` | Leave group initiated |
| `group_leave_success` | Left group successfully |
| `group_leave_failed` | Leave failed |
| `group_share_clicked` | Share group button clicked |

### Friend Events
| Event | When |
|-------|------|
| `friend_detail_opened` | Friend show page loaded |
| `friend_remove_clicked` | Remove friend initiated |
| `friend_remove_success` | Friend removed |
| `friend_remove_failed` | Remove failed |
| `friend_share_clicked` | Share debt/balance with friend |

### Profile Events
| Event | When |
|-------|------|
| `profile_opened` | Profile page loaded |
| `profile_avatar_clicked` | Avatar tapped |
| `profile_edit_clicked` | Edit profile button clicked |
| `profile_update_submitted` | Profile save submitted |
| `profile_update_success` | Profile updated |
| `profile_update_failed` | Profile update failed |

### Settings Events
| Event | When |
|-------|------|
| `settings_opened` | Settings page loaded |
| `settings_bank_save_submitted` | Bank settings save clicked |
| `settings_bank_save_success` | Bank settings saved |
| `settings_bank_save_failed` | Bank settings save failed |
| `settings_bank_momo_save_success` | MoMo receive QR settings saved |
| `settings_bank_momo_save_failed` | MoMo receive settings save failed |
| `settings_payment_save_submitted` | Payment method settings saved |
| `settings_payment_save_success` | Payment settings saved |
| `settings_payment_save_failed` | Payment settings save failed |

### Report Events
| Event | When |
|-------|------|
| `report_generated` | Report preview generated |
| `report_exported` | Report exported (CSV/PDF) |

### Email attribution
| Event | When |
|-------|------|
| `email_cta_landed` | Authenticated user lands from email CTA (`?src=email_*`), once per pending session |

### Share Events
| Event | When |
|-------|------|
| `share_link_generated` | Share link created |
| `share_button_clicked` | Share button tapped |
| `share_method_selected` | User picks share method |
| `share_completed` | Share completed |
| `share_failed` | Share failed |

### Dashboard Events
| Event | When |
|-------|------|
| `dashboard_tab_changed` | User switches dashboard tab |
| `dashboard_balance_card_clicked` | Balance row tapped |
| `dashboard_activity_item_clicked` | Activity item tapped |
| `dashboard_fab_clicked` | Floating action button tapped |

#### Pond canvas hero (dashboard sim)

Decorative canvas hero on the authenticated dashboard (`DashboardSimSection` / `pond-hero`). Names follow **`dashboard_pond_<action>`** — area `dashboard`, object `pond`, action per [`<area>_<object>_<action>`](#event-naming-convention) (same pattern as existing `dashboard_*` events in [`allowed-events.ts`](../../src/lib/journey-tracking/allowed-events.ts)).

**Scope**
- Logged-in dashboard only; not guest landing.
- No coordinates, entity IDs, or speech text (decorative UI).
- When `prefers-reduced-motion` is on, the pond viewport does not render — still fire **`dashboard_pond_impression`** with `reduced_motion: true` if the hero shell mounts.

**Funnel (happy path)**
```
dashboard_pond_impression
→ dashboard_pond_mode_changed (optional, repeat)
→ dashboard_pond_feed_toggled | dashboard_pond_sound_toggled (optional)
→ dashboard_pond_interaction (parameterized, repeat)
→ dashboard_pond_session_end (leave dashboard or unload)
```

| Event | When |
|-------|------|
| `dashboard_pond_impression` | Pond hero enters view (e.g. IntersectionObserver ≥5% visible) once per dashboard visit |
| `dashboard_pond_mode_changed` | User picks a mode chip (`pond`, `sheep`, `beach`, …) |
| `dashboard_pond_feed_toggled` | Feed control on/off (pond mode only) |
| `dashboard_pond_sound_toggled` | Ambient sound on/off (pond viewport or sound-capable sim modes) |
| `dashboard_pond_interaction` | Canvas/sim gesture (see `action` below) |
| `dashboard_pond_session_end` | Dashboard unmount, `visibilitychange` hidden, or idle cap after last pond event |

**Mode values (`mode`, `previous_mode`)** — align with `SimModeId` in `DashboardSimSection.tsx`:
`pond` · `sheep` · `beach` · `rocks` · `magnify` · `ocean` · `soccer` · `papaya` · `frog` · `meadow` · `bench`

**Pond-specific properties** (in `properties`; common auto-fields still apply)

| Property | Type | Events | Description |
|----------|------|--------|-------------|
| `mode` | string | all except `session_end`* | Active sim mode |
| `previous_mode` | string | `mode_changed` | Mode before change |
| `feed_mode` | boolean | `feed_toggled`, `interaction` | Feed mode on at time of event |
| `sound_enabled` | boolean | `sound_toggled`, `session_end` | Global pond sound flag after toggle |
| `reduced_motion` | boolean | `impression`, `session_end` | OS reduced-motion preference |
| `duration_ms` | number | `session_end` | Ms from first pond funnel event this visit to session end |
| `interaction_count` | number | `session_end` | Count of `dashboard_pond_interaction` this visit |
| `modes_visited` | string[] | `session_end` | Distinct modes used this visit (order preserved) |
| `action` | string | `interaction` | Interaction kind (see table below) |
| `entity_type` | `duck` \| `fish` | `interaction` | When `action` is `entity_tap` |

\* `session_end` should include `mode_at_end` (same enum as `mode`) instead of live `mode` if the user left mid-mode.

**`dashboard_pond_interaction` — `action` values**

| `action` | When |
|----------|------|
| `water_tap_spawn_duck` | Water tap while feed mode off (spawn duck + ripple) |
| `water_tap_drop_food` | Water tap while feed mode on (pellets + ripple) |
| `entity_tap` | Duck or fish tapped (speech bubble; no text in analytics) |

Sound-capable non-pond modes (`beach`, `ocean`, `meadow`, `bench`) may reuse `dashboard_pond_interaction` later with mode-specific `action` values; until defined, track only `mode_changed` + `sound_toggled` for those modes.

**Example calls** (implementation + allowlist are separate work)

```typescript
const { track } = useTrackEvent();

track({
  eventName: 'dashboard_pond_impression',
  flowName: 'dashboard',
  stepName: 'pond_hero',
  properties: { mode: 'pond', reduced_motion: false },
});

track({
  eventName: 'dashboard_pond_mode_changed',
  flowName: 'dashboard',
  properties: { mode: 'beach', previous_mode: 'pond' },
});

track({
  eventName: 'dashboard_pond_interaction',
  flowName: 'dashboard',
  properties: {
    mode: 'pond',
    feed_mode: false,
    action: 'entity_tap',
    entity_type: 'duck',
  },
});

track({
  eventName: 'dashboard_pond_session_end',
  flowName: 'dashboard',
  properties: {
    mode_at_end: 'pond',
    duration_ms: 42000,
    interaction_count: 7,
    modes_visited: ['pond', 'beach', 'pond'],
    sound_enabled: false,
    reduced_motion: false,
  },
});
```

> **Allowlist:** These names are **not** in `ALLOWED_TRACKING_EVENT_NAMES` yet. Add them to [`allowed-events.ts`](../../src/lib/journey-tracking/allowed-events.ts) + edge mirror and ship a DB constraint migration before production traffic (see [Adding a New Event](#adding-a-new-event)).

---

## Adding a New Event

1. Pick an event name following `<area>_<object>_<action>` convention.
2. **Add it to the canonical allowlist** in [`src/lib/journey-tracking/allowed-events.ts`](../../src/lib/journey-tracking/allowed-events.ts) and mirror the same name in [`supabase/functions/_shared/allowed-tracking-events.ts`](../../supabase/functions/_shared/allowed-tracking-events.ts). The edge `track-client-event` function and Postgres `user_tracking_events_name_check` constraint both reject names outside this list — events not on the allowlist are silently dropped in production.
3. Add a migration when expanding the DB check constraint (see `supabase/migrations/20260722150000_expand_tracking_event_allowlist.sql`).
4. Call `track()` in the component:

```typescript
const { track } = useTrackEvent();

// Simple
track('expense_create_button_clicked');

// With context
track({
  eventName: 'expense_create_success',
  expenseId: id,
  groupId: groupId,
  resultStatus: 'success',
});

// With extra properties
track({
  eventName: 'report_exported',
  properties: { format: 'pdf', preset: 'monthly' },
});
```

5. For service-level (non-React) code, use `trackEvent()` directly from `@/lib/analytics/track`.

### Canonical allowlist

The full list of permitted event names lives in `ALLOWED_TRACKING_EVENT_NAMES` (`allowed-events.ts`). Admin **Growth → Tracking health** compares 24h `user_tracking_events` volume against this list to surface silent (documented but never fired) events.

---

## Development Debug Logging

In development mode, every `trackEvent` call logs to the browser console with color:

```
[Analytics] expense_create_success
  user: Long Nguyễn (member)
  page: /expenses/create
  properties: { expense_id: "...", result_status: "success", ... }
  timestamp: 2026-05-16T...
```

Blocked sensitive fields also emit a warning:
```
[Analytics] Blocked sensitive field: "access_token"
```

To inspect all tracked events in dev, open DevTools → Console and filter by `[Analytics]`.

---

## Architecture Reference

```
useTrackEvent (hook)
  └─ setUserDisplay()         ← sync identity metadata
  └─ trackEvent()             ← src/lib/analytics/track.ts
       ├─ sanitize props      ← block sensitive fields
       ├─ validate name       ← <area>_<object>_<action>
       ├─ enrich properties   ← page_path, language, user display
       ├─ dev console log
       └─ journeyTracking.trackEvent()  ← backend funnel tracking

AnalyticsManager (Vercel)
  └─ TrackerClasses           ← AuthTracker, ExpenseTracker, etc.
       └─ analyticsManager.trackEvent(event)
            └─ enrichEvent()  ← auto-attach user display + session + build info
            └─ VercelAnalyticsProvider.track()
```
