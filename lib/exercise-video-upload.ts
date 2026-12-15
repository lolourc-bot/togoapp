import { createServerFn } from "@tanstack/react-start";

/** Own exercise videos live in the public `exercise-videos` bucket, one folder per coach. */
export const EXERCISE_VIDEO_BUCKET = "exercise-videos";
/** Per-file cap; it's also the Supabase project's upload limit today. */
export const EXERCISE_VIDEO_MAX_MB = 50;
const TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-m4v": "m4v" };

/**
 * Hands out a one-time signed URL to upload one video straight to Storage (the file never goes through our
 * server). Checked here, not just on screen: the caller must be signed in and on a paid plan, because own
 * videos aren't part of the free plan.
 */
export const createExerciseVideoUpload = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; type: string; size: number }) => {
    if (typeof data?.accessToken !== "string" || !data.accessToken) throw new Error("Falta la sesión");
    return { accessToken: data.accessToken, type: String(data.type ?? ""), size: Number(data.size ?? 0) };
  })
  .handler(async ({ data }): Promise<{ ok: true; signedUrl: string; publicUrl: string } | { ok: false; error: string }> => {
    const ext = TYPES[data.type];
    if (!ext) return { ok: false, error: "El video tiene que ser MP4, MOV o WebM." };
    if (!(data.size > 0) || data.size > EXERCISE_VIDEO_MAX_MB * 1024 * 1024) {
      return { ok: false, error: `El video pesa más de ${EXERCISE_VIDEO_MAX_MB} MB. Probá con uno más corto o grabado en menor calidad.` };
    }
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
    const { coachHasPaidPlan } = await import("@/lib/coach-plan");
    const admin = getSupabaseAdmin();
    const { data: who } = await admin.auth.getUser(data.accessToken);
    const user = who?.user;
    if (!user) return { ok: false, error: "Tu sesión venció. Volvé a ingresar y probá de nuevo." };
    if (!(await coachHasPaidPlan(user.id, admin).catch(() => false))) {
      return { ok: false, error: "Agregar tus propios videos está incluido en los planes pagos." };
    }
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const bucket = admin.storage.from(EXERCISE_VIDEO_BUCKET);
    const { data: signed, error } = await bucket.createSignedUploadUrl(path);
    if (error || !signed) {
      console.error("[exercise-video] signed url", error?.message);
      return { ok: false, error: "No pudimos preparar la subida. Probá de nuevo en un rato." };
    }
    return { ok: true, signedUrl: signed.signedUrl, publicUrl: bucket.getPublicUrl(path).data.publicUrl };
  });

/** Uploads a video for the logged-in coach and returns its public URL. Reports progress from 0 to 100. */
export async function uploadExerciseVideo(file: File, onProgress: (pct: number) => void): Promise<string> {
  const { supabase } = await import("@/lib/supabase");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Tu sesión venció. Volvé a ingresar y probá de nuevo.");
  const res = await createExerciseVideoUpload({ data: { accessToken: session.access_token, type: file.type, size: file.size } });
  if (!res.ok) throw new Error(res.error);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", res.signedUrl);
    xhr.setRequestHeader("content-type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("No pudimos subir el video. Probá de nuevo.")));
    xhr.onerror = () => reject(new Error("Se cortó la conexión mientras subía el video. Probá de nuevo."));
    xhr.send(file);
  });
  onProgress(100);
  return res.publicUrl;
}

/** True for a video uploaded to TOGO (a file we play ourselves), false for YouTube links. */
export function isUploadedVideo(url: string | null | undefined): boolean {
  return !!url && (url.includes(`/storage/v1/object/public/${EXERCISE_VIDEO_BUCKET}/`) || /\.(mp4|mov|m4v|webm)(\?|#|$)/i.test(url));
}
