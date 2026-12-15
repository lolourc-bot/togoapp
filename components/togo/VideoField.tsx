import { useRef, useState, type ReactNode } from "react";
import { Video, X } from "@/components/togo/icons";
import { EXERCISE_VIDEO_MAX_MB, isUploadedVideo, uploadExerciseVideo } from "@/lib/exercise-video-upload";

/**
 * Two-option video selector: YouTube link (the input, passed as children) or uploading a video file to TOGO.
 * `value` is the exercise's video URL; an upload replaces it with the uploaded file's URL.
 */
export function VideoField({ children, value, onChange }: { children: ReactNode; value: string; onChange: (url: string) => void }) {
  const uploaded = isUploadedVideo(value);
  const [videoTab, setVideoTab] = useState<"youtube" | "upload">(uploaded ? "upload" : "youtube");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [meta, setMeta] = useState("");
  const [hover, setHover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.size > EXERCISE_VIDEO_MAX_MB * 1024 * 1024) {
      setError(`El video pesa más de ${EXERCISE_VIDEO_MAX_MB} MB. Probá con uno más corto o grabado en menor calidad.`);
      return;
    }
    setMeta(`${file.name} · ${Math.max(1, Math.round(file.size / 1048576))} MB`);
    setProgress(0);
    try {
      const url = await uploadExerciseVideo(file, setProgress);
      onChange(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos subir el video. Probá de nuevo.");
    } finally {
      setProgress(null);
    }
  };

  const tab = (v: "youtube" | "upload", label: string) => (
    <button
      type="button"
      onClick={() => setVideoTab(v)}
      style={{
        padding: "8px 16px", fontSize: 13, fontWeight: 500, cursor: "pointer", border: "none",
        background: videoTab === v ? "var(--color-primary)" : "transparent",
        color: videoTab === v ? "#FFFFFF" : "var(--text-secondary)", transition: "all .2s",
      }}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="flex" style={{ border: "1px solid var(--border-default)", borderRadius: "var(--radius-sm)", overflow: "hidden", marginBottom: 12, width: "fit-content" }}>
        {tab("youtube", "Link de YouTube")}
        {tab("upload", "Subir video")}
      </div>
      {videoTab === "youtube" ? children : (
        <>
          <input
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-m4v"
            style={{ display: "none" }}
            ref={fileInputRef}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void handleFile(f); }}
          />
          {progress !== null ? (
            <div>
              <div style={{ width: "100%", height: 6, borderRadius: 3, background: "var(--border-default)", overflow: "hidden" }}>
                <div style={{ width: `${progress}%`, height: "100%", background: "var(--color-primary)", transition: "width .3s" }} />
              </div>
              <p style={{ fontSize: 12, color: "var(--text-secondary)", textAlign: "center", marginTop: 8 }}>Subiendo… {progress}%</p>
            </div>
          ) : uploaded ? (
            <div>
              <div style={{ position: "relative", width: "100%", maxHeight: 180, borderRadius: "var(--radius-md)", overflow: "hidden" }}>
                <video src={value} controls playsInline preload="metadata" style={{ width: "100%", maxHeight: 180, objectFit: "cover", borderRadius: 12, display: "block", background: "#0F172A" }} />
                <button type="button" aria-label="Quitar video" onClick={() => { onChange(""); setMeta(""); }}
                  style={{ position: "absolute", top: 8, right: 8, width: 28, height: 28, borderRadius: "50%", background: "rgba(0,0,0,0.5)", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <X size={12} color="#FFFFFF" />
                </button>
              </div>
              {meta ? <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6, textAlign: "center" }}>{meta}</p> : null}
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setHover(true); }}
              onDragLeave={() => setHover(false)}
              onDrop={(e) => { e.preventDefault(); setHover(false); void handleFile(e.dataTransfer.files?.[0]); }}
              onMouseEnter={() => setHover(true)}
              onMouseLeave={() => setHover(false)}
              className="flex flex-col items-center justify-center"
              style={{
                border: `2px dashed ${hover ? "var(--color-primary)" : "var(--border-default)"}`,
                background: hover ? "var(--color-primary-light)" : "transparent",
                borderRadius: "var(--radius-md)", padding: "28px 16px", gap: 8, cursor: "pointer", transition: "all .2s",
              }}
            >
              <Video size={28} color="var(--text-muted)" />
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Arrastrá tu video acá</span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>o hacé click para seleccionar</span>
              <span style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>MP4, MOV o WebM · Máx. {EXERCISE_VIDEO_MAX_MB} MB</span>
            </div>
          )}
          {error ? <p style={{ fontSize: 12, color: "var(--color-error)", marginTop: 8 }}>{error}</p> : null}
        </>
      )}
    </div>
  );
}
