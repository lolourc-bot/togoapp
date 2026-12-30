import { createServerFn } from "@tanstack/react-start";
import { withSession, signOAuthState } from "@/lib/server-auth";

/**
 * The Strava authorize link for the signed-in athlete. Built on the server so `state` (which athlete the callback
 * connects) is signed: a link made up with someone else's athlete id is rejected by /api/strava-callback.
 */
export const startStravaOAuth = createServerFn({ method: "POST" })
  .middleware([withSession])
  .validator((data: { athleteId: string }) => data)
  .handler(async ({ data, context }): Promise<{ url: string }> => {
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
    const { data: row } = await getSupabaseAdmin().from("athletes").select("auth_user_id").eq("id", data.athleteId).maybeSingle();
    if (!row || row["auth_user_id"] !== context.userId) throw new Error("No tenés permiso para hacer esto.");
    const clientId = process.env["STRAVA_CLIENT_ID"] ?? process.env["VITE_STRAVA_CLIENT_ID"] ?? "";
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${process.env["APP_URL"]}/api/strava-callback`,
      response_type: "code",
      approval_prompt: "auto",
      scope: "activity:read_all",
      state: await signOAuthState(data.athleteId),
    });
    return { url: `https://www.strava.com/oauth/authorize?${params.toString()}` };
  });
