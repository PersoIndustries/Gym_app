import { createFileRoute } from "@tanstack/react-router";

// Compares digests byte by byte so the answer time does not reveal how much of the secret matched.
async function sameSecret(given: string | null, expected: string): Promise<boolean> {
  if (!given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(given)), crypto.subtle.digest("SHA-256", enc.encode(expected))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// Llamar periódicamente (p. ej. cada 15 min) con cabecera  Authorization: Bearer <CRON_SECRET>.
export const Route = createFileRoute("/api/public/cron/cancel-classes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["CRON_SECRET"];
        if (!secret || !(await sameSecret(request.headers.get("authorization"), `Bearer ${secret}`))) return new Response("Unauthorized", { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.rpc("cancel_underfilled_classes");
        if (error) return Response.json({ error: error.message }, { status: 500 });
        return Response.json({ cancelled: data });
      },
    },
  },
});
