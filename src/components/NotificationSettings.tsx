import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bell } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { InfoHelp } from "@/components/InfoHelp";
import { useSession } from "@/lib/auth/session";
import { isNoticeOn, NOTICE_GROUPS, setNotice, type NoticeKind } from "@/lib/access/notifications";
import { disablePush, enablePush, noticePrefsQuery, pushEnabledHere, pushSupported, saveNoticePrefs } from "@/lib/data/notifications";
import { getPushKey } from "@/lib/push/push.functions";

export function NotificationSettings() {
  const { user, realRole } = useSession();
  const teaches = realRole === "coach" || realRole === "admin";
  const qc = useQueryClient();
  const getKey = useServerFn(getPushKey);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [here, setHere] = useState(false);
  useEffect(() => { const ok = pushSupported(); setSupported(ok); if (ok) pushEnabledHere().then(setHere).catch(() => setHere(false)); }, []);
  const { data: disabled = [] } = useQuery(noticePrefsQuery(user?.id));
  const device = useMutation({
    mutationFn: async (on: boolean) => { if (on) await enablePush(() => getKey()); else await disablePush(); return on; },
    onSuccess: (on) => { setHere(on); toast.success(on ? "Avisos activados en este dispositivo" : "Avisos desactivados en este dispositivo"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudieron activar los avisos"),
  });
  const pref = useMutation({
    mutationFn: async (v: { kind: NoticeKind; on: boolean }) => { if (!user) throw new Error("Inicia sesión"); await saveNoticePrefs(user.id, setNotice(disabled, v.kind, v.on)); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notice-prefs"] }),
    onError: () => toast.error("No se pudo guardar"),
  });
  return <div className="my-5 space-y-6">
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="flex min-w-0 items-center gap-3"><Bell className="h-5 w-5 shrink-0 text-primary"/><div className="min-w-0"><p className="font-semibold">Avisos en este dispositivo</p><p className="text-sm text-muted-foreground">{here ? "Activados. Recibirás aquí los avisos que elijas abajo." : "Actívalos para recibir avisos aunque la app esté cerrada."}</p></div></div>
        <Switch aria-label="Avisos en este dispositivo" checked={here} disabled={!supported || device.isPending} onCheckedChange={(v) => device.mutate(v)} />
      </div>
      {supported === false && <p className="mt-3 text-sm text-warning">Este navegador no admite avisos. En iPhone, abre la app en Safari, pulsa Compartir → «Añadir a pantalla de inicio» y actívalos desde la app instalada. En Android, usa Chrome (no el navegador del sistema) e inicia sesión con la cuenta del atleta antes de activarlos.</p>}
      {supported && !here && <p className="mt-3 text-sm text-muted-foreground">Actívalo para enterarte de cancelaciones, plazas liberadas y cuando publiquen el entreno.</p>}
    </section>
    <p className="text-sm text-muted-foreground">Los avisos que dejes encendidos se guardan también en la campanita de arriba, aunque no los actives en este dispositivo.</p>
    {NOTICE_GROUPS.filter((g) => !g.staff || teaches).map((g) => <section key={g.title}>
      <h2 className="mb-1 font-semibold">{g.title}</h2>
      <ul className="divide-y divide-border">{g.items.map((i) => <li key={i.kind} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3">
        <div className="flex min-w-0 items-center gap-1"><span>{i.label}</span><InfoHelp label={i.label}>{i.help}</InfoHelp></div>
        <Switch aria-label={i.label} checked={isNoticeOn(disabled, i.kind)} disabled={!user || pref.isPending} onCheckedChange={(on) => pref.mutate({ kind: i.kind, on })} />
      </li>)}</ul>
    </section>)}
  </div>;
}
