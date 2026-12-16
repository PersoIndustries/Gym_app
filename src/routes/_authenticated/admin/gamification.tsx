import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/gamification")({
  head: pageHead("Gamificación", "Retos, puntos y recompensas del box."),
  component: () => (
    <AppShell title="Gamificación">
      <section className="rounded-xl border border-dashed border-border p-8 text-center">
        <h2 className="font-semibold">Próximamente</h2>
        <p className="mt-2 text-sm text-muted-foreground">Aquí configurarás retos, puntos y recompensas del box. El contenido llegará en próximas actualizaciones.</p>
      </section>
    </AppShell>
  ),
});
