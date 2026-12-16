-- La policy RESTRICTIVE "active quota content" en exercises exigía
-- has_box_content_access(tenant_id), que con tenant_id NULL es siempre false
-- y ocultaba todo el catálogo Meowscle (consola y boxes).

DROP POLICY IF EXISTS "active quota content" ON public.exercises;
CREATE POLICY "active quota content" ON public.exercises
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    tenant_id IS NULL
    OR public.has_box_content_access(tenant_id)
    OR public.is_platform_staff(auth.uid())
  );

-- Lectura permisiva coherente (por si quedó una versión antigua).
DROP POLICY IF EXISTS "exercises read" ON public.exercises;
CREATE POLICY "exercises read" ON public.exercises
  FOR SELECT TO authenticated
  USING (
    tenant_id IS NULL
    OR public.is_tenant_member(auth.uid(), tenant_id)
    OR public.is_platform_staff(auth.uid())
  );
