import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPlatformTenant, platformTenantsQuery } from "@/lib/data/platform";

function CreateTenantDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: "", city: "", code: "", approval: false });
  const create = useMutation({
    mutationFn: () => createPlatformTenant({ name: f.name, city: f.city, code: f.code, requires_approval: f.approval }),
    onSuccess: () => {
      toast.success("Box creado");
      onOpenChange(false);
      setF({ name: "", city: "", code: "", approval: false });
      qc.invalidateQueries({ queryKey: ["platform-tenants"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo crear"),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo box</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <Input placeholder="Nombre del box" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Input placeholder="Ciudad" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          <Input placeholder="Código de acceso (p. ej. NORTE26)" className="font-mono uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
          <label className="flex items-center justify-between text-sm">
            Los socios necesitan aprobación
            <Switch checked={f.approval} onCheckedChange={(v) => setF({ ...f, approval: v })} />
          </label>
        </div>
        <DialogFooter>
          <Button disabled={!f.name || !f.code || create.isPending} onClick={() => create.mutate()}>
            Crear
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Botón + diálogo de alta (RPC create_tenant). */
export function CreateTenantButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Crear box
      </Button>
      <CreateTenantDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Listado + alta para /create-gym. */
export function RealTenants() {
  const { data = [] } = useQuery(platformTenantsQuery());
  const [open, setOpen] = useState(false);
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Boxes ({data.length})</h2>
        <Button size="sm" onClick={() => setOpen(true)}>
          Crear box
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.map((t) => (
          <div key={t.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between">
              <p className="font-semibold">{t.name}</p>
              <Badge variant={t.status === "active" ? "default" : "secondary"}>{t.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {t.city ?? "—"} · {t.members} miembros
            </p>
            {t.invite_code && (
              <p className="mt-2 text-sm">
                Código <span className="font-mono text-primary">{t.invite_code}</span>
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t.plan_label} · {t.owner_name ?? "sin titular"}
            </p>
          </div>
        ))}
      </div>
      <CreateTenantDialog open={open} onOpenChange={setOpen} />
    </section>
  );
}
