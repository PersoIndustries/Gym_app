import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { BoxSettings, BrandSettings } from "@/components/admin/BoxSettings";
import { RolesPanel } from "@/components/admin/RolesPanel";
import { PlansPanel } from "@/components/admin/PlansPanel";
import { ActivityLogos } from "@/components/ActivityLogos";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/lib/auth/session";
import type { Permission } from "@/lib/access/permissions";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

const TAB_DEFS = [
  { id: "general", label: "General", check: (can: (p: Permission) => boolean) => can("settings.manage") || can("levels.manage") },
  { id: "marca", label: "Tu marca", check: (can: (p: Permission) => boolean) => can("brand.manage") },
  { id: "actividades", label: "Actividades", check: (can: (p: Permission) => boolean) => can("activities.manage") },
  { id: "roles", label: "Roles", check: (can: (p: Permission) => boolean) => can("roles.manage") },
  { id: "cuotas", label: "Cuotas", check: (can: (p: Permission) => boolean) => can("plans.manage") },
] as const;

type TabId = (typeof TAB_DEFS)[number]["id"];
type Search = { tab?: string };

export const Route = createFileRoute("/_authenticated/admin/settings")({
  validateSearch: (s: Record<string, unknown>): Search => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  head: pageHead("Ajustes", "Marca, actividades, roles y cuotas del box."),
  component: SettingsPage,
});

function SettingsPage() {
  const { can } = useSession();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const available = TAB_DEFS.filter((t) => t.check(can));
  const tab: TabId = available.some((t) => t.id === search.tab) ? (search.tab as TabId) : (available[0]?.id ?? "general");

  if (!available.length) {
    return <AppShell title="Ajustes"><p className="text-sm text-muted-foreground">No tienes permiso para ver estos ajustes.</p></AppShell>;
  }

  return (
    <AppShell title="Ajustes">
      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v } })}>
        <TabsList className={cn("mb-5 flex h-auto w-full flex-wrap justify-start gap-1")}>
          {available.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
        </TabsList>
        {available.some((t) => t.id === "general") && <TabsContent value="general"><BoxSettings /></TabsContent>}
        {available.some((t) => t.id === "marca") && <TabsContent value="marca"><BrandSettings /></TabsContent>}
        {available.some((t) => t.id === "actividades") && <TabsContent value="actividades"><ActivityLogos /></TabsContent>}
        {available.some((t) => t.id === "roles") && <TabsContent value="roles"><RolesPanel /></TabsContent>}
        {available.some((t) => t.id === "cuotas") && <TabsContent value="cuotas"><PlansPanel /></TabsContent>}
      </Tabs>
    </AppShell>
  );
}
