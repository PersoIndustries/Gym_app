import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { PushOptIn } from "@/components/PushOptIn";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: () => (
    <>
      <Outlet />
      <PushOptIn />
    </>
  ),
});
