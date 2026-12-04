import type { ReactNode } from "react";

/**
 * En móvil: flujo normal del documento (scroll nativo con el dedo).
 * En escritorio: preview dentro de un chasis de móvil con scroll interno.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="lg:flex lg:min-h-dvh lg:items-center lg:justify-center lg:bg-[oklch(0.12_0_0)] lg:p-6">
      <div className="phone-frame relative mx-auto flex w-full max-w-lg flex-col bg-background lg:h-[min(52rem,calc(100dvh-3rem))] lg:w-[24.375rem] lg:max-w-none lg:overflow-hidden lg:rounded-[2.75rem] lg:border-[0.625rem] lg:border-[oklch(0.22_0_0)] lg:shadow-[0_25px_80px_-20px_oklch(0_0_0/0.65)]">
        <div
          className="pointer-events-none absolute left-1/2 top-2.5 z-50 hidden h-7 w-[7.25rem] -translate-x-1/2 rounded-full bg-black lg:block"
          aria-hidden
        />
        {children}
      </div>
    </div>
  );
}
