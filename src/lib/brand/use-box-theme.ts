import { useLayoutEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readCachedTheme, writeCachedTheme } from "./theme-cache";
import { resolveTheme, type ThemeId } from "./themes";

/**
 * Aplica el tema del box al documento.
 * - Con tema conocido: lo pone y lo cachea (si hay cacheKey).
 * - Sin tema aún: reutiliza la caché del box para no parpadear al tema por defecto.
 * - No borra data-theme al desmontar (evita flash entre pantallas del mismo shell).
 */
export function useApplyTheme(theme: string | null | undefined, cacheKey?: string | null) {
  useLayoutEffect(() => {
    const fromProp = theme != null && String(theme).length > 0 ? resolveTheme(theme) : null;
    const fromCache = cacheKey ? readCachedTheme(cacheKey) : null;
    const id: ThemeId | null = fromProp ?? fromCache;
    if (!id) return;
    document.documentElement.dataset["theme"] = id;
    if (cacheKey && fromProp) writeCachedTheme(cacheKey, fromProp);
  }, [theme, cacheKey]);
}

export const brandingByCodeQuery = (code: string | null) => ({
  queryKey: ["branding", code?.toUpperCase()],
  enabled: !!code,
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("box_branding" as never, { _code: code } as never);
    if (error) throw error;
    return ((data as unknown as { name: string; logo_url: string | null; theme_preset: string }[]) ?? [])[0] ?? null;
  },
});
