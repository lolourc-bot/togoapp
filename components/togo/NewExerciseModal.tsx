import { useEffect, useState } from "react";
import { NAME_TAKEN_MSG, isNameTaken } from "@/lib/unique-name";
import { Link as LinkIcon, X } from "@/components/togo/icons";
import { VideoField } from "./VideoField";
import { useCoachPlan } from "@/lib/coach-plan";
import { canBuyDigitalInApp } from "@/lib/native";
import { MOVEMENT_PATTERNS, EQUIPMENT_OPTIONS, LATERALITY_OPTIONS } from "@/lib/exercise-data";

export type NewExerciseInput = {
  name: string;
  pattern: string;
  equipment: string;
  laterality: string;
  description: string;
  videoUrl: string;
  /** Shared with the coach community, or only for the coach (and their shared library). */
  shared: boolean;
};

export type NewExerciseInitial = {
  name: string;
  pattern: string;
  equipment: string;
  laterality: string;
  description: string;
  videoUrl: string;
  imageUrl: string;
  shared?: boolean;
};

// Same canonical lists the Biblioteca filters use — keep in sync so exercises created
// here always match what the library's own pattern/equipment/laterality filters expect.
const PATTERNS = MOVEMENT_PATTERNS.filter((p) => p !== "Todos");
const EQUIPMENT = EQUIPMENT_OPTIONS.filter((e) => e !== "Todo");
const LATERALITIES = LATERALITY_OPTIONS.filter((l) => l !== "Todos");

const inputStyle = {
  width: "100%",
  height: 44,
  borderRadius: 10,
  border: "1px solid #E2E8F0",
  backgroundColor: "#FFFFFF",
  fontSize: 14,
  color: "#111827",
  padding: "0 14px",
  outline: "none",
} as const;

const labelStyle = { fontSize: 13, fontWeight: 500, color: "#374151" } as const;

function Chip({
  children,
  selected,
  onClick,
  full,
}: {
  children: React.ReactNode;
  selected: boolean;
  onClick: () => void;
  full?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-center"
      style={{
        gap: 6,
        flex: full ? 1 : undefined,
        border: `1px solid ${selected ? "#111827" : "#E2E8F0"}`,
        borderRadius: 8,
        padding: "7px 14px",
        fontSize: 13,
        color: selected ? "#FFFFFF" : "#374151",
        backgroundColor: selected ? "#111827" : "#FFFFFF",
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}

export function NewExerciseModal({
  open,
  onClose,
  onSave,
  initial,
  takenNames = [],
}: {
  open: boolean;
  onClose: () => void;
  onSave: (exercise: NewExerciseInput) => void;
  initial?: NewExerciseInitial | null;
  /** Exercise names already in the library (TOGO's and the coach's): a new one can't repeat them. */
  takenNames?: string[];
}) {
  const [name, setName] = useState("");
  const [pattern, setPattern] = useState("");
  const [equipment, setEquipment] = useState("Peso corporal");
  const [laterality, setLaterality] = useState("Bilateral");
  const [description, setDescription] = useState("");
  const [video, setVideo] = useState("");
  const [shared, setShared] = useState(false);
  // Own videos are for paid plans; the free plan uses TOGO's videos.
  const { paid } = useCoachPlan();

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setPattern(initial?.pattern ?? "");
    setEquipment(initial?.equipment || "Peso corporal");
    setLaterality(initial?.laterality || "Bilateral");
    setDescription(initial?.description ?? "");
    setVideo(initial?.videoUrl ?? "");
    setShared(initial?.shared ?? false);
  }, [open, initial]);

  if (!open) return null;

  // Editing an exercise may keep its own name.
  const nameTaken = isNameTaken(name, takenNames, initial?.name ?? null);
  const valid = name.trim().length > 0 && pattern.length > 0 && !nameTaken;

  const reset = () => {
    setName("");
    setPattern("");
    setEquipment("Peso corporal");
    setLaterality("Bilateral");
    setDescription("");
    setVideo("");
    setShared(false);
  };

  const handleSave = () => {
    if (!valid) return;
    onSave({
      name: name.trim(),
      pattern,
      equipment: equipment.trim() || "Peso corporal",
      laterality,
      shared,
      description: description.trim(),
      // On the free plan an edit keeps whatever video the exercise already had.
      videoUrl: paid ? video.trim() : (initial?.videoUrl ?? ""),
    });
    reset();
    onClose();
  };

  return (
    <>
      <div
        role="presentation"
        onClick={onClose}
        style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.3)", zIndex: 70 }}
      />
      <div
        className="flex flex-col"
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: 560,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 16,
          padding: 28,
          backgroundColor: "#FFFFFF",
          boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
          zIndex: 71,
        }}
      >
        {/* HEADER */}
        <div className="flex items-center justify-between" style={{ marginBottom: 24 }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Nuevo ejercicio</span>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="togo-modal-close"
            style={{ color: "#CBD5E1", cursor: "pointer" }}
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col" style={{ gap: 18 }}>
          {/* NOMBRE */}
          <div className="flex flex-col" style={{ gap: 6 }}>
            <label style={labelStyle} htmlFor="ex-name">
              Nombre del ejercicio
            </label>
            <input
              id="ex-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Sentadilla búlgara con mancuernas"
              aria-invalid={nameTaken}
              style={{ ...inputStyle, ...(nameTaken ? { borderColor: "#EF4444" } : {}) }}
            />
            {nameTaken ? <span style={{ fontSize: 12, color: "#DC2626" }}>{NAME_TAKEN_MSG}</span> : null}
          </div>

          {/* PATRÓN + EQUIPAMIENTO */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div className="flex flex-col" style={{ gap: 6 }}>
              <label style={labelStyle} htmlFor="ex-pattern">
                Patrón de movimiento
              </label>
              <select
                id="ex-pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                style={{ ...inputStyle, color: pattern ? "#111827" : "#94A3B8", cursor: "pointer" }}
              >
                <option value="">Seleccionar…</option>
                {PATTERNS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col" style={{ gap: 6 }}>
              <label style={labelStyle} htmlFor="ex-equipment">
                Equipamiento
              </label>
              {/* Pick from the list or type your own (e.g. "Rueda abdominal"). */}
              <input
                id="ex-equipment"
                list="ex-equipment-options"
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                placeholder="Elegí o escribí uno"
                style={inputStyle}
              />
              <datalist id="ex-equipment-options">
                {EQUIPMENT.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          {/* LATERALIDAD */}
          <div className="flex flex-col" style={{ gap: 8 }}>
            <span style={labelStyle}>Lateralidad</span>
            <div className="flex" style={{ gap: 8 }}>
              {LATERALITIES.map((l) => (
                <Chip key={l} selected={laterality === l} onClick={() => setLaterality(l)}>
                  {l}
                </Chip>
              ))}
            </div>
          </div>

          {/* QUIÉN LO VE */}
          <div className="flex flex-col" style={{ gap: 8 }}>
            <span style={labelStyle}>¿Quién lo ve?</span>
            <div className="flex" style={{ gap: 8, flexWrap: "wrap" }}>
              <Chip selected={!shared} onClick={() => setShared(false)}>Solo para mí</Chip>
              <Chip selected={shared} onClick={() => setShared(true)}>Compartir con la comunidad</Chip>
            </div>
            <span style={{ fontSize: 11.5, color: "#94A3B8", lineHeight: 1.4 }}>
              {shared
                ? "Lo ven todos los coaches de TOGO en su biblioteca, y te pueden seguir por tus ejercicios."
                : "Queda en tu biblioteca (y en la que compartís con otro coach, si tenés una). Nadie más lo ve."}
            </span>
          </div>

          {/* DESCRIPCIÓN */}
          <div className="flex flex-col" style={{ gap: 6 }}>
            <label style={labelStyle} htmlFor="ex-desc">
              Descripción / instrucciones
            </label>
            <textarea
              id="ex-desc"
              value={description}
              maxLength={500}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describí la ejecución, puntos clave de la técnica, errores comunes…"
              style={{
                height: 88,
                minHeight: 72,
                resize: "vertical",
                borderRadius: 10,
                border: "1px solid #E2E8F0",
                padding: "12px 14px",
                fontSize: 13,
                color: "#374151",
                outline: "none",
              }}
            />
            <span style={{ fontSize: 10, color: "#CBD5E1", textAlign: "right" }}>
              {description.length}/500
            </span>
          </div>

          {/* VIDEO */}
          <div className="flex flex-col" style={{ gap: 6 }}>
            <label style={labelStyle} htmlFor="ex-video">
              Video de referencia
            </label>
            {paid ? (
              <VideoField value={video} onChange={setVideo}>
              <div className="relative flex items-center">
                <LinkIcon
                  size={14}
                  color="#CBD5E1"
                  style={{ position: "absolute", left: 14, pointerEvents: "none" }}
                />
                <input
                  id="ex-video"
                  value={video}
                  onChange={(e) => setVideo(e.target.value)}
                  placeholder="https://youtube.com/..."
                  style={{ ...inputStyle, paddingLeft: 36 }}
                />
              </div>
              </VideoField>
            ) : (
              <div style={{ border: "1px dashed var(--border-default)", borderRadius: "var(--radius-md)", padding: "14px 16px", fontSize: 12, lineHeight: 1.5, color: "var(--text-secondary)" }}>
                Con el plan gratis usás los videos de TOGO. Agregar tus propios videos está incluido en los planes pagos.
                {canBuyDigitalInApp() ? (
                  <a href="/configuracion?tab=Suscripci%C3%B3n" style={{ display: "block", marginTop: 6, fontWeight: 600, color: "var(--color-primary)" }}>Ver planes</a>
                ) : null}
              </div>
            )}
          </div>

        </div>

        {/* FOOTER */}
        <div
          className="flex"
          style={{ gap: 10, marginTop: 4, paddingTop: 18, borderTop: "1px solid #F8FAFC" }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              border: "1px solid #E2E8F0",
              borderRadius: 10,
              height: 42,
              padding: "0 20px",
              fontSize: 13,
              color: "#374151",
              backgroundColor: "#FFFFFF",
              flex: 0,
              cursor: "pointer",
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!valid}
            style={{
              backgroundColor: "#111827",
              color: "#FFFFFF",
              borderRadius: 10,
              height: 42,
              flex: 1,
              fontSize: 13,
              fontWeight: 500,
              border: "none",
              opacity: valid ? 1 : 0.4,
              cursor: valid ? "pointer" : "not-allowed",
            }}
          >
            Guardar ejercicio
          </button>
        </div>
      </div>
    </>
  );
}
