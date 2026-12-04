CREATE OR REPLACE FUNCTION public.claim_user_notifications(_user uuid, _limit integer) RETURNS SETOF public.notifications LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.notifications n SET claimed_at = now()
  WHERE n.id IN (
    SELECT q.id FROM public.notifications q
    WHERE (q.user_id = _user OR EXISTS (
      SELECT 1 FROM public.tenant_members m
      WHERE m.user_id = _user AND m.tenant_id = q.tenant_id AND m.status = 'active'
    )) AND q.sent_at IS NULL AND q.created_at > now() - interval '6 hours'
      AND (q.claimed_at IS NULL OR q.claimed_at < now() - interval '5 minutes')
    ORDER BY q.created_at LIMIT least(greatest(_limit, 1), 200) FOR UPDATE OF q SKIP LOCKED
  ) RETURNING n.*
$$;
REVOKE EXECUTE ON FUNCTION public.claim_user_notifications(uuid, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_user_notifications(uuid, integer) TO service_role;