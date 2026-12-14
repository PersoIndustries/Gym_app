/** Recorta al centro y reduce una imagen a un avatar cuadrado (WebP si el navegador lo permite; si no, JPEG). */
const TYPES = ["image/webp", "image/jpeg"] as const;
const QUALITIES = [0.85, 0.7, 0.5];

function encode(canvas: HTMLCanvasElement, type: (typeof TYPES)[number], quality: number): string | null {
  const data = canvas.toDataURL(type, quality);
  return data.startsWith(`data:${type}`) ? data : null;
}

export async function avatarDataUrl(file: File, size = 120): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Elige una imagen");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("No se pudo leer la imagen")); i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    const ctx = c.getContext("2d"); if (!ctx) throw new Error("No se pudo preparar la foto");
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    for (const type of TYPES) {
      for (const q of QUALITIES) {
        const d = encode(c, type, q);
        if (d && d.length <= 40000) return d;
      }
    }
    throw new Error("Tu navegador no puede preparar la foto");
  } finally { URL.revokeObjectURL(url); }
}

export const isValidAvatar = (v: string) =>
  /^https:\/\/\S+$/.test(v) ||
  /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
