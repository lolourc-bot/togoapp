import { createFileRoute } from "@tanstack/react-router";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Called by a Supabase Database Webhook on INSERT into public.notifications (header x-push-secret = PUSH_WEBHOOK_SECRET).
 * Sends the notification as a push to every phone of the person it's for, and forgets tokens Apple/Google reject.
 */
type NotificationRow = { coach_id: string; athlete_id: string | null; audience: string; kind: string; title: string; body: string | null };

/** Notification kind → the push switch that controls it (labels as stored by Configuración → Notificaciones). */
const COACH_PUSH_PREF: Record<string, string> = {
  done: "Actividad de atletas",
  athleteComment: "Actividad de atletas",
  message: "Mensajes",
  teamMessage: "Mensajes",
};

export const Route = createFileRoute("/api/push-dispatch")({
  server: {
    handlers: {
      POST: async (ctx) => {
        const secret = process.env["PUSH_WEBHOOK_SECRET"];
        if (!secret || ctx.request.headers.get("x-push-secret") !== secret) return new Response("unauthorized", { status: 401 });

        let row: NotificationRow | undefined;
        try {
          row = ((await ctx.request.json()) as { record?: NotificationRow }).record;
        } catch {
          return new Response("bad payload", { status: 400 });
        }
        if (!row) return new Response("ok");

        const admin = getSupabaseAdmin();
        // Who the notification is for: the coach (their profile id is their auth user) or the athlete's own login.
        let userId: string | null = null;
        let url = "/coach-notificaciones";
        if (row.audience === "athlete" && row.athlete_id) {
          const { data } = await admin.from("athletes").select("auth_user_id").eq("id", row.athlete_id).maybeSingle();
          userId = (data?.["auth_user_id"] as string | null) ?? null;
          url = "/notificaciones";
        } else if (row.audience !== "athlete") {
          userId = row.coach_id;
          // Pushes open the coach's phone app: a finished session goes straight to that athlete.
          url = (row.kind === "done" || row.kind === "athleteComment") && row.athlete_id ? `/coach-app/atleta/${row.athlete_id}` : "/coach-app";
          // The coach's switches in Configuración → Notificaciones (the in-app notification is kept either way).
          const pref = COACH_PUSH_PREF[row.kind];
          if (pref) {
            const { data } = await admin.from("coach_notification_preferences").select("prefs").eq("coach_id", userId).maybeSingle();
            const prefs = (data?.["prefs"] as Record<string, boolean> | undefined) ?? {};
            if (prefs[pref] === false) return new Response("ok");
          }
        }
        if (!userId) return new Response("ok");

        const { data: tokens } = await admin.from("push_tokens").select("token, platform").eq("user_id", userId);
        if (!tokens?.length) return new Response("ok");

        const { sendPush } = await import("@/lib/push-server");
        const results = await Promise.all(
          tokens.map(async (t) => ({ token: t["token"] as string, r: await sendPush(t["platform"] as "ios" | "android", t["token"] as string, { title: row!.title, body: row!.body, url }) })),
        );
        const dead = results.filter((x) => x.r.invalidToken).map((x) => x.token);
        if (dead.length) await admin.from("push_tokens").delete().in("token", dead);
        return new Response("ok");
      },
    },
  },
});
