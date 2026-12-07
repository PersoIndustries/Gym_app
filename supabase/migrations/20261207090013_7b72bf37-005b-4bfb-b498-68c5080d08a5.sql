CREATE TABLE public.event_ownership_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES public.community_events(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE, user_id uuid NOT NULL,
 evidence text NOT NULL, evidence_url text NOT NULL, status text NOT NULL DEFAULT 'pending', review_note text,
 reviewed_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(event_id,user_id)
);
GRANT SELECT ON public.event_ownership_claims TO authenticated;
GRANT ALL ON public.event_ownership_claims TO service_role;
ALTER TABLE public.event_ownership_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY claims_read ON public.event_ownership_claims FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id OR (SELECT public.is_platform_admin(auth.uid())));
CREATE INDEX claims_tenant_idx ON public.event_ownership_claims(tenant_id);
CREATE INDEX claims_user_idx ON public.event_ownership_claims(user_id);
CREATE UNIQUE INDEX claims_one_owner ON public.event_ownership_claims(event_id) WHERE status='approved';
CREATE TRIGGER claims_updated BEFORE UPDATE ON public.event_ownership_claims FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE FUNCTION public.request_event_ownership(_event uuid,_tenant uuid,_evidence text,_url text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenant_members WHERE tenant_id=_tenant AND user_id=auth.uid() AND status='active') THEN RAISE EXCEPTION 'Necesitas pertenecer a un gimnasio activo'; END IF;
 PERFORM 1 FROM public.community_events WHERE id=_event AND origin='external' AND scope='community' AND status='published' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo se puede solicitar autoría de eventos externos publicados'; END IF;
 IF EXISTS(SELECT 1 FROM public.event_ownership_claims WHERE event_id=_event AND status='approved') THEN RAISE EXCEPTION 'Este evento ya tiene organizador confirmado'; END IF;
 IF length(trim(_evidence)) NOT BETWEEN 20 AND 2000 OR _url !~ '^https://[^[:space:]]+$' OR length(_url)>500 THEN RAISE EXCEPTION 'Añade un justificante de 20 a 2000 caracteres y un enlace https'; END IF;
 INSERT INTO public.event_ownership_claims(event_id,tenant_id,user_id,evidence,evidence_url) VALUES(_event,_tenant,auth.uid(),trim(_evidence),_url)
 ON CONFLICT(event_id,user_id) DO UPDATE SET evidence=excluded.evidence,evidence_url=excluded.evidence_url,tenant_id=excluded.tenant_id,status='pending',review_note=NULL,reviewed_by=NULL WHERE event_ownership_claims.status='rejected' RETURNING id INTO _id;
 IF _id IS NULL THEN RAISE EXCEPTION 'Ya tienes una solicitud pendiente'; END IF;
 RETURN _id;
END $$;
CREATE FUNCTION public.review_event_ownership(_claim uuid,_approve boolean,_note text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _c public.event_ownership_claims; _event uuid;
BEGIN
 IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo Meowscle puede resolver solicitudes'; END IF;
 SELECT event_id INTO _event FROM public.event_ownership_claims WHERE id=_claim;
 PERFORM 1 FROM public.community_events WHERE id=_event AND origin='external' AND status='published' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'El evento ya no permite reclamar autoría'; END IF;
 SELECT * INTO _c FROM public.event_ownership_claims WHERE id=_claim AND status='pending' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'La solicitud ya está resuelta'; END IF;
 IF _approve AND (EXISTS(SELECT 1 FROM public.event_ownership_claims WHERE event_id=_event AND status='approved') OR NOT EXISTS(SELECT 1 FROM public.tenant_members WHERE tenant_id=_c.tenant_id AND user_id=_c.user_id AND status='active')) THEN RAISE EXCEPTION 'Ya hay organizador o el solicitante no tiene gimnasio activo'; END IF;
 UPDATE public.event_ownership_claims SET status=CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,review_note=left(_note,2000),reviewed_by=auth.uid() WHERE id=_claim;
END $$;
CREATE OR REPLACE FUNCTION public.is_event_owner(_event uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.community_events e WHERE e.id=_event AND (
 public.is_platform_admin(auth.uid()) OR (e.origin='gym' AND e.tenant_id IS NOT NULL AND public.has_tenant_permission(auth.uid(),e.tenant_id,'events.manage'))
 OR EXISTS(SELECT 1 FROM public.event_ownership_claims c JOIN public.tenant_members m ON m.tenant_id=c.tenant_id AND m.user_id=c.user_id WHERE c.event_id=e.id AND c.status='approved' AND c.user_id=auth.uid() AND m.status='active')))
$$;
CREATE FUNCTION public.organizer_events() RETURNS TABLE(id uuid,title text,starts_at timestamptz,ends_at timestamptz,status text,scope text,origin text,can_manage boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT e.id,e.title,e.starts_at,e.ends_at,e.status,e.scope,e.origin,public.is_event_owner(e.id) FROM public.community_events e
 WHERE auth.uid() IS NOT NULL AND (public.is_event_owner(e.id) OR EXISTS(SELECT 1 FROM public.event_activities a JOIN public.event_activity_managers m ON m.activity_id=a.id WHERE a.event_id=e.id AND m.user_id=auth.uid() AND public.can_edit_event_activity(a.id))) ORDER BY e.starts_at DESC LIMIT 200
$$;
CREATE FUNCTION public.ownership_review_queue() RETURNS TABLE(id uuid,event_title text,gym text,applicant text,evidence text,evidence_url text,created_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT c.id,e.title,t.name,p.full_name,c.evidence,c.evidence_url,c.created_at FROM public.event_ownership_claims c JOIN public.community_events e ON e.id=c.event_id JOIN public.tenants t ON t.id=c.tenant_id LEFT JOIN public.profiles p ON p.id=c.user_id WHERE c.status='pending' AND public.is_platform_admin(auth.uid()) ORDER BY c.created_at LIMIT 200
$$;
REVOKE ALL ON FUNCTION public.request_event_ownership(uuid,uuid,text,text),public.review_event_ownership(uuid,boolean,text),public.organizer_events(),public.ownership_review_queue() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_event_ownership(uuid,uuid,text,text),public.review_event_ownership(uuid,boolean,text),public.organizer_events(),public.ownership_review_queue() TO authenticated,service_role;