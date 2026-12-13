import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Layers, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/lib/auth/session";
import { supabase } from "@/integrations/supabase/client";
import { normalizeWeekStartsOn, settingsQuery } from "@/lib/data/box";
import { addLevel, deleteLevel, levelsQuery, setBranding, setFacilitiesEnabled, setPhotoFinishEnabled, setPlanPricesVisible, setWeekStartsOn } from "@/lib/data/levels";
import { isValidLogoUrl, resolveTheme } from "@/lib/brand/themes";
import { ThemeSelector } from "@/components/ThemeSelector";
import { LogoUpload } from "@/components/LogoUpload";
import { BrandImage } from "@/components/BrandImage";

export function BoxSettings() {
  const { tenantId, can } = useSession();
  const qc = useQueryClient();
  const canSettings = can("settings.manage");
  const canLevels = can("levels.manage");
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const { data: levels = [] } = useQuery(levelsQuery(tenantId));
  const [name, setName] = useState("");
  const err = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));
  const toggle = useMutation({ mutationFn: (v: boolean) => setFacilitiesEnabled(tenantId!, v), onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); qc.invalidateQueries({ queryKey: ["facilities"] }); toast.success("Ajuste guardado"); }, onError: err });
  const photo = useMutation({ mutationFn: (v: boolean) => setPhotoFinishEnabled(tenantId!, v), onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); toast.success("Ajuste guardado"); }, onError: err });
  const prices = useMutation({ mutationFn: (v: boolean) => setPlanPricesVisible(tenantId!, v), onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); toast.success("Ajuste guardado"); }, onError: err });
  const weekStart = useMutation({ mutationFn: (v: 0 | 1) => setWeekStartsOn(tenantId!, v), onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); qc.invalidateQueries({ queryKey: ["classes"] }); toast.success("Ajuste guardado"); }, onError: err });
  const add = useMutation({ mutationFn: () => addLevel(tenantId!, name, levels.length + 1), onSuccess: () => { setName(""); qc.invalidateQueries({ queryKey: ["levels"] }); }, onError: err });
  const del = useMutation({ mutationFn: deleteLevel, onSuccess: () => qc.invalidateQueries({ queryKey: ["levels"] }), onError: err });
  if (!tenantId) return null;
  return <section className="space-y-6">
    {canSettings && <>
      <label className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4"><span><span className="font-medium">Reservas de instalaciones activas</span><span className="block text-sm text-muted-foreground">Si está apagado, los socios no ven “Espacios” ni pueden reservar. Tú puedes seguir configurándolos.</span></span><Switch checked={!!settings?.facilities_enabled} disabled={toggle.isPending} onCheckedChange={v => toggle.mutate(v)} /></label>
      <label className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4"><span><span className="font-medium">Foto finish tras las clases</span><span className="block text-sm text-muted-foreground">Al terminar una clase, cada persona puede hacerse una foto con el logo del gimnasio y compartirla. La foto no se sube: se queda en su móvil. Si está apagado, nadie ve esa opción.</span></span><Switch checked={settings?.photo_finish_enabled !== false} disabled={photo.isPending} onCheckedChange={v => photo.mutate(v)} /></label>
      <label className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4"><span><span className="font-medium">Mostrar precio de las cuotas a los socios</span><span className="block text-sm text-muted-foreground">Si está apagado, en Perfil solo ven el nombre y las condiciones de su cuota, no el importe. Tú sigues viendo los precios en Cuotas y Socios.</span></span><Switch checked={settings?.plan_prices_visible !== false} disabled={prices.isPending} onCheckedChange={v => prices.mutate(v)} /></label>
      <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4">
        <span><span className="font-medium">Inicio de la semana en el calendario</span><span className="block text-sm text-muted-foreground">Elige si las vistas de semana y mes empiezan en lunes o en domingo. Afecta a socios y al equipo.</span></span>
        <Select value={String(normalizeWeekStartsOn(settings?.week_starts_on))} disabled={weekStart.isPending} onValueChange={v => weekStart.mutate(Number(v) as 0 | 1)}>
          <SelectTrigger className="w-36 shrink-0" aria-label="Día de inicio de la semana"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="1">Lunes</SelectItem><SelectItem value="0">Domingo</SelectItem></SelectContent>
        </Select>
      </div>
    </>}
    {canLevels && <div className="rounded-lg border border-border bg-card p-4"><p className="flex items-center gap-2 font-medium"><Layers className="h-4 w-4 text-primary" />Niveles del WOD</p><p className="mb-3 text-sm text-muted-foreground">Aparecen en cada ejercicio para indicar pesos o reps por nivel (RX ♂, RX ♀, Open, Masters…).</p>
      <div className="flex flex-wrap gap-2">{levels.map(l => <span key={l.id} className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-sm">{l.name}<button aria-label={`Quitar ${l.name}`} onClick={() => confirm(`¿Quitar el nivel ${l.name}?`) && del.mutate(l.id)}><Trash2 className="h-3.5 w-3.5 text-muted-foreground" /></button></span>)}</div>
      <div className="mt-3 flex gap-2"><Input placeholder="Nuevo nivel, p. ej. Open" value={name} onChange={e => setName(e.target.value)} /><Button disabled={!name.trim() || add.isPending} onClick={() => add.mutate()}>Añadir</Button></div></div>}
    {!canSettings && !canLevels && <p className="text-sm text-muted-foreground">No tienes permiso para cambiar estos ajustes.</p>}
  </section>;
}

export function BrandSettings() {
  const { tenantId, can, tenantName } = useSession();
  const qc = useQueryClient();
  const allowed = can("brand.manage");
  const { data } = useQuery(settingsQuery(tenantId));
  const s = data as { theme_preset?: string; logo_url?: string | null } | null | undefined;
  const current = resolveTheme(s?.theme_preset);
  const [logo, setLogo] = useState<string | null>(null);
  const logoValue = logo ?? s?.logo_url ?? "";
  const save = useMutation({ mutationFn: (p: { theme_preset?: string; logo_url?: string | null }) => setBranding(tenantId!, p), onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); qc.invalidateQueries({ queryKey: ["branding"] }); setLogo(null); toast.success("Marca guardada"); }, onError: (e) => toast.error(e instanceof Error ? e.message : String(e)) });
  const [gymName, setGymName] = useState<string | null>(null);
  const nameValue = gymName ?? tenantName ?? "";
  const rename = useMutation({ mutationFn: async () => { const n = nameValue.trim(); if (n.length < 2) throw new Error("Escribe el nombre del gimnasio"); const r = await supabase.from("tenants").update({ name: n }).eq("id", tenantId!); if (r.error) throw r.error; }, onSuccess: () => { toast.success("Nombre guardado"); window.location.reload(); }, onError: (e) => toast.error(e instanceof Error ? e.message : String(e)) });
  return <div className="space-y-4">
    <section className="rounded-lg border border-border bg-card p-4">
      <p className="font-medium">Identidad del box</p><p className="mb-3 text-sm text-muted-foreground">Nombre y logo que verán tus socios al entrar y dentro de la app.</p>
      <label className="text-sm font-medium" htmlFor="gym-name">Nombre del gimnasio</label>
      <div className="mt-1 flex gap-2"><Input id="gym-name" value={nameValue} disabled={!allowed} onChange={e => setGymName(e.target.value)} /><Button disabled={!allowed || rename.isPending || nameValue.trim() === (tenantName ?? "")} onClick={() => rename.mutate()}>Guardar</Button></div>
      <p className="mt-4 text-sm font-medium">Logo</p>
      {logoValue && isValidLogoUrl(logoValue) && <BrandImage url={logoValue} alt="Vista previa del logo" className="my-2 h-16 object-contain" />}
      <LogoUpload tenant={tenantId} disabled={!allowed || save.isPending} onUploaded={url => save.mutateAsync({ logo_url: url }).then(() => undefined)} />
      <div className="mt-3 flex gap-2"><Input placeholder="URL del logo (https://…)" value={logoValue} disabled={!allowed} onChange={e => setLogo(e.target.value)} />
        <Button variant="secondary" disabled={!allowed || save.isPending || (logoValue !== "" && !isValidLogoUrl(logoValue))} onClick={() => save.mutate({ logo_url: logoValue.trim() || null })}>Guardar logo</Button></div>
    </section>
    <section className="rounded-lg border border-border bg-card p-4">
      <p className="font-medium">Tema visual</p><p className="mb-3 text-sm text-muted-foreground">Colores y fondo de la app de tu box.</p>
      <ThemeSelector value={current} disabled={!allowed || save.isPending} onChange={theme => save.mutate({ theme_preset: theme })} />
    </section>
  </div>;
}

export function HelpInbox() {
  const { tenantId } = useSession(); const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["help", tenantId], enabled: !!tenantId, queryFn: async () => { const r = await supabase.from("help_requests").select("*").eq("tenant_id", tenantId!).eq("status", "open").order("created_at", { ascending: false }); if (r.error) throw r.error; return r.data; } });
  const close = useMutation({ mutationFn: async (id: string) => { const r = await supabase.from("help_requests").update({ status: "closed" }).eq("id", id); if (r.error) throw r.error; }, onSuccess: () => qc.invalidateQueries({ queryKey: ["help"] }) });
  if (!data.length) return null;
  return <section className="mt-6"><h2 className="mb-3 font-semibold">Solicitudes de ayuda ({data.length})</h2><ul className="space-y-2">{data.map((h) => <li key={h.id} className="rounded-lg border border-border bg-card p-4"><p className="font-medium">{h.subject}</p><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{h.message}</p><div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{new Date(h.created_at).toLocaleString("es-ES")}</span><Button size="sm" variant="secondary" onClick={() => close.mutate(h.id)}>Marcar resuelta</Button></div></li>)}</ul></section>;
}
