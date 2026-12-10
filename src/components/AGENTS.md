## Component rules
- Athlete/box-staff pages use `AppShell` (mobile-first); super admin/dev pages use `ConsoleShell` (sidebar on desktop, sheet menu below `lg`; lists render as cards, never wide-only tables); why: different audiences, and the console must work on a phone.
- Calendar views share `GymCalendar`; gym events, coaches and real memberships use the gym data adapter; why: athlete and staff views must display identical records and state.
- Post-class photos are cropped and composed locally with canvas, never uploaded; why: user photos remain private and exports include personalized WOD loads.
- ThemeSelector shares token-based preset previews between onboarding and gym settings; background effects use global CSS tokens and respect reduced motion; why: previews match real screens without arbitrary tenant colors.
- ActivityMark provides shared vector defaults when no custom logo exists; onboarding activity selection uses an atomic invoker RPC; why: recognizable branding works without uploads and partial gyms are not created.
- Empty workout phases are hidden from athletes; CoachProfile shares avatar-only triggers and profile bios; why: class summaries remain compact and empty programming does not look published.
- InfoHelp gives tap-accessible contextual popovers; why: mobile guidance without clutter.
- Event activities list as compact rows; details, answers, partner search and attendees open in a dialog; why: lists stay scannable on mobile.
