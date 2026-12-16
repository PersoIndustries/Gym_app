-- Espacios unificados: flag reservable (independiente del uso en clases) y
-- franjas de clase bloquean reservas de instalaciones.

-- Default true = mismo comportamiento legacy (internal false ⇒ reservable).
ALTER TABLE public.facilities
  ADD COLUMN IF NOT EXISTS reservable boolean NOT NULL DEFAULT true;

UPDATE public.facilities SET reservable = NOT internal WHERE true;

-- Mantener internal alineado con !reservable para lecturas/legacy.
CREATE OR REPLACE FUNCTION public.sync_facility_reservable() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.internal IS TRUE THEN
    -- Inserts legacy de salas: internal=true sin tocar reservable.
    NEW.reservable := false;
  ELSIF TG_OP = 'UPDATE' AND NEW.internal IS DISTINCT FROM OLD.internal
     AND NEW.reservable IS NOT DISTINCT FROM OLD.reservable THEN
    NEW.reservable := NOT NEW.internal;
  END IF;
  NEW.internal := NOT NEW.reservable;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_facility_reservable ON public.facilities;
CREATE TRIGGER sync_facility_reservable
  BEFORE INSERT OR UPDATE OF reservable, internal ON public.facilities
  FOR EACH ROW EXECUTE FUNCTION public.sync_facility_reservable();

REVOKE EXECUTE ON FUNCTION public.sync_facility_reservable() FROM public, anon, authenticated;

-- Bloquear reservas si el espacio no es reservable (sustituye el bloqueo por internal).
CREATE OR REPLACE FUNCTION public.block_internal_facility_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.facilities
    WHERE id = NEW.facility_id AND NOT reservable
  ) THEN
    RAISE EXCEPTION 'Este espacio no admite reservas de socios';
  END IF;
  RETURN NEW;
END;
$$;

-- Disponibilidad: reservas + clases no canceladas en ese espacio.
CREATE OR REPLACE FUNCTION public.facility_availability(
  _facility uuid, _from timestamptz, _to timestamptz
) RETURNS TABLE(starts_at timestamptz, ends_at timestamptz, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.starts_at, r.ends_at, r.status
  FROM public.facility_reservations r
  JOIN public.facilities f ON f.id = r.facility_id
  WHERE f.id = _facility
    AND public.is_tenant_member(auth.uid(), f.tenant_id)
    AND r.status IN ('pending', 'booked')
    AND r.starts_at < _to AND r.ends_at > _from
  UNION ALL
  SELECT c.starts_at, c.ends_at, 'class'::text
  FROM public.classes c
  JOIN public.facilities f ON f.id = c.facility_id
  WHERE f.id = _facility
    AND public.is_tenant_member(auth.uid(), f.tenant_id)
    AND c.status IS DISTINCT FROM 'cancelled'
    AND c.starts_at < _to AND c.ends_at > _from;
$$;

COMMENT ON FUNCTION public.facility_availability(uuid, timestamptz, timestamptz) IS
  'Authenticated RPC intentionally SECURITY DEFINER: checks tenant membership and returns busy intervals (reservations + classes), never user identity.';

-- Validación de reserva: también choca con clases en el mismo espacio.
CREATE OR REPLACE FUNCTION public.validate_facility_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  f public.facilities;
  s timestamp;
  e timestamp;
BEGIN
  SELECT * INTO f FROM public.facilities WHERE id = NEW.facility_id FOR UPDATE;
  IF NOT FOUND OR f.tenant_id <> NEW.tenant_id OR NOT public.is_tenant_member(NEW.user_id, NEW.tenant_id) THEN
    RAISE EXCEPTION 'Espacio o socio de otro box';
  END IF;
  IF NEW.status NOT IN ('pending', 'booked', 'cancelled', 'rejected') THEN
    RAISE EXCEPTION 'Estado inválido';
  END IF;
  IF NEW.status IN ('cancelled', 'rejected') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' AND (
    NOT f.active
    OR NOT f.reservable
    OR NOT EXISTS (
      SELECT 1 FROM public.tenant_settings t
      WHERE t.tenant_id = f.tenant_id AND t.facilities_enabled
    )
  ) THEN
    RAISE EXCEPTION 'Reservas de instalaciones desactivadas';
  END IF;
  s := NEW.starts_at AT TIME ZONE 'Europe/Madrid';
  e := NEW.ends_at AT TIME ZONE 'Europe/Madrid';
  IF NEW.starts_at <= now()
     OR NEW.ends_at <= NEW.starts_at
     OR s::date <> e::date
     OR s::time < f.opens_at
     OR e::time > f.closes_at
     OR extract(epoch FROM NEW.ends_at - NEW.starts_at) <> f.slot_minutes * 60 THEN
    RAISE EXCEPTION 'Horario de reserva inválido';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.facility_reservations r
    WHERE r.facility_id = NEW.facility_id
      AND r.id <> NEW.id
      AND r.status IN ('pending', 'booked')
      AND r.starts_at < NEW.ends_at
      AND r.ends_at > NEW.starts_at
  ) THEN
    RAISE EXCEPTION 'Espacio ocupado en esa franja';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.facility_id = NEW.facility_id
      AND c.status IS DISTINCT FROM 'cancelled'
      AND c.starts_at < NEW.ends_at
      AND c.ends_at > NEW.starts_at
  ) THEN
    RAISE EXCEPTION 'Espacio reservado para una clase en esa franja';
  END IF;
  RETURN NEW;
END;
$$;

-- Pre-chequeo en request_facility (el trigger también valida).
CREATE OR REPLACE FUNCTION public.request_facility(_facility uuid, _start timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  f public.facilities;
  rid uuid;
  _end timestamptz;
BEGIN
  SELECT * INTO f FROM public.facilities WHERE id = _facility FOR UPDATE;
  IF NOT FOUND OR NOT public.is_tenant_member(auth.uid(), f.tenant_id) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF NOT f.reservable OR NOT f.active THEN
    RAISE EXCEPTION 'Este espacio no admite reservas de socios';
  END IF;
  _end := _start + make_interval(mins => f.slot_minutes);
  IF EXISTS (
    SELECT 1 FROM public.facility_reservations r
    WHERE r.facility_id = f.id
      AND r.status IN ('pending', 'booked')
      AND r.starts_at < _end
      AND r.ends_at > _start
  ) THEN
    RAISE EXCEPTION 'Espacio ocupado';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.facility_id = f.id
      AND c.status IS DISTINCT FROM 'cancelled'
      AND c.starts_at < _end
      AND c.ends_at > _start
  ) THEN
    RAISE EXCEPTION 'Espacio reservado para una clase en esa franja';
  END IF;
  INSERT INTO public.facility_reservations(tenant_id, facility_id, user_id, starts_at, ends_at, status)
  VALUES (
    f.tenant_id, f.id, auth.uid(), _start, _end,
    CASE WHEN f.approval_required THEN 'pending' ELSE 'booked' END
  )
  RETURNING id INTO rid;
  RETURN rid;
END;
$$;

-- Socios solo ven espacios reservables y activos (staff ve todos).
DROP POLICY IF EXISTS "facilities read" ON public.facilities;
CREATE POLICY "facilities read" ON public.facilities FOR SELECT TO authenticated USING (
  public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}')
  OR (
    public.is_tenant_member(auth.uid(), tenant_id)
    AND active
    AND reservable
    AND EXISTS (
      SELECT 1 FROM public.tenant_settings s
      WHERE s.tenant_id = facilities.tenant_id AND s.facilities_enabled
    )
  )
);
