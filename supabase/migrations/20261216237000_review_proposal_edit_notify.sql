-- Aprobar propuesta con campos editables + aviso opcional; el trigger respeta notify_on_publish.
ALTER TABLE public.community_events
  ADD COLUMN IF NOT EXISTS notify_on_publish boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.notify_event_published()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u uuid;
BEGIN
  IF new.status = 'published'
     AND (tg_op = 'INSERT' OR old.status IS DISTINCT FROM 'published')
     AND new.starts_at > now()
     AND coalesce(new.notify_on_publish, true)
  THEN
    FOR u IN SELECT public.event_notice_recipients(new.scope, new.tenant_id) LOOP
      PERFORM public.enqueue_notification(
        u,
        new.tenant_id,
        'event_new',
        'Nuevo evento: ' || new.title,
        'El ' || to_char(new.starts_at AT TIME ZONE 'Europe/Madrid', 'DD/MM')
          || coalesce(' en ' || nullif(trim(new.location), ''), '')
          || '. Mira los detalles y apúntate.',
        '/events/' || new.id,
        'evnew:' || new.id
      );
    END LOOP;
  END IF;
  RETURN new;
END;
$$;

DROP FUNCTION IF EXISTS public.review_event_proposal(uuid, boolean, text);

CREATE FUNCTION public.review_event_proposal(
  _proposal uuid,
  _approve boolean,
  _note text DEFAULT NULL,
  _notify boolean DEFAULT true,
  _title text DEFAULT NULL,
  _kind text DEFAULT NULL,
  _format text DEFAULT NULL,
  _starts timestamptz DEFAULT NULL,
  _ends timestamptz DEFAULT NULL,
  _location text DEFAULT NULL,
  _url text DEFAULT NULL,
  _description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  p public.event_proposals;
  _event uuid;
  t text;
  k text;
  fmt text;
  loc text;
  link text;
  descr text;
  s_at timestamptz;
  e_at timestamptz;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo Meowscle puede revisar propuestas';
  END IF;
  SELECT * INTO p FROM public.event_proposals WHERE id = _proposal AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La propuesta ya está resuelta';
  END IF;

  IF _approve THEN
    t := btrim(coalesce(nullif(btrim(coalesce(_title, '')), ''), p.title));
    k := coalesce(nullif(btrim(coalesce(_kind, '')), ''), p.kind);
    fmt := coalesce(nullif(btrim(coalesce(_format, '')), ''), p.format);
    loc := btrim(coalesce(nullif(btrim(coalesce(_location, '')), ''), p.location));
    s_at := coalesce(_starts, p.starts_at);
    e_at := coalesce(_ends, p.ends_at);
    link := CASE WHEN _url IS NULL THEN p.url ELSE nullif(btrim(_url), '') END;
    descr := CASE WHEN _description IS NULL THEN p.description ELSE nullif(btrim(_description), '') END;

    IF length(t) NOT BETWEEN 3 AND 120 THEN
      RAISE EXCEPTION 'Escribe un título de 3 a 120 caracteres';
    END IF;
    IF k IS NULL OR k NOT IN ('competition', 'race', 'meetup', 'seminar', 'social')
       OR fmt IS NULL OR fmt NOT IN ('individual', 'pairs', 'teams') THEN
      RAISE EXCEPTION 'Tipo o formato no válido';
    END IF;
    IF s_at IS NULL OR e_at IS NULL OR e_at < s_at THEN
      RAISE EXCEPTION 'Revisa las fechas: el final no puede ser anterior al inicio';
    END IF;
    IF e_at < now() THEN
      RAISE EXCEPTION 'El evento ya ha terminado';
    END IF;
    IF length(loc) NOT BETWEEN 2 AND 200 THEN
      RAISE EXCEPTION 'Indica el lugar del evento';
    END IF;
    IF link IS NOT NULL AND (link !~ '^https://[^[:space:]]+$' OR length(link) > 500) THEN
      RAISE EXCEPTION 'El enlace debe empezar por https://';
    END IF;
    IF length(coalesce(descr, '')) > 5000 THEN
      RAISE EXCEPTION 'La descripción admite hasta 5000 caracteres';
    END IF;

    INSERT INTO public.community_events (
      tenant_id, scope, origin, kind, format, title, description, location, url,
      starts_at, ends_at, status, created_by, notify_on_publish
    ) VALUES (
      NULL, 'community', 'external', k, fmt, t, descr, loc, link,
      s_at, e_at, 'published', auth.uid(), coalesce(_notify, true)
    )
    RETURNING id INTO _event;
  END IF;

  UPDATE public.event_proposals
  SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
      review_note = nullif(btrim(left(coalesce(_note, ''), 500)), ''),
      event_id = _event,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = _proposal;

  RETURN _event;
END;
$$;

REVOKE ALL ON FUNCTION public.review_event_proposal(
  uuid, boolean, text, boolean, text, text, text, timestamptz, timestamptz, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_event_proposal(
  uuid, boolean, text, boolean, text, text, text, timestamptz, timestamptz, text, text, text
) TO authenticated, service_role;
