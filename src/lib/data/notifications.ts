import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const noticePrefsQuery = (userId?: string) => queryOptions({
  queryKey: ["notice-prefs", userId], enabled: !!userId,
  queryFn: async () => {
    if (!userId) return [];
    const { data, error } = await supabase.from("notification_prefs").select("disabled").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(error.message);
    return data?.disabled ?? [];
  },
});

export async function saveNoticePrefs(userId: string, disabled: string[]) {
  const { error } = await supabase.from("notification_prefs").upsert({ user_id: userId, disabled });
  if (error) throw new Error(error.message);
}

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const SW = "/push-sw.js";

export async function pushEnabledHere(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration(SW);
  return !!(await reg?.pushManager.getSubscription());
}

export async function enablePush(getKey: () => Promise<{ key: string }>) {
  if (!pushSupported()) throw new Error("Este navegador no admite avisos");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Has bloqueado los avisos. Actívalos en los ajustes del navegador.");
  const reg = await navigator.serviceWorker.register(SW);
  await navigator.serviceWorker.ready;
  const { key } = await getKey();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON();
  const p256dh = json.keys?.["p256dh"], auth = json.keys?.["auth"];
  if (!json.endpoint || !p256dh || !auth) throw new Error("No se pudo registrar este dispositivo");
  const { error } = await supabase.rpc("save_push_subscription", { _endpoint: json.endpoint, _p256dh: p256dh, _auth: auth });
  if (error) throw new Error(error.message);
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration(SW);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  if (error) throw new Error(error.message);
  if (!(await sub.unsubscribe())) throw new Error("No se pudieron desactivar los avisos del navegador");
}

/** Sends the WOD notice now (at = null) or schedules it. Returns how many people were notified now. */
export async function notifyWod(classId: string, at: Date | null): Promise<number> {
  const { data, error } = await supabase.rpc("notify_wod", { _class: classId, _at: (at ? at.toISOString() : null) as string });
  // #region agent log
  fetch('http://127.0.0.1:7364/ingest/d0235065-e337-40ce-b73f-66ddc4547e1c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'01314c'},body:JSON.stringify({sessionId:'01314c',runId:'wod-notice-debug',hypothesisId:'H2',location:'src/lib/data/notifications.ts:56',message:'notify_wod RPC result',data:{classId,scheduledAt:at?at.toISOString():null,hasError:!!error,errorMessage:error?.message??null,returnedCount:data??0},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  if (error) throw new Error(error.message);
  return data ?? 0;
}
