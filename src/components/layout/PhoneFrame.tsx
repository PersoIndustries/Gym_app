import type { ReactNode } from "react";

/**
 * En pantallas grandes muestra la app dentro de un móvil;
 * en viewport estrecho ocupa toda la pantalla (experiencia real).
 * Altura fija en móvil para que el main interno pueda hacer scroll táctil.
 *
 * `@container/phone` hace que los hijos puedan usar `@…/phone:` según el ancho
 * del marco (~390px en escritorio), no el del navegador — así el preview
 * coincide con un móvil real (los `sm:`/`lg:` de viewport no).
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="h-dvh overflow-hidden lg:flex lg:h-auto lg:min-h-dvh lg:items-center lg:justify-center lg:overflow-visible lg:bg-[oklch(0.12_0_0)] lg:p-6">
      <div className="phone-frame @container/phone relative mx-auto flex h-dvh max-h-dvh w-full max-w-lg flex-col overflow-hidden bg-background lg:mx-0 lg:h-[min(52rem,calc(100dvh-3rem))] lg:max-h-none lg:w-[24.375rem] lg:max-w-none lg:rounded-[2.75rem] lg:border-[0.625rem] lg:border-[oklch(0.22_0_0)] lg:shadow-[0_25px_80px_-20px_oklch(0_0_0/0.65)]">
        <div
          className="pointer-events-none absolute left-1/2 top-2.5 z-50 hidden h-7 w-[7.25rem] -translate-x-1/2 rounded-full bg-black lg:block"
          aria-hidden
        />
        {children}
      </div>
    </div>
  );
}
