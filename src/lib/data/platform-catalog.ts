/** Catálogo de actividades Meowscle y changelog de plataforma. */
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ActivityMode } from "@/lib/brand/activities";
import { FALLBACK_ACTIVITY_CATALOG } from "@/lib/brand/activities";
import { assertOk, result } from "./gym";

export type PlatformActivity = {
  id: string;
  name: string;
  mode: ActivityMode;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type PlatformChangelogEntry = {
  id: string;
  version: string;
  released_on: string;
  title: string;
  body: string;
  published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

const asMode = (m: string): ActivityMode =>
  m === "wod" || m === "cardio" || m === "studio" || m === "open" ? m : "wod";

/** Catálogo activo para onboarding / filtros (RPC; fallback local si falla). */
export const activityCatalogQuery = () =>
  queryOptions({
    queryKey: ["platform", "activity-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("activity_catalog");
      if (error || !data?.length) return [...FALLBACK_ACTIVITY_CATALOG];
      return data.map((r) => ({ name: r.name, mode: asMode(r.mode) }));
    },
    staleTime: 60_000,
  });

/** Filas completas para la consola (incluye inactivas). */
export const platformActivitiesAdminQuery = () =>
  queryOptions({
    queryKey: ["platform", "activity-catalog", "admin"],
    queryFn: async (): Promise<PlatformActivity[]> => {
      const rows = result(
        await supabase
          .from("platform_activity_catalog")
          .select("*")
          .order("sort_order")
          .order("name"),
      ) as PlatformActivity[];
      return rows.map((r) => ({ ...r, mode: asMode(r.mode) }));
    },
  });

export async function savePlatformActivity(input: {
  id?: string | null;
  name: string;
  mode: ActivityMode;
  active: boolean;
  sort_order: number;
}) {
  const name = input.name.trim();
  if (!name) throw new Error("Pon un nombre");
  const row = { name, mode: input.mode, active: input.active, sort_order: input.sort_order, updated_at: new Date().toISOString() };
  if (input.id) assertOk(await supabase.from("platform_activity_catalog").update(row).eq("id", input.id));
  else assertOk(await supabase.from("platform_activity_catalog").insert(row));
}

export async function deletePlatformActivity(id: string) {
  assertOk(await supabase.from("platform_activity_catalog").delete().eq("id", id));
}

export const platformChangelogQuery = (includeDrafts = true) =>
  queryOptions({
    queryKey: ["platform", "changelog", includeDrafts],
    queryFn: async (): Promise<PlatformChangelogEntry[]> => {
      let q = supabase.from("platform_changelog").select("*").order("released_on", { ascending: false }).order("created_at", { ascending: false }).limit(200);
      if (!includeDrafts) q = q.eq("published", true);
      return result(await q) as PlatformChangelogEntry[];
    },
  });

export async function saveChangelogEntry(input: {
  id?: string | null;
  version: string;
  released_on: string;
  title: string;
  body: string;
  published: boolean;
}) {
  const version = input.version.trim();
  const title = input.title.trim();
  if (!version) throw new Error("Indica la versión (semver)");
  if (!title) throw new Error("Pon un título");
  const row = {
    version,
    released_on: input.released_on,
    title,
    body: input.body.trim(),
    published: input.published,
    updated_at: new Date().toISOString(),
  };
  if (input.id) assertOk(await supabase.from("platform_changelog").update(row).eq("id", input.id));
  else {
    const { data: { user } } = await supabase.auth.getUser();
    assertOk(await supabase.from("platform_changelog").insert({ ...row, created_by: user?.id ?? null }));
  }
}

export async function deleteChangelogEntry(id: string) {
  assertOk(await supabase.from("platform_changelog").delete().eq("id", id));
}
