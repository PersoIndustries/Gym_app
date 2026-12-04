import { appVersionLabel } from "@/lib/app-version";

/** Pie de marca Meowscle con versión visible (útil para comprobar el deploy). */
export function AppCredit({ prefix }: { prefix?: string }) {
  return (
    <div className="text-center text-[11px] text-muted-foreground">
      <p>
        {prefix ? <>{prefix} · </> : null}
        Powered by <span className="font-semibold">Meowscle</span>
      </p>
      <p className="mt-0.5 tabular-nums opacity-70">{appVersionLabel()}</p>
    </div>
  );
}
