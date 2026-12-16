import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Building2, CalendarDays, Code2, Dumbbell, Layers, LogOut, Menu, MessageSquareHeart, Newspaper, Ticket, Users, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { eventInboxQuery } from "@/lib/data/events";
import { useSession } from "@/lib/auth/session";
import { AppCredit } from "./AppCredit";
import { Logo } from "./Logo";
import { RoleSwitcher } from "./RoleSwitcher";
import { ScreenHelp } from "@/components/ScreenHelp";
import { useApplyTheme } from "@/lib/brand/use-box-theme";
import { DEFAULT_THEME } from "@/lib/brand/themes";

type NavItem = { to: string; label: string; icon: LucideIcon; adminOnly?: boolean; exact?: boolean };
type NavGroup = { id: string; label: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  {
    id: "operar",
    label: "Operar",
    items: [
      { to: "/platform", label: "Inicio", icon: Building2, exact: true },
      { to: "/platform/users", label: "Usuarios", icon: Users, adminOnly: true },
      { to: "/platform/events", label: "Eventos", icon: CalendarDays, adminOnly: true },
      { to: "/platform/feedback", label: "Feedback", icon: MessageSquareHeart, adminOnly: true },
    ],
  },
  {
    id: "producto",
    label: "Producto",
    items: [
      { to: "/platform/activities", label: "Actividades", icon: Layers },
      { to: "/platform/exercises", label: "Ejercicios", icon: Dumbbell },
    ],
  },
  {
    id: "negocio",
    label: "Negocio",
    items: [
      { to: "/codes", label: "Códigos", icon: Ticket, adminOnly: true },
      { to: "/metrics", label: "Métricas", icon: BarChart3 },
    ],
  },
  {
    id: "plataforma",
    label: "Plataforma",
    items: [
      { to: "/platform/changelog", label: "Novedades", icon: Newspaper },
      { to: "/dev", label: "Roadmap", icon: Code2 },
    ],
  },
];

/** Consola de Super Admin / Developer: menú lateral en escritorio y menú desplegable en móvil. */
export function ConsoleShell({ title, subtitle, children, action }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode }) {
  const navigate = useNavigate();
  const { platformRole, setView } = useSession();
  const [open, setOpen] = useState(false);
  useApplyTheme(DEFAULT_THEME);
  // Entrar por enlace directo a /platform no pasaba por setView; alinear el contexto con la consola.
  useEffect(() => { setView("console"); }, [setView]);
  const { data: inbox } = useQuery(eventInboxQuery(platformRole === "super_admin"));
  const pending = inbox ? inbox.review + inbox.proposals + inbox.claims : 0;
  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const visible = GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.adminOnly || platformRole === "super_admin"),
  })).filter((g) => g.items.length > 0);
  const nav = (
    <nav className="flex flex-col gap-5">
      {visible.map((g) => (
        <div key={g.id}>
          <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{g.label}</p>
          <div className="flex flex-col gap-1">
            {g.items.map(({ to, label, icon: Icon, exact }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                activeOptions={{ exact: exact ?? true }}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
                activeProps={{ className: "bg-sidebar-accent text-primary" }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {to === "/platform/events" && pending > 0 && (
                  <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground" aria-label={`${pending} pendientes`}>
                    {pending}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
  const foot = <><RoleSwitcher className="mb-2 w-full" /><button onClick={signOut} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent"><LogOut className="h-4 w-4" />Salir</button></>;
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-5 lg:flex">
        <Logo /><p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">Consola plataforma</p><div className="mt-3"><AppCredit /></div>
        <div className="mt-8 flex-1 overflow-y-auto">{nav}</div>
        {foot}
      </aside>
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-background px-4 py-2 lg:hidden">
          <div className="min-w-0"><Logo /></div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild><button aria-label="Abrir menú" className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border"><Menu className="h-5 w-5" />{pending > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-primary" />}</button></SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col bg-sidebar p-4">
              <SheetHeader className="p-0 text-left"><SheetTitle className="text-xs uppercase tracking-widest text-muted-foreground">Consola plataforma</SheetTitle></SheetHeader>
              <div className="mt-4 flex-1 overflow-y-auto">{nav}</div>
              {foot}
            </SheetContent>
          </Sheet>
        </div>
        <header className="flex flex-col gap-3 border-b border-border px-4 py-4 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:gap-4 lg:px-10 lg:py-6">
          <div className="min-w-0"><div className="flex items-center gap-1"><h1 className="min-w-0 text-2xl font-bold lg:text-3xl">{title}</h1><ScreenHelp /></div>{subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}</div>
          {action && <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{action}</div>}
        </header>
        <main className="px-4 py-4 lg:px-10 lg:py-6">{children}</main>
      </div>
    </div>
  );
}
