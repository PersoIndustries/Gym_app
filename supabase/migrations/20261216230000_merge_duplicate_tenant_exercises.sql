-- Los boxes con la semilla antigua tienen clones locales de los ejercicios
-- Meowscle. Reasigna marcas/niveles/WOD al id de plataforma (mismo nombre)
-- y elimina el duplicado del tenant.
--
-- Los vínculos ejercicio↔actividad del box no se copian al id de plataforma
-- aquí: el filtro en atletletas usa exercise_catalog_activities (nombres del
-- catálogo) emparejados con activity_types del gym.

-- Asegura que el trigger permite ejercicios de plataforma (tenant_id null).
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

DO $$
DECLARE
  r record;
  plat uuid;
BEGIN
  FOR r IN
    SELECT e.id AS tenant_ex_id, e.tenant_id, e.name
    FROM public.exercises e
    WHERE e.tenant_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.exercises p
        WHERE p.tenant_id IS NULL AND lower(p.name) = lower(e.name)
      )
  LOOP
    SELECT p.id INTO plat
    FROM public.exercises p
    WHERE p.tenant_id IS NULL AND lower(p.name) = lower(r.name)
    LIMIT 1;

    IF plat IS NULL THEN CONTINUE; END IF;

    -- Marcas: si ya hay PR en plataforma para el mismo user, quita la de plataforma y conserva la del gym.
    DELETE FROM public.personal_records pr
    WHERE pr.exercise_id = plat
      AND EXISTS (
        SELECT 1 FROM public.personal_records g
        WHERE g.user_id = pr.user_id AND g.exercise_id = r.tenant_ex_id
      );

    UPDATE public.personal_records
    SET exercise_id = plat
    WHERE exercise_id = r.tenant_ex_id;

    DELETE FROM public.user_exercise_levels u
    WHERE u.exercise_id = plat
      AND EXISTS (
        SELECT 1 FROM public.user_exercise_levels g
        WHERE g.user_id = u.user_id AND g.exercise_id = r.tenant_ex_id
      );

    UPDATE public.user_exercise_levels
    SET exercise_id = plat
    WHERE exercise_id = r.tenant_ex_id;

    UPDATE public.wod_items
    SET exercise_id = plat
    WHERE exercise_id = r.tenant_ex_id;

    -- Quita vínculos del clon (no hace falta reinsertarlos al id de plataforma).
    DELETE FROM public.exercise_activity_types WHERE exercise_id = r.tenant_ex_id;
    DELETE FROM public.tenant_hidden_exercises WHERE exercise_id = r.tenant_ex_id;

    DELETE FROM public.exercises WHERE id = r.tenant_ex_id;
  END LOOP;
END $$;
