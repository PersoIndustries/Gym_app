import { beforeEach, describe, expect, it } from "vitest";
import { readCachedTheme, writeCachedTheme } from "./theme-cache";

describe("caché de tema del box", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it("guarda y recupera un tema válido por clave", () => {
    writeCachedTheme("tenant-a", "aurora");
    expect(readCachedTheme("tenant-a")).toBe("aurora");
  });
  it("ignora valores desconocidos", () => {
    localStorage.setItem("meowscle.box-theme.x", "rosa");
    expect(readCachedTheme("x")).toBeNull();
  });
  it("no mezcla claves de boxes distintos", () => {
    writeCachedTheme("a", "amber");
    writeCachedTheme("b", "mint");
    expect(readCachedTheme("a")).toBe("amber");
    expect(readCachedTheme("b")).toBe("mint");
  });
});
