import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Plus, X } from "@/components/togo/icons";
import {
  fetchInstitutionStaff,
  inviteInstitutionStaff,
  revokeInstitutionStaff,
  type InstitutionStaffMember,
  type StaffPermission,
} from "@/lib/institution-staff";
import { Field, Modal, ModalFooter, inputStyle } from "./InstScreens";

/**
 * Club → Lesiones / Nutrición: who's on the medical (or nutrition) staff, and "＋ Agregar" to invite one. Same
 * invitation as Configuración → Accesos y roles, just where you need it.
 */
export function StaffTeamBar({ institutionId, permission, title, addLabel, roleHint }: {
  institutionId: string;
  permission: Extract<StaffPermission, "medical" | "nutrition">;
  title: string;
  addLabel: string;
  roleHint: string;
}) {
  const [staff, setStaff] = useState<InstitutionStaffMember[]>([]);
  const [inviting, setInviting] = useState(false);
  const load = () => fetchInstitutionStaff(institutionId).then((all) => setStaff(all.filter((s) => s.permission === permission && s.status !== "revoked")));
  useEffect(() => {
    load();
  }, [institutionId]);

  const inviteLink = (token: string) => `${window.location.origin}/institucion-invitacion/${token}`;

  return (
    <div style={{ margin: "0 32px 16px", background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "12px 16px" }}>
      <div className="flex items-center" style={{ gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginRight: 4 }}>{title}</span>
        {staff.length === 0 ? <span style={{ fontSize: 12, color: "#94A3B8" }}>Todavía no agregaste a nadie.</span> : null}
        {staff.map((s) => (
          <span key={s.id} className="inline-flex items-center" style={{ gap: 6, fontSize: 12, color: "#374151", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 16, padding: "4px 6px 4px 10px" }}>
            {s.fullName || s.email}
            <span style={{ fontSize: 10.5, fontWeight: 600, color: s.status === "active" ? "#16A34A" : "#D97706" }}>{s.status === "active" ? "Activo" : "Pendiente"}</span>
            {s.status === "pending" ? (
              <button
                type="button"
                title="Copiar link de invitación"
                aria-label={`Copiar link de invitación de ${s.fullName || s.email}`}
                onClick={() => navigator.clipboard?.writeText(inviteLink(s.inviteToken)).then(() => toast.success("Link copiado: mandáselo para que entre"))}
              >
                <Copy size={12} color="#0272B7" />
              </button>
            ) : null}
            <button
              type="button"
              title="Quitar acceso"
              aria-label={`Quitar acceso a ${s.fullName || s.email}`}
              onClick={() => revokeInstitutionStaff(s.id).then(() => { toast.success("Acceso quitado"); load(); }).catch(() => toast.error("No se pudo quitar"))}
            >
              <X size={12} color="#94A3B8" />
            </button>
          </span>
        ))}
        <div style={{ flex: 1 }} />
        <button
          type="button"
          onClick={() => setInviting(true)}
          className="inline-flex items-center"
          style={{ gap: 6, height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 12.5, fontWeight: 600, color: "#111827", cursor: "pointer" }}
        >
          <Plus size={13} /> {addLabel}
        </button>
      </div>
      {inviting ? <InviteModal title={addLabel} hint={roleHint} onClose={() => setInviting(false)} onSave={async (email, fullName) => {
        try {
          const s = await inviteInstitutionStaff(institutionId, { email, fullName, permission });
          await navigator.clipboard?.writeText(inviteLink(s.inviteToken)).catch(() => {});
          toast.success("Invitación creada. Copiamos el link: mandáselo para que cree su cuenta.");
          setInviting(false);
          load();
        } catch {
          toast.error("No se pudo invitar");
        }
      }} /> : null}
    </div>
  );
}

function InviteModal({ title, hint, onClose, onSave }: { title: string; hint: string; onClose: () => void; onSave: (email: string, fullName: string | null) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} ok={saving ? "Invitando…" : "Invitar"} disabled={!valid || saving} onOk={async () => {
        setSaving(true);
        await onSave(email.trim().toLowerCase(), null);
        setSaving(false);
      }} />}
    >
      <Field label="Email"><input type="email" style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@email.com" /></Field>
      <p style={{ fontSize: 12, color: "#94A3B8", lineHeight: 1.5 }}>{hint} Su nombre aparece cuando entra con su cuenta.</p>
    </Modal>
  );
}
