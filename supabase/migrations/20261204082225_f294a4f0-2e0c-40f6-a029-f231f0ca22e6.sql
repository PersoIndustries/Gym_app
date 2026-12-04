CREATE OR REPLACE FUNCTION public.claim_user_notifications(_user uuid, _limit integer) RETURNS SETOF public.notifications LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.notifications n SET claimed_at = now()
  WHERE n.id IN (
    SELECT id FROM public.notifications
    WHERE user_id = _user AND sent_at IS NULL AND created_at > now() - interval '6 hours'
      AND (claimed_at IS NULL OR claimed_at < now() - interval '5 minutes')
    ORDER BY created_at LIMIT least(greatest(_limit, 1), 200) FOR UPDATE SKIP LOCKED
  ) RETURNING n.*
$$;
REVOKE EXECUTE ON FUNCTION public.claim_user_notifications(uuid, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_user_notifications(uuid, integer) TO service_role;