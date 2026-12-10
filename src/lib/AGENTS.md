## Data and access rules
- Activity answer exports read `activity_answers` (edit rights checked in SQL, names stay in-gym) and build files client-side in `src/lib/export/answers.ts` with lazy-loaded libs; why: export must not widen who sees identities.
- Gym announcements are written only through SQL `send_announcement` (admin-only) and queued as `announcement` notices; one-off classes are plain `classes` inserts guarded by `guard_class_permissions`; tests `announcements.sql`; why: the UI is not the authorization boundary.
