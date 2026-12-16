-- Notas de versión / novedades publicadas desde la consola.
CREATE TABLE IF NOT EXISTS public.platform_changelog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL,
  released_on date NOT NULL DEFAULT (CURRENT_DATE),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS platform_changelog_released_idx
  ON public.platform_changelog (released_on DESC, version);

CREATE INDEX IF NOT EXISTS platform_changelog_published_idx
  ON public.platform_changelog (published, released_on DESC)
  WHERE published;

ALTER TABLE public.platform_changelog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads published changelog" ON public.platform_changelog;
CREATE POLICY "Anyone reads published changelog"
  ON public.platform_changelog FOR SELECT TO authenticated
  USING (published OR public.is_platform_staff(auth.uid()));

DROP POLICY IF EXISTS "Platform staff manage changelog" ON public.platform_changelog;
CREATE POLICY "Platform staff manage changelog"
  ON public.platform_changelog FOR ALL TO authenticated
  USING (public.is_platform_staff(auth.uid()))
  WITH CHECK (public.is_platform_staff(auth.uid()));

GRANT SELECT ON public.platform_changelog TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.platform_changelog TO authenticated;
