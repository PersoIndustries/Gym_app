CREATE OR REPLACE FUNCTION public.validate_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _admin boolean;
BEGIN
 IF new.tenant_id IS NULL AND new.origin='gym' THEN new.origin:='external'; END IF;
 IF new.scope NOT IN ('box','community') OR new.kind NOT IN ('competition','race','meetup','seminar','social') OR new.format NOT IN ('individual','pairs','teams') OR new.status NOT IN ('published','hidden','draft','pending','review','rejected') OR new.origin NOT IN ('official','external','gym') THEN RAISE EXCEPTION 'Evento inválido'; END IF;
 IF new.ends_at<new.starts_at THEN RAISE EXCEPTION 'Fechas inválidas'; END IF;
 IF new.tenant_id IS NULL AND new.scope<>'community' THEN RAISE EXCEPTION 'Un evento interno necesita box'; END IF;
 IF new.origin<>'gym' AND new.scope<>'community' THEN RAISE EXCEPTION 'Un evento oficial o externo es para toda la comunidad'; END IF;
 IF new.origin='official' AND new.tenant_id IS NOT NULL THEN RAISE EXCEPTION 'Un evento oficial no pertenece a un gimnasio'; END IF;
 IF tg_op='UPDATE' AND new.tenant_id IS DISTINCT FROM old.tenant_id THEN RAISE EXCEPTION 'tenant_id is immutable'; END IF;
 IF NOT public.is_platform_admin(auth.uid()) AND auth.uid() IS NOT NULL THEN
  IF tg_op='INSERT' THEN new.featured:=false; new.created_by:=auth.uid(); ELSE new.featured:=old.featured; END IF;
  IF tg_op='UPDATE' AND old.origin='external' AND old.status='published' THEN
   IF NOT public.is_event_owner(old.id) THEN RAISE EXCEPTION 'Este evento externo ya está publicado: solo Meowscle o su organizador confirmado puede cambiarlo'; END IF;
   IF (to_jsonb(new)-ARRAY['title','description','location','url','starts_at','ends_at','updated_at']) IS DISTINCT FROM (to_jsonb(old)-ARRAY['title','description','location','url','starts_at','ends_at','updated_at']) THEN RAISE EXCEPTION 'La autoría no permite cambiar publicación, origen ni condiciones del evento'; END IF;
   RETURN new;
  END IF;
  IF new.tenant_id IS NOT NULL THEN
   _admin:=public.has_tenant_role(auth.uid(),new.tenant_id,'{admin}');
   IF NOT _admin THEN
    IF tg_op='UPDATE' AND old.status NOT IN ('pending','rejected') THEN RAISE EXCEPTION 'Solo el admin puede editar eventos aprobados'; END IF;
    IF tg_op='UPDATE' AND old.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'No autorizado'; END IF;
    new.status:='pending';
   ELSIF new.scope='community' THEN
    IF new.status IN ('published','pending','review') THEN
     IF tg_op='UPDATE' AND old.scope='community' AND old.status='published' AND old.origin=new.origin THEN new.status:='published'; ELSE new.status:='review'; END IF;
    END IF;
   ELSIF new.status='review' THEN new.status:='published'; END IF;
  END IF;
 END IF;
 IF new.status='review' AND (tg_op='INSERT' OR old.status<>'review') THEN new.review_note:=NULL; END IF;
 RETURN new;
END $$;
CREATE FUNCTION public.save_owned_external_event(_event uuid,_title text,_description text,_location text,_url text,_start timestamptz,_end timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_event_owner(_event) THEN RAISE EXCEPTION 'No eres organizador de este evento'; END IF;
 IF _title IS NULL OR length(trim(_title)) NOT BETWEEN 1 AND 120 OR length(coalesce(_description,''))>5000 OR length(coalesce(_location,''))>200 OR _start IS NULL OR _end IS NULL OR _end<_start OR (_url IS NOT NULL AND (_url !~ '^https://[^[:space:]]+$' OR length(_url)>500)) THEN RAISE EXCEPTION 'Revisa título, fechas y enlace https'; END IF;
 UPDATE public.community_events SET title=trim(_title),description=_description,location=_location,url=_url,starts_at=_start,ends_at=_end WHERE id=_event AND origin='external' AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo se editan eventos externos publicados'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_owned_external_event(uuid,text,text,text,text,timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_owned_external_event(uuid,text,text,text,text,timestamptz,timestamptz) TO authenticated,service_role;
CREATE FUNCTION public.validate_ownership_claim() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF new.status NOT IN ('pending','approved','rejected') OR new.evidence IS NULL OR length(trim(new.evidence)) NOT BETWEEN 20 AND 2000 OR new.evidence_url IS NULL OR new.evidence_url !~ '^https://[^[:space:]]+$' OR length(new.evidence_url)>500 THEN RAISE EXCEPTION 'Solicitud de autoría inválida'; END IF;
 RETURN new;
END $$;
CREATE TRIGGER claims_validate BEFORE INSERT OR UPDATE ON public.event_ownership_claims FOR EACH ROW EXECUTE FUNCTION public.validate_ownership_claim();