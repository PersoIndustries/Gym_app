import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ensurePushServiceWorker, PUSH_SW } from "@/lib/pwa/install";
import { inboxSince } from "@/lib/access/notifications";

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

export async function pushEnabledHere(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration(PUSH_SW);
  return !!(await reg?.pushManager.getSubscription());
}

export async function enablePush(getKey: () => Promise<{ key: string }>) {
  if (!pushSupported()) throw new Error("Este navegador no admite avisos");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Has bloqueado los avisos. Actívalos en los ajustes del navegador.");
  await ensurePushServiceWorker();
  const reg = await navigator.serviceWorker.ready;
  const { key } = await getKey();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON();
  const p256dh = json.keys?.["p256dh"], auth = json.keys?.["auth"];
  if (!json.endpoint || !p256dh || !auth) throw new Error("No se pudo registrar este dispositivo");
  const { error } = await supabase.rpc("save_push_subscription", { _endpoint: json.endpoint, _p256dh: p256dh, _auth: auth });
  if (error) throw new Error(error.message);
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration(PUSH_SW);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  if (error) throw new Error(error.message);
  if (!(await sub.unsubscribe())) throw new Error("No se pudieron desactivar los avisos del navegador");
}

/** Sends the WOD notice now (at = null) or schedules it. Returns how many people were notified now. */
export async function notifyWod(classId: string, at: Date | null): Promise<number> {
  const { data, error } = await supabase.rpc("notify_wod", { _class: classId, _at: (at ? at.toISOString() : null) as string });
  if (error) throw new Error(error.message);
  return data ?? 0;
}

/** Sends the teacher's own message to the people going to a class. Returns how many people it was addressed to. */
export async function notifyClass(classId: string, message: string): Promise<number> {
  const { data, error } = await supabase.rpc("notify_class", { _class: classId, _message: message });
  if (error) throw new Error(error.message);
  return data ?? 0;
}

/** The person's notices of the last week for the bell, newest first. */
export const inboxQuery = (userId?: string) => queryOptions({
  queryKey: ["notice-inbox", userId], enabled: !!userId, refetchInterval: 60000, refetchOnWindowFocus: true,
  queryFn: async () => {
    if (!userId) return [];
    const { data, error } = await supabase.from("notifications").select("id,tenant_id,kind,title,body,url,read_at,created_at")
      .eq("user_id", userId).gte("created_at", inboxSince(new Date()).toISOString()).order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  },
});

/** Marks the given notices as read, or all of the person's notices when no list is given. */
export async function markNoticesRead(ids?: string[]) {
  const { error } = await supabase.rpc("mark_notifications_read", ids ? { _ids: ids } : {});
  if (error) throw new Error(error.message);
}
