import { createFileRoute, Link } from "@tanstack/react-router";
import { LayoutGrid, CalendarCog, BarChart3, DoorOpen, Settings, Ticket, Trophy, Users, Palmtree, Megaphone, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { hasClassManagement, type Permission } from "@/lib/access/permissions";
import { settingsQuery } from "@/lib/data/box";
import { AppShell } from "@/components/layout/AppShell";
import { HelpInbox } from "@/components/admin/BoxSettings";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/")({ head: pageHead("Gestión", "Gestión del box."), component: AdminHome });

type Tile = { to: string; t: string; d: string; icon: typeof Users; show: (can: (p: Permission) => boolean, facilitiesOn: boolean) => boolean };

function AdminHome() {
  const { role, tenantId, can } = useSession();
  const admin = role === "admin";
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const facilitiesOn = !!settings?.facilities_enabled;
  const all: Tile[] = [
    { to: "/admin/classes", t: "Clases", d: "Horarios y WOD", icon: CalendarCog, show: (c) => hasClassManagement(c) || c("class_templates.manage") || c("settings.manage") },
    { to: "/admin/members", t: "Socios", d: can("members.manage_quotas") || can("members.manage_roles") ? "Roles y cuotas" : "Listado", icon: Users, show: (c) => c("members.view") },
    { to: "/admin/codes", t: "Códigos", d: "Invitaciones", icon: Ticket, show: (c) => c("invites.manage") },
    { to: "/admin/gym-calendar", t: "Calendario", d: "Cierres e inicio de semana", icon: Palmtree, show: (c) => c("closures.manage") || c("settings.manage") },
    { to: "/events", t: "Eventos", d: can("events.approve") ? "Carreras y solicitudes" : "Proponer eventos", icon: Trophy, show: (c) => c("events.manage") || c("events.approve") },
    { to: "/admin/spaces", t: "Espacios", d: "Salas, pistas y reservas", icon: DoorOpen, show: (c, on) => c("rooms.manage") || c("facilities.manage") || c("facilities.approve") || on },
    { to: "/admin/agenda", t: "Agenda", d: "Clases por espacio", icon: LayoutGrid, show: (c) => c("rooms.view") || c("rooms.manage") },
    { to: "/admin/notifications", t: "Notificaciones", d: "Comunicados a socios", icon: Megaphone, show: (c) => c("announcements.send") },
    { to: "/admin/settings", t: "Ajustes", d: "Marca, actividades, roles y cuotas", icon: Settings, show: (c) => c("settings.manage") || c("levels.manage") || c("brand.manage") || c("activities.manage") || c("roles.manage") || c("plans.manage") },
    { to: "/admin/metrics", t: "Métricas", d: "Actividad del box", icon: BarChart3, show: (c) => c("settings.manage") || role === "admin" },
    { to: "/admin/gamification", t: "Gamificación", d: "Retos y recompensas", icon: Sparkles, show: (c) => c("settings.manage") || role === "admin" },
  ];
  const items = all.filter((i) => i.show(can, facilitiesOn));
  return (
    <AppShell title="Gestión del box">
      <div className="grid grid-cols-2 gap-3">
        {items.map(({ to, t, d, icon: I }) => (
          <Link
            key={to}
            to={to}
            className="flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <I className="h-4 w-4 text-primary" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold leading-tight">{t}</span>
              <span className="block truncate text-xs text-muted-foreground">{d}</span>
            </span>
          </Link>
        ))}
      </div>
      {admin ? <HelpInbox /> : <p className="mt-6 text-sm text-muted-foreground">Los tiles que ves dependen de los permisos de tu rol. Si falta alguna sección, pídesela al admin del box.</p>}
    </AppShell>
  );
}
