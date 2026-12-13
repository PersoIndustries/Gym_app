import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";

/** Alta pública cerrada: el wizard se sustituye por contacto; el alta real queda en la consola de plataforma. */
export const Route = createFileRoute("/empezar")({
  validateSearch: (s: Record<string, unknown>): { plan?: string } =>
    ["starter", "pro", "elite"].includes(String(s["plan"])) ? { plan: String(s["plan"]) } : {},
  head: pageHead("Contacto", "Solicita el alta de tu gimnasio en Meowscle."),
  component: () => <Navigate to="/contacto" replace />,
});
