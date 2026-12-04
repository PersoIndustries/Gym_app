import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getPushKey = createServerFn({ method: "GET" }).handler(async () => {
  const { pushPublicKey } = await import("./push.server");
  return { key: await pushPublicKey() };
});

// Sends what is already queued right away (after a cancellation, a freed spot or a WOD notice).
export const flushPush = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { sendPending } = await import("./push.server");
  return { sent: await sendPending(context.userId) };
});
