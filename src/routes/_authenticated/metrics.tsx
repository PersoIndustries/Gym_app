import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { computeMrr, fmtEUR, platformTenantsQuery } from "@/lib/data/platform";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/metrics")({ head: pageHead("Métricas", "Métricas de negocio de la plataforma."), component: Metrics });

function Metrics() {
  const { platformRole, loading } = useSession();
  const { data: tenants = [], isLoading, error } = useQuery(platformTenantsQuery());
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;

  const mrr = computeMrr(tenants);
  const active = tenants.filter((t) => t.status === "active");
  const trial = tenants.filter((t) => t.status === "trial");
  const members = tenants.reduce((a, t) => a + t.members, 0);
  const kpis: [string, string, string?][] = [
    ["MRR", fmtEUR(mrr)],
    ["ARR estimado", fmtEUR(mrr * 12)],
    ["Ingreso medio por box activo", fmtEUR(active.length ? Math.round(mrr / active.length) : 0)],
    ["Gimnasios", String(tenants.length), `${active.length} activos · ${trial.length} en prueba`],
    ["Socios en la red", members.toLocaleString("es-ES")],
  ];

  return (
    <ConsoleShell title="Métricas" subtitle="Datos reales de suscripciones y miembros (sin facturación SaaS aún)">
      {error && <p className="mb-4 text-sm text-destructive">{error instanceof Error ? error.message : "Error al cargar"}</p>}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        {kpis.map(([l, v, s]) => (
          <div key={l} className="rounded-xl border border-border bg-card min-w-0 p-4 sm:p-5">
            <p className="text-sm text-muted-foreground">{l}</p>
            <p className="mt-1 truncate font-display text-xl font-bold sm:text-2xl">{isLoading ? "…" : v}</p>
            {s && <p className="text-xs text-muted-foreground">{s}</p>}
          </div>
        ))}
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Reservas, ocupación y cobros no aparecen aquí: requieren agregados cross-tenant o tabla de facturas (aún no en el esquema).
      </p>
      <section className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Box</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead className="text-right">Socios</TableHead>
              <TableHead className="text-right">Cuota/mes</TableHead>
              <TableHead className="text-right">€ por socio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tenants.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="font-medium">{t.name}</TableCell>
                <TableCell>
                  <Badge variant={t.status === "active" ? "default" : t.status === "trial" ? "secondary" : "outline"}>{t.status}</Badge>
                </TableCell>
                <TableCell>
                  {t.plan_label}
                  {t.billing === "year" ? " · anual" : ""}
                </TableCell>
                <TableCell className="text-right">{t.members}</TableCell>
                <TableCell className="text-right">{fmtEUR(t.monthly_cents)}</TableCell>
                <TableCell className="text-right">{fmtEUR(Math.round(t.monthly_cents / Math.max(1, t.members)))}</TableCell>
              </TableRow>
            ))}
            {!isLoading && tenants.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">
                  No hay gimnasios.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </ConsoleShell>
  );
}
