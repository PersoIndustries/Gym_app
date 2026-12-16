import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/brand")({
  head: pageHead("Tu marca", "Logo y tema del box."),
  component: () => <Navigate to="/admin/settings" search={{ tab: "marca" }} />,
});
