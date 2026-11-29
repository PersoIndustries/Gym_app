import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const save = (href: string, name: string) => { const a = document.createElement("a"); a.href = href; a.download = name; a.click(); };

/** QR descargable (PNG 1024 px y SVG) del enlace de invitación de un código. */
export function InviteQr({ code, planName }: { code: string; planName?: string | undefined }) {
  const [open, setOpen] = useState(false); const [png, setPng] = useState("");
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/b/${encodeURIComponent(code)}`;
  useEffect(() => { if (open && url) QRCode.toDataURL(url, { width: 1024, margin: 2 }).then(setPng); }, [open, url]);
  const svg = async () => { const s = await QRCode.toString(url, { type: "svg", margin: 2 }); const u = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" })); save(u, `qr-${code}.svg`); URL.revokeObjectURL(u); };
  return <>
    <Button size="icon" variant="ghost" aria-label={`Ver QR del código ${code}`} onClick={() => setOpen(true)}><QrCode /></Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>QR de acceso · {code}</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">{planName ?? "Sin cuota automática"}</p>
      {png && <img src={png} alt={`Código QR para ${code}`} className="mx-auto w-64 rounded-lg bg-white" />}
      <p className="break-all text-center font-mono text-xs text-muted-foreground">{url}</p>
      <div className="grid grid-cols-2 gap-2"><Button disabled={!png} onClick={() => save(png, `qr-${code}.png`)}><Download />PNG</Button><Button variant="outline" onClick={svg}><Download />SVG</Button></div>
    </DialogContent></Dialog>
  </>;
}
