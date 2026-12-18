import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { usageLevel, usagePct, type UsageLevel } from "@/lib/access/usage-metrics";
import { cn } from "@/lib/utils";

export interface Serie { key: string; label: string; color: string; kind?: "bar" | "line"; stack?: string }

/** Gráfica temporal compartida por las métricas de plataforma; barras y líneas con los colores del tema. */
export function SeriesChart({ title, hint, data, xKey, series, empty }: { title: string; hint?: string; data: Record<string, string | number>[]; xKey: string; series: Serie[]; empty?: string }) {
  const config: ChartConfig = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }]));
  const hasData = data.some((row) => series.some((s) => Number(row[s.key] ?? 0) > 0));
  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h3 className="font-display text-base font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      {hasData ? (
        <ChartContainer config={config} className="mt-3 aspect-auto h-56 w-full">
          <ComposedChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            {series.map((s) =>
              s.kind === "line" ? (
                <Line key={s.key} dataKey={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={false} />
              ) : (
                <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} radius={3} {...(s.stack ? { stackId: s.stack } : {})} />
              ),
            )}
          </ComposedChart>
        </ChartContainer>
      ) : (
        <p className="mt-3 flex h-56 items-center justify-center text-center text-sm text-muted-foreground">{empty ?? "Sin datos en este periodo."}</p>
      )}
    </section>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-5">
      <p className="text-sm leading-snug text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
      {sub && <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{sub}</p>}
    </div>
  );
}

const LEVEL_BAR: Record<UsageLevel, string> = { ok: "bg-primary", warn: "bg-chart-3", full: "bg-destructive", unlimited: "bg-muted-foreground" };
const LEVEL_TEXT: Record<UsageLevel, string> = { ok: "Con margen", warn: "Cerca del tope", full: "En el tope", unlimited: "Sin tope" };

/** Consumo frente a un tope: barra, porcentaje y estado (aviso desde el 80 %). */
export function UsageBar({ label, used, max, format, note }: { label: string; used: number; max: number | null; format?: (n: number) => string; note?: string }) {
  const level = usageLevel(used, max);
  const pct = usagePct(used, max);
  const f = format ?? ((n: number) => n.toLocaleString("es-ES"));
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 text-sm">
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0 font-medium tabular-nums">{f(used)}{max !== null ? ` / ${f(max)}` : ""}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className={cn("h-full rounded-full", LEVEL_BAR[level])} style={{ width: `${max === null ? 0 : Math.max(pct, used > 0 ? 2 : 0)}%` }} />
      </div>
      <p className={cn("mt-1 text-xs", level === "full" ? "text-destructive" : "text-muted-foreground")}>
        {LEVEL_TEXT[level]}{max !== null ? ` · ${pct} %` : ""}{note ? ` · ${note}` : ""}
      </p>
    </div>
  );
}
