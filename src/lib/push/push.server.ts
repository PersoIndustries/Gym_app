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
  const { error } = await supabaseAdmin.rpc("enqueue_due_notifications");
  if (error) throw new Error(error.message);
}

/** Sends queued notices to every device of each recipient; returns how many were delivered. */
export async function sendPending(userId?: string): Promise<number> {
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H1',location:'src/lib/push/push.server.ts:27',message:'sendPending entered',data:{userFilter:userId??null},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  let keys: Awaited<ReturnType<typeof vapid>>;
  try {
    keys = await vapid();
  } catch (e) {
    // #region agent log
    fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H6',location:'src/lib/push/push.server.ts:34',message:'vapid init failed',data:{error:e instanceof Error?e.message:String(e)},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    throw e;
  }
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H1',location:'src/lib/push/push.server.ts:39',message:'vapid init ok',data:{userFilter:userId??null},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  const { count: pendingCount } = await supabaseAdmin
    .from("notifications")
    .select("id", { head: true, count: "exact" })
    .is("sent_at", null)
    .gt("created_at", new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString());
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H7',location:'src/lib/push/push.server.ts:47',message:'pending notifications before claim',data:{userFilter:userId??null,pendingCount:pendingCount??0},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  const { data: rows, error } = userId
    ? await supabaseAdmin.rpc("claim_user_notifications", { _user: userId, _limit: 200 })
    : await supabaseAdmin.rpc("claim_notifications", { _limit: 200 });
  if (error) throw new Error(error.message);
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H3',location:'src/lib/push/push.server.ts:35',message:'claimed notifications',data:{userFilter:userId??null,claimedCount:rows?.length??0,kinds:[...new Set((rows??[]).map(r=>r.kind))]},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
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
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H4',location:'src/lib/push/push.server.ts:49',message:'delivery job sizing',data:{userFilter:userId??null,notifications:rows.length,users:users.length,subscriptions:subs?.length??0,prefs:prefs?.length??0,jobs:jobs.length},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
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
        const payload = await buildPushPayload(
          { data: { title: n.title, body: n.body, url: n.url, tag: n.kind }, options: { ttl: 3600, urgency: "high" } },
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
