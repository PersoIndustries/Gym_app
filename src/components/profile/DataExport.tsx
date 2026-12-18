import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth/session";
import { loadMyData, myDataBlob, myDataFileName } from "@/lib/data/my-data";
import { deliverFile } from "@/lib/export/answers";

export function DataExport() {
  const { user } = useSession();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!user) return;
    setBusy(true);
    try { await deliverFile(myDataBlob(await loadMyData(user.id, user.email ?? null)), myDataFileName()); }
    catch { toast.error("No se pudieron exportar tus datos. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  };
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">Exportar tus datos</h2>
      <p className="mt-1 text-sm text-muted-foreground">Descarga una copia de tu ficha, cuotas, clases, marcas, reservas y eventos. Es tu derecho de acceso y portabilidad.</p>
      <Button className="mt-3" variant="outline" disabled={busy} onClick={() => void run()}>
        <Download className="h-4 w-4" />{busy ? "Preparando…" : "Descargar mis datos"}
      </Button>
    </section>
  );
}
