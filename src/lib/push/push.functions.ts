import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getPushKey = createServerFn({ method: "GET" }).handler(async () => {
  const { pushPublicKey } = await import("./push.server");
  return { key: await pushPublicKey() };
});

const flushInput = z.object({ classId: z.string().uuid().optional() });

// Sends what is already queued right away (after a cancellation, a freed spot or a WOD notice).
export const flushPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { classId?: string } | undefined) => flushInput.parse(data ?? {}))
  .handler(async ({ data, context }) => {
    const classId = data.classId ?? null;
    const { flushQueued } = await import("./push.server");
    // The permission is checked as the caller, under the same SQL rule that guards sending the WOD notice.
    return flushQueued(context.userId, classId, async () => {
      if (!classId) return false;
      const { data: allowed, error } = await context.supabase.rpc("can_manage_class", { _class: classId, _action: "wod" });
      return !error && allowed === true;
    });
  });
