-- Link exercises to box activity types (athlete filters / programming).

CREATE TABLE IF NOT EXISTS public.exercise_activity_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  activity_type_id uuid NOT NULL REFERENCES public.activity_types(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exercise_id, activity_type_id)
);

CREATE INDEX IF NOT EXISTS exercise_activity_types_tenant_idx
  ON public.exercise_activity_types (tenant_id);
CREATE INDEX IF NOT EXISTS exercise_activity_types_activity_idx
  ON public.exercise_activity_types (activity_type_id);

CREATE OR REPLACE FUNCTION public.validate_exercise_activity_type() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.exercises e
    WHERE e.id = NEW.exercise_id AND e.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'El ejercicio pertenece a otro box';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.activity_types a
    WHERE a.id = NEW.activity_type_id AND a.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'La actividad pertenece a otro box';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_exercise_activity_type ON public.exercise_activity_types;
CREATE TRIGGER validate_exercise_activity_type
  BEFORE INSERT OR UPDATE ON public.exercise_activity_types
  FOR EACH ROW EXECUTE FUNCTION public.validate_exercise_activity_type();

REVOKE EXECUTE ON FUNCTION public.validate_exercise_activity_type() FROM public, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exercise_activity_types TO authenticated;
GRANT ALL ON public.exercise_activity_types TO service_role;

ALTER TABLE public.exercise_activity_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "exercise_activity_types read" ON public.exercise_activity_types;
CREATE POLICY "exercise_activity_types read" ON public.exercise_activity_types
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(auth.uid(), tenant_id));

DROP POLICY IF EXISTS "exercise_activity_types write" ON public.exercise_activity_types;
CREATE POLICY "exercise_activity_types write" ON public.exercise_activity_types
  FOR ALL TO authenticated
  USING (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'))
  WITH CHECK (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'));

DROP POLICY IF EXISTS "granular exercise_activity_types insert" ON public.exercise_activity_types;
CREATE POLICY "granular exercise_activity_types insert" ON public.exercise_activity_types
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'));

DROP POLICY IF EXISTS "granular exercise_activity_types update" ON public.exercise_activity_types;
CREATE POLICY "granular exercise_activity_types update" ON public.exercise_activity_types
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'))
  WITH CHECK (public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'));

DROP POLICY IF EXISTS "granular exercise_activity_types delete" ON public.exercise_activity_types;
CREATE POLICY "granular exercise_activity_types delete" ON public.exercise_activity_types
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'));
