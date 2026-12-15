import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { PushOptIn } from "@/components/PushOptIn";
import { supabase } from "@/integrations/supabase/client";
import { safeNext } from "@/lib/auth/flow";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (data.user) return;
    // A shared link opened without a session comes back to the same page after sign-in.
    const next = safeNext(location.href);
    throw redirect({ to: "/auth", search: next ? { next } : {} });
  },
  component: () => (
    <>
      <Outlet />
      <PushOptIn />
    </>
  ),
});
