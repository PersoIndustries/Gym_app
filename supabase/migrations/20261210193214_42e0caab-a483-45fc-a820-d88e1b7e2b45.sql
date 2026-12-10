CREATE OR REPLACE FUNCTION public.validate_room_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE act uuid;
BEGIN
  IF TG_TABLE_NAME IN ('classes','class_templates') AND TG_OP = 'INSERT' AND NEW.facility_id IS NULL THEN
    act := (to_jsonb(NEW)->>'activity_type_id')::uuid;
    IF act IS NOT NULL THEN
      SELECT facility_id INTO NEW.facility_id FROM public.activity_types WHERE id = act AND tenant_id = NEW.tenant_id;
    END IF;
  END IF;
  IF NEW.facility_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.facilities WHERE id = NEW.facility_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'La sala no pertenece a este gimnasio';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validate_room_link() FROM public, anon, authenticated;

ALTER TABLE public.tenant_settings ADD COLUMN photo_finish_enabled boolean NOT NULL DEFAULT true;

CREATE TABLE public.gym_announcements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  created_by uuid,
  author_name text,
  audience integer NOT NULL DEFAULT 0,
  reachable integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.gym_announcements TO authenticated;
GRANT ALL ON public.gym_announcements TO service_role;
ALTER TABLE public.gym_announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "announcements read" ON public.gym_announcements FOR SELECT TO authenticated USING (public.is_tenant_member(auth.uid(), tenant_id));
CREATE INDEX gym_announcements_tenant_idx ON public.gym_announcements(tenant_id, created_at DESC);
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.gym_announcements FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_notification_prefs() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if not (new.disabled <@ array['class_reminder','waitlist_promoted','class_cancelled','class_at_risk','weekly_digest','event_new','event_closing','wod_published','announcement']) then
    raise exception 'Aviso desconocido'; end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.send_announcement(_tenant uuid, _title text, _body text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare uid uuid := auth.uid(); t text := btrim(coalesce(_title,'')); b text := btrim(coalesce(_body,'')); aid uuid; m record; total integer := 0; ready integer := 0;
begin
  if uid is null or not exists (select 1 from public.tenant_members x where x.user_id = uid and x.tenant_id = _tenant and x.role = 'admin' and x.status = 'active') then
    raise exception 'Solo la administración del gimnasio puede enviar comunicados'; end if;
  if char_length(t) < 3 or char_length(t) > 60 then raise exception 'El título debe tener entre 3 y 60 caracteres'; end if;
  if char_length(b) < 5 or char_length(b) > 240 then raise exception 'El mensaje debe tener entre 5 y 240 caracteres'; end if;
  perform 1 from public.tenants where id = _tenant for update;
  if exists (select 1 from public.gym_announcements a where a.tenant_id = _tenant and a.created_at > now() - interval '30 seconds') then
    raise exception 'Acabas de enviar un comunicado. Espera unos segundos antes de enviar otro'; end if;
  insert into public.gym_announcements (tenant_id, title, body, created_by, author_name)
  values (_tenant, t, b, uid, (select p.full_name from public.profiles p where p.id = uid)) returning id into aid;
  for m in select x.user_id from public.tenant_members x where x.tenant_id = _tenant and x.status = 'active' and x.user_id <> uid loop
    total := total + 1;
    if exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
       and not exists (select 1 from public.notification_prefs p where p.user_id = m.user_id and 'announcement' = any(p.disabled)) then ready := ready + 1; end if;
    perform public.enqueue_notification(m.user_id, _tenant, 'announcement', t, b, '/dashboard', 'announcement:' || aid);
  end loop;
  update public.gym_announcements set audience = total, reachable = ready where id = aid;
  return jsonb_build_object('id', aid, 'audience', total, 'reachable', ready);
end $$;
REVOKE EXECUTE ON FUNCTION public.send_announcement(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.send_announcement(uuid, text, text) TO authenticated;