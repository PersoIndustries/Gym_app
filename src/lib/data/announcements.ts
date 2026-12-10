import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const announcementsQuery = (tenant: string | null) => queryOptions({
  queryKey: ["announcements", tenant], enabled: !!tenant,
  queryFn: async () => {
    if (!tenant) return [];
    const { data, error } = await supabase.from("gym_announcements").select("id,title,body,author_name,audience,reachable,created_at").eq("tenant_id", tenant).order("created_at", { ascending: false }).limit(30);
    if (error) throw new Error(error.message);
    return data;
  },
});

/** Sends a notice to every active member of the gym (admin only, enforced in SQL). */
export async function sendAnnouncement(tenant: string, title: string, body: string) {
  const { data, error } = await supabase.rpc("send_announcement", { _tenant: tenant, _title: title, _body: body });
  if (error) throw new Error(error.message);
  const r = (data ?? {}) as { audience?: number; reachable?: number };
  return { audience: r.audience ?? 0, reachable: r.reachable ?? 0 };
}

/** Announcements stay on the member's home for a week. */
export const isRecentAnnouncement = (createdAt: string, now = Date.now()) => now - new Date(createdAt).getTime() < 7 * 864e5;
