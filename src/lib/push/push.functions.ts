import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getPushKey = createServerFn({ method: "GET" }).handler(async () => {
  const { pushPublicKey } = await import("./push.server");
  return { key: await pushPublicKey() };
});

type AudienceReadiness = {
  booked: number;
  withSubscription: number;
  disabled: number;
  ready: number;
  recentCount: number;
};

// Sends what is already queued right away (after a cancellation, a freed spot or a WOD notice).
export const flushPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { classId?: string } | undefined) => data ?? {})
  .handler(async ({ data }) => {
  const classId = data.classId ?? null;
  const { sendPending } = await import("./push.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let readiness: AudienceReadiness | null = null;
  let devices = new Set<string>();
  if (classId) {
    const { data: audience } = await supabaseAdmin
      .from("class_enrollments")
      .select("user_id,status,intent")
      .eq("class_id", classId)
      .eq("status", "booked")
      .eq("intent", "going");
    const userIds = [...new Set((audience ?? []).map((a) => a.user_id).filter(Boolean))] as string[];
    const { data: subs } = userIds.length
      ? await supabaseAdmin.from("push_subscriptions").select("user_id").in("user_id", userIds)
      : { data: [] as { user_id: string }[] };
    const { data: prefs } = userIds.length
      ? await supabaseAdmin.from("notification_prefs").select("user_id,disabled").in("user_id", userIds)
      : { data: [] as { user_id: string; disabled: string[] }[] };
    const withSub = new Set((subs ?? []).map((s) => s.user_id));
    devices = withSub;
    const disabled = new Set((prefs ?? []).filter((p) => p.disabled?.includes("wod_published")).map((p) => p.user_id));
    const { count: recentCount } = await supabaseAdmin
      .from("notifications")
      .select("id", { head: true, count: "exact" })
      .eq("kind", "wod_published")
      .eq("url", `/class/${classId}`)
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    readiness = {
      booked: userIds.length,
      withSubscription: withSub.size,
      disabled: disabled.size,
      ready: userIds.filter((id) => withSub.has(id) && !disabled.has(id)).length,
      recentCount: recentCount ?? 0,
    };
  }
  // WOD notices are queued for attendees, so flushing must process the shared queue, not only caller's user_id.
  const sent = await sendPending();
  // People reached for this class WOD (unique users), not device deliveries or other queued kinds.
  let people = 0;
  if (classId) {
    const { data: delivered } = await supabaseAdmin
      .from("notifications")
      .select("user_id")
      .eq("kind", "wod_published")
      .eq("url", `/class/${classId}`)
      .not("sent_at", "is", null)
      .gte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString());
    // Notices without a device are closed at once for the in-app bell; they are not phone deliveries.
    people = new Set((delivered ?? []).map((r) => r.user_id).filter((id) => devices.has(id))).size;
  }
  return { sent, readiness, people };
});
