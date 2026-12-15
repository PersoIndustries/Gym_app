import { describe, expect, it } from "vitest";
import { authCallbackUrl, authDestination, authReturnPath, safeNext, validateAuthFlow } from "./flow";

describe("Acceso según procedencia", () => {
  it("la intención de crear box deriva a contacto aunque ya pertenezca a un box", () => {
    expect(authDestination({ intent: "create_gym", plan: "elite" }, "admin", null)).toEqual({ to: "/contacto" });
  });
  it("conserva intención en la confirmación y deriva a contacto", () => {
    const callback = new URL(authCallbackUrl("https://boxflow.example", { intent: "create_gym", plan: "starter" }));
    const restored = validateAuthFlow(Object.fromEntries(callback.searchParams));
    expect(callback.pathname).toBe("/auth");
    expect(authDestination(restored, null, null)).toEqual({ to: "/contacto" });
  });

  it("conserva el box en el retorno de Google y confirmación sin almacenamiento local", () => {
    const callback = new URL(authCallbackUrl("https://boxflow.example", { code: "iron24" }));
    expect(authDestination(validateAuthFlow(Object.fromEntries(callback.searchParams)), null, null)).toEqual({ to: "/join", search: { code: "IRON24" } });
  });
  it("una cuenta nueva sin contexto elige entre unirse o contactar", () => {
    expect(authDestination({}, null, null)).toEqual({ to: "/bienvenida" });
  });

  it("el socio existente entra directamente a sus clases", () => {
    expect(authDestination({}, "athlete", null)).toEqual({ to: "/dashboard" });
  });
  it("el admin y el profesor existentes entran a gestión", () => {
    expect(authDestination({}, "admin", null)).toEqual({ to: "/admin" });
    expect(authDestination({}, "coach", null)).toEqual({ to: "/admin" });
  });
  it("los roles de plataforma entran a su consola", () => {
    expect(authDestination({}, null, "super_admin")).toEqual({ to: "/platform" });
    expect(authDestination({}, null, "developer")).toEqual({ to: "/platform" });
  });
  it("la intención de crear gimnasio descarta cualquier código anterior", () => {
    expect(validateAuthFlow({ intent: "create_gym", plan: "pro", code: "IRON24" })).toEqual({ intent: "create_gym", plan: "pro" });
  });
  it("rechaza destinos externos, códigos malformados y planes desconocidos", () => {
    expect(validateAuthFlow({ intent: "https://evil.example", redirect: "https://evil.example", code: "../admin", plan: "unknown" })).toEqual({});
    expect(authCallbackUrl("https://boxflow.example", { intent: "https://evil.example" })).toBe("https://boxflow.example/auth");
  });
  it("un enlace compartido vuelve a su página tras entrar, también por Google o confirmación", () => {
    const flow = validateAuthFlow({ next: "/events/3f2a1b4c-0000-4000-8000-000000000001" });
    expect(authReturnPath(flow, "athlete", null)).toBe("/events/3f2a1b4c-0000-4000-8000-000000000001");
    const callback = new URL(authCallbackUrl("https://boxflow.example", flow));
    expect(authReturnPath(validateAuthFlow(Object.fromEntries(callback.searchParams)), "coach", null)).toBe("/events/3f2a1b4c-0000-4000-8000-000000000001");
  });
  it("sin gimnasio todavía, el enlace compartido no salta la bienvenida", () => {
    expect(authReturnPath({ next: "/events/abc" }, null, null)).toBeNull();
    expect(authDestination({ next: "/events/abc" }, null, null)).toEqual({ to: "/bienvenida" });
  });
  it("el código de invitación manda sobre la página de retorno", () => {
    expect(validateAuthFlow({ code: "iron24", next: "/events/abc" })).toEqual({ code: "IRON24" });
  });
  it("la página de retorno solo admite rutas de la propia app", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/a@b", "javascript:alert(1)", "/", "/auth", "/auth?next=/x", "/events/abc#x", 5, "/" + "a".repeat(400)]) expect(safeNext(bad)).toBeUndefined();
    expect(safeNext("/class/abc?tab=wod")).toBe("/class/abc?tab=wod");
  });
});
