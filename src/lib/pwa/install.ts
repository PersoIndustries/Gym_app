import { toast } from "sonner";

export const PUSH_SW = "/push-sw.js";

const PROMPT_KEY = "meowscle.pwa.prompted";
const IOS_TOAST_KEY = "meowscle.pwa.iosToast";

type BeforeInstallPromptEventLike = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEventLike | null = null;
let listening = false;
let swRegistering: Promise<void> | null = null;

export function isStandalone(): boolean {
  if (typeof window === "undefined") return true;
  const iosStandalone = "standalone" in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return window.matchMedia("(display-mode: standalone)").matches || iosStandalone;
}

export function isMobile(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 768px), (pointer: coarse)").matches
    || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function isIos(): boolean {
  if (typeof window === "undefined") return false;
  return /iPad|iPhone|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Register the push/PWA worker once so Chrome can offer install and push can subscribe. */
export function ensurePushServiceWorker(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve();
  if (!swRegistering) {
    swRegistering = navigator.serviceWorker.register(PUSH_SW).then(() => undefined).catch(() => {
      swRegistering = null;
    });
  }
  return swRegistering ?? Promise.resolve();
}

/** Capture the browser install event early (Android Chrome/Edge). */
export function initPwaInstall() {
  if (typeof window === "undefined" || listening) return;
  listening = true;
  void ensurePushServiceWorker();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEventLike;
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
  });
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred || isStandalone() || !isMobile()) return false;
  if (sessionStorage.getItem(PROMPT_KEY) === "1") return false;
  sessionStorage.setItem(PROMPT_KEY, "1");
  const ev = deferred;
  deferred = null;
  try {
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    return outcome === "accepted";
  } catch {
    return false;
  }
}

export function suggestIosInstall(): boolean {
  if (!isIos() || !isMobile() || isStandalone()) return false;
  if (sessionStorage.getItem(IOS_TOAST_KEY) === "1") return false;
  sessionStorage.setItem(IOS_TOAST_KEY, "1");
  toast.message("Instala Meowscle", {
    description: "Para usarla como app: Compartir → Añadir a pantalla de inicio.",
    duration: 8000,
  });
  return true;
}

/** After login/signup/push CTA: native install on Android, short toast on iOS. */
export async function offerAppInstall(): Promise<void> {
  if (typeof window === "undefined" || isStandalone() || !isMobile()) return;
  await ensurePushServiceWorker();
  if (isIos()) {
    suggestIosInstall();
    return;
  }
  await promptInstall();
}
