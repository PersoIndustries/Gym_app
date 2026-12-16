import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/plans")({
  head: pageHead("Cuotas y códigos", "Cuotas de Meowscle: acceso, reservas, clases y códigos de entrada del gimnasio."),
  component: () => <Navigate to="/admin/settings" search={{ tab: "cuotas" }} />,
});
