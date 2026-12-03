REVOKE EXECUTE ON FUNCTION public.notify_class_cancelled() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_event_published() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_waitlist_promoted() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_notification_prefs() FROM public, anon, authenticated;
CREATE INDEX notifications_tenant_idx ON public.notifications (tenant_id);