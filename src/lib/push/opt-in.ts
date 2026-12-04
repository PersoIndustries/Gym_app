const SKIP_PREFIX = "meowscle.push.skip.";

export function pushSkipKey(userId: string) {
  return `${SKIP_PREFIX}${userId}`;
}

export function hasSkippedPushOptIn(userId: string): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(pushSkipKey(userId)) === "1";
}

export function skipPushOptIn(userId: string) {
  localStorage.setItem(pushSkipKey(userId), "1");
}

export function clearPushOptInSkip(userId: string) {
  localStorage.removeItem(pushSkipKey(userId));
}
