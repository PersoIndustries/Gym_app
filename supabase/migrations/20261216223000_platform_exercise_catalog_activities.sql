-- Asegura lectura del catálogo plataforma y vínculos a actividades predefinidas (activity_catalog).

-- Lectura: cualquier autenticado ve ejercicios de plataforma; los del box solo miembros.
DROP POLICY IF EXISTS "exercises read" ON public.exercises;
CREATE POLICY "exercises read" ON public.exercises
  FOR SELECT TO authenticated
  USING (
    tenant_id IS NULL
    OR public.is_tenant_member(auth.uid(), tenant_id)
    OR public.is_platform_staff(auth.uid())
  );

-- Por si quedó la política legacy con otro nombre.
DROP POLICY IF EXISTS "exercises write" ON public.exercises;

-- Vínculo ejercicio (plataforma) ↔ nombre del catálogo de actividades Meowscle.
CREATE TABLE IF NOT EXISTS public.exercise_catalog_activities (
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  activity_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (exercise_id, activity_name)
);

CREATE INDEX IF NOT EXISTS exercise_catalog_activities_name_idx
  ON public.exercise_catalog_activities (activity_name);

CREATE OR REPLACE FUNCTION public.validate_exercise_catalog_activity() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.exercises e WHERE e.id = NEW.exercise_id AND e.tenant_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Solo se vinculan actividades de catálogo a ejercicios de plataforma';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.activity_catalog() c WHERE c.name = NEW.activity_name
  ) THEN
    RAISE EXCEPTION 'Actividad de catálogo no válida';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_exercise_catalog_activity ON public.exercise_catalog_activities;
CREATE TRIGGER validate_exercise_catalog_activity
  BEFORE INSERT OR UPDATE ON public.exercise_catalog_activities
  FOR EACH ROW EXECUTE FUNCTION public.validate_exercise_catalog_activity();

REVOKE EXECUTE ON FUNCTION public.validate_exercise_catalog_activity() FROM public, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exercise_catalog_activities TO authenticated;
GRANT ALL ON public.exercise_catalog_activities TO service_role;
ALTER TABLE public.exercise_catalog_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "exercise_catalog_activities read" ON public.exercise_catalog_activities;
CREATE POLICY "exercise_catalog_activities read" ON public.exercise_catalog_activities
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "exercise_catalog_activities write" ON public.exercise_catalog_activities;
CREATE POLICY "exercise_catalog_activities write" ON public.exercise_catalog_activities
  FOR ALL TO authenticated
  USING (public.is_platform_staff(auth.uid()))
  WITH CHECK (public.is_platform_staff(auth.uid()));

-- Semilla de vínculos por categoría (idempotente).
INSERT INTO public.exercise_catalog_activities (exercise_id, activity_name)
SELECT e.id, a.activity_name
FROM public.exercises e
CROSS JOIN LATERAL (
  SELECT unnest(
    CASE e.category
      WHEN 'weightlifting' THEN ARRAY['CrossFit','Halterofilia','Powerlifting','Funcional','Hyrox']
      WHEN 'gymnastics' THEN ARRAY['CrossFit','Gimnásticos','Funcional','Hyrox']
      WHEN 'metcon' THEN ARRAY['CrossFit','Hyrox','Funcional','HIIT']
      WHEN 'monostructural' THEN ARRAY['CrossFit','Running','Remo','Hyrox','Funcional']
      ELSE ARRAY['CrossFit','Funcional']
    END
  ) AS activity_name
) a
WHERE e.tenant_id IS NULL
  AND EXISTS (SELECT 1 FROM public.activity_catalog() c WHERE c.name = a.activity_name)
ON CONFLICT DO NOTHING;
