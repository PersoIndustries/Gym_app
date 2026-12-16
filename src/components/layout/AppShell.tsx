import { BrandImage } from "@/components/BrandImage";
import { ScreenHelp } from "@/components/ScreenHelp";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, DoorOpen, Eye, Home, ListChecks, LogOut, Settings2, ShieldCheck, User, Clock3, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { myPlanQuery } from "@/lib/data/gym";
import { needsMembershipWait } from "@/lib/access/content";
import { supabase } from "@/integrations/supabase/client";
import { isBoxStaff, useSession } from "@/lib/auth/session";
import { settingsQuery } from "@/lib/data/box";
import { facilitiesVisible } from "@/lib/access/events";
import { AppCredit } from "./AppCredit";
import { Logo } from "./Logo";
import { PhoneFrame } from "./PhoneFrame";
import { useApplyTheme } from "@/lib/brand/use-box-theme";
import { NotificationBell } from "@/components/NotificationBell";

/** Shell mobile-first para atletas y staff del box; en escritorio se previsualiza dentro de un móvil. */
export function AppShell({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const { role, realRole, suspended, platformRole, boxMode, setBoxMode, setView, tenantName, tenantId, user } = useSession();
  const quota = useQuery(myPlanQuery(tenantId, user?.id));
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const showSpaces = facilitiesVisible(!!settings?.facilities_enabled, isBoxStaff(role));
  const brand = settings as { theme_preset?: string; logo_url?: string | null } | null | undefined;
  useApplyTheme(brand?.theme_preset, tenantId);
  const canToggle = realRole === "coach" || realRole === "admin";
  // Navegar primero: así el guard de /admin no intercepta el cambio de vista a mitad de render.
  const toggle = () => { const m = boxMode === "athlete" ? "staff" : "athlete"; setBoxMode(m); void navigate({ to: m === "staff" ? "/admin" : "/dashboard" }); };
  const navigate = useNavigate();
  // Navegar primero, igual que el selector de la consola.
  const toConsole = () => { void navigate({ to: "/platform" }).then(() => setView("console")); };
  const items = [
    { to: "/dashboard" as const, label: "Inicio", icon: Home },
    { to: "/calendar" as const, label: "Calendario", icon: CalendarDays },
    { to: "/my-classes" as const, label: "Mi actividad", icon: ListChecks },
    ...(showSpaces ? [{ to: "/spaces" as const, label: "Espacios", icon: DoorOpen }] : []),
    ...(isBoxStaff(role) ? [{ to: "/admin" as const, label: "Gestión", icon: Settings2 }] : []),
    { to: "/profile" as const, label: "Perfil", icon: User },
  ];
  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };

  if (suspended && !platformRole) return <PhoneFrame><div className="flex flex-1 flex-col items-center justify-center px-6 text-center">{brand?.logo_url ? <BrandImage url={brand.logo_url} alt={tenantName ?? "Logo del box"} className="mb-5 h-20 max-w-[12rem] object-contain" /> : <Logo/>}<h1 className="mt-4 text-2xl font-bold">Cuenta suspendida</h1><p className="mt-3 max-w-sm text-muted-foreground">Tu acceso a {tenantName} está suspendido. Habla con el gimnasio para reactivarlo.</p><Button className="mt-6" variant="outline" onClick={signOut}><LogOut className="h-4 w-4"/>Salir</Button><div className="mt-10"><AppCredit /></div></div></PhoneFrame>;
  if (!canToggle && tenantId && role === "athlete" && quota.isPending) return <PhoneFrame><div className="flex flex-1 items-center justify-center text-muted-foreground">Comprobando tu acceso…</div></PhoneFrame>;
  if (!canToggle && needsMembershipWait(role, !!tenantId, !!quota.data)) return <PhoneFrame><div className="flex flex-1 flex-col px-6"><header className="flex w-full items-center justify-between py-6">{brand?.logo_url ? <BrandImage url={brand.logo_url} alt={tenantName ?? "Logo del box"} className="h-10 max-w-[10rem] object-contain" /> : <Logo/>}<Button variant="ghost" onClick={signOut}><LogOut className="h-4 w-4"/>Salir</Button></header><main className="flex w-full flex-1 flex-col items-center justify-center pb-24 text-center">{brand?.logo_url ? <BrandImage url={brand.logo_url} alt={tenantName ?? "Logo del box"} className="mb-5 h-24 max-w-[14rem] object-contain" /> : <Clock3 className="mb-5 h-12 w-12 text-primary"/>}<p className="mb-2 text-sm text-muted-foreground">Bienvenido a {tenantName}</p><h1 className="text-2xl font-bold">Tu acceso está pendiente</h1><p className="mt-3 max-w-sm text-muted-foreground">Espera a que tu gimnasio te asigne una cuota activa para entrar.</p>{quota.isError && <p role="alert" className="mt-3 text-sm text-destructive">No se pudo comprobar tu cuota. Inténtalo de nuevo.</p>}<Button className="mt-6" variant="outline" disabled={quota.isFetching} onClick={() => quota.refetch()}><RefreshCw className="h-4 w-4"/>Comprobar acceso</Button>{canToggle && <Button className="mt-3" variant="ghost" onClick={toggle}><Eye className="h-4 w-4"/>Volver a gestión</Button>}</main><div className="pb-6"><AppCredit /></div></div></PhoneFrame>;

  return (
    <PhoneFrame>
      <header className="z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-background/90 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:pt-8">
          <div className="min-w-0">
          {brand?.logo_url ? <BrandImage url={brand.logo_url} alt={tenantName ?? "Logo del box"} className="mb-1 h-6 max-w-[6rem] object-contain" /> : null}
          <div className="flex items-center gap-1"><h1 className="min-w-0 break-words text-xl font-bold">{title}</h1><ScreenHelp /></div>
        </div>
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">{action}{platformRole && <button type="button" onClick={toConsole} aria-label="Volver a la consola de plataforma" title="Consola de plataforma" className="rounded-md p-2 text-muted-foreground"><ShieldCheck className="h-5 w-5" /></button>}<NotificationBell />{canToggle && <button onClick={toggle} aria-label="Cambiar vista" className="rounded-md p-2 text-muted-foreground"><Eye className="h-5 w-5" /></button>}</div>
      </header>
      <main className="scrollbar-none mx-auto min-h-0 w-full max-w-lg flex-1 overflow-y-auto overscroll-y-contain px-4 py-5 [-webkit-overflow-scrolling:touch]">
        {canToggle && role === "athlete" && !quota.isPending && !quota.data && <p className="mb-4 rounded-md border border-warning/50 bg-warning/10 p-3 text-sm text-warning">Vista previa como usuario del gym: no tienes cuota asignada, así que verás las clases bloqueadas como un socio sin cuota.</p>}
        {children}
        {tenantName && <footer className="mt-10 flex flex-col items-center gap-2 pb-4">{brand?.logo_url && <BrandImage url={brand.logo_url} alt="" className="h-5 max-w-[5rem] object-contain opacity-70" />}<AppCredit prefix={tenantName} /></footer>}
      </main>
      <nav className="z-20 flex shrink-0 border-t border-border bg-sidebar pb-[env(safe-area-inset-bottom)]">
        {items.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground" activeProps={{ className: "text-primary" }}>
            <Icon className="h-5 w-5" />{label}
          </Link>
        ))}
      </nav>
    </PhoneFrame>
  );
}
