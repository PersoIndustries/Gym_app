import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Members and coaches receive only visible announcements (RLS); the gym administration receives all of them. */
export const announcementsQuery = (tenant: string | null) => queryOptions({
  queryKey: ["announcements", tenant], enabled: !!tenant,
  queryFn: async () => {
    if (!tenant) return [];
    const { data, error } = await supabase.from("gym_announcements").select("id,title,body,author_name,audience,reachable,created_at,visible_until,hidden_at").eq("tenant_id", tenant).order("created_at", { ascending: false }).limit(30);
    if (error) throw new Error(error.message);
    return data;
  },
});

/** Sends a notice to every active member of the gym (admin only, enforced in SQL). `until` is the last day it shows on the home screen. */
export async function sendAnnouncement(tenant: string, title: string, body: string, until: string) {
  const { data, error } = await supabase.rpc("send_announcement", { _tenant: tenant, _title: title, _body: body, _until: until });
  if (error) throw new Error(error.message);
  const r = (data ?? {}) as { audience?: number; reachable?: number };
  return { audience: r.audience ?? 0, reachable: r.reachable ?? 0 };
}

/** Hides, shows again or changes the last visible day of a sent announcement (admin only, enforced in SQL). */
export async function setAnnouncementVisibility(id: string, hidden: boolean, until?: string) {
  const { error } = await supabase.rpc("set_announcement_visibility", { _id: id, _hidden: hidden, ...(until ? { _until: until } : {}) });
  if (error) throw new Error(error.message);
}
