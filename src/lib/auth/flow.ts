export interface AuthFlow { intent?: string; code?: string; plan?: string; mode?: string; next?: string }

/** The page to return to after sign-in: a path inside this app, never a full address or the sign-in page itself. */
export function safeNext(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 300) return undefined;
  if (!/^\/[A-Za-z0-9\-._~%/?=&$]*$/.test(value) || value.startsWith("//")) return undefined;
  const path = value.split("?")[0] ?? "";
  if (path === "/" || path === "/auth" || path.startsWith("/auth/") || path === "/reset-password") return undefined;
  return value;
}

/** Only explicitly supported values can influence navigation; the return page is limited to in-app paths. */
export function validateAuthFlow(search: Record<string, unknown>): AuthFlow {
  const intent = search["intent"] === "create_gym" ? "create_gym" : undefined;
  const code = typeof search["code"] === "string" && /^[a-z0-9]{4,12}$/i.test(search["code"]) ? search["code"].toUpperCase() : undefined;
  const plan = ["starter", "pro", "elite"].includes(String(search["plan"])) ? String(search["plan"]) : undefined;
  const next = !intent && !code ? safeNext(search["next"]) : undefined;
  return { ...(intent ? { intent } : {}), ...(!intent && code ? { code } : {}), ...(intent && plan ? { plan } : {}), ...(search["mode"] === "signup" ? { mode: "signup" } : {}), ...(next ? { next } : {}) };
}

export function authCallbackUrl(origin: string, flow: AuthFlow): string {
  const url = new URL("/auth", origin);
  const safe = validateAuthFlow({ ...flow });
  if (safe.intent) url.searchParams.set("intent", safe.intent);
  if (safe.code) url.searchParams.set("code", safe.code);
  if (safe.plan) url.searchParams.set("plan", safe.plan);
  if (safe.next) url.searchParams.set("next", safe.next);
  return url.href;
}

/** The shared page to reopen after sign-in; only for people who already belong somewhere, the rest follow the welcome flow. */
export function authReturnPath(flow: AuthFlow, role: string | null, platformRole: string | null): string | null {
  if (flow.intent || flow.code || !(role || platformRole)) return null;
  return safeNext(flow.next) ?? null;
}

export function authDestination(flow: AuthFlow, role: string | null, platformRole: string | null) {
  // Alta pública cerrada: la intención de crear box deriva a contacto (el alta real es consola).
  if (flow.intent === "create_gym") return { to: "/contacto" as const };
  if (flow.code) return { to: "/join" as const, search: { code: flow.code } };
  if (platformRole) return { to: "/platform" as const };
  if (role) return { to: role === "athlete" ? "/dashboard" as const : "/admin" as const };
  return { to: "/bienvenida" as const };
}