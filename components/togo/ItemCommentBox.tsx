import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MessageSquare, Paperclip, Play, X } from "@/components/togo/icons";
import {
  SESSION_MEDIA_MAX_FILES,
  SESSION_MEDIA_MAX_MB,
  saveItemComment,
  sessionMediaUrls,
  uploadSessionMedia,
  type ItemComment,
  type SessionMedia,
} from "@/lib/session-media";

/**
 * The athlete's optional comment on an exercise or a circuit, with photos or videos (e.g. a clip of their
 * technique for the coach to check). Saved as they go; the coach sees it in the session's results.
 * Without `sessionId` (the landing's demo) it works on screen but nothing is saved or uploaded.
 */
export function ItemCommentBox({
  sessionId,
  itemId,
  initial,
  placeholder,
}: {
  sessionId: string | null;
  itemId: string;
  initial: ItemComment | undefined;
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(initial?.body ?? "");
  const [media, setMedia] = useState<SessionMedia[]>(initial?.media ?? []);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const saved = useRef(JSON.stringify({ body: initial?.body ?? "", media: initial?.media ?? [] }));
  const seeded = useRef(false);

  // Comments load after the screen: take them when they arrive, unless the athlete already started typing.
  useEffect(() => {
    if (!initial || seeded.current) return;
    seeded.current = true;
    setBody(initial.body);
    setMedia(initial.media);
    saved.current = JSON.stringify(initial);
  }, [initial]);

  useEffect(() => {
    const missing = media.map((m) => m.path).filter((p) => !urls[p]);
    if (!sessionId || missing.length === 0) return;
    let alive = true;
    sessionMediaUrls(sessionId, missing).then((u) => alive && setUrls((prev) => ({ ...prev, ...u })));
    return () => { alive = false; };
  }, [sessionId, media]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = (next: ItemComment) => {
    seeded.current = true;
    const key = JSON.stringify(next);
    if (!sessionId || key === saved.current) return;
    saved.current = key;
    saveItemComment(sessionId, itemId, next).catch(() => {
      saved.current = "";
      toast.error("No se pudo guardar el comentario");
    });
  };

  const addFile = async (file: File | undefined) => {
    if (!file) return;
    if (media.length >= SESSION_MEDIA_MAX_FILES) { toast.error(`Hasta ${SESSION_MEDIA_MAX_FILES} archivos por comentario`); return; }
    if (file.size > SESSION_MEDIA_MAX_MB * 1024 * 1024) { toast.error(`El archivo pesa más de ${SESSION_MEDIA_MAX_MB} MB. Probá con un video más corto.`); return; }
    const local = URL.createObjectURL(file);
    if (!sessionId) {
      const m: SessionMedia = { path: local, kind: file.type.startsWith("video/") ? "video" : "image" };
      setUrls((u) => ({ ...u, [local]: local }));
      setMedia((cur) => [...cur, m]);
      return;
    }
    setProgress(0);
    try {
      const m = await uploadSessionMedia(sessionId, file, setProgress);
      setUrls((u) => ({ ...u, [m.path]: local }));
      setMedia((cur) => {
        const next = [...cur, m];
        persist({ body, media: next });
        return next;
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos subir el archivo");
    } finally {
      setProgress(null);
    }
  };

  const removeAt = (i: number) => {
    const next = media.filter((_, j) => j !== i);
    setMedia(next);
    persist({ body, media: next });
  };

  const thumbs = media.length > 0 ? (
    <div className="flex flex-wrap" style={{ gap: 8, marginTop: 8 }}>
      {media.map((m, i) => {
        const url = urls[m.path];
        return (
          <div key={m.path} className="relative" style={{ width: 64, height: 64, borderRadius: 10, overflow: "hidden", background: "#0F172A" }}>
            {url ? (
              m.kind === "image" ? (
                <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <video src={`${url}#t=0.1`} muted playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              )
            ) : null}
            {m.kind === "video" ? (
              <span className="absolute inset-0 flex items-center justify-center" style={{ pointerEvents: "none" }}>
                <Play size={18} color="#FFFFFF" fill="currentColor" />
              </span>
            ) : null}
            {open ? (
              <button type="button" aria-label="Quitar archivo" onClick={() => removeAt(i)} className="absolute flex items-center justify-center"
                style={{ top: 3, right: 3, width: 20, height: 20, borderRadius: "50%", background: "rgba(0,0,0,0.55)", border: 0, cursor: "pointer" }}>
                <X size={10} color="#FFFFFF" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  ) : null;

  if (!open) {
    const has = body.trim() || media.length > 0;
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full flex-col" style={{ marginTop: 12, padding: "8px 0", textAlign: "left", background: "none", border: 0, cursor: "pointer" }}>
        <span className="flex items-center" style={{ gap: 8 }}>
          <MessageSquare size={14} color={has ? "#64748B" : "#CBD5E1"} className="shrink-0" />
          <span className="text-[12px] italic" style={{ color: has ? "#64748B" : "#CBD5E1" }}>
            {body.trim() || (media.length ? "Ver adjuntos" : placeholder)}
          </span>
        </span>
        {thumbs}
      </button>
    );
  }

  return (
    <div style={{ marginTop: 12, border: "1px solid #E2E8F0", borderRadius: 12, padding: 10 }}>
      <textarea
        autoFocus
        rows={3}
        placeholder={placeholder}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onBlur={() => persist({ body, media })}
        className="w-full outline-none"
        style={{ border: 0, fontSize: 13, color: "#374151", resize: "none", background: "transparent" }}
      />
      {thumbs}
      {progress !== null ? (
        <div style={{ marginTop: 8 }}>
          <div style={{ height: 4, borderRadius: 2, background: "#E2E8F0", overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: "#0272B7", transition: "width .3s" }} />
          </div>
          <p style={{ fontSize: 11, color: "#64748B", marginTop: 4 }}>Subiendo… {progress}%</p>
        </div>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void addFile(f); }}
      />
      <div className="flex items-center" style={{ gap: 8, marginTop: 8 }}>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={progress !== null}
          className="flex items-center"
          style={{ gap: 6, height: 32, padding: "0 10px", borderRadius: 8, border: "1px solid #E2E8F0", background: "#FFFFFF", fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer", opacity: progress !== null ? 0.6 : 1 }}
        >
          <Paperclip size={14} color="#374151" /> Foto o video
        </button>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          onClick={() => { persist({ body, media }); setOpen(false); }}
          style={{ height: 32, padding: "0 14px", borderRadius: 8, border: 0, background: "#111827", color: "#FFFFFF", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          Listo
        </button>
      </div>
    </div>
  );
}
