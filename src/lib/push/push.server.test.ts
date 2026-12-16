import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), payload: vi.fn(), fetch: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rpc, from: mocks.from } }));
vi.mock("@block65/webcrypto-web-push", () => ({ buildPushPayload: mocks.payload }));
import { flushQueued, queueDue, sendPending } from "./push.server";

describe("queued push sender", () => {
  let completed: string[];
  let disabled: string[];
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("PUSH_VAPID_SEED", "test-only-not-a-real-key");
    vi.stubGlobal("fetch", mocks.fetch);
    vi.stubGlobal("crypto", webcrypto);
    completed = [];
    disabled = [];
    mocks.rpc.mockResolvedValue({ data: [{ id: "notice-a", user_id: "user-a", kind: "class_reminder", title: "Class", body: "Soon", url: "/calendar", dedupe_key: "rem:class-a", created_at: "2026-03-16T10:00:00.000Z" }], error: null });
    mocks.payload.mockResolvedValue({ method: "POST", body: "encrypted" });
    mocks.from.mockImplementation((table: string) => {
      if (table === "notifications") return { update: () => ({ in: (_column: string, ids: string[]) => { completed.push(...ids); return Promise.resolve({ error: null }); } }) };
      const data = table === "notification_prefs"
        ? [{ user_id: "user-a", disabled }]
        : [{ id: "device-a", user_id: "user-a", endpoint: "https://fcm.googleapis.com/a", p256dh: "key", auth: "auth" }];
      return { select: () => ({ in: () => ({ limit: () => Promise.resolve({ data, error: null }) }) }) };
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("cancels underfilled classes before queuing timed notices, so cancel push leaves in the same run", async () => {
    const order: string[] = [];
    mocks.rpc.mockImplementation(async (name: string) => {
      order.push(name);
      return { data: name === "cancel_underfilled_classes" ? 1 : null, error: null };
    });
    await queueDue();
    expect(order).toEqual(["cancel_underfilled_classes", "enqueue_due_notifications", "enqueue_class_done_notices"]);
  });
  it("does not queue timed notices if auto-cancel fails", async () => {
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "cancel_underfilled_classes") return { data: null, error: { message: "cancel failed" } };
      return { data: null, error: null };
    });
    await expect(queueDue()).rejects.toThrow("cancel failed");
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("cancel_underfilled_classes");
  });

  it("scopes immediate claims to the signed-in user and their gyms", async () => {
    mocks.fetch.mockResolvedValue({ status: 201 });
    expect(await sendPending("user-a")).toBe(1);
    expect(mocks.rpc).toHaveBeenCalledWith("claim_user_notifications", { _user: "user-a", _limit: 200 });
    expect(completed).toEqual(["notice-a"]);
    expect(mocks.payload).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tag: "rem:class-a", timestamp: Date.parse("2026-03-16T10:00:00.000Z") }),
        options: expect.objectContaining({ ttl: 28800, urgency: "high" }),
      }),
      expect.anything(),
      expect.anything(),
    );
    expect(mocks.fetch).toHaveBeenCalledWith("https://fcm.googleapis.com/a", expect.objectContaining({ redirect: "error", signal: expect.any(AbortSignal) }));
  });
  it("does not mark a failed delivery as sent", async () => {
    mocks.fetch.mockResolvedValue({ status: 503 });
    expect(await sendPending()).toBe(0);
    expect(completed).toEqual([]);
  });
  it("does not send a queued notice after its preference was disabled", async () => {
    disabled.push("class_reminder");
    expect(await sendPending()).toBe(0);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(completed).toEqual(["notice-a"]);
  });
  it("refuses class figures to someone who may not notify that class, before reading anything", async () => {
    await expect(flushQueued("user-a", "class-b", async () => false)).rejects.toThrow("No tienes permiso");
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("flushes only the caller's own gyms, never the whole platform queue", async () => {
    mocks.fetch.mockResolvedValue({ status: 201 });
    const r = await flushQueued("user-a", null, async () => false);
    expect(r).toEqual({ sent: 1, readiness: null, people: 0 });
    expect(mocks.rpc).toHaveBeenCalledWith("claim_user_notifications", { _user: "user-a", _limit: 200 });
    expect(mocks.rpc).not.toHaveBeenCalledWith("claim_notifications", expect.anything());
  });
});
