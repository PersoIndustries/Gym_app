import { p256 } from "@noble/curves/nist.js";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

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
  const { error } = await supabaseAdmin.rpc("enqueue_due_notifications");
  if (error) throw new Error(error.message);
}

/** Sends queued notices to every device of each recipient; returns how many were delivered. */
export async function sendPending(): Promise<number> {
  const keys = await vapid();
  const { data: rows, error } = await supabaseAdmin.rpc("claim_notifications", { _limit: 200 });
  if (error) throw new Error(error.message);
  if (!rows || rows.length === 0) return 0;
  const users = [...new Set(rows.map((r) => r.user_id))];
  const { data: subs, error: subError } = await supabaseAdmin.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id", users);
  if (subError) throw new Error(subError.message);
  const jobs = rows.flatMap((n) => (subs ?? []).filter((s) => s.user_id === n.user_id).map((s) => ({ n, s })));
  const dead = new Set<string>();
  let sent = 0;
  for (let i = 0; i < jobs.length; i += 20) {
    await Promise.all(jobs.slice(i, i + 20).map(async ({ n, s }) => {
      try {
        const payload = await buildPushPayload(
          { data: { title: n.title, body: n.body, url: n.url, tag: n.kind }, options: { ttl: 3600, urgency: "high" } },
          { endpoint: s.endpoint, expirationTime: null, keys: { auth: s.auth, p256dh: s.p256dh } }, keys);
        const res = await fetch(s.endpoint, payload);
        if (res.status === 404 || res.status === 410) dead.add(s.id);
        else if (res.ok) sent++;
        else console.error("[push] rejected", res.status);
      } catch (e) { console.error("[push] failed", e instanceof Error ? e.message : e); }
    }));
  }
  if (dead.size) await supabaseAdmin.from("push_subscriptions").delete().in("id", [...dead]);
  const { error: doneError } = await supabaseAdmin.from("notifications").update({ sent_at: new Date().toISOString() }).in("id", rows.map((r) => r.id));
  if (doneError) throw new Error(doneError.message);
  return sent;
}
