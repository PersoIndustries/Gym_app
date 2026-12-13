import { useQuery } from "@tanstack/react-query";
import { coachProfileQuery } from "@/lib/data/gym";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { PersonAvatar } from "@/components/PersonAvatar";
import { cn } from "@/lib/utils";

export function CoachProfile({ id, name, avatar, size = "md" }: {
  id: string | null; name: string | null; avatar?: string | null | undefined; size?: "sm" | "md";
}) {
  const { data } = useQuery(coachProfileQuery(id));
  if (!id && !name) return null;
  const fullName = name ?? data?.full_name ?? "Profesor";
  const image = data?.avatar_url ?? avatar;
  const compact = size === "sm";
  return <Dialog><DialogTrigger asChild><Button variant="ghost" size="icon" aria-label={`Ver perfil de ${fullName}`} title="Ver profesor" className={cn("shrink-0 rounded-full", compact && "h-7 w-7")}><PersonAvatar name={fullName} url={image} className={compact ? "h-7 w-7" : "h-9 w-9"}/></Button></DialogTrigger><DialogContent className="sm:max-w-sm"><DialogHeader><PersonAvatar name={fullName} url={image} className="mx-auto mb-3 h-32 w-32"/><DialogTitle className="text-center">{fullName}</DialogTitle><DialogDescription className="text-center">Profesor</DialogDescription></DialogHeader>{data?.bio && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{data.bio}</p>}</DialogContent></Dialog>;
}
