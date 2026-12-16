import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/roles")({
  head: pageHead("Roles y permisos", "Roles personalizados del equipo y sus permisos."),
  component: () => <Navigate to="/admin/settings" search={{ tab: "roles" }} />,
});
