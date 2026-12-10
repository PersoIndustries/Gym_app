import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useSession } from "@/lib/auth/session";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ROLE: Record<string, string> = { athlete: "Atleta", coach: "Coach", admin: "Admin" };
const onConsolePath = (path: string) => /^\/(platform|codes|metrics|dev)(\/|$)/.test(path);

/** Selector de contexto: box activo (si perteneces a varios) o consola de plataforma. Roles reales de la base de datos. */
export function RoleSwitcher({ className }: { className?: string }) {
  const { memberships, platformRole, tenantId, view, setTenantId, setView, setBoxMode } = useSession();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (memberships.length + (platformRole ? 1 : 0) < 2) return null;
  // La ruta manda: en la consola debe verse «Consola plataforma», aunque bf.view aún diga box.
  const value = onConsolePath(pathname) || view === "console" ? "console" : tenantId ?? "";
  return (
    <Select value={value} onValueChange={(v) => {
      if (v === "console") {
        // Ir primero a /platform: si aún eres admin del box, /admin no te echa a mitad de cambio.
        void navigate({ to: "/platform" }).then(() => setView("console"));
        return;
      }
      // Salir de consola ANTES de navegar: /dashboard redirige a /platform mientras role siga siendo super_admin.
      const m = memberships.find((x) => x.tenant_id === v);
      const staff = m?.role === "admin" || m?.role === "coach";
      setTenantId(v);
      setView("box");
      if (staff) setBoxMode("staff");
      void navigate({ to: staff ? "/admin" : "/dashboard" });
    }}>
      <SelectTrigger className={className} aria-label="Cambiar de box"><SelectValue /></SelectTrigger>
      <SelectContent>
        {memberships.map((m) => <SelectItem key={m.tenant_id} value={m.tenant_id}>{m.tenant_name} · {ROLE[m.role]}</SelectItem>)}
        {platformRole && <SelectItem value="console">Consola plataforma</SelectItem>}
      </SelectContent>
    </Select>
  );
}
