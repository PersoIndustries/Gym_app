<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Class deletion uses the existing permission-protected delete with a database trigger to retire stale notices and notify upcoming attendees; custom class notices use authenticated SQL with class management checks, a serialized rate guard and a distinct preference; why: confirmations are presentation, not authorization, and attendees must receive the same state on every surface.
- Connection status is read after hydration through `useConnectionStatus`; the root shell shows network notices and the error boundary offers retry without caching private data offline; why: recover from connectivity failures without hydration mismatch or changing PWA storage.
- Every tenant-owned table carries `tenant_id` and is protected by RLS via `is_tenant_member`/`has_tenant_role`; why: real multi-tenancy from day one.
- Tenant roles live in `tenant_members`, platform roles in `platform_roles`, never on profiles; why: prevents privilege escalation.
- Screens read data only through `src/lib/data/*`; box data (classes, WODs, exercises, RMs, members) is real Supabase via `box.ts`, platform ops/billing still mock; why: swapping must not touch UI.
- Exercises link to box activities via `exercise_activity_types` (admin assigns; athletes filter Mi nivel by activity / mis clases); why: discoverability without inventing a second catalog.
- Exercise catalog: `exercises.tenant_id` null = Meowscle platform defaults (CRUD in `/platform/exercises`); box customs have `tenant_id`; boxes hide platform rows via `tenant_hidden_exercises`; platform links use `exercise_catalog_activities` (names from `activity_catalog()`); box links use `exercise_activity_types`; `description`/`image_url` feed the athlete info modal; restrictive select on exercises must allow `tenant_id IS NULL` (quota gate does not apply to the shared catalog); why: one shared library without forcing every gym to invent movements.
- Roles and active box come from `SessionProvider` reading `tenant_members`/`platform_roles`; never a client-chosen role; why: real multi-tenancy.
- Capacity/waitlist, booking and auto-cancel run in security-definer SQL functions; pure mirrors in `src/lib/access/attendance.ts` and `src/lib/training/weights.ts` are tested; why: one source of truth, testable UI.
- Membership access rules live in the pure `src/lib/access/membership.ts`; why: reusable and testable.
- Architecture notes and Supabase migration steps: `docs/ARCHITECTURE.md`.
- Tenant isolation is verified by `supabase/tests/tenant_isolation.sql` (must end with TENANT_ISOLATION_OK); extend it when adding tenant tables; why: catches cross-box leaks RLS unit tests cannot.
- Class phases are ordered class-owned JSON; alternative phases reference their parent key and alternative exercises reference their parent item; why: adaptations share the full programming editor without replacing the original.
- Facility reservations use authenticated SQL RPCs and serialized facility validation; why: approval and availability must be enforced atomically, not by browser controls.
- Class booking and facility access enforce real membership restrictions in SQL; why: browser controls are not an authorization boundary.
- Events live in `community_events` (scope box|community, origin official|external|gym); names only via own-gym RPCs (`event_attendees`, `activity_attendees`), counts global; `validate_event` sends gym community events to `review` and locks published external ones; `notify_on_publish` gates `event_new` pushes; external proposals approve via `review_event_proposal` with editable fields and `_notify`; `event_activities` are official (null tenant) or gym-private, answers need «Voy»; tests `event_levels.sql`, `event_activities.sql`, `event_proposals.sql`; per-level loads in `wod_item_levels`; facility booking gated by `tenant_settings.facilities_enabled` in RLS; why: visibility enforced in SQL, not UI.
- Box branding is a closed theme preset (`src/lib/brand/themes.ts` + `[data-theme]` in styles.css) plus an https logo in `tenant_settings`; public entry reads it via the `box_branding(code)` RPC; why: consistent contrast and no tenant data leaked before login.
- SaaS plans live in `saas_plans`/`tenant_subscriptions` (mirrored in `src/lib/access/saas-plans.ts`); member, staff, membership-plan and activity-type limits are enforced by `enforce_plan_limits` triggers locking the tenant subscription; why: limits must hold outside the UI and under concurrent requests.
- Box config (branding, member plans, facilities, class templates, gym closures, facility approvals) is admin-only in RLS; coaches manage classes/WOD/attendance and their box events are forced to `pending` by `validate_event` until an admin approves; why: role separation must hold outside the UI.
- SaaS promo codes live in `promo_codes`/`promo_redemptions` (platform-admin RLS only; affiliate data never exposed); public check via `check_promo_code`, redemption atomically inside `create_gym_with_plan`; why: usage limits and commission data must not be bypassed or leaked.

- Minimum-attendance cancellation uses a SQL-only pg_cron job; why: timed transitions require no external HTTP callbacks or scheduler secrets.
- Uploaded logos use tenant-prefixed storage paths with admin-write/member-read policies and renewable signed URLs; why: preserve tenant isolation while the workspace blocks public buckets.
- Auth intent, invitation code, selected SaaS plan and the return page (`next`, in-app paths only via `safeNext`, applied by `authReturnPath` only to people with a real role) travel as validated same-origin URL context through email/OAuth callbacks; shared flow helpers choose destinations from real membership roles, and the view picker stays out of onboarding; why: cross-tab/device returns must not confuse gym creators with invited athletes.
- Participation triggers enforce membership on direct writes and RPCs regardless of staff role; invitation-linked membership is assigned atomically on joining or approval; why: UI and staff privileges cannot bypass athlete access rules.
- Athlete content is gated by AppShell and restrictive quota read policies, including attendance RPCs; staff management remains accessible; why: waiting users cannot bypass the screen through direct reads.
- Multiple active memberships: access if any one allows, each keeps its own limits; quotas separate facility windows, reservation permission, weekly classes and total trial allowance; SQL locks the member and membership during participation checks, and trials count non-cancelled enrollments from the membership start date; why: concurrent reservations cannot bypass allowances.
- Netlify uses `netlify.toml` (`NITRO_PRESET=netlify`); Lovable builds ignore it; why: self-hosting must not change Lovable builds.

- Activity `mode` comes from SQL `activity_catalog()` reading `platform_activity_catalog` (CRUD in `/platform/activities`; `brand/activities.ts` keeps modes/helpers + fallback); non-WOD programming lives in `classes.session`; why: each discipline shows only its fields and the default list is editable without redeploy.
- Platform release notes live in `platform_changelog` (consola `/platform/changelog`); roadmap `/dev` stays internal backlog; why: semver history is not the same as task tracking.
- Platform users: Super Admin lists via `platform_list_users` and may remove memberships or `platform_delete_user` (blocks self and sole active box admin); why: account hygiene without giving developers auth.users access.
- Member status (`tenant_members.status` active|suspended) is admin-managed; suspension is enforced by SQL triggers on bookings, and a guard trigger forbids self role/status changes and removing the last active admin; why: blocking must hold outside the UI.
- Spaces live in `facilities` with `reservable` (synced to legacy `internal = NOT reservable`); any space can host classes; member booking only when `reservable` and classes block overlapping slots in `facility_availability` / `validate_facility_booking`; conflicts in `access/rooms.ts`; why: dual-use courts without double-booking.
- «Busco pareja» is gated in SQL by event format and `event_activities.allow_partner` (mirrors in `access/events.ts`); why: only where pairs apply.
- `attachSupabaseAuth` in `src/start.ts` sends the bearer; why: `requireSupabaseAuth` needs it.
