import { createServerFn } from "@tanstack/react-start";

/**
 * Athletes' comments on an exercise or a circuit of their session, with optional photos or videos
 * (table athlete_item_comments, migration 0076). Any athlete can use it, free plan included.
 * Files live in the private `session-media` bucket under `<session_id>/`; they're uploaded and opened only through
 * short-lived signed URLs handed out here after checking who's asking.
 */
export const SESSION_MEDIA_BUCKET = "session-media";
export const SESSION_MEDIA_MAX_MB = 50;
export const SESSION_MEDIA_MAX_FILES = 6;
export type SessionMedia = { path: string; kind: "image" | "video" };
export type ItemComment = { body: string; media: SessionMedia[] };

const TYPES: Record<string, { ext: string; kind: SessionMedia["kind"] }> = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/heic": { ext: "heic", kind: "image" },
  "image/heif": { ext: "heif", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "video/x-m4v": { ext: "m4v", kind: "video" },
};

/** Item id under which a circuit's comment is saved (n = the circuit's position in the session, from 0). */
export const circuitItemId = (n: number) => `circuit-${n}`;

/** The session's coach and its athlete's login, to check who may upload or see its files. */
async function sessionPeople(sessionId: string) {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from("athlete_sessions")
    .select("coach_id, athletes(auth_user_id)")
    .eq("id", sessionId)
    .maybeSingle();
  const athlete = (data as { athletes?: { auth_user_id: string | null } | { auth_user_id: string | null }[] | null } | null)?.athletes;
  const athleteUser = Array.isArray(athlete) ? athlete[0]?.auth_user_id : athlete?.auth_user_id;
  return { admin, coachId: (data as { coach_id?: string } | null)?.coach_id ?? null, athleteUser: athleteUser ?? null };
}

async function userFromToken(token: string) {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const { data } = await getSupabaseAdmin().auth.getUser(token);
  return data?.user ?? null;
}

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/** One-time signed URL for the session's athlete to upload one photo or video straight to Storage. */
export const createSessionMediaUpload = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; sessionId: string; type: string; size: number }) => {
    if (typeof data?.accessToken !== "string" || !data.accessToken) throw new Error("Falta la sesión");
    if (!isUuid(data.sessionId)) throw new Error("Sesión inválida");
    return { accessToken: data.accessToken, sessionId: data.sessionId, type: String(data.type ?? ""), size: Number(data.size ?? 0) };
  })
  .handler(async ({ data }): Promise<{ ok: true; signedUrl: string; media: SessionMedia } | { ok: false; error: string }> => {
    const t = TYPES[data.type];
    if (!t) return { ok: false, error: "Podés adjuntar fotos (JPG, PNG, HEIC) o videos (MP4, MOV)." };
    if (!(data.size > 0) || data.size > SESSION_MEDIA_MAX_MB * 1024 * 1024) {
      return { ok: false, error: `El archivo pesa más de ${SESSION_MEDIA_MAX_MB} MB. Probá con un video más corto.` };
    }
    const user = await userFromToken(data.accessToken);
    if (!user) return { ok: false, error: "Tu sesión venció. Volvé a ingresar y probá de nuevo." };
    const { admin, athleteUser } = await sessionPeople(data.sessionId);
    if (!athleteUser || athleteUser !== user.id) return { ok: false, error: "No es tu sesión." };
    const path = `${data.sessionId}/${crypto.randomUUID()}.${t.ext}`;
    const { data: signed, error } = await admin.storage.from(SESSION_MEDIA_BUCKET).createSignedUploadUrl(path);
    if (error || !signed) {
      console.error("[session-media] signed upload", error?.message);
      return { ok: false, error: "No pudimos preparar la subida. Probá de nuevo en un rato." };
    }
    return { ok: true, signedUrl: signed.signedUrl, media: { path, kind: t.kind } };
  });

/** Signed links (valid 1 hour) to open a session's photos and videos; only for its athlete and its coach. */
export const getSessionMediaUrls = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; sessionId: string; paths: string[] }) => {
    if (typeof data?.accessToken !== "string" || !data.accessToken) throw new Error("Falta la sesión");
    if (!isUuid(data.sessionId)) throw new Error("Sesión inválida");
    const paths = Array.isArray(data.paths) ? data.paths.filter((p) => typeof p === "string" && p.startsWith(`${data.sessionId}/`)).slice(0, 100) : [];
    return { accessToken: data.accessToken, sessionId: data.sessionId, paths };
  })
  .handler(async ({ data }): Promise<Record<string, string>> => {
    if (data.paths.length === 0) return {};
    const user = await userFromToken(data.accessToken);
    if (!user) return {};
    const { admin, coachId, athleteUser } = await sessionPeople(data.sessionId);
    if (user.id !== coachId && user.id !== athleteUser) return {};
    const { data: signed } = await admin.storage.from(SESSION_MEDIA_BUCKET).createSignedUrls(data.paths, 3600);
    const out: Record<string, string> = {};
    for (const s of signed ?? []) if (s.path && s.signedUrl) out[s.path] = s.signedUrl;
    return out;
  });

async function accessToken(): Promise<string | null> {
  const { supabase } = await import("@/lib/supabase");
  const { data: { session } } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

/** Uploads one photo or video for the athlete's session. Reports progress from 0 to 100. */
export async function uploadSessionMedia(sessionId: string, file: File, onProgress: (pct: number) => void): Promise<SessionMedia> {
  const token = await accessToken();
  if (!token) throw new Error("Tu sesión venció. Volvé a ingresar y probá de nuevo.");
  const res = await createSessionMediaUpload({ data: { accessToken: token, sessionId, type: file.type, size: file.size } });
  if (!res.ok) throw new Error(res.error);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", res.signedUrl);
    xhr.setRequestHeader("content-type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("No pudimos subir el archivo. Probá de nuevo.")));
    xhr.onerror = () => reject(new Error("Se cortó la conexión mientras subía el archivo. Probá de nuevo."));
    xhr.send(file);
  });
  onProgress(100);
  return res.media;
}

/** Links to open these files (path → URL). Missing ones simply aren't in the result. */
export async function sessionMediaUrls(sessionId: string, paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const token = await accessToken();
  if (!token) return {};
  return getSessionMediaUrls({ data: { accessToken: token, sessionId, paths } }).catch(() => ({}));
}

/** The athlete's comments on a session, by item id. */
export async function fetchItemComments(sessionId: string): Promise<Record<string, ItemComment>> {
  const { supabase } = await import("@/lib/supabase");
  const { data } = await supabase.from("athlete_item_comments").select("item_id, body, media").eq("session_id", sessionId);
  const out: Record<string, ItemComment> = {};
  for (const r of (data ?? []) as { item_id: string; body: string; media: SessionMedia[] | null }[]) {
    out[r.item_id] = { body: r.body ?? "", media: Array.isArray(r.media) ? r.media : [] };
  }
  return out;
}

/** Saves the athlete's comment on one exercise or circuit (empty text and no files clears it). */
export async function saveItemComment(sessionId: string, itemId: string, c: ItemComment): Promise<void> {
  const { supabase } = await import("@/lib/supabase");
  const { error } = await supabase.rpc("save_my_item_comment", { p_session_id: sessionId, p_item_id: itemId, p_body: c.body, p_media: c.media });
  if (error) throw error;
}

/** Which of these sessions the athlete commented on, and how many photos/videos they attached (for the calendar). */
export async function fetchCommentedSessions(sessionIds: string[]): Promise<Record<string, { media: number }>> {
  const { supabase } = await import("@/lib/supabase");
  const out: Record<string, { media: number }> = {};
  for (let i = 0; i < sessionIds.length; i += 200) {
    const { data } = await supabase.from("athlete_item_comments").select("session_id, media").in("session_id", sessionIds.slice(i, i + 200));
    for (const r of (data ?? []) as { session_id: string; media: unknown[] | null }[]) {
      const cur = out[r.session_id] ?? { media: 0 };
      cur.media += Array.isArray(r.media) ? r.media.length : 0;
      out[r.session_id] = cur;
    }
  }
  return out;
}
