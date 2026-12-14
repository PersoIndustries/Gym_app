import { useEffect, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import { Camera, Download, ImagePlus, Share2, Crop, Check, LayoutTemplate, Sparkles, MoveVertical, Layers, Eye, Heart, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { validateImage } from '@/lib/media/images';
import { drawSocialPhoto, FILTER_LABEL, isLogoStyle, LOGO_LABEL, outsideSafe, PHOTO_FILTERS, renderSocialPhoto, SAFE_BOTTOM, SAFE_TOP, STYLE_LABEL, socialPhotoFileName, type Bounds, type CropArea, type LogoMode, type PhotoFilter, type SocialStat, type SocialStyle } from '@/lib/media/social';
import { resolveLogo } from '@/lib/data/media';
import { cn } from '@/lib/utils';
type Section = { key: string; title: string; lines: string[] };
type Tool = 'style' | 'filter' | 'pos' | 'content' | 'visible';
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" onClick={onClick} aria-pressed={on} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/40 text-muted-foreground')}>{children}</button>;
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div><p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">{label}</p><div className="flex flex-wrap gap-2">{children}</div></div>;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export function SocialPhoto({ title, gym, activity, date, gymLogo, activityLogo, stats, sections }: { title: string; gym: string; activity: string; date: string; gymLogo: string | null | undefined; activityLogo?: string | null | undefined; stats: SocialStat[]; sections: Section[] }) {
  const [open, setOpen] = useState(false); const [photo, setPhoto] = useState(''); const [crop, setCrop] = useState({ x: 0, y: 0 }); const [zoom, setZoom] = useState(1); const [area, setArea] = useState<CropArea | null>(null);
  const [cropping, setCropping] = useState(true); const [filter, setFilter] = useState<PhotoFilter>('original'); const [style, setStyle] = useState<SocialStyle>(sections.length ? 'board' : 'badge'); const [phase, setPhase] = useState('all');
  const [error, setError] = useState(''); const [offset, setOffset] = useState(0); const [offsetX, setOffsetX] = useState(0); const [tool, setTool] = useState<Tool | null>(null); const [actLogo, setActLogo] = useState<string | null>(null); const [logo, setLogo] = useState<string | null>(null);
  const [logos, setLogos] = useState<LogoMode>('both'); const [brand, setBrand] = useState<'bottom' | 'side'>('bottom'); const [showDate, setShowDate] = useState(true); const [showTime, setShowTime] = useState(true); const [pr, setPr] = useState(false);
  const [bounds, setBounds] = useState<Bounds | null>(null); const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null); const canvas = useRef<HTMLCanvasElement>(null); const file = useRef<HTMLInputElement>(null); const camera = useRef<HTMLInputElement>(null);
  const solo = isLogoStyle(style);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  useEffect(() => { if (location.hash === '#foto') setOpen(true); }, []);
  useEffect(() => { if (open) resolveLogo(activityLogo).then(l => setActLogo(l ?? null)).catch(() => setActLogo(null)); }, [open, activityLogo]);
  useEffect(() => { if (open) resolveLogo(gymLogo).then(l => setLogo(l ?? null)).catch(() => setLogo(null)); }, [open, gymLogo]);
  const pick = (image: File | undefined) => { if (!image) return; try { validateImage(image); setPhoto(URL.createObjectURL(image)); setCrop({ x: 0, y: 0 }); setZoom(1); setArea(null); setCropping(true); setError(''); } catch (err) { setError(err instanceof Error ? err.message : 'Imagen no válida'); } };
  const opts = () => area && { photo, crop: area, filter, style, title, gym, activity, date, gymLogo: logo, activityLogo: actLogo, offset, offsetX, logos, brand, showDate, showTime, pr, stats, lines: sections.filter(s => phase === 'all' || s.key === phase).flatMap(s => [s.title.toUpperCase(), ...s.lines, '']).slice(0, -1) };
  useEffect(() => { const o = opts(); if (cropping || !o || !canvas.current) return; let live = true; drawSocialPhoto(canvas.current, o).then(b => { if (live) { setBounds(b); setError(''); } }).catch(e => live && setError(e instanceof Error ? e.message : 'No se pudo preparar la foto')); return () => { live = false; }; }, [cropping, area, filter, style, phase, logo, actLogo, offset, offsetX, logos, brand, showDate, showTime, pr, photo]);
  async function blob() { const o = opts(); if (!o) return null; return renderSocialPhoto(document.createElement('canvas'), o); }
  async function share() { const b = await blob(); if (!b) return; const name = socialPhotoFileName(title); const f = new File([b], name, { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title }); } catch { /* cancelado */ } } else download(b, name); }
  function download(b: Blob, name = socialPhotoFileName(title)) { const url = URL.createObjectURL(b); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const pickStyle = (s: SocialStyle) => { setStyle(s); setOffset(0); setOffsetX(0); };
  const move = (to: 'top' | 'center' | 'bottom') => { setOffsetX(0); if (to === 'bottom') return setOffset(0); if (!bounds) return; const target = to === 'top' ? SAFE_TOP + (solo ? 0 : 230) : (SAFE_TOP + SAFE_BOTTOM) / 2 - (bounds.bottom - bounds.top) / 2; setOffset(o => clamp(o + target - bounds.top, -1800, 500)); };
  const styles = (Object.keys(STYLE_LABEL) as SocialStyle[]).filter(x => x === 'board' ? sections.length > 0 : x === 'classLogo' ? !!actLogo : x === 'gymLogo' ? !!logo : true);
  const tools: ReadonlyArray<readonly [Tool, typeof Layers, string]> = [['style', LayoutTemplate, 'Estilo'], ['filter', Sparkles, 'Filtro'], ['pos', MoveVertical, 'Posición'], ...(style === 'board' && sections.length > 1 ? [['content', Layers, 'Contenido'] as const] : []), ['visible', Eye, 'Mostrar']];
  const iconBtn = (on: boolean) => cn('flex min-w-0 max-w-16 flex-1 flex-col items-center gap-1 rounded-xl border py-1.5 text-[10px] font-medium transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/40 text-muted-foreground');
  const guide = dragging || (bounds !== null && outsideSafe(bounds));
  return <>
    <Button className="mt-4 w-full sm:w-auto" variant="outline" onClick={() => setOpen(true)}><Camera className="h-4 w-4"/>Compartir mi entreno</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="flex h-[100dvh] max-w-md flex-col gap-3 overflow-y-auto p-4 sm:h-auto sm:max-h-[94vh]">
      <DialogHeader><DialogTitle>Compartir mi entreno</DialogTitle></DialogHeader>
      <input ref={file} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" aria-label="Foto del entreno" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }}/>
      <input ref={camera} type="file" className="hidden" accept="image/*" capture="environment" aria-label="Hacer foto" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }}/>
      {!photo ? <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-8 text-center"><p className="text-sm text-muted-foreground">Elige una foto de la clase. Se queda en tu móvil, no se sube.</p><div className="flex gap-2"><Button onClick={() => camera.current?.click()}><Camera/>Hacer foto</Button><Button variant="outline" onClick={() => file.current?.click()}><ImagePlus/>Galería</Button></div></div> : <>
        <div className="relative mx-auto aspect-[9/16] h-[min(52dvh,560px)] max-w-full shrink-0 overflow-hidden rounded-xl bg-black">
          {cropping ? <Cropper image={photo} crop={crop} zoom={zoom} aspect={9/16} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, px) => setArea(px)} style={{ mediaStyle: { filter: PHOTO_FILTERS[filter] } }}/> : <>
            <canvas ref={canvas} aria-label="Vista previa: arrastra para mover el contenido" className="h-full w-full touch-none cursor-grab object-contain"
              onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY }; setDragging(true); e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerMove={e => { const d = drag.current; if (!d) return; const k = 1920 / e.currentTarget.clientHeight; const dx = (e.clientX - d.x) * k; const dy = (e.clientY - d.y) * k; drag.current = { x: e.clientX, y: e.clientY }; setOffset(o => clamp(o + dy, -1800, 500)); if (solo) setOffsetX(o => clamp(o + dx, -600, 600)); }}
              onPointerUp={() => { drag.current = null; setDragging(false); }} onPointerCancel={() => { drag.current = null; setDragging(false); }}/>
            {guide && <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute inset-x-0 top-0 h-[13%] border-b border-dashed border-white/60 bg-black/30 p-2"><div className="h-0.5 rounded bg-white/50"/><div className="mt-2 flex items-center gap-2"><span className="h-6 w-6 rounded-full bg-white/40"/><span className="h-2 w-20 rounded bg-white/40"/><span className="ml-auto text-sm leading-none text-white/60">✕</span></div></div>
              <div className="absolute inset-x-0 bottom-0 flex h-[17.7%] items-center gap-3 border-t border-dashed border-white/60 bg-black/30 px-3"><span className="h-8 flex-1 rounded-full border border-white/50"/><Heart className="h-5 w-5 text-white/60"/><Send className="h-5 w-5 text-white/60"/></div>
            </div>}
          </>}
        </div>
        {cropping ? <div className="space-y-3"><input aria-label="Zoom" type="range" min="1" max="3" step="0.05" value={zoom} onChange={e => setZoom(Number(e.target.value))} className="w-full accent-primary"/><div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => file.current?.click()}><ImagePlus/>Otra foto</Button><Button className="flex-1" disabled={!area} onClick={() => setCropping(false)}><Check/>Listo</Button></div></div> : <>
          <div className="flex justify-center gap-2">{tools.map(([k, Icon, label]) => <button key={k} type="button" aria-pressed={tool === k} onClick={() => setTool(tool === k ? null : k)} className={iconBtn(tool === k)}><Icon className="h-5 w-5"/>{label}</button>)}<button type="button" onClick={() => setCropping(true)} className={iconBtn(false)}><Crop className="h-5 w-5"/>Encuadre</button></div>
          {tool && <div className="rounded-xl border border-border bg-muted/20 p-3">
            {tool === 'visible' ? <div className="space-y-3">
              {!solo && <Row label="Logos">{(Object.keys(LOGO_LABEL) as LogoMode[]).map(m => <Chip key={m} on={logos === m} onClick={() => setLogos(m)}>{LOGO_LABEL[m]}</Chip>)}</Row>}
              <Row label="Powered by Meowscle"><Chip on={brand === 'bottom'} onClick={() => setBrand('bottom')}>Abajo</Chip><Chip on={brand === 'side'} onClick={() => setBrand('side')}>Lateral</Chip></Row>
              {!solo && <Row label="Datos"><Chip on={showDate} onClick={() => setShowDate(v => !v)}>Fecha</Chip><Chip on={showTime} onClick={() => setShowTime(v => !v)}>Tiempo</Chip><Chip on={pr} onClick={() => setPr(v => !v)}>Nuevo PR</Chip></Row>}
            </div> : <div className="flex gap-2 overflow-x-auto pb-1">
              {tool === 'style' && styles.map(x => <Chip key={x} on={style === x} onClick={() => pickStyle(x)}>{STYLE_LABEL[x]}</Chip>)}
              {tool === 'filter' && (Object.keys(FILTER_LABEL) as PhotoFilter[]).map(f => <Chip key={f} on={filter === f} onClick={() => setFilter(f)}>{FILTER_LABEL[f]}</Chip>)}
              {tool === 'pos' && <><Chip on={false} onClick={() => move('top')}>Arriba</Chip><Chip on={false} onClick={() => move('center')}>Centro</Chip><Chip on={offset === 0 && offsetX === 0} onClick={() => move('bottom')}>Abajo</Chip></>}
              {tool === 'content' && <><Chip on={phase === 'all'} onClick={() => setPhase('all')}>Todo</Chip>{sections.map(x => <Chip key={x.key} on={phase === x.key} onClick={() => setPhase(x.key)}>{x.title}</Chip>)}</>}
            </div>}
            {tool === 'pos' && <p className="mt-2 text-xs text-muted-foreground">También puedes arrastrar sobre la foto. Las franjas marcan lo que suelen tapar las historias.</p>}
          </div>}
          <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={async () => { const b = await blob(); if (b) download(b); }}><Download/>Descargar</Button><Button className="flex-1" onClick={share}><Share2/>Compartir</Button></div>
        </>}
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </DialogContent></Dialog></>;
}
