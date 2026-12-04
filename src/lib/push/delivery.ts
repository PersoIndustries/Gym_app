/** Push providers only: never let a saved subscription target an arbitrary server. */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
    return url.hostname === "fcm.googleapis.com"
      || url.hostname === "updates.push.services.mozilla.com"
      || url.hostname === "web.push.apple.com"
      || url.hostname.endsWith(".notify.windows.com");
  } catch { return false; }
}

export type DeliveryOutcome = "delivered" | "expired" | "retry";

export function deliveryOutcome(status: number): DeliveryOutcome {
  if (status === 404 || status === 410) return "expired";
  return status >= 200 && status < 300 ? "delivered" : "retry";
}

export function noticeFinished(outcomes: readonly DeliveryOutcome[]): boolean {
  return outcomes.every((outcome) => outcome !== "retry");
}