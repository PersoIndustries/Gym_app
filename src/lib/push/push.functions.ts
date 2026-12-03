import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pushPublicKey, sendPending } from "./push.server";

export const getPushKey = createServerFn({ method: "GET" }).handler(async () => ({ key: await pushPublicKey() }));

// Sends what is already queued right away (after a cancellation, a freed spot or a WOD notice).
export const flushPush = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async () => ({ sent: await sendPending() }));
