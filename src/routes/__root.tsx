import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { House, RefreshCw, Wifi, WifiOff, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConnectionStatus } from "@/hooks/use-connection-status";
import { Toaster } from "@/components/ui/sonner";
import { SessionProvider } from "@/lib/auth/session";
import { ViewPickerDialog } from "@/components/layout/ViewPickerDialog";
import { supabase } from "@/integrations/supabase/client";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { initPwaInstall } from "@/lib/pwa/install";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const { online } = useConnectionStatus();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        {online ? <TriangleAlert className="mx-auto mb-4 size-10 text-warning" aria-hidden="true" /> : <WifiOff className="mx-auto mb-4 size-10 text-warning" aria-hidden="true" />}
        <p className="mb-2 text-sm font-semibold text-primary">Meowscle</p>
        <h1 className="text-xl font-semibold text-foreground">
          {online ? "No hemos podido cargar esta página" : "Estás sin conexión"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {online ? "La carga ha fallado. Puedes reintentarlo o volver al inicio." : "Comprueba tus datos móviles o wifi y vuelve a intentarlo."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            <RefreshCw aria-hidden="true" /> Reintentar
          </Button>
          <Button asChild variant="outline">
            <a href="/"><House aria-hidden="true" /> Volver al inicio</a>
          </Button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Meowscle" },
      { name: "description", content: "Gestión de boxes de CrossFit, HIIT y gimnasios." },
      { name: "theme-color", content: "#1c1e24" },
      { property: "og:title", content: "Meowscle" },
      { property: "og:description", content: "Gestión de boxes de CrossFit, HIIT y gimnasios." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
      </head>
      <body>
        <ConnectionBanner />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function ConnectionBanner() {
  const { online, restored } = useConnectionStatus();
  if (online && !restored) return null;
  return (
    <div role="status" aria-live="polite" className={`sticky top-0 z-[100] flex items-center justify-center gap-2 border-b bg-background px-4 py-3 text-center text-sm font-medium ${online ? "border-success/30 text-success" : "border-warning/30 text-warning"}`}>
      {online ? <Wifi className="size-4 shrink-0" aria-hidden="true" /> : <WifiOff className="size-4 shrink-0" aria-hidden="true" />}
      <span>{online ? "Conexión restablecida" : "Sin conexión a internet. Comprueba tus datos o wifi."}</span>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => { initPwaInstall(); }, []);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <SessionProvider>
        <Outlet />
        <ViewPickerDialog />
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>
  );
}
