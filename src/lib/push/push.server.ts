import { p256 } from "@noble/curves/nist.js";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { deliveryOutcome, isPushEndpoint, noticeFinished, type DeliveryOutcome } from "./delivery";

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// The signing key pair is derived from one stored secret, so no key ever lives in code.
async function vapid() {
  const seed = process.env["PUSH_VAPID_SEED"];
  if (!seed) throw new Error("Missing PUSH_VAPID_SEED");
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)));
  return { subject: "mailto:carlos@jardiper.es", publicKey: b64u(p256.getPublicKey(d, false)), privateKey: b64u(d) };
}

export async function pushPublicKey(): Promise<string> {
  return (await vapid()).publicKey;
}

export async function queueDue(): Promise<void> {
  // Cancel underfilled classes in the same run as push, so the cancel trigger's
  // notices are claimed below instead of waiting for the next 15-minute tick.
  const cancelled = await supabaseAdmin.rpc("cancel_underfilled_classes");
  if (cancelled.error) throw new Error(cancelled.error.message);
  const { error } = await supabaseAdmin.rpc("enqueue_due_notifications");
  if (error) throw new Error(error.message);
  const done = await supabaseAdmin.rpc("enqueue_class_done_notices");
  if (done.error) throw new Error(done.error.message);
}

/** Sends queued notices to every device of each recipient; returns how many were delivered. */
export async function sendPending(userId?: string): Promise<number> {
  const keys = await vapid();
  const { data: rows, error } = userId
    ? await supabaseAdmin.rpc("claim_user_notifications", { _user: userId, _limit: 200 })
    : await supabaseAdmin.rpc("claim_notifications", { _limit: 200 });
  if (error) throw new Error(error.message);
  if (!rows || rows.length === 0) return 0;
  const users = [...new Set(rows.map((r) => r.user_id))];
  const { data: subs, error: subError } = await supabaseAdmin.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id", users).limit(1000);
  if (subError) throw new Error(subError.message);
  // Refuse a potentially truncated device list rather than silently losing devices.
  if (subs?.length === 1000) throw new Error("Push device batch is too large");
  const { data: prefs, error: prefsError } = await supabaseAdmin.from("notification_prefs").select("user_id,disabled").in("user_id", users).limit(200);
  if (prefsError) throw new Error(prefsError.message);
  const jobs = rows.flatMap((n) => {
    if (prefs?.some((p) => p.user_id === n.user_id && p.disabled.includes(n.kind))) return [];
    return (subs ?? []).filter((s) => s.user_id === n.user_id).map((s) => ({ n, s }));
  });
  const outcomes = new Map<string, DeliveryOutcome[]>();
  for (const row of rows) outcomes.set(row.id, []);
  const dead = new Set<string>();
  let sent = 0;
  for (let i = 0; i < jobs.length; i += 20) {
    await Promise.all(jobs.slice(i, i + 20).map(async ({ n, s }) => {
      let outcome: DeliveryOutcome = "retry";
      try {
        if (!isPushEndpoint(s.endpoint)) {
          dead.add(s.id);
          outcome = "expired";
          return;
        }
        // TTL covers the auto-cancel window (up to a few hours before class) while the phone is offline.
        // Tag is per notice so one cancel does not replace another; timestamp is when it was queued, not when the OS shows it.
        const created = n.created_at ? new Date(n.created_at).getTime() : Date.now();
        const payload = await buildPushPayload(
          {
            data: { title: n.title, body: n.body, url: n.url, tag: n.dedupe_key || n.id, timestamp: created },
            options: { ttl: 28800, urgency: "high" },
          },
          { endpoint: s.endpoint, expirationTime: null, keys: { auth: s.auth, p256dh: s.p256dh } }, keys);
        const res = await fetch(s.endpoint, { ...payload, redirect: "error", signal: AbortSignal.timeout(10000) });
        outcome = deliveryOutcome(res.status);
        if (outcome === "expired") dead.add(s.id);
        else if (outcome === "delivered") sent++;
        else console.error("[push] rejected", res.status);
      } catch { console.error("[push] delivery failed"); }
      finally { outcomes.get(n.id)?.push(outcome); }
    }));
  }
  if (dead.size) {
    const { error: deleteError } = await supabaseAdmin.from("push_subscriptions").delete().in("id", [...dead]);
    if (deleteError) throw new Error(deleteError.message);
  }
  const done = rows.filter((r) => noticeFinished(outcomes.get(r.id) ?? ["retry"])).map((r) => r.id);
  if (done.length) {
    const { error: doneError } = await supabaseAdmin.from("notifications").update({ sent_at: new Date().toISOString() }).in("id", done);
    if (doneError) throw new Error(doneError.message);
  }
  return sent;
}

export type AudienceReadiness = { booked: number; withSubscription: number; disabled: number; ready: number; recentCount: number };

/**
 * Sends right away what is queued for the caller and their gyms. Class figures are staff data:
 * they are read only after `canNotify` confirms the caller may notify that class.
 */
export async function flushQueued(userId: string, classId: string | null, canNotify: () => Promise<boolean>) {
  if (classId && !(await canNotify())) throw new Error("No tienes permiso para avisar de esta clase");
  let readiness: AudienceReadiness | null = null;
  let devices = new Set<string>();
  if (classId) {
    const { data: audience } = await supabaseAdmin.from("class_enrollments").select("user_id,status,intent").eq("class_id", classId).eq("status", "booked").eq("intent", "going");
    const userIds = [...new Set((audience ?? []).map((a) => a.user_id).filter(Boolean))] as string[];
    const { data: subs } = userIds.length
      ? await supabaseAdmin.from("push_subscriptions").select("user_id").in("user_id", userIds)
      : { data: [] as { user_id: string }[] };
    const { data: prefs } = userIds.length
      ? await supabaseAdmin.from("notification_prefs").select("user_id,disabled").in("user_id", userIds)
      : { data: [] as { user_id: string; disabled: string[] }[] };
    devices = new Set((subs ?? []).map((s) => s.user_id));
    const disabled = new Set((prefs ?? []).filter((p) => p.disabled?.includes("wod_published")).map((p) => p.user_id));
    const { count: recentCount } = await supabaseAdmin.from("notifications").select("id", { head: true, count: "exact" })
      .eq("kind", "wod_published").eq("url", `/class/${classId}`).gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    readiness = { booked: userIds.length, withSubscription: devices.size, disabled: disabled.size, ready: userIds.filter((id) => devices.has(id) && !disabled.has(id)).length, recentCount: recentCount ?? 0 };
  }
  // Attendees' notices belong to the caller's gym, so the claim covers the caller and their gyms, never other gyms.
  const sent = await sendPending(userId);
  // People reached for this class WOD (unique users), not device deliveries or other queued kinds.
  let people = 0;
  if (classId) {
    const { data: delivered } = await supabaseAdmin.from("notifications").select("user_id")
      .eq("kind", "wod_published").eq("url", `/class/${classId}`).not("sent_at", "is", null).gte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString());
    // Notices without a device are closed at once for the in-app bell; they are not phone deliveries.
    people = new Set((delivered ?? []).map((r) => r.user_id).filter((id) => devices.has(id))).size;
  }
  return { sent, readiness, people };
}
