-- Catálogo editable de actividades Meowscle (antes VALUES fijos en activity_catalog).
CREATE TABLE IF NOT EXISTS public.platform_activity_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('wod', 'cardio', 'studio', 'open')),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_activity_catalog_name_key UNIQUE (name)
);

CREATE INDEX IF NOT EXISTS platform_activity_catalog_active_sort_idx
  ON public.platform_activity_catalog (active, sort_order, name);

INSERT INTO public.platform_activity_catalog (name, mode, sort_order) VALUES
  ('CrossFit', 'wod', 10),
  ('Halterofilia', 'wod', 20),
  ('Hyrox', 'wod', 30),
  ('Funcional', 'wod', 40),
  ('HIIT', 'wod', 50),
  ('Powerlifting', 'wod', 60),
  ('Gimnásticos', 'wod', 70),
  ('Kettlebells', 'wod', 80),
  ('Running', 'cardio', 90),
  ('Trail running', 'cardio', 100),
  ('Spinning', 'cardio', 110),
  ('Remo', 'cardio', 120),
  ('Natación', 'cardio', 130),
  ('Pilates', 'studio', 140),
  ('Yoga', 'studio', 150),
  ('Movilidad', 'studio', 160),
  ('Stretching', 'studio', 170),
  ('Zumba', 'studio', 180),
  ('Baile', 'studio', 190),
  ('Body pump', 'studio', 200),
  ('Boxeo', 'studio', 210),
  ('Kickboxing', 'studio', 220),
  ('Open Box', 'open', 230),
  ('Entrenamiento personal', 'open', 240)
ON CONFLICT (name) DO UPDATE SET
  mode = EXCLUDED.mode,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

CREATE OR REPLACE FUNCTION public.activity_catalog()
RETURNS TABLE(name text, mode text)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT c.name, c.mode
  FROM public.platform_activity_catalog c
  WHERE c.active
  ORDER BY c.sort_order, c.name;
$$;

GRANT EXECUTE ON FUNCTION public.activity_catalog() TO anon, authenticated;

ALTER TABLE public.platform_activity_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads active activity catalog" ON public.platform_activity_catalog;
CREATE POLICY "Anyone reads active activity catalog"
  ON public.platform_activity_catalog FOR SELECT TO authenticated
  USING (active OR public.is_platform_staff(auth.uid()));

DROP POLICY IF EXISTS "Platform staff manage activity catalog" ON public.platform_activity_catalog;
CREATE POLICY "Platform staff manage activity catalog"
  ON public.platform_activity_catalog FOR ALL TO authenticated
  USING (public.is_platform_staff(auth.uid()))
  WITH CHECK (public.is_platform_staff(auth.uid()));

GRANT SELECT ON public.platform_activity_catalog TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.platform_activity_catalog TO authenticated;
