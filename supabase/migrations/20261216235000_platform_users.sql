-- Consola: listado global de usuarios y borrado de cuenta (solo super_admin).
CREATE OR REPLACE FUNCTION public.platform_list_users()
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  gyms jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo el Super Admin puede listar usuarios';
  END IF;
  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    u.email::text,
    p.created_at,
    u.last_sign_in_at,
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'member_id', m.id,
          'tenant_id', m.tenant_id,
          'tenant_name', t.name,
          'role', m.role::text,
          'status', m.status
        )
        ORDER BY t.name
      )
      FROM public.tenant_members m
      JOIN public.tenants t ON t.id = m.tenant_id
      WHERE m.user_id = p.id
    ), '[]'::jsonb) AS gyms
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY lower(coalesce(p.full_name, u.email, p.id::text));
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_list_users() TO authenticated;

CREATE OR REPLACE FUNCTION public.platform_delete_user(_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo el Super Admin puede eliminar usuarios';
  END IF;
  IF _user IS NULL THEN
    RAISE EXCEPTION 'Usuario no válido';
  END IF;
  IF _user = auth.uid() THEN
    RAISE EXCEPTION 'No puedes eliminarte a ti mismo';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _user) THEN
    RAISE EXCEPTION 'Usuario no encontrado';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.tenant_members m
    WHERE m.user_id = _user
      AND m.role = 'admin'
      AND m.status = 'active'
      AND EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = m.tenant_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.tenant_members o
        WHERE o.tenant_id = m.tenant_id
          AND o.role = 'admin'
          AND o.status = 'active'
          AND o.id <> m.id
      )
  ) THEN
    RAISE EXCEPTION 'Es el único admin activo de un box; quítalo del gimnasio o borra el box antes';
  END IF;
  DELETE FROM public.platform_roles WHERE user_id = _user;
  DELETE FROM auth.users WHERE id = _user;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_delete_user(uuid) TO authenticated;
