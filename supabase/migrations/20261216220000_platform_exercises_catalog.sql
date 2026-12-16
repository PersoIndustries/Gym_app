-- Catálogo de ejercicios de plataforma (tenant_id null) + descripción/imagen
-- y ocultación por box. Los gyms siguen pudiendo crear ejercicios propios.

ALTER TABLE public.exercises
  ALTER COLUMN tenant_id DROP NOT NULL;

ALTER TABLE public.exercises
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS image_url text;

COMMENT ON COLUMN public.exercises.tenant_id IS 'NULL = catálogo de plataforma Meowscle; uuid = ejercicio propio del box.';

-- Ocultar ejercicios de plataforma en un box concreto.
CREATE TABLE IF NOT EXISTS public.tenant_hidden_exercises (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS tenant_hidden_exercises_exercise_idx
  ON public.tenant_hidden_exercises (exercise_id);

CREATE OR REPLACE FUNCTION public.validate_tenant_hidden_exercise() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.exercises e
    WHERE e.id = NEW.exercise_id AND e.tenant_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Solo se pueden ocultar ejercicios del catálogo de plataforma';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_tenant_hidden_exercise ON public.tenant_hidden_exercises;
CREATE TRIGGER validate_tenant_hidden_exercise
  BEFORE INSERT OR UPDATE ON public.tenant_hidden_exercises
  FOR EACH ROW EXECUTE FUNCTION public.validate_tenant_hidden_exercise();

REVOKE EXECUTE ON FUNCTION public.validate_tenant_hidden_exercise() FROM public, anon, authenticated;

GRANT SELECT, INSERT, DELETE ON public.tenant_hidden_exercises TO authenticated;
GRANT ALL ON public.tenant_hidden_exercises TO service_role;
ALTER TABLE public.tenant_hidden_exercises ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_hidden_exercises read" ON public.tenant_hidden_exercises;
CREATE POLICY "tenant_hidden_exercises read" ON public.tenant_hidden_exercises
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(auth.uid(), tenant_id));

DROP POLICY IF EXISTS "tenant_hidden_exercises write" ON public.tenant_hidden_exercises;
CREATE POLICY "tenant_hidden_exercises write" ON public.tenant_hidden_exercises
  FOR ALL TO authenticated
  USING (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'))
  WITH CHECK (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'));

DROP POLICY IF EXISTS "granular tenant_hidden_exercises insert" ON public.tenant_hidden_exercises;
CREATE POLICY "granular tenant_hidden_exercises insert" ON public.tenant_hidden_exercises
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'));

DROP POLICY IF EXISTS "granular tenant_hidden_exercises delete" ON public.tenant_hidden_exercises;
CREATE POLICY "granular tenant_hidden_exercises delete" ON public.tenant_hidden_exercises
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'));

-- RLS ejercicios: lectura de catálogo plataforma + del propio box.
DROP POLICY IF EXISTS "exercises read" ON public.exercises;
CREATE POLICY "exercises read" ON public.exercises
  FOR SELECT TO authenticated
  USING (
    tenant_id IS NULL
    OR public.is_tenant_member(auth.uid(), tenant_id)
    OR public.is_platform_staff(auth.uid())
  );

DROP POLICY IF EXISTS "exercises write" ON public.exercises;
CREATE POLICY "exercises tenant write" ON public.exercises
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'))
  WITH CHECK (tenant_id IS NOT NULL AND public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'));

DROP POLICY IF EXISTS "exercises platform write" ON public.exercises;
CREATE POLICY "exercises platform write" ON public.exercises
  FOR ALL TO authenticated
  USING (tenant_id IS NULL AND public.is_platform_staff(auth.uid()))
  WITH CHECK (tenant_id IS NULL AND public.is_platform_staff(auth.uid()));

-- Permisos granulares: plataforma vía is_platform_staff; box vía exercises.manage.
DROP POLICY IF EXISTS "granular exercises insert" ON public.exercises;
CREATE POLICY "granular exercises insert" ON public.exercises
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    (tenant_id IS NULL AND public.is_platform_staff(auth.uid()))
    OR (tenant_id IS NOT NULL AND public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'))
  );

DROP POLICY IF EXISTS "granular exercises update" ON public.exercises;
CREATE POLICY "granular exercises update" ON public.exercises
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    (tenant_id IS NULL AND public.is_platform_staff(auth.uid()))
    OR (tenant_id IS NOT NULL AND public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'))
  )
  WITH CHECK (
    (tenant_id IS NULL AND public.is_platform_staff(auth.uid()))
    OR (tenant_id IS NOT NULL AND public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'))
  );

DROP POLICY IF EXISTS "granular exercises delete" ON public.exercises;
CREATE POLICY "granular exercises delete" ON public.exercises
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    (tenant_id IS NULL AND public.is_platform_staff(auth.uid()))
    OR (tenant_id IS NOT NULL AND public.has_tenant_permission(auth.uid(), tenant_id, 'exercises.manage'))
  );

-- Vínculo actividad: ejercicio del mismo box o de plataforma.
CREATE OR REPLACE FUNCTION public.validate_exercise_activity_type() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.exercises e
    WHERE e.id = NEW.exercise_id
      AND (e.tenant_id IS NULL OR e.tenant_id = NEW.tenant_id)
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

-- Semilla catálogo plataforma (idempotente por nombre).
INSERT INTO public.exercises (tenant_id, name, category, uses_load, unit, rm_lift, description)
SELECT NULL, v.name, v.category, v.uses_load, v.unit, v.rm_lift, v.description
FROM (VALUES
  ('Back Squat', 'weightlifting', true, 'kg', 'Back Squat', 'Sentadilla trasera. Barra sobre la espalda; baja controlada hasta profundidad estándar del box y vuelve a de pie.'),
  ('Front Squat', 'weightlifting', true, 'kg', 'Front Squat', 'Sentadilla frontal. Barra en rack frontal; tronco más erguido que en back squat.'),
  ('Deadlift', 'weightlifting', true, 'kg', 'Deadlift', 'Peso muerto. Barra desde el suelo hasta extensión de cadera, con espalda neutra.'),
  ('Clean', 'weightlifting', true, 'kg', 'Clean', 'Cargada. Barra del suelo a los hombros en un movimiento fluido.'),
  ('Snatch', 'weightlifting', true, 'kg', 'Snatch', 'Arrancada. Barra del suelo a brazos extendidos por encima de la cabeza en un tiempo.'),
  ('Push Jerk', 'weightlifting', true, 'kg', 'Clean & Jerk', 'Envión. Desde los hombros, dip-drive y recepción con brazos extendidos.'),
  ('Thruster', 'metcon', true, 'kg', 'Front Squat', 'Sentadilla frontal + press en un solo movimiento continuo.'),
  ('Power Clean', 'weightlifting', true, 'kg', 'Clean', 'Cargada de potencia. Recepción por encima del paralelo, sin sentadilla completa.'),
  ('Strict Press', 'weightlifting', true, 'kg', 'Strict Press', 'Press militar estricto. Sin impulso de piernas; barra desde hombros a extensión.'),
  ('Bench Press', 'weightlifting', true, 'kg', 'Bench Press', 'Press de banca. Desde el pecho hasta extensión de brazos, tumbado.'),
  ('Pull-ups', 'gymnastics', false, 'reps', NULL, 'Dominadas. Desde cuelgue muerto hasta barbilla por encima de la barra.'),
  ('Burpees', 'metcon', false, 'reps', NULL, 'Burpee. Pecho al suelo, salto y palmada (o estándar del WOD) en cada repetición.'),
  ('Row (m)', 'monostructural', false, 'm', NULL, 'Remo. Distancia en metros en máquina de remo; ritmo y damper según el WOD.'),
  ('Wall Balls', 'metcon', true, 'kg', NULL, 'Wall ball. Sentadilla con balón medicinal y lanzamiento a la diana marcada.')
) AS v(name, category, uses_load, unit, rm_lift, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.exercises e WHERE e.tenant_id IS NULL AND e.name = v.name
);

-- WODs pueden enlazar ejercicios de plataforma.
CREATE OR REPLACE FUNCTION public.validate_box_references() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF tg_table_name = 'wod_items' THEN
    IF NEW.exercise_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.exercises e
      WHERE e.id = NEW.exercise_id
        AND (e.tenant_id IS NULL OR e.tenant_id = NEW.tenant_id)
    ) THEN
      RAISE EXCEPTION 'El ejercicio pertenece a otro box';
    END IF;
  ELSIF tg_table_name = 'user_memberships' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.membership_plans p
      WHERE p.id = NEW.plan_id AND p.tenant_id = NEW.tenant_id
    ) OR NOT public.is_tenant_member(NEW.user_id, NEW.tenant_id) THEN
      RAISE EXCEPTION 'Cuota o socio de otro box';
    END IF;
  ELSIF tg_table_name IN ('classes', 'class_templates') THEN
    IF NEW.coach_id IS NOT NULL AND NOT public.has_tenant_role(NEW.coach_id, NEW.tenant_id, '{coach,admin}') THEN
      RAISE EXCEPTION 'El profesor no pertenece al equipo del box';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.validate_box_references() FROM public, anon, authenticated;

-- Niveles por ejercicio: permitir catálogo de plataforma.
DROP POLICY IF EXISTS "own exercise levels" ON public.user_exercise_levels;
CREATE POLICY "own exercise levels" ON public.user_exercise_levels FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_tenant_member(auth.uid(), tenant_id))
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_tenant_member(auth.uid(), tenant_id)
    AND EXISTS (
      SELECT 1 FROM public.exercises e
      WHERE e.id = exercise_id
        AND (e.tenant_id IS NULL OR e.tenant_id = user_exercise_levels.tenant_id)
    )
  );
