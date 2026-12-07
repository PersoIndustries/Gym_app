import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const uuid = z.string().uuid();
export const getOrganizerEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await context.supabase.rpc("organizer_events");
    if (r.error) throw new Error(r.error.message);
    return r.data ?? [];
  });
export const getOwnershipClaims = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await context.supabase.from("event_ownership_claims").select("id,event_id,status,review_note,community_events(title)").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(200);
    if (r.error) throw new Error(r.error.message);
    return r.data ?? [];
  });
export const requestOwnership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ event: uuid, tenant: uuid, evidence: z.string().trim().min(20).max(2000), url: z.string().url().startsWith("https://").max(500) }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("request_event_ownership", { _event: data.event, _tenant: data.tenant, _evidence: data.evidence, _url: data.url });
    if (r.error) throw new Error(r.error.message);
    return r.data;
  });
export const getOwnershipQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await context.supabase.rpc("ownership_review_queue");
    if (r.error) throw new Error(r.error.message);
    return r.data ?? [];
  });
export const reviewOwnership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ claim: uuid, approve: z.boolean(), note: z.string().max(2000).nullable() }))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("review_event_ownership", { _claim: data.claim, _approve: data.approve, ...(data.note === null ? {} : { _note: data.note }) });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });
export const saveOwnedEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ event: uuid, title: z.string().trim().min(1).max(120), description: z.string().max(5000).nullable(), location: z.string().max(200).nullable(), url: z.string().url().startsWith("https://").max(500).nullable(), start: z.string().datetime(), end: z.string().datetime() }))
  .handler(async ({ data, context }) => {
    // PostgREST's generated argument types omit SQL nullability; the RPC accepts
    // null to clear these optional fields, including an absent registration URL.
    const r = await context.supabase.rpc("save_owned_external_event", { _event: data.event, _title: data.title, _description: data.description as unknown as string, _location: data.location as unknown as string, _url: data.url as unknown as string, _start: data.start, _end: data.end });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });