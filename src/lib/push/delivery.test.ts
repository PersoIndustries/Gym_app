import { describe, expect, it } from "vitest";
import { deliveryOutcome, isPushEndpoint, noticeFinished } from "./delivery";

describe("push delivery safety", () => {
  it("keeps network and provider failures pending", () => {
    expect(deliveryOutcome(429)).toBe("retry");
    expect(deliveryOutcome(503)).toBe("retry");
    expect(noticeFinished(["delivered", "retry"])).toBe(false);
  });
  it("finishes accepted and expired subscriptions", () => {
    expect(deliveryOutcome(201)).toBe("delivered");
    expect(deliveryOutcome(404)).toBe("expired");
    expect(deliveryOutcome(410)).toBe("expired");
    expect(noticeFinished(["delivered", "expired"])).toBe(true);
  });
  it("allows Android, iOS, Firefox and Windows push providers", () => {
    for (const endpoint of ["https://fcm.googleapis.com/fcm/send/a", "https://web.push.apple.com/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://wns2.notify.windows.com/a"])
      expect(isPushEndpoint(endpoint)).toBe(true);
  });
  it("rejects internal addresses, credentials, ports and lookalike hosts", () => {
    for (const endpoint of ["https://127.0.0.1/a", "http://fcm.googleapis.com/a", "https://fcm.googleapis.com.evil.test/a", "https://user:pass@web.push.apple.com/a", "https://web.push.apple.com:8443/a", "not a url"])
      expect(isPushEndpoint(endpoint)).toBe(false);
  });
});