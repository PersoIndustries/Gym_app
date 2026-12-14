import { describe, expect, it } from "vitest";
import { isValidAvatar } from "./avatar";
describe("isValidAvatar", () => {
  it("acepta enlaces https y data URL webp/jpeg", () => {
    expect(isValidAvatar("https://lh3.googleusercontent.com/a/x")).toBe(true);
    expect(isValidAvatar("data:image/webp;base64,AAAA")).toBe(true);
    expect(isValidAvatar("data:image/jpeg;base64,AAAA")).toBe(true);
  });
  it("rechaza http y otros formatos", () => {
    expect(isValidAvatar("http://x.com/a.jpg")).toBe(false);
    expect(isValidAvatar("data:image/png;base64,AAAA")).toBe(false);
    expect(isValidAvatar("data:image/jpeg;base64,!!!")).toBe(false);
  });
});
