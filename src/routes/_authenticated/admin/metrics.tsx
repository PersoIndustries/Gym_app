import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/metrics")({
  head: pageHead("Métricas", "Actividad y uso del box."),
  component: () => (
    <AppShell title="Métricas">
      <section className="rounded-xl border border-dashed border-border p-8 text-center">
        <h2 className="font-semibold">Próximamente</h2>
        <p className="mt-2 text-sm text-muted-foreground">Aquí verás métricas del box (asistencia, ocupación y uso). El contenido llegará en próximas actualizaciones.</p>
      </section>
    </AppShell>
  ),
});
