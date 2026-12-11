import { useEffect, useState } from "react";

export function useConnectionStatus() {
  // Match SSR on the first render; read browser state only after hydration.
  const [online, setOnline] = useState(true);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    let wasOnline = navigator.onLine;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setOnline(wasOnline);
    const update = () => {
      const next = navigator.onLine;
      clearTimeout(timeout);
      setOnline(next);
      setRestored(next && !wasOnline);
      wasOnline = next;
      if (next) timeout = setTimeout(() => setRestored(false), 3000);
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return { online, restored };
}