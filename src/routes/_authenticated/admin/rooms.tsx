import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";

type Search = { tab?: string };

export const Route = createFileRoute("/_authenticated/admin/rooms")({
  validateSearch: (s: Record<string, unknown>): Search => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  head: pageHead("Espacios", "Salas y agenda del box."),
  component: RoomsRedirect,
});

function RoomsRedirect() {
  const { tab } = Route.useSearch();
  if (tab === "schedule") return <Navigate to="/admin/agenda" />;
  if (tab === "config") return <Navigate to="/admin/spaces" search={{ tab: "espacios" }} />;
  return <Navigate to="/admin/spaces" />;
}
