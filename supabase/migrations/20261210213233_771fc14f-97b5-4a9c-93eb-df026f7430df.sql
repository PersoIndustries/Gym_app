-- The demo seed shipped a fixed, publicly known invite code; remove it wherever it still exists.
UPDATE public.tenant_join_requests SET invite_id = NULL WHERE invite_id IN (SELECT id FROM public.tenant_invites WHERE code = 'IRON24');
DELETE FROM public.tenant_invites WHERE code = 'IRON24';