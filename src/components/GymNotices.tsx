import { useQuery } from "@tanstack/react-query";
import { Megaphone } from "lucide-react";
import { visibleAnnouncements } from "@/lib/access/announcements";
import { announcementsQuery } from "@/lib/data/announcements";

/** Comunicados visibles del gimnasio: el mismo bloque en el inicio de socios, profesores y administración. */
export function GymNotices({ tenantId }: { tenantId: string | null }) {
  const { data = [] } = useQuery(announcementsQuery(tenantId));
  const list = visibleAnnouncements(data, new Date()).slice(0, 3);
  if (!list.length) return null;
  return (
    <div className="mt-4 space-y-2">{list.map((a) => (
      <section key={a.id} className="rounded-xl border border-border bg-card p-4">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Megaphone className="h-4 w-4" />Comunicado del gimnasio</p>
        <p className="mt-1 font-semibold break-words">{a.title}</p>
        <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{a.body}</p>
      </section>))}
    </div>
  );
}
