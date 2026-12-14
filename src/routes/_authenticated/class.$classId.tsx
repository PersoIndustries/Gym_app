import { SocialPhoto } from "@/components/SocialPhoto";
import { ClassNotice } from "@/components/ClassNotice";
import { DeleteClass } from "@/components/DeleteClass";
import { useServerFn } from "@tanstack/react-start";
import { flushPush } from "@/lib/push/push.functions";
import { facilitiesQuery } from "@/lib/data/facilities";
import { MapPin } from "lucide-react";
import { visibleWorkoutPhases } from "@/lib/access/content";
import { CoachProfile } from "@/components/CoachProfile";
import { ActivityMark } from "@/components/ActivityMark";
import { ClassSessionPanel } from "@/components/ClassSessionPanel";
import { IntentSwitch } from "@/components/IntentSwitch";
import { activityMode, MODE_LABEL } from "@/lib/brand/activities";
import { canShareClass } from "@/lib/media/images";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GripVertical, ArrowLeft, Check, ClipboardPaste, Copy, CopyPlus, Eye, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BLOCKS, classDetailQuery, exercisesQuery, myRmsQuery, settingsQuery, updateClass, updatePhases, deletePhase, deleteWod, deleteGroupItems, groupTitle, FORMAT_LABEL, type WodGroup, type GroupFormat, addWod, addAttendee, addClassGuest, removeClassGuest, markAttendee, saveRm, copyClassSetup, reorderWod, pasteClassSetup, hasClassClipboard, clipboardTitle, applyClassContentToSameActivityDay, countSameActivityDayPeers, type WodItem, type Phase } from "@/lib/data/box";
import { coachesQuery, membersQuery, activitiesQuery, myPlanQuery, healthNotesQuery } from "@/lib/data/gym";
import { useMonthUsage } from "@/lib/data/use-month-usage";
import { HealthBadge } from "@/components/HealthBadge";
import { coachLabel } from "@/lib/access/coach";
import { classState, STATE_LABEL, STATE_STYLE, INTENT_STYLE } from "@/lib/access/class-state";
import { useClassActions } from "@/lib/data/use-class-actions";
import { PersonAvatar } from "@/components/PersonAvatar";
import { INTENT_LABEL, confirmed, type Intent } from "@/lib/access/attendance";
import { recommendedKg } from "@/lib/training/weights";
import { UNIT_LABEL, unitSupportsPercentRm, type ExerciseUnit } from "@/lib/training/units";
import { isBoxStaff, useSession } from "@/lib/auth/session";
import { levelMode, LEVEL_MODE_LABEL, type LevelMode, myExerciseLevelsQuery, classLevelsQuery, levelsQuery, saveItemLevel, deleteItemLevel, type Level, type ItemLevel } from "@/lib/data/levels";
import { myProfileQuery } from "@/lib/data/box";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { canAccessClass } from "@/lib/access/membership";
import { classPermissions } from "@/lib/access/permissions";

export const Route = createFileRoute("/_authenticated/class/$classId")({
  head: pageHead("Clase y WOD", "Entreno del día, asistentes y pesos personalizados en Meowscle."),
  component: ClassPage,
  errorComponent: () => <div role="alert" className="p-6">No se pudo cargar la clase.</div>,
});
const errorToast = (e: unknown) => toast.error(e instanceof Error ? e.message : (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Algo ha fallado"));
function ClassPage() {
  const { classId } = Route.useParams();
  const { role, tenantId, tenantName, user, can } = useSession();
  const [preview, setPreview] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const canManage = isBoxStaff(role);
  const staff = canManage && !preview;
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({ ...classDetailQuery(classId), retry: false });
  const { data: exercises = [] } = useQuery(exercisesQuery(tenantId));
  const { data: rms = {} } = useQuery(myRmsQuery());
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: plan } = useQuery(myPlanQuery(tenantId, user?.id));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const { data: levels = [] } = useQuery(levelsQuery(tenantId));
  const { data: itemLevels = [] } = useQuery(classLevelsQuery((data?.wod ?? []).map(w => w.id)));
  const { data: prof } = useQuery(myProfileQuery(user?.id));
  const { data: rooms = [] } = useQuery(facilitiesQuery(tenantId));
  const { data: exLevels = {} } = useQuery(myExerciseLevelsQuery(tenantId, user?.id));
  const { book, busy } = useClassActions();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["item-levels"] }); qc.invalidateQueries({ queryKey: ["class", classId] }); qc.invalidateQueries({ queryKey: ["classes"] }); };
  const flush = useServerFn(flushPush);
  const cancel = useMutation({ mutationFn: (s: string) => updateClass(classId, { status: s, cancelled_reason: s === "cancelled" ? "Cancelada por el box" : null }), onSuccess: () => { refresh(); flush().catch(() => undefined); }, onError: errorToast });
  const mark = useMutation({ mutationFn: (v: { uid: string; attended: boolean }) => markAttendee(classId, v.uid, v.attended), onSuccess: refresh, onError: errorToast });
  const classDay = data ? new Date(data.cls.starts_at) : new Date();
  const monthUsage = useMonthUsage(classDay, classDay);
  const canHealth = can("members.view_health");
  const { data: healthNotes = {} } = useQuery(healthNotesQuery((data?.attendees ?? []).flatMap(a => a.user_id ? [a.user_id] : []), staff && canHealth));
  if (isError) return <AppShell title="Clase"><p role="alert" className="text-sm text-muted-foreground">Esta clase ya no existe o no tienes acceso a ella.</p><Button asChild className="mt-4" variant="outline"><Link to="/calendar">Ir al calendario</Link></Button></AppShell>;
  if (isLoading || !data) return <AppShell title="Clase"><p className="text-sm text-muted-foreground">Cargando…</p></AppShell>;
  const { cls, wod, attendees, guests } = data;
  const perms = classPermissions(can, user?.id, cls.coach_id);
  const wodStaff = staff && perms.wod;
  const activity = activities.find(a => a.id === cls.activity_type_id);
  const room = rooms.find(r => r.id === cls.facility_id);
  const mode = activity ? activityMode(activity.name, (activity as { mode?: string }).mode) : "wod";
  const access = canAccessClass(plan ?? null, { ...cls, activity_type_id: cls.activity_type_id ?? "", coach: cls.coach_name ?? "", booked: 0 }, 0, Math.max(0, (plan?.trial_used ?? 0) - (plan?.trial_class_ids?.includes(cls.id) ? 1 : 0)), monthUsage(cls));
  const me = attendees.find(a => a.user_id === user?.id);
  const guestBooked = guests.filter(g => g.status === "booked");
  const guestWait = guests.filter(g => g.status === "waitlist");
  const booked = attendees.filter(a => a.status === "booked");
  const bookedCount = booked.filter(a => a.intent === "going").length + guestBooked.length;
  const counts = { going: bookedCount, maybe: attendees.filter(a => a.intent === "maybe").length, not_going: attendees.filter(a => a.intent === "not_going").length, waitlist: attendees.filter(a => a.status === "waitlist").length + guestWait.length };
  const phases: Phase[] = cls.phases ?? [];
  const blocks: Phase[] = [...phases, ...Array.from(new Set(wod.map(w => w.block))).filter(key => !phases.some(p => p.key === key)).map(key => ({ key, title: BLOCKS[key] ?? key, alternatives: "" }))];
  const allPhases = blocks;
  const hasPhaseContent = (phase: Phase) =>
    wod.some((w) => w.block === phase.key || (phase.groups ?? []).some((g) => g.key === w.group_key));
  const visiblePhases = visibleWorkoutPhases(blocks, wod, wodStaff).filter((phase) =>
    wodStaff ? hasPhaseContent(phase) || !(phase.key in BLOCKS) : true,
  );
  const rounding = Number(settings?.rounding_kg ?? 2.5);
  const sortable = (list: WodItem[]) => list.sort((a,b)=>a.position-b.position).map(w => <div key={w.id} draggable={wodStaff} onDragStart={e=>{ if(!wodStaff) return; setDragId(w.id); e.dataTransfer.effectAllowed="move"; }} onDragEnd={()=>setDragId(null)} onDragOver={e=>{ if(wodStaff && dragId && list.some(x=>x.id===dragId)) e.preventDefault(); }} onDrop={async e=>{ e.preventDefault(); if(!dragId || dragId===w.id) return; const ids=list.map(x=>x.id).filter(id=>id!==dragId); ids.splice(ids.indexOf(w.id) + (list.findIndex(x=>x.id===dragId) < list.findIndex(x=>x.id===w.id) ? 1 : 0), 0, dragId); setDragId(null); try { await reorderWod(ids); refresh(); } catch(err){ errorToast(err); } }} className={cn(wodStaff && "flex gap-1", dragId===w.id && "opacity-40")}>{wodStaff && <GripVertical className="mt-3 h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-label="Arrastrar para ordenar"/>}<div className="min-w-0 flex-1">{renderItem(w)}{wod.filter(a=>a.alternative_to===w.id).map(renderItem)}</div></div>);
  const renderItem = (w: WodItem) => {
    const ex = exercises.find(e => e.id === w.exercise_id);
    return <div key={w.id} className={cn("py-2", w.alternative_to && "ml-3 border-l-2 border-warning pl-3")}>
      {w.alternative_to && <p className="mb-1 flex items-center gap-1 text-xs text-warning"><Plus className="h-3 w-3"/>Alternativa</p>}
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium break-words">{ex?.name ?? w.label}</p><p className="text-sm text-muted-foreground">{w.sets ? `${w.sets} series` : ""}{w.reps ? ` · ${w.reps} repeticiones` : ""}{w.percent_rm ? ` · ${w.percent_rm}% RM` : ""}{w.notes ? ` · ${w.notes}` : ""}</p></div>
        {w.percent_rm && ex && unitSupportsPercentRm(ex.unit) && <LoadButton exerciseId={ex.id} name={ex.name} unit={(ex.unit as ExerciseUnit) || "kg"} rm={rms[ex.id]} percent={w.percent_rm} rounding={rounding} tenantId={tenantId}/>}
        {wodStaff && <Button size="icon" variant="staffDanger" title="Eliminar ejercicio" aria-label="Eliminar ejercicio" onClick={async () => { try { await deleteWod(w.id); refresh(); } catch(e) { errorToast(e); } }}><Trash2 className="h-4 w-4"/></Button>}
      </div>
      <LevelRow item={w} levels={levels} values={itemLevels.filter(l => l.wod_item_id === w.id)} preferred={(w.exercise_id && exLevels[w.exercise_id]) || prof?.preferred_level_name} staff={wodStaff} tenantId={tenantId} rm={ex && unitSupportsPercentRm(ex.unit) ? rms[ex.id] : undefined} unit={(ex?.unit as ExerciseUnit) || "kg"} rounding={rounding} onDone={refresh}/>
      {wodStaff && !w.alternative_to && tenantId && <WodEditor phases={allPhases} initialBlock={w.block} groupKey={w.group_key ?? null} alternativeTo={w.id} levels={levels} classId={cls.id} tenantId={tenantId} exercises={exercises} nextPos={wod.length} onDone={refresh}/>}
    </div>;
  };
  function socialItem(w: WodItem) {
    const ex = exercises.find(e => e.id === w.exercise_id); const preferred = (w.exercise_id && exLevels[w.exercise_id]) || prof?.preferred_level_name;
    const level = itemLevels.find(l => l.wod_item_id === w.id && levels.find(x => x.id === l.level_id)?.name === preferred);
    const pct = level?.percent_rm ?? w.percent_rm; const rm = ex && unitSupportsPercentRm(ex.unit) ? rms[ex.id] : undefined;
    const unit = (ex?.unit as ExerciseUnit) || "kg";
    const kg = level?.load_kg ?? (pct && unitSupportsPercentRm(unit) ? recommendedKg(rm, pct, rounding) : null);
    return [w.alternative_to ? "Alternativa:" : "", ex?.name ?? w.label ?? "Ejercicio", w.sets ? `${w.sets} series` : "", level?.reps ?? w.reps ?? "", kg != null ? `${kg} ${UNIT_LABEL[unit] ?? unit}` : pct ? `${pct}% RM` : "", level?.notes ?? w.notes ?? ""].filter(Boolean).join(" · ");
  }
  return <AppShell title={cls.title} action={<Button asChild size="icon" variant="ghost" title="Calendario"><Link to="/calendar"><ArrowLeft className="h-4 w-4"/></Link></Button>}>
    {canManage && <div className="mb-4 flex flex-wrap justify-end gap-2">{wodStaff && <><Button variant="staff" size="sm" onClick={async()=>{ try { await copyClassSetup(cls.id,cls.title,phases,wod); toast.success("Configuración copiada"); refresh(); } catch(e){ errorToast(e); } }}><Copy className="mr-2 h-4 w-4"/>Copiar WOD</Button>{hasClassClipboard() && <Button variant="staff" size="sm" onClick={async()=>{ if(!confirm(`¿Pegar "${clipboardTitle() ?? "clase copiada"}"? Se reemplazará el WOD actual.`)) return; try { await pasteClassSetup(cls.tenant_id,cls.id); toast.success("Configuración pegada"); refresh(); } catch(e){ errorToast(e); } }}><ClipboardPaste className="mr-2 h-4 w-4"/>Pegar WOD</Button>}{activity && <Button variant="staff" size="sm" onClick={async()=>{ try { const n = await countSameActivityDayPeers(cls); if (!n) { toast.message(`No hay otras clases de ${activity.name} este día`); return; } if (!confirm(`Se actualizarán ${n} clases de ${activity.name} de este día (mismo título, profesor, subtítulo y WOD). Cada una conserva su hora. ¿Continuar?`)) return; const applied = await applyClassContentToSameActivityDay(cls, wod); toast.success(`Aplicado a ${applied} ${applied === 1 ? "clase" : "clases"}`); refresh(); } catch(e){ errorToast(e); } }}><CopyPlus className="mr-2 h-4 w-4"/>Aplicar a «{activity.name}» de este día</Button>}</>}<Button variant="staff" size="sm" onClick={() => setPreview(!preview)}><Eye className="mr-2 h-4 w-4"/>{preview ? "Volver a gestión" : "Ver como alumno"}</Button></div>}
    <section className="relative mt-2 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <span className={cn("absolute -top-px right-4 rounded-b-md px-2.5 py-1 text-xs font-medium", STATE_STYLE[classState(cls)])}>{STATE_LABEL[classState(cls)]}</span>
      <div className="flex items-center gap-3 pr-20"><ActivityMark url={activity?.logo_url} name={activity?.name ?? cls.title} className="h-16 w-16 shrink-0"/><div className="min-w-0"><div className="flex items-center gap-1"><h2 className="font-display text-xl font-bold break-words">{cls.title}</h2>{staff && perms.edit && <ClassSettingsEditor cls={cls} rooms={rooms} coaches={coaches} canAssignCoach={perms.assignCoach} onDone={refresh}/>}</div>{cls.session?.subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{cls.session.subtitle}</p>}<p className="text-xs text-muted-foreground">{activity?.name}{activity ? ` · ${MODE_LABEL[mode]}` : ""}</p>{room && <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3"/>{room.name}</p>}</div></div>
      <div className="mt-4 flex items-center justify-between gap-3 text-sm"><div><p className="font-display text-2xl font-bold leading-none">{new Date(cls.starts_at).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})}</p><p className="mt-1 capitalize text-muted-foreground">{new Date(cls.starts_at).toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})}</p></div><CoachProfile id={cls.coach_id} name={coachLabel(coaches, cls.coach_id, cls.coach_name)} avatar={coaches.find(p => p.user_id === cls.coach_id)?.avatar_url}/></div>
      <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>{bookedCount}/{cls.capacity} plazas</span><span>{confirmed(counts)}/{cls.min_attendees} mínimo</span></div><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:`${Math.min(100,(bookedCount/Math.max(1,cls.capacity))*100)}%`}}/></div></div>
      {cls.status === "cancelled" && <p className="mt-3 text-sm text-destructive">Clase cancelada. {cls.cancelled_reason}</p>}
      {!staff && cls.status !== "cancelled" && new Date(cls.starts_at) > new Date() && <div className="mt-4"><IntentSwitch value={me?.intent} disabled={busy} blockedReason={access.allowed ? undefined : (access.reason || "No tienes una cuota activa que cubra esta clase. Pide al box que te la asigne.")} onChange={i => book.mutate({id:cls.id,intent:i})} onClear={() => leave.mutate(cls.id)}/></div>}
      {staff && perms.cancel && <Button className="mt-4" size="sm" variant={cls.status === "cancelled" ? "staff" : "staffDanger"} disabled={cancel.isPending} onClick={() => (cls.status==="cancelled" || confirm("¿Cancelar esta clase?")) && cancel.mutate(cls.status==="cancelled" ? "scheduled" : "cancelled")}>{cls.status==="cancelled" ? "Reactivar clase" : "Cancelar clase"}</Button>}
      {staff && (perms.wod || perms.edit) && cls.status !== "cancelled" && new Date(cls.ends_at) > new Date() && <ClassNotice classId={cls.id} startsAt={cls.starts_at} scheduledAt={cls.notify_wod_at ?? null} canWod={perms.wod} onDone={refresh}/>}
      {staff && perms.createDelete && <DeleteClass cls={cls} attendees={attendees} canCancel={perms.cancel}/>}
    </section>
    {mode !== "wod" && <ClassSessionPanel classId={cls.id} mode={mode} session={cls.session ?? {}} staff={wodStaff} onDone={refresh}/>}
    {canShareClass(cls, Date.now(), settings?.photo_finish_enabled !== false) && <SocialPhoto activityLogo={activity?.logo_url} title={cls.title} gym={tenantName ?? "Mi gimnasio"} activity={activity?.name ?? MODE_LABEL[mode]} date={new Date(cls.starts_at).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })} gymLogo={settings && "logo_url" in settings ? settings.logo_url as string | null : null}
      stats={mode === "cardio" ? [["Distancia", cls.session?.distance_km ? `${cls.session.distance_km.toLocaleString("es-ES")} km` : ""], ["Ritmo", cls.session?.pace ? `${cls.session.pace}/km` : ""], ["Tiempo", cls.session?.duration ?? ""]].filter(([, v]) => v).map(([label, value]) => ({ label: label!, value: value! }))
        : mode === "studio" ? [["Foco", cls.session?.focus ?? ""], ["Duración", cls.session?.duration ?? ""]].filter(([, v]) => v).map(([label, value]) => ({ label: label!, value: value! }))
        : mode === "wod" ? [{ label: "Duración", value: `${Math.round((new Date(cls.ends_at).getTime() - new Date(cls.starts_at).getTime()) / 60000)} min` }, ...(prof?.preferred_level_name ? [{ label: "Nivel", value: prof.preferred_level_name }] : [])] : []}
      sections={mode === "wod" ? blocks.map(p => ({ key: p.key, title: p.title, lines: [...(p.groups ?? []).flatMap(g => [groupTitle(g), ...wod.filter(w => w.group_key === g.key).map(w => socialItem(w))]), ...wod.filter(w => w.block === p.key && !(p.groups ?? []).some(g => g.key === w.group_key)).map(w => socialItem(w))] })).filter(s => s.lines.length) : mode === "studio" && cls.session?.description ? [{ key: "s", title: "Sesión", lines: [cls.session.description] }] : []}/>}
    {mode === "wod" && <h2 className="mt-6 mb-3 font-semibold">Entrenamiento</h2>}
    {mode === "wod" && wod.length===0 && !staff && <p className="mt-5 text-sm text-muted-foreground">El profesor aún no ha publicado el entreno.</p>}
    {mode === "wod" && visiblePhases.map(phase => <section key={phase.key} className={cn("border-t border-border py-4", phase.alternativeTo && "border-l-2 border-l-warning pl-3")}>
      <div className="mb-2 flex flex-wrap items-center gap-2">{phase.alternativeTo && <Plus className="h-4 w-4 text-warning"/>}<h3 className={cn("font-semibold", phase.alternativeTo ? "text-warning" : "text-primary")}>{phase.title}</h3>{phase.alternativeTo && <span className="text-xs text-muted-foreground">Alternativa de {blocks.find(p=>p.key===phase.alternativeTo)?.title}</span>}{wodStaff && <PhaseEditor phase={phase} phases={allPhases} classId={cls.id} onDone={refresh}/>}</div>
      {sortable(wod.filter(w=>w.block===phase.key && !w.alternative_to && !(phase.groups ?? []).some(g=>g.key===w.group_key)))}
      {(phase.groups ?? []).map(g=><div key={g.key} className="my-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
        <div className="flex items-center justify-between gap-2"><p className="font-display text-sm font-bold uppercase tracking-wide text-primary">{groupTitle(g)}</p>{wodStaff && <Button size="icon" variant="staffDanger" title="Eliminar bloque" aria-label="Eliminar bloque" onClick={async()=>{ if(!confirm("¿Eliminar el bloque y sus ejercicios?")) return; try { await deleteGroupItems(cls.id,g.key); await updatePhases(cls.id,allPhases.map(p=>p.key===phase.key?{...p,groups:(p.groups??[]).filter(x=>x.key!==g.key)}:p)); refresh(); } catch(e){ errorToast(e); } }}><Trash2 className="h-4 w-4"/></Button>}</div>
        <div className="divide-y divide-border/60">{sortable(wod.filter(w=>w.group_key===g.key && !w.alternative_to))}</div>
        {wodStaff && tenantId && <WodEditor phases={allPhases} initialBlock={phase.key} groupKey={g.key} classId={cls.id} tenantId={tenantId} exercises={exercises} levels={levels} nextPos={wod.length} onDone={refresh}/>}
      </div>)}
      {wodStaff && tenantId && <div className="mt-2 flex flex-wrap gap-2"><WodEditor phases={allPhases} initialBlock={phase.key} classId={cls.id} tenantId={tenantId} exercises={exercises} levels={levels} nextPos={wod.length} onDone={refresh}/><NewGroup phase={phase} phases={allPhases} classId={cls.id} onDone={refresh}/></div>}
    </section>)}
    {mode === "wod" && wodStaff && tenantId && <div className="mt-4 flex flex-wrap gap-2"><NewPhase phases={allPhases} classId={cls.id} onDone={refresh} first={allPhases.length===0}/></div>}
    <div className="mt-6 mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">Asistentes ({bookedCount})</h2>{staff && perms.addParticipant && <div className="flex flex-wrap gap-2"><AddParticipant tenantId={cls.tenant_id} classId={cls.id} onDone={refresh}/><AddGuest classId={cls.id} onDone={refresh}/></div>}</div>
    {([["Asistirán", attendees.filter(a=>a.intent==="going")], ["No asistirán", attendees.filter(a=>a.intent!=="going")]] as const).map(([label,list])=> {
      const guestList = label === "Asistirán" ? guests : [];
      if (list.length === 0 && guestList.length === 0) return null;
      return <div key={label} className="mb-4"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label} ({list.length + guestList.length})</h3><div className="space-y-2">
        {list.map((a,index)=><div key={a.user_id ?? `anonymous-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-3 text-sm"><span className="flex min-w-0 items-center gap-3"><PersonAvatar name={a.full_name} url={a.avatar_url} anonymous={a.full_name==="Anónimo"}/><span className="break-words">{a.full_name}{a.user_id===user?.id && " (tú)"}</span>{staff && canHealth && a.user_id && <HealthBadge name={a.full_name} note={healthNotes[a.user_id]} />}</span><span className="flex items-center gap-1"><Badge variant="outline" className={INTENT_STYLE[a.intent]}>{a.status==="waitlist" ? "En espera" : INTENT_LABEL[a.intent]}</Badge>{staff && perms.attendance && a.user_id && <><Button title="Vino" size="icon" variant="staff" className={a.attended===true ? "border-success/55 text-success" : undefined} onClick={()=>{if(a.user_id)mark.mutate({uid:a.user_id,attended:true});}}><Check className="h-4 w-4"/></Button><Button title="No vino" size="icon" variant="staff" className={a.attended===false ? "border-destructive/55 text-destructive" : undefined} onClick={()=>{if(a.user_id)mark.mutate({uid:a.user_id,attended:false});}}><X className="h-4 w-4"/></Button></>}</span></div>)}
        {guestList.map(g => <GuestRow key={g.id} guest={g} canRemove={!!(staff && perms.addParticipant)} onDone={refresh}/>)}
      </div></div>;
    })}
    {attendees.length===0 && guests.length===0 && <p className="text-sm text-muted-foreground">Nadie apuntado todavía.</p>}
  </AppShell>;
}
function GuestRow({ guest, canRemove, onDone }: { guest: { id: string; full_name: string; note: string | null; status: string }; canRemove: boolean; onDone: () => void }) {
  const remove = useMutation({ mutationFn: () => removeClassGuest(guest.id), onSuccess: () => { toast.success("Invitado quitado"); onDone(); }, onError: errorToast });
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-3 text-sm">
    <span className="flex min-w-0 items-center gap-3"><PersonAvatar name={guest.full_name} url={null}/><span className="min-w-0"><span className="break-words font-medium">{guest.full_name}</span>{guest.note && <span className="mt-0.5 block text-xs text-muted-foreground">{guest.note}</span>}</span></span>
    <span className="flex items-center gap-1"><Badge variant="outline">Invitado{guest.status === "waitlist" ? " · espera" : ""}</Badge>{canRemove && <Button size="icon" variant="staffDanger" title="Quitar invitado" aria-label="Quitar invitado" disabled={remove.isPending} onClick={() => confirm(`¿Quitar a ${guest.full_name}?`) && remove.mutate()}><Trash2 className="h-4 w-4"/></Button>}</span>
  </div>;
}
function AddGuest({ classId, onDone }: { classId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: () => addClassGuest(classId, name, note),
    onSuccess: (status) => { onDone(); setOpen(false); setName(""); setNote(""); toast.success(status === "waitlist" ? "Invitado en lista de espera" : "Invitado añadido"); },
    onError: errorToast,
  });
  return <><Button variant="outline" size="sm" onClick={() => setOpen(true)}><Plus className="mr-1 h-4 w-4"/>Invitado</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Añadir invitado</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Persona sin cuenta. Ocupa plaza y cuenta para el mínimo.</p><label className="text-sm">Nombre<Input value={name} maxLength={80} onChange={e => setName(e.target.value)} placeholder="Nombre y apellido"/></label><label className="text-sm">Nota (obligatoria)<Input value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="Ej. open day, amigo de Ana"/></label><Button disabled={save.isPending || !name.trim() || !note.trim()} onClick={() => save.mutate()}>Añadir invitado</Button></DialogContent></Dialog></>;
}
function LoadButton({exerciseId,name,unit,rm,percent,rounding,tenantId}:{exerciseId:string;name:string;unit:ExerciseUnit;rm:number|undefined;percent:number;rounding:number;tenantId:string|null}) {
  const [open,setOpen]=useState(false); const [value,setValue]=useState(""); const qc=useQueryClient();
  const load=recommendedKg(rm,percent,rounding);
  const u=UNIT_LABEL[unit] ?? unit;
  const save=useMutation({mutationFn:()=>saveRm(exerciseId,Number(value.replace(",",".")),tenantId),onSuccess:()=>{qc.invalidateQueries({queryKey:["rms"]});setOpen(false);toast.success("Marca actualizada");},onError:errorToast});
  return <><Button className="shrink-0 font-display font-bold" size="sm" variant={load===null ? "outline" : "default"} onClick={()=>{setValue(rm ? String(rm) : "");setOpen(true);}}>{load===null ? "Añadir marca" : `${load.toLocaleString("es-ES")} ${u}`}</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>{name} · Carga recomendada</DialogTitle></DialogHeader><dl className="grid grid-cols-2 gap-3 text-sm"><dt className="text-muted-foreground">Tu marca</dt><dd>{rm ?? "—"} {u}</dd><dt className="text-muted-foreground">Porcentaje aplicado</dt><dd>{percent}%</dd><dt className="text-muted-foreground">Carga redondeada</dt><dd>{load ?? "—"} {u}</dd></dl><label className="text-sm">Cambiar marca ({u})<Input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)}/></label><Button disabled={save.isPending || !value || Number(value.replace(",","."))<=0} onClick={()=>save.mutate()}>Actualizar marca</Button></DialogContent></Dialog></>;
}
function ClassSettingsEditor({cls,rooms,coaches,canAssignCoach,onDone}:{cls:{id:string;title:string;starts_at:string;ends_at:string;capacity:number;min_attendees:number;cancel_hours_before:number;coach_id:string|null;session?:{subtitle?:string}|null;facility_id?:string|null};rooms:{id:string;name:string;internal:boolean}[];coaches:{user_id:string;full_name:string;avatar_url?:string|null}[];canAssignCoach:boolean;onDone:()=>void}) {
  const [open,setOpen]=useState(false);
  const [name,setName]=useState(cls.title);
  const [subtitle,setSubtitle]=useState(cls.session?.subtitle ?? "");
  const [time,setTime]=useState(new Date(cls.starts_at).toTimeString().slice(0,5));
  const [capacity,setCapacity]=useState(String(cls.capacity));
  const [min,setMin]=useState(String(cls.min_attendees));
  const [cancelHours,setCancelHours]=useState(String(cls.cancel_hours_before));
  const [coachId,setCoachId]=useState(cls.coach_id ?? "none");
  const [roomId,setRoomId]=useState(cls.facility_id ?? "none");
  const internalRooms = rooms.filter(r => r.internal);
  const save=useMutation({mutationFn:async()=>{
    const start = new Date(cls.starts_at);
    const [h,m] = time.split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) throw new Error("Hora no válida");
    start.setHours(h ?? 0, m ?? 0, 0, 0);
    const durationMs = new Date(cls.ends_at).getTime() - new Date(cls.starts_at).getTime();
    const end = new Date(start.getTime() + durationMs);
    const cap = Number(capacity);
    const minAtt = Number(min);
    const cancel = Number(cancelHours);
    if (!Number.isFinite(cap) || cap <= 0) throw new Error("Aforo no válido");
    if (!Number.isFinite(minAtt) || minAtt < 0 || minAtt > cap) throw new Error("Mínimo no válido");
    if (!Number.isInteger(cancel) || cancel < 0 || cancel > 168) throw new Error("Horas de cancelación no válidas");
    const coach = coaches.find((p) => p.user_id === coachId);
    await updateClass(cls.id,{
      title: name.trim(),
      session: (() => { const { subtitle: _old, ...rest } = cls.session ?? {}; const sub = subtitle.trim(); return sub ? { ...rest, subtitle: sub } : rest; })(),
      starts_at:start.toISOString(),
      ends_at:end.toISOString(),
      capacity:cap,
      min_attendees:minAtt,
      cancel_hours_before:cancel,
      ...(canAssignCoach ? { coach_id: coachId === "none" ? null : coachId, coach_name: coach?.full_name ?? null } : {}),
      facility_id: roomId === "none" ? null : roomId,
    });
  },onSuccess:()=>{onDone();setOpen(false);},onError:errorToast});
  return <><Button variant="staff" size="icon" title="Editar clase" aria-label="Editar clase" onClick={()=>{setName(cls.title);setSubtitle(cls.session?.subtitle ?? "");setTime(new Date(cls.starts_at).toTimeString().slice(0,5));setCapacity(String(cls.capacity));setMin(String(cls.min_attendees));setCancelHours(String(cls.cancel_hours_before));setCoachId(cls.coach_id ?? "none");setRoomId(cls.facility_id ?? "none");setOpen(true);}}><Pencil className="h-4 w-4"/></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[88vh] overflow-y-auto"><DialogHeader><DialogTitle>Editar clase</DialogTitle></DialogHeader><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm sm:col-span-2">Nombre<Input value={name} onChange={e=>setName(e.target.value)} placeholder="WOD - ENDURANCE"/></label><label className="text-sm sm:col-span-2">Subtítulo<Input value={subtitle} onChange={e=>setSubtitle(e.target.value)} placeholder="Ej. Técnica de snatch + intervalos"/></label><label className="text-sm">Hora<Input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label><label className="text-sm">Sala<Select value={roomId} onValueChange={setRoomId}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Sin sala</SelectItem>{internalRooms.map(r=><SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></label>{canAssignCoach && <label className="text-sm sm:col-span-2">Profesor<Select value={coachId} onValueChange={setCoachId}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Sin profesor</SelectItem>{coaches.map(p=><SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}</SelectContent></Select></label>}<label className="text-sm">Plazas<Input type="number" min="1" value={capacity} onChange={e=>setCapacity(e.target.value)}/></label><label className="text-sm">Mínimo<Input type="number" min="0" value={min} onChange={e=>setMin(e.target.value)}/></label><label className="text-sm sm:col-span-2">Cancelar (h antes)<Input type="number" min="0" max="168" value={cancelHours} onChange={e=>setCancelHours(e.target.value)}/><span className="mt-1 block text-xs text-muted-foreground">Si no se llega al mínimo. 0 = no cancelar automáticamente.</span></label></div><Button disabled={save.isPending || !name.trim()} onClick={()=>save.mutate()}>Guardar</Button></DialogContent></Dialog></>;
}
function PhaseEditor({phase,phases,classId,onDone}:{phase:Phase;phases:Phase[];classId:string;onDone:()=>void}) {
  const [open,setOpen]=useState(false);const [name,setName]=useState(phase.title);
  const save=useMutation({mutationFn:()=>updatePhases(classId,phases.map(p=>p.key===phase.key?{...p,title:name.trim()}:p)),onSuccess:()=>{onDone();setOpen(false);},onError:errorToast});
  const remove=useMutation({mutationFn:()=>deletePhase(classId,phase.key,phases),onSuccess:()=>{onDone();setOpen(false);},onError:errorToast});
  return <><Button variant="ghost" size="icon" title={`Editar ${phase.title}`} aria-label={`Editar ${phase.title}`} onClick={()=>{setName(phase.title);setOpen(true);}}><Pencil className="h-4 w-4"/></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Editar fase</DialogTitle></DialogHeader><Input aria-label="Nombre de fase" value={name} onChange={e=>setName(e.target.value)}/><div className="flex justify-between gap-2"><Button variant="destructive" disabled={remove.isPending} onClick={()=>confirm("¿Eliminar la fase, sus ejercicios y alternativas?") && remove.mutate()}><Trash2 className="mr-2 h-4 w-4"/>Eliminar fase</Button><Button disabled={!name.trim()||save.isPending} onClick={()=>save.mutate()}>Guardar</Button></div></DialogContent></Dialog></>;
}
function NewPhase({phases,classId,onDone,alternativeTo,first}:{phases:Phase[];classId:string;onDone:()=>void;alternativeTo?:string;first?:boolean}) {
  const [open,setOpen]=useState(false);const [name,setName]=useState("");
  const save=useMutation({mutationFn:()=>updatePhases(classId,[...phases,{key:crypto.randomUUID(),title:name.trim(),alternatives:"",...(alternativeTo ? {alternativeTo} : {})}]),onSuccess:()=>{onDone();setName("");setOpen(false);},onError:errorToast});
  return <><Button size="sm" variant={first ? "default" : "outline"} onClick={()=>setOpen(true)}><Plus className="mr-1 h-4 w-4"/>{alternativeTo ? "Alternativa de fase" : "Nueva fase"}</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>{alternativeTo ? "Nueva fase alternativa" : "Nueva fase"}</DialogTitle></DialogHeader><Input aria-label="Nombre de nueva fase" value={name} onChange={e=>setName(e.target.value)}/><Button disabled={!name.trim()||save.isPending} onClick={()=>save.mutate()}>Añadir fase</Button></DialogContent></Dialog></>;
}
function WodEditor({classId,tenantId,exercises,levels,nextPos,onDone,phases,alternativeTo,initialBlock,groupKey}:{classId:string;tenantId:string;exercises:{id:string;name:string}[];levels:Level[];nextPos:number;onDone:()=>void;phases:Phase[];alternativeTo?:string;initialBlock?:string;groupKey?:string|null}) {
  const inGroup=!!groupKey;
  const blank=():Partial<WodItem>=>({block:initialBlock ?? phases[0]?.key ?? "strength",sets:inGroup?null:5,reps:inGroup?"10":"5",percent_rm:inGroup?null:75});
  const [open,setOpen]=useState(false);const [f,setF]=useState<Partial<WodItem>>(blank);const [loads,setLoads]=useState<Record<string,string>>({});const [mode,setMode]=useState<LevelMode>("class");
  const add=useMutation({mutationFn:async()=>{ const row=await addWod(tenantId,classId,{...f,group_key:groupKey ?? null,alternative_to:alternativeTo ?? null},nextPos); for(const l of levels.filter(x=>levelMode(x.name)===mode)){ const v=loads[l.id]?.trim(); if(v) await saveItemLevel(tenantId,row.id,l.id,{load_kg:Number(v.replace(",",".")),percent_rm:null,reps:null,notes:null}); } },onSuccess:()=>{onDone();setOpen(false);toast.success("Ejercicio añadido");},onError:errorToast});
  return <><Button className={alternativeTo ? "mt-2" : ""} variant={alternativeTo ? "ghost" : "outline"} size="sm" onClick={()=>{setF(blank());setLoads({});setOpen(true);}}><Plus className="mr-1 h-4 w-4"/>{alternativeTo ? "Alternativa de ejercicio" : "Ejercicio"}</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{alternativeTo ? "Nuevo ejercicio alternativo" : inGroup ? "Añadir ejercicio al bloque" : "Añadir ejercicio a la fase"}</DialogTitle></DialogHeader><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm sm:col-span-2">Ejercicio<Select value={f.exercise_id ?? "custom"} onValueChange={id=>setF({...f,exercise_id:id==="custom"?null:id})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="custom">Ejercicio personalizado</SelectItem>{exercises.map(e=><SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent></Select></label>{!f.exercise_id && <Input className="sm:col-span-2" aria-label="Nombre del ejercicio" placeholder="Nombre del ejercicio" value={f.label ?? ""} onChange={e=>setF({...f,label:e.target.value})}/>}{!inGroup && <label className="text-sm">Series<Input type="number" min="1" value={f.sets ?? ""} onChange={e=>setF({...f,sets:e.target.value ? Number(e.target.value) : null})}/></label>}<label className="text-sm">{inGroup ? "Repeticiones / calorías / metros" : "Repeticiones por serie"}<Input value={f.reps ?? ""} onChange={e=>setF({...f,reps:e.target.value})}/></label><label className="text-sm">Porcentaje del RM (opcional)<Input type="number" min="1" value={f.percent_rm ?? ""} onChange={e=>setF({...f,percent_rm:e.target.value ? Number(e.target.value) : null})}/></label><label className="text-sm">Notas / descanso<Input value={f.notes ?? ""} onChange={e=>setF({...f,notes:e.target.value})}/></label></div>
  {levels.length>0 && <fieldset className="rounded-md border border-border p-3"><legend className="px-1 text-sm font-semibold">Pesos por nivel (kg)</legend><ModePicker value={mode} onChange={setMode}/><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{levels.filter(l=>levelMode(l.name)===mode).map(l=><label key={l.id} className="text-xs">{l.name}<Input inputMode="decimal" placeholder="—" value={loads[l.id] ?? ""} onChange={e=>setLoads({...loads,[l.id]:e.target.value})}/></label>)}</div><p className="mt-2 text-xs text-muted-foreground">Ej.: RX hombre 43, RX mujer 30. Deja vacío lo que no aplique.</p></fieldset>}
  <Button disabled={add.isPending} onClick={()=>add.mutate()}>Añadir ejercicio</Button></DialogContent></Dialog></>;
}
function NewGroup({phase,phases,classId,onDone}:{phase:Phase;phases:Phase[];classId:string;onDone:()=>void}) {
  const [open,setOpen]=useState(false);const [g,setG]=useState<{format:GroupFormat;minutes:string;rounds:string;title:string}>({format:"amrap",minutes:"12",rounds:"",title:""});
  const save=useMutation({mutationFn:()=>{ const group:WodGroup={key:crypto.randomUUID(),format:g.format,minutes:g.minutes?Number(g.minutes):null,rounds:g.rounds?Number(g.rounds):null,...(g.title.trim()?{title:g.title.trim()}:{})}; return updatePhases(classId,phases.map(p=>p.key===phase.key?{...p,groups:[...(p.groups??[]),group]}:p)); },onSuccess:()=>{onDone();setOpen(false);},onError:errorToast});
  return <><Button size="sm" variant="outline" onClick={()=>setOpen(true)}><Plus className="mr-1 h-4 w-4"/>Bloque AMRAP/EMOM…</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Nuevo bloque en {phase.title}</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Crea el bloque y luego añade dentro todos sus ejercicios.</p><div className="grid grid-cols-2 gap-3"><label className="col-span-2 text-sm">Formato<Select value={g.format} onValueChange={v=>setG({...g,format:v as GroupFormat})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{(Object.keys(FORMAT_LABEL) as GroupFormat[]).map(k=><SelectItem key={k} value={k}>{FORMAT_LABEL[k]}</SelectItem>)}</SelectContent></Select></label><label className="text-sm">{g.format==="for_time"?"Time cap (min)":"Minutos"}<Input type="number" min="1" value={g.minutes} onChange={e=>setG({...g,minutes:e.target.value})}/></label><label className="text-sm">Rondas<Input type="number" min="1" value={g.rounds} onChange={e=>setG({...g,rounds:e.target.value})}/></label><label className="col-span-2 text-sm">Nombre (opcional)<Input placeholder="Parte A" value={g.title} onChange={e=>setG({...g,title:e.target.value})}/></label></div><Button disabled={save.isPending} onClick={()=>save.mutate()}>Crear bloque</Button></DialogContent></Dialog></>;
}
function AddParticipant({tenantId,classId,onDone}:{tenantId:string;classId:string;onDone:()=>void}) {
  const [open,setOpen]=useState(false);const [uid,setUid]=useState(""); const [search,setSearch]=useState("");
  const {data}=useQuery({...membersQuery(tenantId),enabled:open});
  const add=useMutation({mutationFn:()=>addAttendee(classId,uid),onSuccess:status=>{onDone();setOpen(false);toast.success(status==="waitlist" ? "Añadido a lista de espera" : "Asistente añadido");},onError:errorToast});
  return <><Button variant="outline" size="sm" onClick={()=>setOpen(true)}><Plus className="mr-1 h-4 w-4"/>Asistente</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Añadir asistente</DialogTitle></DialogHeader><Input placeholder="Buscar socio" aria-label="Buscar socio" value={search} onChange={e=>setSearch(e.target.value)}/><div className="max-h-64 overflow-y-auto space-y-1">{data?.members.filter(m=>(data.profiles.find(p=>p.id===m.user_id)?.full_name ?? "Sin nombre").toLowerCase().includes(search.toLowerCase())).map(m=>{const p=data.profiles.find(p=>p.id===m.user_id);return <Button key={m.user_id} variant={uid===m.user_id ? "secondary" : "ghost"} className="h-auto w-full justify-start gap-3 py-2" onClick={()=>setUid(m.user_id)}><PersonAvatar name={p?.full_name ?? "Sin nombre"} url={p?.avatar_url}/>{p?.full_name ?? "Sin nombre"}</Button>;})}</div><Button disabled={!uid||add.isPending} onClick={()=>add.mutate()}>Añadir a la clase</Button></DialogContent></Dialog></>;
}

function LevelRow({item,levels,values,preferred,staff,tenantId,rm,unit,rounding,onDone}:{item:WodItem;levels:Level[];values:ItemLevel[];preferred:string|null|undefined;staff:boolean;tenantId:string|null;rm:number|undefined;unit:ExerciseUnit;rounding:number;onDone:()=>void}) {
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState<Record<string,{load:string;pct:string;reps:string;notes:string}>>({});
  const [mode,setMode]=useState<LevelMode>("class");
  const name=(id:string)=>levels.find(l=>l.id===id)?.name ?? "Nivel";
  const u=UNIT_LABEL[unit] ?? unit;
  const save=useMutation({mutationFn:async()=>{ if(!tenantId) return; for(const l of levels){ const d=draft[l.id]; const cur=values.find(v=>v.level_id===l.id); if(levelMode(l.name)!==mode){ if(cur) await deleteItemLevel(cur.id); continue; } if(!d) continue; const empty=!d.load&&!d.pct&&!d.reps&&!d.notes; if(empty){ if(cur) await deleteItemLevel(cur.id); continue; } const num=(x:string)=>x?Number(x.replace(",",".")):null; await saveItemLevel(tenantId,item.id,l.id,{load_kg:num(d.load),percent_rm:num(d.pct),reps:d.reps||null,notes:d.notes||null}); } },onSuccess:()=>{onDone();setOpen(false);toast.success("Niveles guardados");},onError:errorToast});
  const start=()=>{setDraft(Object.fromEntries(levels.map(l=>{const v=values.find(x=>x.level_id===l.id);return [l.id,{load:v?.load_kg!=null?String(v.load_kg):"",pct:v?.percent_rm!=null?String(v.percent_rm):"",reps:v?.reps??"",notes:v?.notes??""}];})));const first=values[0];setMode(first?levelMode(name(first.level_id)):"class");setOpen(true);};
  const sorted=[...values].sort((a,b)=>(levels.find(l=>l.id===a.level_id)?.position??0)-(levels.find(l=>l.id===b.level_id)?.position??0));
  if(!values.length && !staff) return null;
  return <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
    {sorted.map(v=>{const n=name(v.level_id);const mine=preferred===n;const kg=v.percent_rm&&unitSupportsPercentRm(unit)?recommendedKg(rm,Number(v.percent_rm),rounding):null;return <span key={v.id} className={cn("rounded border px-2 py-0.5 text-xs",mine?"border-primary bg-primary/15 text-primary":"border-border text-muted-foreground")}><b className="font-semibold">{n}</b>{v.load_kg!=null?` · ${Number(v.load_kg).toLocaleString("es-ES")} ${u}`:""}{v.percent_rm!=null?` · ${v.percent_rm}% RM${mine&&kg!==null?` (${kg} ${u})`:""}`:""}{v.reps?` · ${v.reps} reps`:""}{v.notes?` · ${v.notes}`:""}</span>;})}
    {staff && levels.length>0 && <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={start}>{values.length?"Editar niveles":"+ Niveles"}</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Niveles del ejercicio</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Deja vacío un nivel para no mostrarlo. Puedes poner peso fijo, % RM, repeticiones o una nota.</p><ModePicker value={mode} onChange={setMode}/>
      {levels.filter(l=>levelMode(l.name)===mode).map(l=>{const d=draft[l.id] ?? {load:"",pct:"",reps:"",notes:""};const set=(k:keyof typeof d,v:string)=>setDraft({...draft,[l.id]:{...d,[k]:v}});return <fieldset key={l.id} className="rounded-md border border-border p-3"><legend className="px-1 text-sm font-semibold">{l.name}</legend><div className="grid grid-cols-3 gap-2"><label className="text-xs">Carga ({u})<Input inputMode="decimal" value={d.load} onChange={e=>set("load",e.target.value)}/></label><label className="text-xs">% RM<Input inputMode="decimal" value={d.pct} onChange={e=>set("pct",e.target.value)}/></label><label className="text-xs">Reps<Input value={d.reps} onChange={e=>set("reps",e.target.value)}/></label></div><label className="mt-2 block text-xs">Nota<Input placeholder="Banda, step-up…" value={d.notes} onChange={e=>set("notes",e.target.value)}/></label></fieldset>;})}
      <Button disabled={save.isPending} onClick={()=>save.mutate()}>Guardar niveles</Button></DialogContent></Dialog>
  </div>;
}

function ModePicker({value,onChange}:{value:LevelMode;onChange:(m:LevelMode)=>void}) {
  return <div className="mb-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Tipo de niveles">{(Object.keys(LEVEL_MODE_LABEL) as LevelMode[]).map(m=><Button key={m} type="button" size="sm" role="radio" aria-checked={value===m} variant={value===m?"default":"outline"} className="h-7 px-2 text-xs" onClick={()=>onChange(m)}>{LEVEL_MODE_LABEL[m]}</Button>)}</div>;
}
