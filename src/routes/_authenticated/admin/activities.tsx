import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/activities")({
  head: pageHead("Actividades", "Actividades del box, modos y logos."),
  component: () => <Navigate to="/admin/settings" search={{ tab: "actividades" }} />,
});
