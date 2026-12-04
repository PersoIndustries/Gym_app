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
  .handler(async ({ data, context }) => {
  const classId = data.classId ?? null;
  const { sendPending } = await import("./push.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'post-fix',hypothesisId:'H11',location:'src/lib/push/push.functions.ts:flush',message:'flushPush called',data:{callerUserId:context.userId,classId,hasData:!!data},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  let readiness: AudienceReadiness | null = null;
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
    const disabled = new Set((prefs ?? []).filter((p) => p.disabled?.includes("wod_published")).map((p) => p.user_id));
    const { data: recent } = await supabaseAdmin
      .from("notifications")
      .select("id,user_id,sent_at,dedupe_key,created_at")
      .eq("kind", "wod_published")
      .eq("url", `/class/${classId}`)
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .order("created_at", { ascending: false })
      .limit(20);
    readiness = {
      booked: userIds.length,
      withSubscription: withSub.size,
      disabled: disabled.size,
      ready: userIds.filter((id) => withSub.has(id) && !disabled.has(id)).length,
      recentCount: recent?.length ?? 0,
    };
    // #region agent log
    fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'post-fix',hypothesisId:'H8',location:'src/lib/push/push.functions.ts:audience',message:'class audience push readiness',data:{classId,audienceGoingBooked:userIds.length,withSubscription:[...withSub].length,disabledWodPublished:[...disabled].length,withoutSubscription:userIds.filter((id)=>!withSub.has(id)).length,readyToEnqueue:readiness.ready,recentWodNotices:(recent??[]).map((r)=>({userId:r.user_id,sent:!!r.sent_at,dedupe:r.dedupe_key,createdAt:r.created_at}))},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
  }
  let sent = 0;
  try {
    // WOD notices are queued for attendees, so flushing must process the shared queue, not only caller's user_id.
    sent = await sendPending();
  } catch (e) {
    // #region agent log
    fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'post-fix',hypothesisId:'H6',location:'src/lib/push/push.functions.ts:sendPending',message:'flushPush sendPending failed',data:{callerUserId:context.userId,error:e instanceof Error?e.message:String(e)},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    throw e;
  }
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'post-fix',hypothesisId:'H1',location:'src/lib/push/push.functions.ts:result',message:'flushPush result',data:{callerUserId:context.userId,sent,readiness},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  return { sent, readiness };
});
