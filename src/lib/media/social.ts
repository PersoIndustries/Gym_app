import { canvasBlob, loadImage, SOCIAL_WIDTH as W, SOCIAL_HEIGHT as H } from './images';
export const PHOTO_FILTERS = { original: 'none', contrast: 'contrast(1.25) saturate(0.9)', mono: 'grayscale(1) contrast(1.2)', vivid: 'saturate(1.35) contrast(1.08)', warm: 'sepia(0.3) saturate(1.15)' };
export type PhotoFilter = keyof typeof PHOTO_FILTERS;
export const FILTER_LABEL: Record<PhotoFilter, string> = { original: 'Original', contrast: 'Contraste', mono: 'B/N', vivid: 'Vivo', warm: 'Cálido' };
export type SocialStyle = 'badge' | 'board' | 'minimal' | 'classLogo' | 'gymLogo';
export const STYLE_LABEL: Record<SocialStyle, string> = { badge: 'Insignia', board: 'Pizarra', minimal: 'Sello', classLogo: 'Logo clase', gymLogo: 'Logo gym' };
export type LogoMode = 'both' | 'class' | 'gym' | 'none';
export const LOGO_LABEL: Record<LogoMode, string> = { both: 'Ambos', class: 'Clase', gym: 'Gimnasio', none: 'Ninguno' };
export interface Bounds { top: number; bottom: number }
export interface CropArea { x: number; y: number; width: number; height: number }
export interface SocialStat { label: string; value: string }
export interface SocialOpts { photo: string; crop: CropArea; filter: PhotoFilter; style: SocialStyle; title: string; gym: string; activity: string; date: string; gymLogo: string | null; activityLogo?: string | null; offset?: number; offsetX?: number; logos?: LogoMode; brand?: 'bottom' | 'side'; showDate?: boolean; showTime?: boolean; pr?: boolean; stats: SocialStat[]; lines: string[] }
const FONT = '"Space Grotesk", "IBM Plex Sans", Arial, sans-serif';
const M = 72;
/** Zonas que suelen tapar las apps de historias: arriba la barra de perfil, abajo la caja de mensaje. */
export const SAFE_TOP = 250, SAFE_BOTTOM = 1580, SAFE_RIGHT = 140;
export const outsideSafe = (b: Bounds) => b.top < SAFE_TOP || b.bottom > SAFE_BOTTOM;
export const isLogoStyle = (s: SocialStyle) => s === 'classLogo' || s === 'gymLogo';
const LIME = '#c5f03c';
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []; let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (ctx.measureText(word).width > width) { if (line) { lines.push(line); line = ''; } let part = ''; for (const ch of word) { if (ctx.measureText(part + ch).width > width) { lines.push(part); part = ''; } part += ch; } line = part; }
    else if (line && ctx.measureText(`${line} ${word}`).width > width) { lines.push(line); line = word; }
    else line += `${line ? ' ' : ''}${word}`;
  }
  if (line) lines.push(line); return lines;
}
function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function glass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 36) {
  ctx.save(); round(ctx, x, y, w, h, r); ctx.fillStyle = 'rgba(10,12,16,0.42)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.stroke(); ctx.restore();
}
/** Conserva los colores del logo; solo un logo de trazo oscuro sobre transparente se pasa a blanco para que se lea sobre la foto. */
async function logoMark(url: string, maxW: number, maxH: number) {
  const img = await loadImage(url); const s = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const x = c.getContext('2d')!; x.drawImage(img, 0, 0, c.width, c.height);
  try {
    const d = x.getImageData(0, 0, c.width, c.height).data; let clear = 0, n = 0, lum = 0;
    for (let i = 0; i < d.length; i += 16) { if ((d[i + 3] ?? 0) < 40) clear++; else { n++; lum += 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0); } }
    if (n && clear > n * 0.15 && lum / n < 70) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  } catch { /* sin acceso a los píxeles: se deja tal cual */ }
  return c;
}
function fit(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = 800) { let s = size; ctx.font = `${weight} ${s}px ${FONT}`; while (ctx.measureText(text).width > max && s > 24) { s -= 2; ctx.font = `${weight} ${s}px ${FONT}`; } return s; }
/** Dibuja la foto y devuelve dónde quedó el bloque movible, para avisar si sale de la zona segura. */
export async function drawSocialPhoto(canvas: HTMLCanvasElement, o: SocialOpts): Promise<Bounds> {
  canvas.width = W; canvas.height = H; const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('No se pudo preparar la foto');
  ctx.clearRect(0, 0, W, H);
  const solo = isLogoStyle(o.style);
  const img = await loadImage(o.photo); const { x, y, width, height } = o.crop;
  ctx.filter = PHOTO_FILTERS[o.filter]; ctx.drawImage(img, x, y, width, height, 0, 0, W, H); ctx.filter = 'none';
  // Viñetas suaves
  let g = ctx.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 420);
  const bottom = solo || o.style === 'minimal' ? 620 : 1100; g = ctx.createLinearGradient(0, H - bottom, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.62)'); ctx.fillStyle = g; ctx.fillRect(0, H - bottom, W, bottom);
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18;
  const off = o.offset ?? 0;
  // Posición libre: solo se evita que el bloque desaparezca del todo
  const place = (base: number, h: number) => Math.min(H - 80, Math.max(80 - h, base + off));
  let bounds: Bounds;
  if (solo) {
    const url = o.style === 'classLogo' ? o.activityLogo : o.gymLogo;
    const mark = url ? await logoMark(url, 460, 340).catch(() => null) : null;
    if (!mark) throw new Error('No hay logo para este estilo');
    const lx = Math.min(W - 80, Math.max(80 - mark.width, (W - mark.width) / 2 + (o.offsetX ?? 0))); const ly = place(SAFE_BOTTOM - mark.height - 40, mark.height);
    ctx.drawImage(mark, lx, ly); bounds = { top: ly, bottom: ly + mark.height };
  } else {
    // Cabecera: logo de la clase (protagonista) y logo del box (más pequeño). Sin logo no se muestra nada.
    const mode = o.logos ?? 'both';
    const act = mode !== 'gym' && mode !== 'none' && o.activityLogo ? await logoMark(o.activityLogo, 260, 150).catch(() => null) : null;
    const logo = mode !== 'class' && mode !== 'none' && o.gymLogo ? await logoMark(o.gymLogo, 200, 84).catch(() => null) : null;
    const HY = SAFE_TOP; const hh = act ? 150 : logo ? 84 : 0; let hx = M;
    if (act) { ctx.drawImage(act, hx, HY + (hh - act.height) / 2); hx += act.width + 30; }
    if (logo) { if (act) { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(hx - 16, HY + hh / 2 - 30, 2, 60); hx += 14; } ctx.drawImage(logo, hx, HY + (hh - logo.height) / 2); }
    if (o.showDate !== false) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `700 26px ${FONT}`; ctx.fillText(o.date.toUpperCase(), M, HY + hh + (hh ? 46 : 30)); }
    const stats = (o.showTime === false ? o.stats.filter(s => !/^(duración|tiempo)$/i.test(s.label)) : o.stats).slice(0, 3);
    const drawStats = (top: number, left: number, w: number) => { if (!stats.length) return 0; const cw = w / stats.length; stats.forEach((s, i) => { const cx = left + i * cw; ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `700 22px ${FONT}`; ctx.fillText(s.label.toUpperCase(), cx, top); ctx.fillStyle = '#fff'; fit(ctx, s.value, cw - 20, 64, 800); ctx.fillText(s.value, cx, top + 66); }); return 96; };
    const pill = (text: string, px: number, py: number) => { ctx.font = `700 24px ${FONT}`; const w = ctx.measureText(text.toUpperCase()).width + 40; ctx.save(); ctx.shadowBlur = 0; round(ctx, px, py, w, 46, 23); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(text.toUpperCase(), px + 20, py + 32); ctx.restore(); };
    const prBadge = (right: number, py: number) => { if (!o.pr) return; ctx.save(); ctx.shadowBlur = 0; ctx.font = `900 26px ${FONT}`; const w = ctx.measureText('NUEVO PR').width + 44; round(ctx, right - w, py, w, 50, 25); ctx.fillStyle = LIME; ctx.fill(); ctx.fillStyle = '#10140a'; ctx.fillText('NUEVO PR', right - w + 22, py + 35); ctx.restore(); };
    if (o.style === 'minimal') {
      const ty = place(SAFE_BOTTOM - 100, 100) + 70; prBadge(W - M, ty - 170);
      ctx.fillStyle = '#fff'; fit(ctx, o.title.toUpperCase(), W - 2 * M, 92, 900); ctx.fillText(o.title.toUpperCase(), M, ty);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = `600 28px ${FONT}`; const sub = wrap(ctx, [o.activity, ...stats.map(s2 => s2.value)].join('  ·  '), W - 2 * M).slice(0, 2); sub.forEach((l, i) => ctx.fillText(l, M, ty + 56 + i * 38));
      bounds = { top: ty - (o.pr ? 170 : 90), bottom: ty + 30 + sub.length * 38 };
    } else if (o.style === 'badge') {
      const bw = W - 2 * M; const bh = stats.length ? 400 : 290; const by = place(SAFE_BOTTOM - bh, bh); glass(ctx, M, by, bw, bh);
      ctx.shadowBlur = 0; pill(o.activity, M + 44, by + 44); prBadge(M + bw - 44, by + 42);
      ctx.fillStyle = '#fff'; fit(ctx, o.title.toUpperCase(), bw - 88, 76, 900); ctx.fillText(o.title.toUpperCase(), M + 44, by + 180);
      if (stats.length) drawStats(by + 262, M + 44, bw - 88);
      else { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = `500 30px ${FONT}`; ctx.fillText(o.lines.filter(Boolean)[0]?.slice(0, 60) ?? 'Sesión completada', M + 44, by + 236); }
      bounds = { top: by, bottom: by + bh };
    } else {
      const bw = W - 2 * M; const maxH = SAFE_BOTTOM - SAFE_TOP - 170; ctx.shadowBlur = 0;
      let size = 34; let lines: string[] = []; ctx.font = `500 ${size}px ${FONT}`;
      while (size >= 20) { ctx.font = `500 ${size}px ${FONT}`; lines = o.lines.flatMap(l => l ? wrap(ctx, l, bw - 88) : ['']); if (lines.length * size * 1.45 <= maxH - 330) break; size -= 2; }
      if (size < 20) throw new Error('El entreno es muy largo; elige una fase');
      const statH = stats.length ? 130 : 0; const bh = 250 + statH + lines.length * size * 1.45; const by = place(SAFE_BOTTOM - bh, bh); glass(ctx, M, by, bw, bh);
      pill(o.activity, M + 44, by + 44); prBadge(M + bw - 44, by + 42); ctx.fillStyle = '#fff'; fit(ctx, o.title.toUpperCase(), bw - 88, 62, 900); ctx.fillText(o.title.toUpperCase(), M + 44, by + 168);
      if (stats.length) drawStats(by + 236, M + 44, bw - 88);
      let ly = by + 230 + statH + size; const heads = new Set(o.lines.filter(l => l && l === l.toUpperCase() && /[A-ZÁÉÍÓÚ]/.test(l)));
      for (const l of lines) { const head = heads.has(l); ctx.fillStyle = head ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.95)'; ctx.font = `${head ? 800 : 500} ${head ? size * 0.75 : size}px ${FONT}`; ctx.fillText(l, M + 44, ly); ly += size * 1.45; }
      bounds = { top: by, bottom: by + bh };
    }
  }
  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.font = `600 20px ${FONT}`; ctx.textAlign = 'center';
  if (o.brand === 'side') { ctx.save(); ctx.translate(44, H / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('POWERED BY MEOWSCLE', 0, 0); ctx.restore(); }
  else ctx.fillText('POWERED BY MEOWSCLE', W / 2, SAFE_BOTTOM + 40);
  ctx.textAlign = 'left';
  return bounds;
}
export async function renderSocialPhoto(canvas: HTMLCanvasElement, o: SocialOpts) { await drawSocialPhoto(canvas, o); return canvasBlob(canvas, 'image/jpeg', 0.92); }

/** Nombre único por descarga (título + fecha-hora) para no sobrescribir en la galería. */
export function socialPhotoFileName(title: string, when = new Date()) {
  const slug = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "entreno";
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const stamp = `${when.getFullYear()}${p(when.getMonth() + 1)}${p(when.getDate())}-${p(when.getHours())}${p(when.getMinutes())}${p(when.getSeconds())}${p(when.getMilliseconds(), 3)}`;
  return `entreno-${slug}-${stamp}.jpg`;
}
