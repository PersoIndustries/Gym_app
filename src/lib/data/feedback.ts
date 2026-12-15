/** Feedback de plataforma (ideas / fallos) vía RPC + lectura admin. */
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { assertOk, result } from "./gym";
import type { FeedbackKind, FeedbackStatus } from "@/lib/access/feedback";
import { feedbackFormError } from "@/lib/access/feedback";

export type AppFeedback = {
  id: string;
  user_id: string;
  tenant_id: string | null;
  kind: FeedbackKind;
  title: string;
  body: string;
  status: FeedbackStatus;
  app_version: string | null;
  created_at: string;
};

export type AppFeedbackRow = AppFeedback & {
  author_name: string;
  tenant_name: string | null;
};

export async function submitAppFeedback(input: {
  title: string;
  body: string;
  kind: FeedbackKind;
  tenantId?: string | null;
  appVersion?: string | null;
}) {
  const err = feedbackFormError(input.title, input.body, input.kind);
  if (err) throw new Error(err);
  const ver = input.appVersion?.trim() ? input.appVersion.trim().slice(0, 80) : null;
  assertOk(await supabase.rpc("submit_app_feedback", {
    _title: input.title.trim(),
    _body: input.body.trim(),
    _kind: input.kind,
    ...(input.tenantId ? { _tenant_id: input.tenantId } : {}),
    ...(ver ? { _app_version: ver } : {}),
  }));
}

export const appFeedbackQuery = (enabled = true) =>
  queryOptions({
    queryKey: ["platform", "app-feedback"],
    enabled,
    queryFn: async (): Promise<AppFeedbackRow[]> => {
      const rows = result(await supabase.from("app_feedback").select("*").order("created_at", { ascending: false }).limit(300)) as AppFeedback[];
      const userIds = [...new Set(rows.map((r) => r.user_id))];
      const tenantIds = [...new Set(rows.map((r) => r.tenant_id).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      const tenants = new Map<string, string>();
      if (userIds.length) {
        const p = await supabase.from("profiles").select("id, full_name").in("id", userIds);
        for (const row of p.data ?? []) names.set(row.id, row.full_name ?? "Sin nombre");
      }
      if (tenantIds.length) {
        const t = await supabase.from("tenants").select("id, name").in("id", tenantIds);
        for (const row of t.data ?? []) tenants.set(row.id, row.name);
      }
      return rows.map((r) => ({
        ...r,
        kind: r.kind as FeedbackKind,
        status: r.status as FeedbackStatus,
        author_name: names.get(r.user_id) ?? "Usuario",
        tenant_name: r.tenant_id ? tenants.get(r.tenant_id) ?? null : null,
      }));
    },
  });

export async function setAppFeedbackStatus(id: string, status: FeedbackStatus) {
  assertOk(await supabase.from("app_feedback").update({ status }).eq("id", id));
}

export async function deleteAppFeedback(id: string) {
  assertOk(await supabase.from("app_feedback").delete().eq("id", id));
}
