import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useSession } from "@/lib/auth/session";
import {
  platformDeleteUser,
  platformRemoveMembership,
  platformUsersQuery,
  type PlatformUser,
} from "@/lib/data/platform";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/platform_/users")({
  head: pageHead("Usuarios", "Cuentas de la plataforma: boxes, baja y borrado."),
  component: PlatformUsers,
});

const ROLE: Record<string, string> = { athlete: "Atleta", coach: "Coach", admin: "Admin box" };
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Error");

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

function gymsLabel(u: PlatformUser) {
  if (!u.gyms.length) return "Sin gimnasio";
  return u.gyms.map((g) => g.tenant_name).join(", ");
}

function PlatformUsers() {
  const { platformRole, loading } = useSession();
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;
  if (platformRole !== "super_admin") return <Navigate to="/platform" />;
  return <Console />;
}

function Console() {
  const { user } = useSession();
  const qc = useQueryClient();
  const { data = [], isLoading, isError, error } = useQuery(platformUsersQuery());
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState<string | null>(null);
  const inv = () => void qc.invalidateQueries({ queryKey: ["platform", "users"] });

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = needle
      ? data.filter((u) => `${u.full_name ?? ""} ${u.email ?? ""} ${u.gyms.map((g) => g.tenant_name).join(" ")}`.toLowerCase().includes(needle))
      : data;
    return [...rows].sort((a, b) => (a.full_name || a.email || "").localeCompare(b.full_name || b.email || "", "es", { sensitivity: "base" }));
  }, [data, q]);

  const selected: PlatformUser | null = openId ? data.find((u) => u.id === openId) ?? null : null;
  const isSelf = selected?.id === user?.id;

  const leave = useMutation({
    mutationFn: (memberId: string) => platformRemoveMembership(memberId),
    onSuccess: () => { inv(); setConfirmLeave(null); toast.success("Quitado del gimnasio"); },
    onError: err,
  });
  const del = useMutation({
    mutationFn: () => platformDeleteUser(selected!.id),
    onSuccess: () => { inv(); setConfirmDelete(false); setOpenId(null); toast.success("Usuario eliminado"); },
    onError: err,
  });

  return (
    <ConsoleShell
      title="Usuarios"
      subtitle="Cuentas de la app: a qué boxes pertenecen y borrado irreversible."
      action={<Input placeholder="Buscar nombre, email o box…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" />}
    >
      {isError && <p className="mb-4 text-sm text-destructive">{error instanceof Error ? error.message : "No se pudieron cargar"}</p>}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">{shown.length} de {data.length} usuarios</p>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card md:hidden">
            {shown.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => setOpenId(u.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{u.full_name || "Sin nombre"}</span>
                    <span className="block truncate text-xs text-muted-foreground">{u.email || "Sin email"}</span>
                    <span className="block truncate text-xs text-muted-foreground">{gymsLabel(u)}</span>
                  </span>
                  <Badge variant="outline" className="shrink-0">{u.gyms.length}</Badge>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">Ningún usuario coincide.</li>}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Gimnasios</TableHead>
                  <TableHead className="text-right">Boxes</TableHead>
                  <TableHead>Alta</TableHead>
                  <TableHead>Último acceso</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((u) => (
                  <TableRow key={u.id} className="cursor-pointer" onClick={() => setOpenId(u.id)}>
                    <TableCell className="max-w-[12rem] truncate font-medium">{u.full_name || "Sin nombre"}</TableCell>
                    <TableCell className="max-w-[14rem] truncate text-muted-foreground">{u.email || "—"}</TableCell>
                    <TableCell className="max-w-[16rem] truncate text-sm">{gymsLabel(u)}</TableCell>
                    <TableCell className="text-right tabular-nums">{u.gyms.length}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{fmtDate(u.created_at)}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{fmtDate(u.last_sign_in_at)}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setOpenId(u.id); }}>
                        Ver
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {shown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-sm text-muted-foreground">
                      Ningún usuario coincide.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <Sheet open={!!selected} onOpenChange={(o) => { if (!o) { setOpenId(null); setConfirmDelete(false); setConfirmLeave(null); } }}>
        <SheetContent className="flex w-full flex-col gap-4 sm:max-w-md">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.full_name || "Sin nombre"}</SheetTitle>
                <p className="text-sm text-muted-foreground">{selected.email || "Sin email"}</p>
              </SheetHeader>
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>Alta: {selected.created_at?.slice(0, 10) ?? "—"}</p>
                <p>Último acceso: {selected.last_sign_in_at?.slice(0, 16)?.replace("T", " ") ?? "Nunca"}</p>
              </div>
              <section>
                <h3 className="mb-2 text-sm font-semibold">Gimnasios</h3>
                {selected.gyms.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No pertenece a ningún box.</p>
                ) : (
                  <ul className="space-y-2">
                    {selected.gyms.map((g) => (
                      <li key={g.member_id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{g.tenant_name}</span>
                          <span className="text-xs text-muted-foreground">{ROLE[g.role] ?? g.role}{g.status === "suspended" ? " · Suspendido" : ""}</span>
                        </span>
                        <Button size="sm" variant="ghost" disabled={leave.isPending} onClick={() => setConfirmLeave(g.member_id)}>
                          Quitar
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <div className="mt-auto border-t border-border pt-4">
                <Button variant="destructive" className="w-full" disabled={isSelf || del.isPending} onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  {isSelf ? "No puedes borrarte a ti" : "Eliminar cuenta"}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">Borra login, perfil y datos asociados. Si es el único admin de un box, quítalo antes o elimina el gimnasio.</p>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!confirmLeave} onOpenChange={(o) => !o && setConfirmLeave(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Quitar del gimnasio?</AlertDialogTitle>
            <AlertDialogDescription>Deja de ser socio de ese box. Si es el único admin activo, la base de datos lo bloqueará.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmLeave && leave.mutate(confirmLeave)}>Quitar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta cuenta?</AlertDialogTitle>
            <AlertDialogDescription>Acción irreversible: no podrá volver a entrar con ese usuario.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate()}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConsoleShell>
  );
}
