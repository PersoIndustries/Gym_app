create or replace function public.validate_notification_prefs() returns trigger
language plpgsql set search_path = public as $$
begin
 if not (new.disabled <@ array['class_reminder','waitlist_promoted','class_cancelled','class_at_risk','weekly_digest','event_new','event_closing','wod_published','announcement','late_dropout','class_done','class_notice','join_request','join_approved']) then raise exception 'Aviso desconocido'; end if;
 return new;
end $$;