import { useQuery } from "@tanstack/react-query";
import { activitiesQuery, coachesQuery } from "@/lib/data/gym";
import { coachLabel } from "@/lib/access/coach";
import { ActivityMark } from "@/components/ActivityMark";
import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import type { BoxClass, MyEnrollment } from "@/lib/data/box";
import { INTENTS, INTENT_LABEL, atRisk, isFull, occupied, type Counts, type Intent } from "@/lib/access/attendance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CoachProfile } from "@/components/CoachProfile";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useSession } from "@/lib/auth/session";
import { isMyClass, classState, STATE_LABEL, STATE_STYLE, INTENT_STYLE } from "@/lib/access/class-state";

const fmt = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const mins = (c: BoxClass) => Math.round((new Date(c.ends_at).getTime() - new Date(c.starts_at).getTime()) / 60000);

/** manage: tarjeta de edición (toda clicable, sin botones de asistencia). */
export function ClassCard({ c, counts, mine, blockedReason, onIntent, onLeave, busy, coachAvatar, manage = false }: {
  c: BoxClass; counts: Counts; mine?: MyEnrollment | undefined; blockedReason?: string | undefined;
  onIntent: (i: Intent) => void; onLeave: () => void; busy?: boolean;
  coachAvatar?: string | null | undefined; manage?: boolean;
}) {
  const { user } = useSession();
  const { data: activities = [] } = useQuery(activitiesQuery(c.tenant_id));
  const activity = activities.find(a => a.id === c.activity_type_id);
  const { data: coaches = [] } = useQuery(coachesQuery(c.tenant_id));
  const coach = coachLabel(coaches, c.coach_id, c.coach_name);
  const cancelled = c.status === "cancelled";
  const state = classState(c);
  const past = state === "live" || state === "finished";
  const full = isFull(c, counts) && !mine;
  const risk = atRisk(c, counts);
  const disabled = busy || cancelled || past || !!blockedReason;
  const teaching = !!user?.id && c.coach_id === user.id;
  const my = isMyClass(mine);
  const wait = mine?.status === "waitlist";
  const statusBadge = wait ? "En espera" : past && my ? "✓ Fuiste" : null;
  const topBadges = teaching || !!statusBadge;
  const booked = occupied(counts);
  const belowMin = !cancelled && !past && booked < c.min_attendees;
  const plazas = (
    <span className="text-xs text-muted-foreground">
      <span className={cn(belowMin && "text-[color-mix(in_oklab,var(--muted-foreground)_62%,var(--destructive)_38%)]")}>{booked}</span>/{c.capacity}
    </span>
  );
  const tag = <span className={cn("pointer-events-none absolute right-0 top-0 rounded-bl-md rounded-tr-lg px-2 py-0.5 text-[11px] font-medium", STATE_STYLE[state])}>{STATE_LABEL[state]}</span>;
  const box = cn("relative overflow-hidden rounded-lg border border-border bg-card p-3", cancelled && "opacity-60");
  const timeCol = (
    <div className="w-12 shrink-0 text-center">
      <p className="font-display text-lg font-bold leading-none">{fmt(c.starts_at)}</p>
      <p className="mt-0.5 text-[10px] text-muted-foreground">{mins(c)} min</p>
    </div>
  );
  const mark = <ActivityMark url={activity?.logo_url} name={activity?.name ?? c.title} className="h-12 w-12 shrink-0" />;
  const alerts = <>
    {cancelled && c.cancelled_reason && <p className="mt-1.5 text-xs text-destructive">{c.cancelled_reason}</p>}
    {!cancelled && !past && risk && <p className="mt-1.5 flex items-start gap-1 text-xs text-warning"><AlertTriangle className="h-3 w-3 shrink-0" />Mínimo pendiente · revisión {c.cancel_hours_before} h antes</p>}
  </>;

  if (manage) return (
    <Link to="/class/$classId" params={{ classId: c.id }} className={cn(box, "block transition-colors hover:border-primary", teaching && "border-l-4 border-l-primary pt-5")}>
      {tag}
      {teaching && <span className="absolute left-0 top-0 rounded-br-md rounded-tl-lg bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">Impartes</span>}
      <div className="flex items-start gap-2.5">
        {timeCol}
        {mark}
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-lg font-bold leading-tight">{c.title}</p>
          <p className="mt-0.5">{plazas}</p>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            {c.coach_id || c.coach_name
              ? <><PersonAvatar name={coach ?? "Profesor"} url={coachAvatar} className="h-5 w-5" /><span className="truncate">{coach}</span></>
              : "Sin profesor"}
          </div>
        </div>
      </div>
      {alerts}
    </Link>
  );

  return (
    <div className={cn(box, "group", topBadges && "pt-5", my && (wait ? "border-warning/60 border-l-4 border-l-warning" : "border-primary/60 border-l-4 border-l-primary bg-primary/5"), !my && teaching && "border-l-4 border-l-secondary", past && !my && !teaching && "opacity-60")}>
      <Link to="/class/$classId" params={{ classId: c.id }} className="absolute inset-0 z-0" aria-label={`Abrir ${c.title}`} />
      {tag}
      <div className="pointer-events-none absolute left-0 top-0 flex max-w-[70%] flex-wrap gap-1">
        {teaching && <span className="rounded-br-md rounded-tl-lg bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">Impartes</span>}
        {statusBadge && <span className={cn("rounded-br-md px-2 py-0.5 text-[11px] font-semibold", !teaching && "rounded-tl-lg", wait ? "bg-warning/20 text-warning" : "bg-primary text-primary-foreground")}>{statusBadge}</span>}
      </div>
      <div className="pointer-events-none relative flex items-start gap-2.5">
        {timeCol}
        {mark}
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-lg font-bold leading-tight group-hover:text-primary">{c.title}</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="pointer-events-auto relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center">
              <CoachProfile id={c.coach_id} name={coach} avatar={coachAvatar} size="sm" />
            </span>
            {plazas}
            {!cancelled && !past && (
              <div className="pointer-events-auto relative z-10 flex shrink-0 gap-1">
                {INTENTS.map((i) => {
                  const selected = mine?.intent === i;
                  return (
                    <Button key={i} size="sm" variant="outline" aria-pressed={selected} disabled={busy || cancelled || past || (i === "going" && disabled && !selected)} onClick={() => selected ? onLeave() : onIntent(i)}
                      className={cn("h-7 px-2 text-xs font-medium", selected ? cn(INTENT_STYLE[i], "ring-1 ring-current") : "border-border bg-transparent text-muted-foreground")}>
                      {INTENT_LABEL[i]}{!mine && full && i === "going" ? " (espera)" : ""}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="pointer-events-none">{alerts}</div>
    </div>
  );
}
