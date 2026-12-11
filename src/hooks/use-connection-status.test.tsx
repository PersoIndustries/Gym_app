import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useConnectionStatus } from "./use-connection-status";

function connection(online: boolean) {
  Object.defineProperty(navigator, "onLine", { configurable: true, value: online });
}

afterEach(() => {
  connection(true);
  vi.useRealTimers();
});

describe("connection status", () => {
  it("detects an initially offline browser", () => {
    connection(false);
    const { result } = renderHook(useConnectionStatus);
    expect(result.current).toEqual({ online: false, restored: false });
  });

  it("shows restoration for three seconds after a disconnection", () => {
    vi.useFakeTimers();
    connection(true);
    const { result } = renderHook(useConnectionStatus);
    act(() => { connection(false); window.dispatchEvent(new Event("offline")); });
    expect(result.current.online).toBe(false);
    act(() => { connection(true); window.dispatchEvent(new Event("online")); });
    expect(result.current).toEqual({ online: true, restored: true });
    act(() => vi.advanceTimersByTime(2999));
    expect(result.current.restored).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.restored).toBe(false);
  });

  it("clears the restoration notice when connection is lost again", () => {
    vi.useFakeTimers();
    connection(false);
    const { result } = renderHook(useConnectionStatus);
    act(() => { connection(true); window.dispatchEvent(new Event("online")); });
    act(() => { connection(false); window.dispatchEvent(new Event("offline")); });
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toEqual({ online: false, restored: false });
  });
});