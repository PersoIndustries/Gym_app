/** Operaciones de plataforma sobre Supabase (tenants, suscripciones, roadmap). Sin facturación: no hay tabla de invoices. */
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { discounted, getPlan, type SaasPlanId } from "@/lib/access/saas-plans";
import type { RoadmapItem, RoadmapStatus, TaskPriority, TenantRole } from "@/lib/domain/types";

export type TenantStatus = "active" | "trial" | "paused" | "cancelled";
export type SubBilling = "month" | "year";

export interface PlatformTenant {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  status: TenantStatus;
  members: number;
  plan_id: SaasPlanId | null;
  plan_label: string;
  billing: SubBilling | null;
  invite_code: string | null;
  owner_id: string | null;
  owner_name: string | null;
  created_at: string;
  trial_ends_on: string | null;
  discount_pct: number;
  monthly_cents: number;
}

export interface PlatformMember {
  id: string;
  user_id: string;
  role: TenantRole;
  status: string;
  name: string;
}

const STATUS_SET = new Set<TenantStatus>(["active", "trial", "paused", "cancelled"]);
const asStatus = (s: string): TenantStatus => (STATUS_SET.has(s as TenantStatus) ? (s as TenantStatus) : "active");
const asPlan = (id: string | null): SaasPlanId | null => {
  if (id === "starter" || id === "pro" || id === "elite") return id;
  return null;
};

/** Cuota mensual efectiva (anual prorrateada; descuento si aplica). */
export function monthlyCents(opts: {
  plan_id: SaasPlanId | null;
  billing: string | null;
  discount_pct: number;
  discount_until: string | null;
  now?: Date;
}) {
  if (!opts.plan_id) return 0;
  const plan = getPlan(opts.plan_id);
  const base = opts.billing === "year" ? Math.round((plan.year * 100) / 12) : plan.month * 100;
  const until = opts.discount_until ? new Date(opts.discount_until) : null;
  const now = opts.now ?? new Date();
  const pct = until && until < now ? 0 : opts.discount_pct;
  return discounted(base, pct);
}

/** MRR = suma de cuotas de boxes con estado active (trial/paused/cancelled no cuentan). */
export function computeMrr(tenants: Pick<PlatformTenant, "status" | "monthly_cents">[]) {
  return tenants.filter((t) => t.status === "active").reduce((a, t) => a + t.monthly_cents, 0);
}

export const fmtEUR = (c: number) => (c / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });

type SubRow = {
  plan_id: string;
  status: string;
  billing: string;
  trial_ends_on: string;
  discount_pct: number;
  discount_until: string | null;
  owner_id: string;
  saas_plans: { name: string; price_month_cents: number; price_year_cents: number } | null;
};

type TenantRow = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  status: string;
  created_at: string;
  tenant_invites: { code: string }[] | null;
  tenant_members: { count: number }[] | null;
  /** PostgREST: 1:1 puede venir como objeto; 1:n como array. */
  tenant_subscriptions: SubRow | SubRow[] | null;
};

function firstRel<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

function mapTenant(row: TenantRow, ownerName: string | null): PlatformTenant {
  const sub = firstRel(row.tenant_subscriptions);
  const plan_id = asPlan(sub?.plan_id ?? null);
  const billing = sub?.billing === "year" ? "year" : sub ? "month" : null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    city: row.city,
    status: asStatus(row.status),
    members: firstRel(row.tenant_members)?.count ?? 0,
    plan_id,
    plan_label: sub?.saas_plans?.name ?? (plan_id ? getPlan(plan_id).name : "—"),
    billing,
    invite_code: firstRel(row.tenant_invites)?.code ?? null,
    owner_id: sub?.owner_id ?? null,
    owner_name: ownerName,
    created_at: row.created_at.slice(0, 10),
    trial_ends_on: sub?.trial_ends_on ?? null,
    discount_pct: sub?.discount_pct ?? 0,
    monthly_cents: monthlyCents({
      plan_id,
      billing: sub?.billing ?? null,
      discount_pct: sub?.discount_pct ?? 0,
      discount_until: sub?.discount_until ?? null,
    }),
  };
}

export const platformTenantsQuery = () =>
  queryOptions({
    queryKey: ["platform-tenants"],
    queryFn: async (): Promise<PlatformTenant[]> => {
      const t = await supabase
        .from("tenants")
        .select(
          "id, name, slug, city, status, created_at, tenant_invites(code), tenant_members(count), tenant_subscriptions(plan_id, status, billing, trial_ends_on, discount_pct, discount_until, owner_id, saas_plans(name, price_month_cents, price_year_cents))",
        )
        .order("created_at");
      if (t.error) throw t.error;
      const rows = t.data as unknown as TenantRow[];
      const ownerIds = [...new Set(rows.map((r) => firstRel(r.tenant_subscriptions)?.owner_id).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ownerIds.length) {
        const p = await supabase.from("profiles").select("id, full_name").in("id", ownerIds);
        if (p.error) throw p.error;
        for (const row of p.data ?? []) names.set(row.id, row.full_name ?? "Sin nombre");
      }
      return rows.map((r) => {
        const ownerId = firstRel(r.tenant_subscriptions)?.owner_id;
        return mapTenant(r, ownerId ? (names.get(ownerId) ?? null) : null);
      });
    },
  });

export const platformMembersQuery = (tenantId: string | null) =>
  queryOptions({
    queryKey: ["platform-members", tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<PlatformMember[]> => {
      const m = await supabase.from("tenant_members").select("id, user_id, role, status").eq("tenant_id", tenantId!).order("created_at");
      if (m.error) throw m.error;
      const ids = m.data.map((x) => x.user_id);
      const names = new Map<string, string>();
      if (ids.length) {
        const p = await supabase.from("profiles").select("id, full_name").in("id", ids);
        if (p.error) throw p.error;
        for (const row of p.data ?? []) names.set(row.id, row.full_name ?? "Sin nombre");
      }
      return m.data.map((x) => ({
        id: x.id,
        user_id: x.user_id,
        role: x.role as TenantRole,
        status: x.status,
        name: names.get(x.user_id) ?? "Sin nombre",
      }));
    },
  });

export async function createPlatformTenant(input: { name: string; city: string; code: string; requires_approval: boolean }) {
  const slug = input.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const r = await supabase.rpc("create_tenant", {
    _name: input.name,
    _slug: slug,
    _city: input.city,
    _code: input.code,
    _requires_approval: input.requires_approval,
  });
  if (r.error) throw r.error;
}

/** Borrado irreversible del box (cascada). Staff de plataforma vía RLS. */
export async function deletePlatformTenant(id: string) {
  const r = await supabase.from("tenants").delete().eq("id", id).select("id");
  if (r.error) throw new Error(r.error.message || "No se pudo eliminar el gimnasio");
  if (!r.data?.length) throw new Error("No se pudo eliminar el gimnasio");
}

export type PlatformUserGym = {
  member_id: string;
  tenant_id: string;
  tenant_name: string;
  role: TenantRole;
  status: string;
};

export type PlatformUser = {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  gyms: PlatformUserGym[];
};

/** Usuarios globales (perfil + email + boxes). Solo Super Admin vía RPC. */
export const platformUsersQuery = () =>
  queryOptions({
    queryKey: ["platform", "users"],
    queryFn: async (): Promise<PlatformUser[]> => {
      const r = await supabase.rpc("platform_list_users");
      if (r.error) throw r.error;
      return (r.data ?? []).map((row) => {
        const gymsRaw = Array.isArray(row.gyms) ? row.gyms : [];
        const gyms: PlatformUserGym[] = gymsRaw
          .map((g) => {
            if (!g || typeof g !== "object") return null;
            const o = g as Record<string, unknown>;
            const role = o["role"];
            if (role !== "athlete" && role !== "coach" && role !== "admin") return null;
            return {
              member_id: String(o["member_id"] ?? ""),
              tenant_id: String(o["tenant_id"] ?? ""),
              tenant_name: String(o["tenant_name"] ?? "Box"),
              role,
              status: String(o["status"] ?? "active"),
            };
          })
          .filter((x): x is PlatformUserGym => !!x && !!x.member_id);
        return {
          id: row.id,
          full_name: row.full_name,
          email: row.email,
          created_at: row.created_at,
          last_sign_in_at: row.last_sign_in_at,
          gyms,
        };
      });
    },
  });

/** Quitar socio de un box (RLS: Super Admin). Falla si es el único admin activo. */
export async function platformRemoveMembership(memberId: string) {
  const r = await supabase.from("tenant_members").delete().eq("id", memberId).select("id");
  if (r.error) throw new Error(r.error.message || "No se pudo quitar del gimnasio");
  if (!r.data?.length) throw new Error("No se pudo quitar del gimnasio");
}

/** Borra la cuenta (auth + perfil en cascada). Solo Super Admin. */
export async function platformDeleteUser(userId: string) {
  const r = await supabase.rpc("platform_delete_user", { _user: userId });
  if (r.error) throw new Error(r.error.message || "No se pudo eliminar el usuario");
}

const PRIO_TO_N: Record<TaskPriority, number> = { low: 1, medium: 2, high: 3, urgent: 4 };
const N_TO_PRIO = (n: number): TaskPriority => (n >= 4 ? "urgent" : n === 3 ? "high" : n === 1 ? "low" : "medium");

function mapRoadmap(row: { id: string; title: string; description: string | null; status: RoadmapStatus; sort_order: number; priority: number }): RoadmapItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    status: row.status,
    sort_order: row.sort_order,
    priority: N_TO_PRIO(row.priority),
    tags: [],
    notes: "",
  };
}

export const roadmapQuery = () =>
  queryOptions({
    queryKey: ["roadmap-items"],
    queryFn: async () => {
      const r = await supabase.from("roadmap_items").select("id, title, description, status, sort_order, priority").order("sort_order");
      if (r.error) throw r.error;
      return r.data.map(mapRoadmap);
    },
  });

export async function saveRoadmapItem(item: RoadmapItem) {
  const row = {
    title: item.title,
    description: item.description || null,
    status: item.status,
    sort_order: item.sort_order,
    priority: PRIO_TO_N[item.priority ?? "medium"],
  };
  const exists = await supabase.from("roadmap_items").select("id").eq("id", item.id).maybeSingle();
  if (exists.error) throw exists.error;
  const r = exists.data
    ? await supabase.from("roadmap_items").update(row).eq("id", item.id)
    : await supabase.from("roadmap_items").insert({ id: item.id, ...row });
  if (r.error) throw r.error;
}

export async function deleteRoadmapItem(id: string) {
  const r = await supabase.from("roadmap_items").delete().eq("id", id);
  if (r.error) throw r.error;
}
