import { useEffect } from "react";
import { createFileRoute, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { isBoxStaff, useSession } from "@/lib/auth/session";
import { hasClassManagement, type Permission } from "@/lib/access/permissions";

// Guard de UI. La seguridad real la aplican las políticas RLS por tenant.
const ROUTE_PERMS: { path: string; check: (can: (p: Permission) => boolean) => boolean }[] = [
  { path: "/admin/plans", check: (can) => can("plans.manage") },
  { path: "/admin/gym-calendar", check: (can) => can("closures.manage") || can("settings.manage") },
  { path: "/admin/roles", check: (can) => can("roles.manage") },
  { path: "/admin/codes", check: (can) => can("invites.manage") },
  { path: "/admin/brand", check: (can) => can("brand.manage") },
  { path: "/admin/activities", check: (can) => can("activities.manage") },
  { path: "/admin/notifications", check: (can) => can("announcements.send") },
  { path: "/admin/settings", check: (can) => can("settings.manage") || can("levels.manage") || can("brand.manage") || can("activities.manage") || can("roles.manage") || can("plans.manage") },
  { path: "/admin/rooms", check: (can) => can("rooms.view") || can("rooms.manage") },
  { path: "/admin/spaces", check: (can) => can("rooms.view") || can("rooms.manage") || can("facilities.manage") || can("facilities.approve") },
  { path: "/admin/agenda", check: (can) => can("rooms.view") || can("rooms.manage") },
  { path: "/admin/metrics", check: (can) => can("members.view_metrics") },
  { path: "/admin/gamification", check: (can) => can("settings.manage") },
  { path: "/admin/classes", check: (can) => hasClassManagement(can) || can("class_templates.manage") || can("settings.manage") },
  { path: "/admin/members", check: (can) => can("members.view") },
];

export const Route = createFileRoute("/_authenticated/admin")({ component: AdminLayout });
function AdminLayout() {
  const { role, realRole, boxMode, setBoxMode, loading, can } = useSession();
  const restore = !loading && !isBoxStaff(role) && isBoxStaff(realRole ?? "athlete") && boxMode === "athlete";
  useEffect(() => { if (restore) setBoxMode("staff"); }, [restore, setBoxMode]);
  const { pathname } = useLocation();
  if (loading || restore) return null;
  if (!isBoxStaff(role)) return <Navigate to="/dashboard" />;
  const blocked = ROUTE_PERMS.find((r) => pathname.startsWith(r.path) && !r.check(can));
  if (blocked) return <Navigate to="/admin" />;
  return <Outlet />;
}
