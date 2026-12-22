import { toast } from "sonner";
import { deleteCurrentAccount } from "@/lib/account-deletion";
import { LanguagePicker } from "@/components/togo/LanguagePicker";
import { toast as sonnerToast } from "sonner";
import { useNative } from "@/lib/native";
import { billingCurrency } from "@/lib/payments-config";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { InstOnboarding } from "@/components/togo/Onboarding";
import {
  Header, SearchBox, DotMenu, Modal, ModalFooter, Field, Av,
  outlineBtn, darkBtn, inputStyle,
} from "@/components/togo/InstScreens";
import { supabase } from "@/lib/supabase";
import { fetchMyInstitution, fetchInstitutionAccessForUser, createInstitution, updateInstitution, uploadInstitutionLogo, type Institution, type InstitutionMode, type InstitutionAccess } from "@/lib/institutions";
import { fetchInstitutionNotificationPrefs, setInstitutionNotificationPrefs } from "@/lib/institution-notifications";
import {
  fetchInstitutionStaff, inviteInstitutionStaff, updateInstitutionStaffPermission, revokeInstitutionStaff,
  type InstitutionStaffMember, type StaffPermission, type StaffStatus,
} from "@/lib/institution-staff";
import {
  fetchInstitutionPaymentAccountStatus, startInstitutionStripeConnectOnboarding, createInstitutionStripeExpressDashboardLink,
  refreshInstitutionStripeAccountStatus, startInstitutionMercadoPagoOAuth, type PaymentAccountStatus,
} from "@/lib/institution-payment-accounts";
import { setMemberPlanPrice, fetchInstitutionMemberCharges, type InstitutionMemberCharge } from "@/lib/institution-member-billing";
import {
  startGoogleCalendarOAuth, disconnectGoogleCalendar, fetchInstitutionIntegrationsStatus, type IntegrationsStatus,
  syncClassToGoogleCalendar, deleteClassFromGoogleCalendar, syncPracticeToGoogleCalendar, deletePracticeFromGoogleCalendar,
} from "@/lib/google-calendar";
import { fetchWhatsAppStatus, sendTestWhatsAppMessage } from "@/lib/whatsapp";
import { fetchInstitutionCoaches, createInstitutionCoach, updateInstitutionCoach, deleteInstitutionCoach, coachTitle, type InstitutionCoach, type InstitutionCoachRole } from "@/lib/institution-coaches";
import { sendInvite } from "@/lib/invite-email";
import { AccountSwitcher } from "@/components/togo/AccountSwitcher";
import { EMPTY_RESERVATION, ReserveSpotPicker, applyReservation, type Reservation } from "@/components/togo/ReserveSpot";
import { Dropdown, Select } from "@/components/togo/Dropdown";
import { CashRegisterPanel, MovementModal } from "@/components/togo/CashRegister";
import { addMovement, fetchPlans, fetchRegisters, openRegister, type GymPlan } from "@/lib/cash-register";
import { ShiftsPanel } from "@/components/togo/GymShifts";
import { fetchInstitutionMembers, createInstitutionMember, updateInstitutionMember, deleteInstitutionMember, type InstitutionMember } from "@/lib/institution-members";
import { fetchInstitutionTeams, createInstitutionTeam, updateInstitutionTeam, deleteInstitutionTeam, type InstitutionTeam } from "@/lib/institution-teams";
import { fetchInstitutionClasses, createInstitutionClasses, updateInstitutionClass, createClassSeries, updateClassSeries, deleteClasses, extendClassSeries, type InstitutionClass, type ClassInput } from "@/lib/institution-classes";
import {
  fetchClassBookings, createClassBooking, updateClassBooking, deleteClassBooking, markAllPresent, fetchBookingCountsForClasses, type ClassBooking,
} from "@/lib/institution-class-bookings";
import { CLASS_TYPES, classTypeColor, type ClassType, iso, endTime, DAY_ABBR, dayLabel, initials } from "@/lib/gym-classes";
import { fetchInstitutionPractices, createInstitutionPractices, updateInstitutionPractice, deleteInstitutionPractice, type InstitutionPractice, type PracticeInput } from "@/lib/institution-practices";
import { fetchPracticeAttendance, setPracticeAttendance, markAllPracticeAttendance, fetchAttendanceCountsForPractices } from "@/lib/institution-practice-attendance";
import { INSTITUTION_PRICING_TIERS, resolveInstitutionTier, type InstitutionTierKey } from "@/lib/institution-billing-pricing";
import { startInstitutionStripeCheckout, createInstitutionStripePortalSession, changeInstitutionStripeTier } from "@/lib/institution-billing-stripe";
import { startInstitutionMpSubscription, cancelInstitutionMpSubscription, changeInstitutionMpTier } from "@/lib/institution-billing-mp";
import { resyncInstitutionBilling } from "@/lib/institution-billing-sync";
import {
  LayoutDashboard,
  Users2,
  CalendarDays,
  BarChart2,
  CreditCard,
  Settings2,
  LogOut,
  CheckCircle2,
  Trophy,
  Users,
  Plus,
  Shield,
  Clock,
  MapPin,
  User,
  X,
  Edit2,
  ChevronDown,
  CheckSquare,
  Activity,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Upload,
  HeartPulse,
  Apple,
} from "@/components/togo/icons";
import { InstNutritionPanel, QuickNutrition } from "@/components/togo/InstNutrition";
import { StaffTeamBar } from "@/components/togo/StaffTeamBar";
import { InjuriesPanel, QuickInjury } from "@/components/togo/InstInjuries";
import { PracticesPanel, teamColor } from "@/components/togo/InstPractices";
import { InstMatchesPanel } from "@/components/togo/InstMatches";
import { Dumbbell } from "@/components/togo/icons/Dumbbell";

export const Route = createFileRoute("/institucion")({
  head: () => ({
    meta: [
      { title: "Panel Institución — TOGO" },
      { name: "description", content: "Administrá tu club deportivo o gimnasio en TOGO: entrenadores y miembros." },
      { property: "og:title", content: "Panel Institución — TOGO" },
      { property: "og:description", content: "Panel para clubes deportivos y gimnasios." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InstitucionPage,
});

const cardStyle: React.CSSProperties = { background: "#FFFFFF", borderRadius: 14, border: "1px solid #E2E8F0" };
const LABEL_STYLE: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", marginBottom: 8 };

function Toast({ text }: { text: string }) {
  return <div style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", background: "#111827", color: "#FFF", fontSize: 12, padding: "10px 16px", borderRadius: 10, zIndex: 50 }}>{text}</div>;
}

function Kpi({ label, Icon, value }: { label: string; Icon: typeof Users2; value: string | number }) {
  return (
    <div style={{ ...cardStyle, padding: 20, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span style={{ fontSize: 12, color: "#94A3B8" }}>{label}</span>
        <Icon size={15} color="#CBD5E1" style={{ marginLeft: "auto" }} />
      </div>
      <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.1 }}>{value}</div>
    </div>
  );
}

function GateMessage({ text, linkTo, linkLabel }: { text: string; linkTo: string; linkLabel: string }) {
  return (
    <div style={{ minHeight: "100vh", background: "#F8FAFC", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, gap: 12, textAlign: "center" }}>
      <p style={{ fontSize: 14, color: "#374151", maxWidth: 360 }}>{text}</p>
      <Link to={linkTo as "/ingresar"} style={{ background: "#111827", color: "#FFF", borderRadius: 10, padding: "10px 20px", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>{linkLabel}</Link>
    </div>
  );
}

function TypeSelector({ onChoose }: { onChoose: (m: InstitutionMode) => void }) {
  const opts = [
    { m: "club" as InstitutionMode, Icon: Trophy, title: "Club deportivo", btn: "Elegir Club",
      desc: "Atletismo, fútbol, natación, remo, rugby… Los entrenadores diseñan planes y los atletas los ejecutan de forma independiente.",
      feats: ["Planificación remota", "Métricas de completado"] },
    { m: "gym" as InstitutionMode, Icon: Dumbbell, title: "Gimnasio / Centro deportivo", btn: "Elegir Gimnasio",
      desc: "Clases presenciales, membresías, turnos. Los socios asisten físicamente.",
      feats: ["Control de asistencia presencial", "Membresías"] },
  ];
  return (
    <div style={{ minHeight: "100vh", background: "#F8FAFC", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32 }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: "#111827", textAlign: "center" }}>¿Cómo es tu organización?</h1>
      <p style={{ fontSize: 14, color: "#94A3B8", textAlign: "center", maxWidth: 480, margin: "8px auto 40px" }}>Elegí el tipo que mejor describe cómo trabajás.</p>
      <div style={{ display: "flex", gap: 20, justifyContent: "center", flexWrap: "wrap" }}>
        {opts.map((o) => (
          <div key={o.m} onClick={() => onChoose(o.m)} className="hover:!border-[#111827]" style={{ background: "#FFF", borderRadius: 16, border: "2px solid #E2E8F0", padding: "32px 28px", width: 280, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 14, transition: "border-color .15s" }}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: "#F1F5F9", display: "grid", placeItems: "center" }}><o.Icon size={36} color="#111827" /></div>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#111827", textAlign: "center" }}>{o.title}</div>
            <p style={{ fontSize: 12, color: "#94A3B8", textAlign: "center", lineHeight: 1.6 }}>{o.desc}</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, alignSelf: "stretch", marginTop: 4 }}>
              {o.feats.map((f) => <div key={f} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#374151" }}><CheckCircle2 size={12} color="#22C55E" /> {f}</div>)}
            </div>
            <button style={{ background: "#111827", color: "#FFF", borderRadius: 10, height: 44, width: "100%", fontSize: 13, fontWeight: 600, border: 0, cursor: "pointer", marginTop: 8 }}>{o.btn}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function CoachModal({ initial, institutionMode, onClose, onSave }: {
  initial: InstitutionCoach | null;
  institutionMode: InstitutionMode;
  onClose: () => void;
  onSave: (input: { fullName: string; email: string | null; specialty: string | null; role: InstitutionCoachRole; gender: "m" | "f" | null }) => Promise<void>;
}) {
  const [fullName, setFullName] = useState(initial?.fullName ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [specialty, setSpecialty] = useState(initial?.specialty ?? "");
  const [role, setRole] = useState<InstitutionCoachRole>(initial?.role ?? "coach");
  const [gender, setGender] = useState<"m" | "f" | null>(initial?.gender ?? null);
  // One choice covers role and how to name them: "Entrenadora", "Preparador físico"…
  const roleChoice = `${institutionMode === "club" ? role : "coach"}:${gender ?? ""}`;
  const [saving, setSaving] = useState(false);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <Modal
      title={initial ? "Editar entrenador/a" : "Agregar entrenador/a"}
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} ok={saving ? "Guardando…" : "Guardar"} disabled={(initial ? !fullName.trim() : false) || !validEmail || !gender || saving} onOk={async () => {
        setSaving(true);
        await onSave({ fullName: initial ? fullName.trim() : "", email: email.trim().toLowerCase(), specialty: specialty.trim() || null, role: institutionMode === "club" ? role : "coach", gender });
      }} />}
    >
      {initial ? <Field label="Nombre completo"><input style={inputStyle} value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field> : null}
      <Field label="Email">
        <input type="email" style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@email.com" />
        <p style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 6, lineHeight: 1.5 }}>
          {initial ? null : "Su nombre aparece cuando entra con su cuenta. "}Con este mail crea su cuenta de coach en TOGO y queda conectado solo: ve a los atletas {institutionMode === "club" ? "de sus equipos" : "que tenga asignados"} y les arma sesiones y programas.
        </p>
      </Field>
      {/* Preparador/a físico/a es cosa de clubes; en un gimnasio todos son entrenadores/as. */}
      <Field label={institutionMode === "club" ? "Rol" : "Se muestra como"}>
        <Select
          style={inputStyle}
          value={gender ? roleChoice : ""}
          onChange={(e) => {
            const [r, g] = e.target.value.split(":") as [InstitutionCoachRole, "m" | "f"];
            setRole(r);
            setGender(g);
          }}
        >
          <option value="" disabled>Elegí…</option>
          <option value="coach:m">Entrenador</option>
          <option value="coach:f">Entrenadora</option>
          {institutionMode === "club" ? (
            <>
              <option value="pf:m">Preparador físico</option>
              <option value="pf:f">Preparadora física</option>
            </>
          ) : null}
        </Select>
        {institutionMode === "club" ? (
          <p style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 6, lineHeight: 1.5 }}>
            {role === "pf"
              ? "Arma y publica las rutinas de sus equipos."
              : "Dirige el plantel: suma o saca jugadores, carga partidos y sigue lesiones, bienestar y nutrición. No arma rutinas."}
          </p>
        ) : null}
      </Field>
      <Field label="Especialidad (opcional)"><input style={inputStyle} value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Ej. Fuerza, Yoga, Running..." /></Field>
    </Modal>
  );
}

/** No hay tramo gratis para instituciones: hace falta un plan activo para agregar entrenadores o miembros. */
function useInstitutionPlanGate(institutionId: string) {
  const [hasActivePlan, setHasActivePlan] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Active subscription, free access given by TOGO, or an admin owner (institution_is_paid, migration 0080).
    supabase.rpc("institution_is_paid", { p_institution: institutionId }).then(async ({ data, error }) => {
      if (!error) { setHasActivePlan(data === true); setLoading(false); return; }
      const { data: sub } = await supabase.from("institution_subscriptions").select("status").eq("institution_id", institutionId).maybeSingle();
      setHasActivePlan(sub?.status === "active");
      setLoading(false);
    });
  }, [institutionId]);
  return { hasActivePlan, loading };
}

function requirePlanOrRedirect(hasActivePlan: boolean, notify: (m: string) => void, goToSuscripcion: () => void): boolean {
  if (hasActivePlan) return true;
  notify("Elegí un plan en Configuración para agregar entrenadores/as o miembros.");
  goToSuscripcion();
  return false;
}

function CoachesPanel({ institutionId, institutionMode, notify, goToSuscripcion, canWrite }: { institutionId: string; institutionMode: InstitutionMode; notify: (m: string) => void; goToSuscripcion: () => void; canWrite: boolean }) {
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{ mode: "add" | "edit"; coach: InstitutionCoach | null } | null>(null);
  const { hasActivePlan } = useInstitutionPlanGate(institutionId);

  const load = () => fetchInstitutionCoaches(institutionId).then((c) => { setCoaches(c); setLoading(false); });
  useEffect(() => { load(); }, [institutionId]);

  const list = coaches.filter((c) => c.fullName.toLowerCase().includes(q.toLowerCase()));
  const openAdd = () => { if (requirePlanOrRedirect(hasActivePlan, notify, goToSuscripcion)) setModal({ mode: "add", coach: null }); };

  return (
    <div>
      <Header title="Entrenadores" count={coaches.length}>
        <SearchBox q={q} setQ={setQ} />
        {!canWrite ? (
          <span style={{ fontSize: 12, color: "#94A3B8" }}>Solo lectura</span>
        ) : hasActivePlan ? (
          <button style={darkBtn} onClick={openAdd}>＋ Agregar entrenador/a</button>
        ) : (
          <button style={{ ...outlineBtn, color: "#94A3B8" }} onClick={openAdd}>Activá un plan para agregar entrenadores/as</button>
        )}
      </Header>

      <div style={{ ...cardStyle, margin: "0 32px 32px", overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando...</div>
        ) : list.length === 0 ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>
            {coaches.length === 0 ? "Todavía no agregaste entrenadores/as." : "No hay resultados para tu búsqueda."}
          </div>
        ) : (
          list.map((c, i) => (
            <div key={c.id} className="hover:bg-[#FAFAFA]" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", borderBottom: i < list.length - 1 ? "1px solid #F8FAFC" : "none" }}>
              <Av name={c.fullName} size={34} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{c.fullName}</div>
                <div style={{ fontSize: 11, color: "#94A3B8" }}>{[c.email, c.specialty].filter(Boolean).join(" · ") || "Sin datos adicionales"}</div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#374151", background: "#F1F5F9", borderRadius: 6, padding: "3px 8px" }}>{coachTitle(c.role, c.gender)}</span>
              <span
                title={c.status === "active" ? "Ya tiene su cuenta de TOGO" : "Todavía no creó su cuenta con este mail"}
                style={{ fontSize: 11, fontWeight: 600, borderRadius: 6, padding: "3px 8px", color: c.status === "active" ? "#16A34A" : "#D97706", background: c.status === "active" ? "#DCFCE7" : "#FFFBEB" }}
              >
                {c.status === "active" ? "Con cuenta" : "Sin cuenta todavía"}
              </span>
              {canWrite ? (
                <DotMenu options={[...(c.status === "pending" ? ["Copiar link para crear su cuenta"] : []), "Editar", "Eliminar"]} onPick={(o) => {
                  if (o === "Copiar link para crear su cuenta") {
                    navigator.clipboard?.writeText(`${window.location.origin}/ingresar?modo=registro`).then(() => notify("Link copiado: mandáselo para que cree su cuenta con su mail"));
                    return;
                  }
                  if (o === "Editar") setModal({ mode: "edit", coach: c });
                  if (o === "Eliminar") deleteInstitutionCoach(c.id).then(() => { notify(`${c.fullName} eliminado`); load(); resyncInstitutionBilling(institutionId, institutionMode); });
                }} />
              ) : null}
            </div>
          ))
        )}
      </div>

      {modal ? (
        <CoachModal
          initial={modal.coach}
          institutionMode={institutionMode}
          onClose={() => setModal(null)}
          onSave={async (input) => {
            if (modal.mode === "add") {
              await createInstitutionCoach(institutionId, input);
              resyncInstitutionBilling(institutionId, institutionMode);
              if (input.email) void sendInvite("coach", input.email, institutionId).catch(() => false);
            }
            else await updateInstitutionCoach(modal.coach!.id, input);
            setModal(null);
            notify(modal.mode === "add" ? "Listo, agregado al cuerpo técnico ✓" : "Datos actualizados ✓");
            load();
          }}
        />
      ) : null}
    </div>
  );
}

function MemberModal({ institutionId, mode, plans = [], onClose, onSave }: { institutionId: string; mode: InstitutionMode; plans?: string[]; onClose: () => void; onSave: (input: { fullName: string; email: string | null; plan: string | null }, reservation: Reservation) => Promise<void> }) {
  const club = mode === "club";
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  // The gym's own plans ("Abonos" in Caja) when it has them.
  const planOptions = plans.length ? plans : ["Mensual", "Trimestral", "Anual"];
  const [plan, setPlan] = useState(planOptions[0]!);
  const [reservation, setReservation] = useState<Reservation>(EMPTY_RESERVATION);
  const [saving, setSaving] = useState(false);
  // En el club el mail es obligatorio: con él el jugador entra a la app y queda conectado con sus entrenadores.
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const ok = club ? validEmail : email.trim() ? validEmail : Boolean(fullName.trim());
  return (
    <Modal
      title={club ? "Agregar atleta" : "Agregar miembro"}
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} ok={saving ? "Guardando…" : "Guardar"} disabled={!ok || saving} onOk={async () => {
        setSaving(true);
        await onSave({ fullName: club ? "" : fullName.trim(), email: email.trim().toLowerCase() || null, plan: club ? null : plan }, reservation);
      }} />}
    >
      <Field label={club ? "Email" : "Email (opcional)"}>
        <input type="email" style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@email.com" />
        {club ? (
          <p style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 6, lineHeight: 1.5 }}>
            Con este mail entra a la app de TOGO y ve sus sesiones, sus partidos y lo que le cargue el cuerpo técnico. Su nombre aparece cuando entra con su cuenta.
          </p>
        ) : null}
      </Field>
      {club ? null : (
        <Field label="Nombre (si no tiene mail)">
          <input style={inputStyle} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <p style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 6, lineHeight: 1.5 }}>Si tiene mail, su nombre aparece cuando entra con su cuenta.</p>
        </Field>
      )}
      {club ? null : (
        <Field label={plans.length ? "Abono" : "Plan"}>
          <Dropdown value={plan} options={planOptions} onChange={setPlan} />
        </Field>
      )}
      {club ? null : <ReserveSpotPicker institutionId={institutionId} value={reservation} onChange={setReservation} />}
    </Modal>
  );
}

function MembersPanel({ institutionId, mode, notify, goToSuscripcion, canWrite, canDelete, canLoadInjuries = false, canNutrition = false }: { institutionId: string; mode: InstitutionMode; notify: (m: string) => void; goToSuscripcion: () => void; canWrite: boolean; canDelete: boolean; canLoadInjuries?: boolean; canNutrition?: boolean }) {
  const [injuryFor, setInjuryFor] = useState<{ id: string; name: string } | null>(null);
  const [nutritionFor, setNutritionFor] = useState<{ id: string; name: string } | null>(null);
  const [chargeFor, setChargeFor] = useState<InstitutionMember | null>(null);
  const [gymPlans, setGymPlans] = useState<GymPlan[]>([]);
  useEffect(() => { if (mode === "gym") fetchPlans(institutionId).then(setGymPlans).catch(() => {}); }, [institutionId, mode]);
  const club = mode === "club";
  const noun = club ? "atleta" : "socio";
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);
  const [teams, setTeams] = useState<InstitutionTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "paused" | "all">("active");
  const [adding, setAdding] = useState(false);
  const { hasActivePlan } = useInstitutionPlanGate(institutionId);
  const openAdd = () => { if (requirePlanOrRedirect(hasActivePlan, notify, goToSuscripcion)) setAdding(true); };

  const load = () => Promise.all([fetchInstitutionMembers(institutionId), fetchInstitutionCoaches(institutionId), club ? fetchInstitutionTeams(institutionId) : Promise.resolve([])])
    .then(([m, c, t]) => { setMembers(m); setCoaches(c); setTeams(t); setLoading(false); });
  useEffect(() => { load(); }, [institutionId]);

  const list = members
    .filter((p) => p.fullName.toLowerCase().includes(q.toLowerCase()))
    .filter((p) => club || statusFilter === "all" ? true : p.status === statusFilter);
  const activeCount = members.filter((p) => p.status === "active").length;
  const pausedCount = members.filter((p) => p.status === "paused").length;

  const assignCoach = (member: InstitutionMember, coachId: string | null) => {
    updateInstitutionMember(member.id, { coachId }).then(() => {
      notify(coachId ? "Entrenador/a asignado/a" : "Entrenador/a quitado/a");
      load();
    });
  };
  const assignTeam = (member: InstitutionMember, teamId: string | null) => {
    updateInstitutionMember(member.id, { teamId }).then(() => {
      notify(teamId ? "Equipo asignado" : "Equipo quitado");
      load();
    });
  };
  // El club no maneja planes por atleta: sin columna Plan.
  // Club: alcanza con el equipo (los entrenadores vienen con el equipo) y no hay estados activo/pausado.
  const gridCols = club ? `28px 2fr 1.4fr ${canLoadInjuries || canNutrition ? "110px" : "32px"}` : "28px 2fr 1fr 1fr 1fr 32px";

  return (
    <div>
      <Header title={mode === "club" ? "Atletas" : "Socios"} count={members.length}>
        <SearchBox q={q} setQ={setQ} />
        {!canWrite ? (
          <span style={{ fontSize: 12, color: "#94A3B8" }}>Solo lectura</span>
        ) : hasActivePlan ? (
          <button style={darkBtn} onClick={openAdd}><Plus size={14} style={{ marginRight: 4 }} />Agregar {noun}</button>
        ) : (
          <button style={{ ...outlineBtn, color: "#94A3B8" }} onClick={openAdd}>Activá un plan para agregar {noun}s</button>
        )}
      </Header>

      {club ? null : (
      <div className="flex items-center gap-1" style={{ margin: "0 32px 16px", width: "fit-content", backgroundColor: "#F1F5F9", borderRadius: 10, padding: 3 }}>
        {([["active", `Activos (${activeCount})`], ["paused", `Pausados (${pausedCount})`], ["all", `Todos (${members.length})`]] as const).map(([value, label]) => (
          <button key={value} onClick={() => setStatusFilter(value)} className="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors"
            style={{ backgroundColor: statusFilter === value ? "#FFFFFF" : "transparent", color: statusFilter === value ? "#111827" : "#64748B", boxShadow: statusFilter === value ? "0 1px 2px rgba(0,0,0,0.06)" : "none", border: 0, cursor: "pointer" }}>
            {label}
          </button>
        ))}
      </div>
      )}

      <div style={{ ...cardStyle, margin: "0 32px 32px", overflow: "visible" }}>
        <div style={{ display: "grid", gridTemplateColumns: gridCols, alignItems: "center", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", padding: "10px 20px", borderRadius: "14px 14px 0 0" }}>
          <span />
          {(club ? ["Atleta", "Equipo", ""] : ["Socio", "Plan", "Entrenador/a", "Estado", ""]).map((h, i) => (
            <span key={i} style={{ fontSize: 11, fontWeight: 500, color: "#94A3B8" }}>{h}</span>
          ))}
        </div>
        {loading ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando...</div>
        ) : list.length === 0 ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>
            {members.length === 0 ? `Todavía no agregaste ${noun}s.` : `No hay ${noun}s con estos filtros.`}
          </div>
        ) : (
          list.map((p) => (
            <div key={p.id} className="hover:bg-[#FAFAFA]" style={{ display: "grid", gridTemplateColumns: gridCols, alignItems: "center", padding: "12px 20px", borderBottom: "1px solid #F8FAFC", opacity: p.status === "paused" ? 0.6 : 1 }}>
              <span />
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <Av name={p.fullName} size={32} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.fullName}</div>
                  <div style={{ fontSize: 11, color: "#94A3B8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.email ?? "—"}</div>
                </div>
              </div>
              {club ? null : <span style={{ fontSize: 12, color: "#374151" }}>{p.plan ?? "—"}</span>}
              {club ? (
                <Select
                  value={p.teamId ?? ""}
                  disabled={!canWrite}
                  onChange={(e) => assignTeam(p, e.target.value || null)}
                  style={{ height: 30, border: "1px solid #E2E8F0", borderRadius: 6, padding: "0 8px", fontSize: 11, color: "#374151", background: "#FFF", maxWidth: 140 }}
                >
                  <option value="">Sin equipo</option>
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              ) : null}
{club ? null : (
              <>
              <Select
                value={p.coachId ?? ""}
                disabled={!canWrite}
                onChange={(e) => assignCoach(p, e.target.value || null)}
                style={{ height: 30, border: "1px solid #E2E8F0", borderRadius: 6, padding: "0 8px", fontSize: 11, color: "#374151", background: "#FFF", maxWidth: 140 }}
              >
                <option value="">Sin asignar</option>
                {coaches.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </Select>
              <span>
                <span style={{ background: p.status === "active" ? "#DCFCE7" : "#F1F5F9", color: p.status === "active" ? "#16A34A" : "#64748B", borderRadius: 20, padding: "2px 8px", fontSize: 10, fontWeight: 500 }}>
                  {p.status === "active" ? "Activo" : "Pausado"}
                </span>
              </span>
              </>
              )}
              {canNutrition ? (
                <button type="button" onClick={() => setNutritionFor({ id: p.id, name: p.fullName })} style={{ fontSize: 12, color: "#0272B7", fontWeight: 600, whiteSpace: "nowrap" }}>
                  Nutrición
                </button>
              ) : canLoadInjuries ? (
                <button type="button" onClick={() => setInjuryFor({ id: p.id, name: p.fullName })} style={{ fontSize: 12, color: "#0272B7", fontWeight: 600, whiteSpace: "nowrap" }}>
                  Cargar lesión
                </button>
              ) : canWrite ? (
                <DotMenu options={[...(club ? [] : [p.status === "active" ? "Pausar" : "Reactivar"]), ...(canDelete ? ["Eliminar"] : [])]} onPick={(o) => {
                  if (o === "Eliminar") { deleteInstitutionMember(p.id).then(() => { notify(`${p.fullName} eliminado`); load(); resyncInstitutionBilling(institutionId, mode); }); return; }
                  const nextStatus = p.status === "active" ? "paused" : "active";
                  updateInstitutionMember(p.id, { status: nextStatus }).then(() => { notify(nextStatus === "paused" ? "Pausado" : "Reactivado"); load(); });
                }} />
              ) : null}
            </div>
          ))
        )}
      </div>

      {adding ? (
        <MemberModal institutionId={institutionId} mode={mode} plans={gymPlans.filter((p) => p.active).map((p) => p.name)} onClose={() => setAdding(false)} onSave={async (input, reservation) => {
          const created = await createInstitutionMember(institutionId, input);
          // "Reservarle lugar": fixed shift and/or the upcoming repeating classes.
          if (!club) void applyReservation(institutionId, created.id, reservation).then((done) => { if (done) notify(`Reservado: ${done}`); }, () => notify("El socio se agregó, pero no se pudo reservarle lugar"));
          resyncInstitutionBilling(institutionId, mode);
          // Gyms: offer to record the fee in the cash register right away.
          if (!club) setChargeFor(created);
          if (input.email) void sendInvite(mode === "gym" ? "member" : "player", input.email, institutionId).catch(() => false);
          setAdding(false);
          notify(`${noun === "atleta" ? "Atleta" : "Socio"} agregado ✓`);
          load();
        }} />
      ) : null}
      {chargeFor ? (
        <MovementModal
          kind="sale"
          members={members}
          presetMember={chargeFor}
          plans={gymPlans.filter((p) => p.active)}
          note={`¿Cobraste el abono de ${chargeFor.fullName}? Si lo cobraste, cargalo acá y entra en la caja del día. Si no, tocá Cancelar.`}
          onClose={() => setChargeFor(null)}
          onSave={async (m) => {
            const regs = await fetchRegisters(institutionId, 5);
            const registerId = regs.find((r) => !r.closedAt)?.id ?? (await openRegister(institutionId, 0));
            await addMovement(institutionId, registerId, m);
            setChargeFor(null);
            notify("Cobro cargado en la caja");
          }}
        />
      ) : null}
      {injuryFor ? (
        <QuickInjury institutionId={institutionId} memberId={injuryFor.id} name={injuryFor.name} onClose={() => setInjuryFor(null)} />
      ) : null}
      {nutritionFor ? (
        <QuickNutrition memberId={nutritionFor.id} name={nutritionFor.name} canManage onClose={() => setNutritionFor(null)} />
      ) : null}
    </div>
  );
}

function TeamModal({ coaches, initial, onClose, onSave }: {
  coaches: InstitutionCoach[];
  initial: InstitutionTeam | null;
  onClose: () => void;
  onSave: (input: { name: string; category: string | null; staffIds: string[] }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [staffIds, setStaffIds] = useState<string[]>(initial?.staffIds ?? []);
  const [saving, setSaving] = useState(false);
  const toggle = (id: string) => setStaffIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <Modal
      title={initial ? "Editar equipo" : "Crear equipo"}
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} ok={saving ? "Guardando…" : "Guardar"} disabled={!name.trim() || saving} onOk={async () => {
        setSaving(true);
        await onSave({ name: name.trim(), category: category.trim() || null, staffIds });
      }} />}
    >
      <Field label="Nombre del equipo"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Sub-16 Masculino" /></Field>
      <Field label="Categoría (opcional)"><input style={inputStyle} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Ej. Sub-16, Femenino, Primera..." /></Field>
      <Field label="A cargo (podés elegir varios)">
        {coaches.length === 0 ? (
          <p style={{ fontSize: 12, color: "#94A3B8" }}>Todavía no cargaste entrenadores/as.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 200, overflowY: "auto" }}>
            {coaches.map((c) => (
              <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#374151", cursor: "pointer" }}>
                <input type="checkbox" checked={staffIds.includes(c.id)} onChange={() => toggle(c.id)} />
                <span style={{ flex: 1 }}>{c.fullName}</span>
                <span style={{ fontSize: 11, color: "#94A3B8" }}>{coachTitle(c.role, c.gender)}</span>
              </label>
            ))}
          </div>
        )}
      </Field>
    </Modal>
  );
}

function TeamsPanel({ institutionId, notify, canWrite, canLoadInjuries = false, canNutrition = false }: { institutionId: string; notify: (m: string) => void; canWrite: boolean; canLoadInjuries?: boolean; canNutrition?: boolean }) {
  const [nutritionFor, setNutritionFor] = useState<{ id: string; name: string } | null>(null);
  const [openTeam, setOpenTeam] = useState<InstitutionTeam | null>(null);
  const [injuryFor, setInjuryFor] = useState<{ id: string; name: string } | null>(null);
  const [teams, setTeams] = useState<InstitutionTeam[]>([]);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{ mode: "add" | "edit"; team: InstitutionTeam | null } | null>(null);

  const load = () => Promise.all([fetchInstitutionTeams(institutionId), fetchInstitutionMembers(institutionId), fetchInstitutionCoaches(institutionId)])
    .then(([t, m, c]) => { setTeams(t); setMembers(m); setCoaches(c); setLoading(false); });
  useEffect(() => { load(); }, [institutionId]);

  const list = teams.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()));
  const countFor = (teamId: string) => members.filter((m) => m.teamId === teamId).length;

  return (
    <div>
      <Header title="Equipos" count={teams.length}>
        <SearchBox q={q} setQ={setQ} />
        {canWrite ? <button style={darkBtn} onClick={() => setModal({ mode: "add", team: null })}><Plus size={14} style={{ marginRight: 4 }} />Crear equipo</button> : null}
      </Header>

      {loading ? (
        <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando...</div>
      ) : list.length === 0 ? (
        <div style={{ margin: "0 32px", padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8", ...cardStyle }}>
          {teams.length === 0 ? "Todavía no creaste equipos." : "No hay resultados para tu búsqueda."}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14, padding: "0 32px 32px" }}>
          {list.map((t) => (
            <div key={t.id} onClick={() => setOpenTeam(t)} className="hover:shadow-md" style={{ ...cardStyle, padding: 18, cursor: "pointer", transition: "box-shadow .15s" }}>
              <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#F1F5F9", display: "grid", placeItems: "center" }}><Shield size={18} color="#374151" /></div>
                {canWrite ? <DotMenu options={["Editar", "Eliminar"]} onPick={(o) => {
                  if (o === "Editar") setModal({ mode: "edit", team: t });
                  if (o === "Eliminar") deleteInstitutionTeam(t.id).then(() => { notify(`${t.name} eliminado`); load(); });
                }} /> : null}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{t.name}</div>
              <div style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>{t.category ?? "Sin categoría"}</div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 12, borderTop: "1px solid #F1F5F9" }}>
                <span style={{ fontSize: 11, color: "#374151" }}>{countFor(t.id)} atletas</span>
                <span style={{ fontSize: 11, color: "#374151" }}>{t.coachName ?? "Sin entrenador/a"}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {openTeam ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15,23,42,0.25)" }} onClick={() => setOpenTeam(null)}>
          <aside onClick={(e) => e.stopPropagation()} style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 440, maxWidth: "100vw", background: "#FFF", boxShadow: "-12px 0 40px rgba(15,23,42,0.12)", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "18px 22px", borderBottom: "1px solid #E2E8F0" }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: "#F1F5F9", display: "grid", placeItems: "center" }}><Shield size={18} color="#374151" /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{openTeam.name}</div>
                <div style={{ fontSize: 12, color: "#94A3B8" }}>{countFor(openTeam.id)} atletas · {openTeam.coachName ?? "Sin entrenador/a"}</div>
              </div>
              <button type="button" aria-label="Cerrar" onClick={() => setOpenTeam(null)}><X size={18} color="#94A3B8" /></button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "8px 22px 20px" }}>
              {members.filter((m) => m.teamId === openTeam.id).length === 0 ? (
                <p style={{ fontSize: 13, color: "#94A3B8", padding: "16px 0" }}>Este equipo todavía no tiene atletas.</p>
              ) : (
                members
                  .filter((m) => m.teamId === openTeam.id)
                  .sort((a, b) => a.fullName.localeCompare(b.fullName))
                  .map((m) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: "1px solid #F8FAFC" }}>
                      <Av name={m.fullName} size={32} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{m.fullName}</div>
                        <div style={{ fontSize: 11, color: "#94A3B8" }}>{[m.position, m.email].filter(Boolean).join(" · ") || "—"}</div>
                      </div>
                      {canLoadInjuries ? (
                        <button type="button" onClick={() => setInjuryFor({ id: m.id, name: m.fullName })} style={{ fontSize: 12, color: "#0272B7", fontWeight: 600 }}>
                          Cargar lesión
                        </button>
                      ) : null}
                      {canNutrition ? (
                        <button type="button" onClick={() => setNutritionFor({ id: m.id, name: m.fullName })} style={{ fontSize: 12, color: "#0272B7", fontWeight: 600 }}>
                          Nutrición
                        </button>
                      ) : null}
                    </div>
                  ))
              )}
            </div>
          </aside>
        </div>
      ) : null}
      {injuryFor ? (
        <QuickInjury institutionId={institutionId} memberId={injuryFor.id} name={injuryFor.name} onClose={() => setInjuryFor(null)} />
      ) : null}
      {nutritionFor ? (
        <QuickNutrition memberId={nutritionFor.id} name={nutritionFor.name} canManage onClose={() => setNutritionFor(null)} />
      ) : null}

      {modal ? (
        <TeamModal
          coaches={coaches}
          initial={modal.team}
          onClose={() => setModal(null)}
          onSave={async (input) => {
            if (modal.mode === "add") await createInstitutionTeam(institutionId, input);
            else await updateInstitutionTeam(modal.team!.id, input);
            setModal(null);
            notify(modal.mode === "add" ? "Equipo creado ✓" : "Equipo actualizado ✓");
            load();
          }}
        />
      ) : null}
    </div>
  );
}

const CLASS_SLOT = 40;
const CLASS_DAY_START = 6 * 60;
const CLASS_DAY_END = 23 * 60;

function mondayOf(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - wd);
  return copy;
}
function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

type SeriesPlan = { base: Omit<ClassInput, "date">; weekdays: number[]; startDate: string; until: string | null };

function ClassModal({ coaches, initial, siblings = 0, onClose, onSave }: { coaches: InstitutionCoach[]; initial: InstitutionClass | null; siblings?: number; onClose: () => void; onSave: (inputs: ClassInput[], applyToSiblings: boolean, series?: SeriesPlan) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [classType, setClassType] = useState<string>(initial?.classType ?? "CrossFit");
  const [customType, setCustomType] = useState<string | null>(initial?.classType && !(initial.classType in CLASS_TYPES) ? initial.classType : null);
  const [coachId, setCoachId] = useState(initial?.coachId ?? "");
  const [room, setRoom] = useState(initial?.room ?? "");
  const [date, setDate] = useState(initial?.date ?? iso(new Date()));
  const [start, setStart] = useState(initial?.start ?? "09:00");
  const [duration, setDuration] = useState(initial?.durationMinutes ?? 60);
  const [capacity, setCapacity] = useState(initial?.capacity ?? 20);
  const [waitlistEnabled, setWaitlistEnabled] = useState(initial?.waitlistEnabled ?? true);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [repeat, setRepeat] = useState(false);
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [weeks, setWeeks] = useState(4);
  const [forever, setForever] = useState(false);
  const [applyAll, setApplyAll] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const base: Omit<ClassInput, "date"> = {
      name: name.trim() || classType, classType, coachId: coachId || null, room: room.trim() || null,
      start, durationMinutes: duration, capacity, waitlistEnabled, description: description.trim() || null,
    };
    if (initial) { await onSave([{ ...base, date }], applyAll); return; }
    let dates = [date];
    if (repeat && repeatDays.length) {
      const s = new Date(date + "T00:00");
      const limit = addDays(s, (forever ? 8 : weeks) * 7 - 1);
      dates = [];
      for (let d = new Date(s); d <= limit; d.setDate(d.getDate() + 1)) {
        if (repeatDays.includes((d.getDay() + 6) % 7)) dates.push(iso(d));
      }
      // A repeating class is saved as a series: it can be deleted or changed one by one or all together.
      const until = forever ? null : iso(addDays(s, weeks * 7 - 1));
      await onSave(dates.map((d) => ({ ...base, date: d })), false, { base, weekdays: repeatDays.map((i) => i + 1), startDate: date, until });
      return;
    }
    await onSave(dates.map((d) => ({ ...base, date: d })), false);
  };

  return (
    <Modal
      title={initial ? "Editar clase" : "Nueva clase"}
      width={520}
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} ok={saving ? "Guardando…" : "Guardar"} disabled={!name.trim() || !classType.trim() || saving} onOk={save} />}
    >
      <Field label="Nombre de la clase"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. CrossFit Avanzado" /></Field>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {(Object.keys(CLASS_TYPES) as ClassType[]).map((t) => (
          <button key={t} onClick={() => { setClassType(t); setCustomType(null); }} style={{ border: `1px solid ${classType === t && customType === null ? CLASS_TYPES[t] : "#E2E8F0"}`, borderRadius: 8, padding: "6px 12px", fontSize: 12, background: classType === t && customType === null ? CLASS_TYPES[t] : "#FFF", color: classType === t && customType === null ? "#FFF" : "#374151", cursor: "pointer" }}>{t}</button>
        ))}
        {customType === null ? (
          <button type="button" onClick={() => { setCustomType(""); setClassType(""); }} style={{ border: "1px dashed #94A3B8", borderRadius: 8, padding: "6px 12px", fontSize: 12, background: "#FFF", color: "#0272B7", fontWeight: 600, cursor: "pointer" }}>+ Otro tipo</button>
        ) : (
          <input
            autoFocus
            value={customType}
            onChange={(e) => { setCustomType(e.target.value); setClassType(e.target.value.trim()); }}
            placeholder="Ej. Funcional, Boxeo"
            style={{ ...inputStyle, width: 180, height: 32, fontSize: 12, borderColor: classTypeColor(customType) }}
          />
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Entrenador/a (opcional)">
          <Select style={inputStyle} value={coachId} onChange={(e) => setCoachId(e.target.value)}>
            <option value="">Sin asignar</option>
            {coaches.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
          </Select>
        </Field>
        <Field label="Sala / Espacio"><input style={inputStyle} value={room} onChange={(e) => setRoom(e.target.value)} /></Field>
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 1.3 }}><Field label="Día"><input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
        <div style={{ flex: 1 }}><Field label="Hora inicio"><input type="time" style={inputStyle} value={start} onChange={(e) => setStart(e.target.value)} /></Field></div>
        <div style={{ flex: 1 }}><Field label="Duración (min)"><input type="number" min={15} step={5} style={inputStyle} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></Field></div>
      </div>
      <Field label="Cupo máximo"><input type="number" min={1} style={{ ...inputStyle, width: 140 }} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} /></Field>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type="checkbox" checked={waitlistEnabled} onChange={(e) => setWaitlistEnabled(e.target.checked)} id="wl" />
        <label htmlFor="wl" style={{ fontSize: 13, color: "#374151" }}>Permitir lista de espera</label>
      </div>
      {!initial ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} id="rep" />
            <label htmlFor="rep" style={{ fontSize: 13, color: "#374151" }}>Repetir semanalmente</label>
          </div>
          {repeat ? (
            <>
              <div style={{ display: "flex", gap: 6 }}>
                {["L", "M", "X", "J", "V", "S", "D"].map((d, i) => {
                  const on = repeatDays.includes(i);
                  return <button key={d} onClick={() => setRepeatDays(on ? repeatDays.filter((x) => x !== i) : [...repeatDays, i])} style={{ width: 32, height: 32, borderRadius: 16, fontSize: 12, fontWeight: 600, background: on ? "#111827" : "#FFF", color: on ? "#FFF" : "#374151", border: on ? "none" : "1px solid #E2E8F0", cursor: "pointer" }}>{d}</button>;
                })}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, color: "#374151" }}>Durante:</span>
                <input type="number" min={1} max={52} style={{ ...inputStyle, width: 70, height: 34 }} value={weeks} onChange={(e) => setWeeks(Math.max(1, Math.min(52, Number(e.target.value) || 1)))} />
                <span style={{ fontSize: 12, color: "#374151" }}>semanas</span>
                {[4, 12, 24].map((w) => (
                  <button key={w} type="button" onClick={() => { setWeeks(w); setForever(false); }} style={{ height: 30, padding: "0 10px", borderRadius: 8, fontSize: 12, whiteSpace: "nowrap", flexShrink: 0, border: weeks === w && !forever ? "none" : "1px solid #E2E8F0", background: weeks === w && !forever ? "#111827" : "#FFF", color: weeks === w && !forever ? "#FFF" : "#374151", cursor: "pointer" }}>{w}</button>
                ))}
                <button type="button" onClick={() => { setWeeks(52); setForever(false); }} style={{ height: 30, padding: "0 10px", borderRadius: 8, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0, border: weeks === 52 && !forever ? "none" : "1px solid #E2E8F0", background: weeks === 52 && !forever ? "#111827" : "#FFF", color: weeks === 52 && !forever ? "#FFF" : "#374151", cursor: "pointer" }}>Todo el año</button>
                <button type="button" onClick={() => setForever((v) => !v)} style={{ height: 30, padding: "0 10px", borderRadius: 8, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0, border: forever ? "none" : "1px solid #E2E8F0", background: forever ? "#111827" : "#FFF", color: forever ? "#FFF" : "#374151", cursor: "pointer" }}>Indefinidamente</button>
              </div>
              {repeatDays.length && forever ? (
                <span style={{ fontSize: 11, color: "#94A3B8" }}>Se repite hasta nuevo aviso. Las clases se van creando solas unas semanas para adelante; la podés cortar cuando quieras borrando "esta y las siguientes".</span>
              ) : repeatDays.length ? (
                <span style={{ fontSize: 11, color: "#94A3B8" }}>
                  Se crean {(() => { const s0 = new Date(date + "T00:00"); let n = 0; for (let k = 0; k < weeks * 7; k++) { const d = addDays(s0, k); if (repeatDays.includes((d.getDay() + 6) % 7)) n++; } return n; })()} clases, hasta el {(() => { const e = addDays(new Date(date + "T00:00"), weeks * 7 - 1); return e.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }); })()}.
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      <Field label="Descripción (opcional)"><textarea style={{ ...inputStyle, height: 64, padding: 10, resize: "none" }} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      {initial && siblings > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "#111827" }}>¿A qué clases aplicar los cambios?</span>
          {[
            { v: false, label: "Solo a esta clase" },
            { v: true, label: `A esta y a las ${siblings} siguientes iguales (mismo nombre, día y hora)` },
          ].map((o) => (
            <label key={String(o.v)} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#374151", cursor: "pointer" }}>
              <input type="radio" name="apply-all" checked={applyAll === o.v} onChange={() => setApplyAll(o.v)} />
              {o.label}
            </label>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}

function ClassDetailPanel({ cls, members, following = 0, onClose, onEdit, onCancelClass, notify, canWrite }: {
  cls: InstitutionClass; members: InstitutionMember[]; following?: number; onClose: () => void; onEdit: () => void; onCancelClass: (scope: "one" | "following" | "all") => void; notify: (m: string) => void; canWrite: boolean;
}) {
  const [bookings, setBookings] = useState<ClassBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = () => fetchClassBookings(cls.id).then((b) => { setBookings(b); setLoading(false); });
  useEffect(() => { load(); }, [cls.id]);

  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const waiting = bookings.filter((b) => b.status === "waitlisted");
  const pct = confirmed.length / cls.capacity;
  const barColor = confirmed.length >= cls.capacity ? "#EF4444" : pct >= 0.75 ? "#EAB308" : "#22C55E";
  const bookedIds = new Set(bookings.map((b) => b.memberId));
  const pickable = members.filter((m) => !bookedIds.has(m.id));

  const addMember = (memberId: string) => {
    const status = confirmed.length < cls.capacity ? "confirmed" : "waitlisted";
    createClassBooking(cls.id, memberId, status).then(() => { setAdding(false); load(); });
  };

  return (
    <aside style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 340, background: "#FFF", borderLeft: "1px solid #E2E8F0", zIndex: 30, display: "flex", flexDirection: "column", boxShadow: "-8px 0 24px rgba(0,0,0,0.08)" }}>
      <div style={{ padding: "18px 20px", borderBottom: "1px solid #E2E8F0", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ width: 10, height: 10, borderRadius: "50%", background: classTypeColor(cls.classType) }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: "#111827", flex: 1 }}>{cls.name}</span>
        {canWrite ? <button aria-label="Editar clase" onClick={onEdit}><Edit2 size={16} color="#94A3B8" /></button> : null}
        <button aria-label="Cerrar" onClick={onClose}><X size={18} color="#CBD5E1" /></button>
      </div>
      <div style={{ padding: "16px 20px", borderBottom: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#374151" }}><Clock size={13} color="#CBD5E1" />{dayLabel(cls.date)} · {cls.start} – {endTime({ start: cls.start, duration: cls.durationMinutes })} hs</div>
        {cls.coachName ? <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#374151" }}><User size={13} color="#CBD5E1" />{cls.coachName}</div> : null}
        {cls.room ? <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#374151" }}><MapPin size={13} color="#CBD5E1" />{cls.room}</div> : null}
        <div style={{ padding: "12px 16px", background: "#F8FAFC", borderRadius: 10, marginTop: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>{confirmed.length} / {cls.capacity} reservas</span>
            <div style={{ flex: 1, height: 8, borderRadius: 4, background: "#E2E8F0" }}><div style={{ width: `${Math.min(100, pct * 100)}%`, height: 8, borderRadius: 4, background: barColor }} /></div>
          </div>
          {waiting.length > 0 ? <div style={{ fontSize: 11, color: "#D97706", marginTop: 6 }}>{waiting.length} en lista de espera</div> : null}
        </div>
        <button onClick={() => setAdding(true)} style={{ ...outlineBtn, justifyContent: "center", marginTop: 4 }}><UserPlus size={13} style={{ marginRight: 6 }} />Agregar socio</button>
      </div>
      <div style={{ padding: "0 20px", flex: 1, overflowY: "auto" }}>
        <div style={{ fontSize: 10, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", padding: "12px 0 8px" }}>Reservas confirmadas</div>
        {loading ? <div style={{ fontSize: 12, color: "#94A3B8" }}>Cargando...</div> : confirmed.length === 0 ? <div style={{ fontSize: 12, color: "#94A3B8", paddingBottom: 8 }}>Sin reservas todavía.</div> : null}
        {confirmed.map((b) => (
          <div key={b.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #F8FAFC" }}>
            <Av name={b.memberName} size={28} />
            <span style={{ fontSize: 12, fontWeight: 500, color: "#111827", flex: 1 }}>{b.memberName}</span>
            <button onClick={() => updateClassBooking(b.id, { present: !b.present }).then(load)} style={{ borderRadius: 6, padding: "2px 8px", fontSize: 10, background: b.present ? "#DCFCE7" : "#F1F5F9", color: b.present ? "#16A34A" : "#94A3B8" }}>{b.present ? "Presente" : "Ausente"}</button>
            <button aria-label="Cancelar reserva" onClick={() => deleteClassBooking(b.id).then(() => { notify(`Reserva de ${b.memberName} cancelada`); load(); })}><X size={12} color="#CBD5E1" /></button>
          </div>
        ))}
        {waiting.length > 0 ? (
          <>
            <div style={{ fontSize: 10, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", padding: "10px 0 8px" }}>Lista de espera</div>
            {waiting.map((b) => (
              <div key={b.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #F8FAFC" }}>
                <Av name={b.memberName} size={28} />
                <span style={{ fontSize: 12, fontWeight: 500, color: "#111827", flex: 1 }}>{b.memberName}</span>
                <span style={{ borderRadius: 6, padding: "2px 8px", fontSize: 10, background: "#FEF3C7", color: "#D97706" }}>En espera</span>
                <button aria-label="Pasar a confirmadas" title="Pasar a confirmadas" onClick={() => updateClassBooking(b.id, { status: "confirmed" }).then(() => { notify(`${b.memberName} pasó a confirmadas`); load(); })}><Users size={14} color="#16A34A" /></button>
              </div>
            ))}
          </>
        ) : null}
        {adding ? (
          <div style={{ padding: "10px 0" }}>
            <div style={{ fontSize: 11, color: "#94A3B8", marginBottom: 6 }}>Elegí un socio para agregar:</div>
            {pickable.length === 0 ? <div style={{ fontSize: 12, color: "#94A3B8" }}>Todos los socios ya están en esta clase.</div> : pickable.map((m) => (
              <button key={m.id} onClick={() => addMember(m.id)} style={{ display: "block", width: "100%", textAlign: "left", padding: "7px 4px", fontSize: 12, color: "#374151" }}>{m.fullName}</button>
            ))}
            <button onClick={() => setAdding(false)} style={{ fontSize: 11, color: "#94A3B8", marginTop: 4 }}>Cancelar</button>
          </div>
        ) : null}
      </div>
      <div style={{ padding: "14px 20px", borderTop: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: 8 }}>
        <button onClick={() => markAllPresent(cls.id).then(() => { notify("Asistencia marcada para todos"); load(); })} style={{ ...outlineBtn, justifyContent: "center" }}><CheckSquare size={12} style={{ marginRight: 6 }} />Marcar asistencia masiva</button>
        {confirmCancel ? (
          <div style={{ fontSize: 12, color: "#374151", display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ textAlign: "center", fontWeight: 600 }}>{following > 0 || cls.seriesId ? "Borrar clase que se repite" : "¿Borrar esta clase?"}</span>
            {confirmed.length ? <span style={{ textAlign: "center", color: "#94A3B8" }}>Se cancelan sus {confirmed.length} reservas.</span> : null}
            {(following > 0 || cls.seriesId
              ? [["one", "Solo esta clase"], ["following", `Esta y las siguientes${following ? ` (${following + 1})` : ""}`], ...(cls.seriesId ? [["all", "Todas las de la serie"]] : [])]
              : [["one", "Sí, borrarla"]]
            ).map(([k, l]) => (
              <button key={k} onClick={() => onCancelClass(k as "one" | "following" | "all")} style={{ height: 32, borderRadius: 8, border: "1px solid #FECACA", background: "#FFF", fontSize: 12, color: "#B91C1C", fontWeight: 600, cursor: "pointer" }}>{l}</button>
            ))}
            <button onClick={() => setConfirmCancel(false)} style={{ fontSize: 12, color: "#94A3B8" }}>No borrar</button>
          </div>
        ) : canWrite ? <button onClick={() => setConfirmCancel(true)} style={{ fontSize: 12, color: "#EF4444", textAlign: "center" }}>Borrar clase</button> : null}
      </div>
    </aside>
  );
}

function ClassesPanel({ institutionId, notify, canWrite }: { institutionId: string; notify: (m: string) => void; canWrite: boolean }) {
  const [classes, setClasses] = useState<InstitutionClass[]>([]);
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [counts, setCounts] = useState<Record<string, { confirmed: number; waitlisted: number }>>({});
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"Semana" | "Día">("Semana");
  const [anchor, setAnchor] = useState(() => new Date());
  const [day, setDay] = useState(() => iso(new Date()));
  const [openId, setOpenId] = useState<string | null>(null);
  const [modal, setModal] = useState<"new" | InstitutionClass | null>(null);
  /** The later repeats of a class: its series, or (older classes) same name, weekday and start time, on a later date. */
  const siblingsOf = (c: InstitutionClass) => {
    if (c.seriesId) return classes.filter((x) => x.seriesId === c.seriesId && x.date > c.date);
    const wd = new Date(c.date + "T12:00").getDay();
    return classes.filter((x) => x.id !== c.id && x.date > c.date && x.name === c.name && x.start === c.start && new Date(x.date + "T12:00").getDay() === wd);
  };

  // Indefinite series create their next weeks of classes first.
  const load = () => extendClassSeries(institutionId).then(() => fetchInstitutionClasses(institutionId)).then(async (cl) => {
    setClasses(cl);
    setCounts(await fetchBookingCountsForClasses(cl.map((c) => c.id)));
    setLoading(false);
  });
  useEffect(() => {
    load();
    fetchInstitutionCoaches(institutionId).then(setCoaches);
    fetchInstitutionMembers(institutionId).then(setMembers);
  }, [institutionId]);
  // Toguito can create classes from its chat: refresh when it does.
  useEffect(() => {
    const h = () => { load(); };
    window.addEventListener("togo:institution-changed", h);
    return () => window.removeEventListener("togo:institution-changed", h);
  }, [institutionId]);

  const weekStart = mondayOf(anchor);
  const days = Array.from({ length: 7 }, (_, i) => iso(addDays(weekStart, i)));
  const shown = view === "Semana" ? days : [day];
  const todayIso = iso(new Date());
  const open = classes.find((c) => c.id === openId) ?? null;

  const moveWeek = (n: number) => {
    setAnchor((a) => addDays(a, 7 * n));
    if (view === "Día") setDay((d) => iso(addDays(new Date(d + "T00:00"), 7 * n)));
  };

  const weekClasses = classes.filter((c) => days.includes(c.date));
  const weekBookings = weekClasses.reduce((s, c) => s + (counts[c.id]?.confirmed ?? 0), 0);
  const weekWaiting = weekClasses.reduce((s, c) => s + (counts[c.id]?.waitlisted ?? 0), 0);
  const weekOcc = weekClasses.length ? Math.round((weekClasses.reduce((s, c) => s + (counts[c.id]?.confirmed ?? 0) / c.capacity, 0) / weekClasses.length) * 100) : 0;

  return (
    <div style={{ position: "relative" }}>
      <header style={{ padding: "24px 32px 0", display: "flex", alignItems: "center", marginBottom: 20 }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "#111827" }}>Clases</h1>
          <div style={{ fontSize: 13, color: "#94A3B8", marginTop: 4 }}>{view === "Semana" ? `Semana del ${dayLabel(days[0]!, false)} al ${dayLabel(days[6]!, false)}` : dayLabel(day)}</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button aria-label="Semana anterior" onClick={() => moveWeek(-1)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><ChevronLeft size={16} color="#374151" /></button>
          <button aria-label="Semana siguiente" onClick={() => moveWeek(1)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><ChevronRight size={16} color="#374151" /></button>
          <div style={{ display: "flex", border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
            {(["Semana", "Día"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} style={{ padding: "6px 14px", fontSize: 12, fontWeight: 500, background: view === v ? "#111827" : "#FFF", color: view === v ? "#FFF" : "#374151", border: 0, cursor: "pointer" }}>{v}</button>
            ))}
          </div>
          {canWrite ? <button style={darkBtn} onClick={() => setModal("new")}><Plus size={14} style={{ marginRight: 4 }} />Nueva clase</button> : null}
        </div>
      </header>

      {view === "Día" ? (
        <div style={{ display: "flex", gap: 6, padding: "0 32px 12px" }}>
          {days.map((d, i) => (
            <button key={d} onClick={() => setDay(d)} style={{ padding: "4px 10px", borderRadius: 8, fontSize: 12, border: "1px solid #E2E8F0", background: d === day ? "#111827" : "#FFF", color: d === day ? "#FFF" : "#374151", cursor: "pointer" }}>{DAY_ABBR[i]} {Number(d.slice(8))}</button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <div style={{ margin: "0 32px", padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8", ...cardStyle }}>Cargando...</div>
      ) : (
        <div style={{ margin: "0 32px", background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ ["--slot-height" as string]: `${CLASS_SLOT}px` } as React.CSSProperties}>
            <div style={{ display: "grid", gridTemplateColumns: `56px repeat(${shown.length}, 1fr)`, borderBottom: "1px solid #E2E8F0", background: "#F8FAFC" }}>
              <div />
              {shown.map((d) => {
                const dt = new Date(d + "T00:00");
                const wd = (dt.getDay() + 6) % 7;
                return (
                  <div key={d} style={{ height: 52, minWidth: 0, borderLeft: "1px solid #E2E8F0", padding: 8, textAlign: "center" }}>
                    <div style={{ fontSize: 10, fontWeight: 500, color: "#94A3B8" }}>{DAY_ABBR[wd]}</div>
                    {d === todayIso ? (
                      <span style={{ display: "inline-flex", width: 26, height: 26, borderRadius: "50%", background: "#111827", color: "#FFF", fontSize: 15, fontWeight: 700, alignItems: "center", justifyContent: "center" }}>{dt.getDate()}</span>
                    ) : <div style={{ fontSize: 15, fontWeight: 700, color: "#374151" }}>{dt.getDate()}</div>}
                  </div>
                );
              })}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: `56px repeat(${shown.length}, 1fr)` }}>
              <div>
                {Array.from({ length: (CLASS_DAY_END - CLASS_DAY_START) / 30 }, (_, i) => {
                  const m = CLASS_DAY_START + i * 30;
                  return <div key={i} style={{ height: "var(--slot-height)", display: "flex", alignItems: "flex-start", justifyContent: "flex-end", paddingTop: 4, paddingRight: 8, fontSize: 10, color: "#94A3B8", boxSizing: "border-box" }}>{m % 60 === 0 ? `${String(Math.floor(m / 60)).padStart(2, "0")}:00` : ""}</div>;
                })}
              </div>
              {shown.map((d) => (
                <div key={d} style={{ minWidth: 0, borderLeft: "1px solid #E2E8F0", position: "relative", height: `calc(${(CLASS_DAY_END - CLASS_DAY_START) / 30} * var(--slot-height))`, backgroundImage: `repeating-linear-gradient(to bottom, #F1F5F9 0 1px, transparent 1px ${CLASS_SLOT * 2}px)` }}>
                  {classes.filter((c) => c.date === d).map((c) => {
                    const big = view === "Día";
                    const [sh = 0, sm = 0] = c.start.split(":").map(Number);
                    const slots = c.durationMinutes / 30;
                    const small = slots * CLASS_SLOT < 60;
                    const confirmedN = counts[c.id]?.confirmed ?? 0;
                    const full = confirmedN >= c.capacity;
                    const ell: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
                    const color = classTypeColor(c.classType);
                    return (
                      <div key={c.id} onClick={() => setOpenId(c.id)} style={{ position: "absolute", top: `calc(${(sh - 6) * 2 + sm / 30} * var(--slot-height) + 1px)`, height: `calc(${slots} * var(--slot-height) - 2px)`, left: 3, right: 3, background: color, borderRadius: 8, padding: small ? "4px 6px" : big ? "8px 12px 10px" : "6px 6px 9px", overflow: "hidden", cursor: "pointer", color: "#FFF", display: "flex", flexDirection: "column", boxSizing: "border-box", outline: openId === c.id ? "2px solid #FBBF24" : "none" }}>
                        <div style={{ fontSize: big ? 13 : 11, fontWeight: 700, ...ell }}>{c.name}</div>
                        {!small ? (
                          <>
                            <div style={{ fontSize: big ? 11 : 9, color: "rgba(255,255,255,0.8)", ...ell }}>{c.start} · {c.durationMinutes} min{big ? ` · ${c.room ?? ""}` : ""}</div>
                            {c.coachName ? <div style={{ fontSize: big ? 11 : 9, color: "rgba(255,255,255,0.7)", ...ell }}>{c.coachName}</div> : null}
                            {slots * CLASS_SLOT >= 80 ? (
                              <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 4, minWidth: 0, overflow: "hidden" }}>
                                {full ? <span style={{ background: "rgba(0,0,0,0.2)", borderRadius: 4, padding: "1px 5px", fontSize: 9, ...ell }}>Completo</span> : null}
                                <span style={{ fontSize: 9, marginLeft: "auto", ...ell }}>{confirmedN}/{c.capacity}</span>
                              </div>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div style={{ padding: "20px 32px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        {([["Clases esta semana", String(weekClasses.length), Activity], ["Ocupación promedio", `${weekOcc}%`, Users], ["Reservas / espera", `${weekBookings} / ${weekWaiting}`, CheckCircle2]] as const).map(([l, v, I]) => (
          <div key={l} style={{ background: "#F8FAFC", borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, border: "1px solid #E2E8F0" }}>
            <I size={18} color="#94A3B8" />
            <div><div style={{ fontSize: 11, color: "#94A3B8" }}>{l}</div><div style={{ fontSize: 18, fontWeight: 800, color: "#111827" }}>{v}</div></div>
          </div>
        ))}
      </div>

      {open ? (
        <ClassDetailPanel
          cls={open} members={members} onClose={() => setOpenId(null)} onEdit={() => setModal(open)} notify={notify} canWrite={canWrite}
          following={siblingsOf(open).length}
          onCancelClass={async (scope) => {
            try {
              const ids = await deleteClasses(open, scope, siblingsOf(open));
              void (async () => { for (const id of ids) await deleteClassFromGoogleCalendar({ data: { institutionId, classId: id } }).catch(() => {}); })();
              notify(ids.length > 1 ? `${ids.length} clases borradas` : "Clase borrada");
            } catch {
              notify("No se pudo borrar");
            }
            setOpenId(null);
            void load();
          }}
        />
      ) : null}

      {modal ? (
        <ClassModal
          coaches={coaches}
          initial={modal === "new" ? null : modal}
          siblings={modal === "new" ? 0 : siblingsOf(modal).length}
          onClose={() => setModal(null)}
          onSave={async (inputs, applyToSiblings, series) => {
            if (modal === "new" && series) {
              try {
                await createClassSeries(institutionId, series.base, series.weekdays, series.startDate, series.until);
                notify(series.until ? "Clases creadas" : "Clase creada: se repite hasta nuevo aviso");
                setModal(null);
                void load();
                return;
              } catch (e) {
                if (!series.until) { notify(e instanceof Error ? e.message : "No se pudo crear"); return; }
                // Without the series table yet: create the dates directly, as before.
              }
            }
            if (modal === "new") {
              const created = await createInstitutionClasses(institutionId, inputs);
              notify(inputs.length > 1 ? `${inputs.length} clases creadas` : "Clase creada");
              // A year of repeats is hundreds of classes: send them to Google Calendar one after the other, in the background.
              void (async () => { for (const c of created) await syncClassToGoogleCalendar({ data: { institutionId, classId: c.id } }).catch(() => {}); })();
            } else {
              const input = inputs[0]!;
              await updateInstitutionClass(modal.id, input);
              syncClassToGoogleCalendar({ data: { institutionId, classId: modal.id } }).catch(() => {});
              if (applyToSiblings && modal.seriesId) { const { date: _d, ...base } = input; void updateClassSeries(modal.seriesId, base); }
              if (applyToSiblings) {
                // Same change on the following repeats; a new day moves each of them by the same number of days.
                const shift = Math.round((new Date(input.date + "T12:00").getTime() - new Date(modal.date + "T12:00").getTime()) / 86_400_000);
                const rest = siblingsOf(modal);
                await Promise.all(rest.map((c) => updateInstitutionClass(c.id, { ...input, date: iso(addDays(new Date(c.date + "T00:00"), shift)) })));
                void (async () => { for (const c of rest) await syncClassToGoogleCalendar({ data: { institutionId, classId: c.id } }).catch(() => {}); })();
                notify(`${rest.length + 1} clases actualizadas`);
              } else notify("Clase actualizada");
            }
            setModal(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}


function ReportsPanel({ institutionId, mode }: { institutionId: string; mode: InstitutionMode }) {
  const club = mode === "club";
  const [period, setPeriod] = useState<"Esta semana" | "Este mes">("Esta semana");
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);
  const [teams, setTeams] = useState<InstitutionTeam[]>([]);
  const [classes, setClasses] = useState<InstitutionClass[]>([]);
  const [classCounts, setClassCounts] = useState<Record<string, { confirmed: number; waitlisted: number }>>({});
  const [practices, setPractices] = useState<InstitutionPractice[]>([]);
  const [attCounts, setAttCounts] = useState<Record<string, { present: number; total: number }>>({});

  useEffect(() => {
    Promise.all([
      fetchInstitutionMembers(institutionId),
      fetchInstitutionCoaches(institutionId),
      club ? fetchInstitutionTeams(institutionId) : Promise.resolve([]),
      club ? Promise.resolve([]) : fetchInstitutionClasses(institutionId),
      club ? fetchInstitutionPractices(institutionId) : Promise.resolve([]),
    ]).then(async ([me, co, te, cl, pr]) => {
      setMembers(me); setCoaches(co); setTeams(te); setClasses(cl); setPractices(pr);
      if (!club) setClassCounts(await fetchBookingCountsForClasses(cl.map((c) => c.id)));
      else setAttCounts(await fetchAttendanceCountsForPractices(pr.map((p) => p.id)));
      setLoading(false);
    });
  }, [institutionId, club]);

  const today = new Date();
  const rangeStart = period === "Esta semana" ? mondayOf(today) : new Date(today.getFullYear(), today.getMonth(), 1);
  const rangeEnd = period === "Esta semana" ? addDays(rangeStart, 6) : new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const startIso = iso(rangeStart), endIso = iso(rangeEnd);
  const inRange = (d: string) => d >= startIso && d <= endIso;

  const activeMembers = members.filter((m) => m.status === "active").length;
  const pausedMembers = members.filter((m) => m.status === "paused").length;

  const periodClasses = classes.filter((c) => inRange(c.date));
  const periodPractices = practices.filter((p) => inRange(p.date));

  const occByType = club ? [] : Object.entries(
    periodClasses.reduce<Record<string, { count: number; confirmed: number; capacity: number }>>((acc, c) => {
      const key = c.classType ?? "Sin tipo";
      const entry = acc[key] ?? { count: 0, confirmed: 0, capacity: 0 };
      entry.count++; entry.confirmed += classCounts[c.id]?.confirmed ?? 0; entry.capacity += c.capacity;
      acc[key] = entry;
      return acc;
    }, {}),
  ).map(([type, v]) => ({ type, count: v.count, pct: v.capacity ? Math.round((v.confirmed / v.capacity) * 100) : 0 })).sort((a, b) => b.count - a.count);

  const attByTeam = !club ? [] : teams.map((t) => {
    const teamPracticeIds = periodPractices.filter((p) => p.teamId === t.id).map((p) => p.id);
    const totals = teamPracticeIds.reduce((s, id) => { const e = attCounts[id]; return e ? { present: s.present + e.present, total: s.total + e.total } : s; }, { present: 0, total: 0 });
    return { team: t, practiceCount: teamPracticeIds.length, ...totals };
  }).filter((r) => r.practiceCount > 0);

  return (
    <div>
      <Header title="Reportes">
        <div style={{ display: "flex", border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
          {(["Esta semana", "Este mes"] as const).map((p) => (
            <button key={p} onClick={() => setPeriod(p)} style={{ padding: "6px 14px", fontSize: 12, fontWeight: 500, background: period === p ? "#111827" : "#FFF", color: period === p ? "#FFF" : "#374151", border: 0, cursor: "pointer" }}>{p}</button>
          ))}
        </div>
      </Header>

      {loading ? (
        <div style={{ margin: "0 32px", padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8", ...cardStyle }}>Cargando...</div>
      ) : (
        <>
          <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, padding: "0 32px", marginBottom: 20 }}>
            <Kpi label={club ? "Atletas activos" : "Socios activos"} Icon={Users} value={activeMembers} />
            <Kpi label={club ? "Atletas pausados" : "Socios pausados"} Icon={Users2} value={pausedMembers} />
            <Kpi label="Entrenadores" Icon={Dumbbell} value={coaches.length} />
            {club ? (
              <Kpi label="Prácticas en el período" Icon={CalendarDays} value={periodPractices.length} />
            ) : (
              <Kpi label="Clases en el período" Icon={CalendarDays} value={periodClasses.length} />
            )}
          </section>

          {club ? (
            <section style={{ ...cardStyle, margin: "0 32px 32px", overflow: "hidden" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", padding: "18px 20px" }}>Asistencia por equipo</div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", background: "#F8FAFC", borderTop: "1px solid #E2E8F0", borderBottom: "1px solid #E2E8F0", padding: "10px 20px" }}>
                {["Equipo", "Prácticas", "Asistencia"].map((h) => <span key={h} style={{ fontSize: 11, fontWeight: 500, color: "#94A3B8" }}>{h}</span>)}
              </div>
              {attByTeam.length === 0 ? (
                <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Todavía no hay asistencia registrada en este período.</div>
              ) : attByTeam.map(({ team, practiceCount, present, total }) => (
                <div key={team.id} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", alignItems: "center", padding: "12px 20px", borderBottom: "1px solid #F8FAFC", fontSize: 12, color: "#374151" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#111827" }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: teamColor(teams, team.id) }} />{team.name}</span>
                  <span>{practiceCount}</span>
                  <span>{total > 0 ? `${Math.round((present / total) * 100)}% (${present}/${total})` : "Sin datos"}</span>
                </div>
              ))}
            </section>
          ) : (
            <section style={{ ...cardStyle, margin: "0 32px 32px", overflow: "hidden" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", padding: "18px 20px" }}>Clases por tipo</div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", background: "#F8FAFC", borderTop: "1px solid #E2E8F0", borderBottom: "1px solid #E2E8F0", padding: "10px 20px" }}>
                {["Tipo", "Clases", "Ocupación"].map((h) => <span key={h} style={{ fontSize: 11, fontWeight: 500, color: "#94A3B8" }}>{h}</span>)}
              </div>
              {occByType.length === 0 ? (
                <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>No hay clases programadas en este período.</div>
              ) : occByType.map(({ type, count, pct }) => (
                <div key={type} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", alignItems: "center", padding: "12px 20px", borderBottom: "1px solid #F8FAFC", fontSize: 12, color: "#374151" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#111827" }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: classTypeColor(type) }} />{type}</span>
                  <span>{count}</span>
                  <span>{pct}%</span>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function InstitutionProfileSection({ institution, onSaved }: { institution: Institution; onSaved: (i: Institution) => void }) {
  const [name, setName] = useState(institution.name);
  const [description, setDescription] = useState(institution.description ?? "");
  const [address, setAddress] = useState(institution.address ?? "");
  const [city, setCity] = useState(institution.city ?? "");
  const [country, setCountry] = useState(institution.country ?? "");
  const [phone, setPhone] = useState(institution.phone ?? "");
  const [website, setWebsite] = useState(institution.website ?? "");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(institution.logoUrl);
  const [saving, setSaving] = useState(false);

  const pickLogo = (file: File) => { setLogoFile(file); setLogoPreview(URL.createObjectURL(file)); };

  const save = async () => {
    setSaving(true);
    let logoUrl = institution.logoUrl;
    if (logoFile) logoUrl = await uploadInstitutionLogo(institution.ownerId, logoFile);
    const patch = { name: name.trim(), logoUrl, description: description.trim() || null, address: address.trim() || null, city: city.trim() || null, country: country.trim() || null, phone: phone.trim() || null, website: website.trim() || null };
    await updateInstitution(institution.id, patch);
    setSaving(false);
    onSaved({ ...institution, ...patch });
    sonnerToast.success("Cambios guardados ✓");
  };

  return (
    <div style={{ ...cardStyle, padding: 20, display: "flex", flexDirection: "column", gap: 14, maxWidth: 520 }}>
      <Field label="Nombre"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Tipo de institución">
        <span style={{ fontSize: 12, color: "#94A3B8" }}>{institution.mode === "club" ? "Club deportivo" : "Gimnasio"} — no se puede cambiar por ahora.</span>
      </Field>
      <Field label="Logo">
        <label style={{ display: "inline-block", width: 120, height: 120, cursor: "pointer" }}>
          <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pickLogo(f); }} />
          <div style={{ width: 120, height: 120, border: "1.5px dashed #CBD5E1", borderRadius: 12, background: "#F8FAFC", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, overflow: "hidden" }}>
            {logoPreview ? <img src={logoPreview} alt="Logo" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <><Upload size={16} color="#94A3B8" /><span style={{ fontSize: 12, color: "#94A3B8" }}>Subir logo</span></>}
          </div>
        </label>
      </Field>
      <Field label="Descripción (opcional)"><textarea style={{ ...inputStyle, height: 72, padding: 10, resize: "none" }} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <Field label="Dirección (opcional)"><input style={inputStyle} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Av. Siempre Viva 123" /></Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Ciudad (opcional)"><input style={inputStyle} value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="País (opcional)"><input style={inputStyle} value={country} onChange={(e) => setCountry(e.target.value)} /></Field>
        <Field label="Sitio web (opcional)"><input style={inputStyle} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" /></Field>
        <Field label="Teléfono (opcional)"><input style={inputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      </div>
      <button onClick={save} disabled={!name.trim() || saving} style={{ ...darkBtn, width: "100%", height: 42, opacity: !name.trim() || saving ? 0.6 : 1 }}>{saving ? "Guardando…" : "Guardar cambios"}</button>
    </div>
  );
}

type InstitutionSubRow = {
  processor: "stripe" | "mercadopago"; status: string; tier_key: string;
  monthly_price_usd: number; charge_currency: string; current_period_end: string | null;
};

const INST_SUB_STATUS_LABEL: Record<string, string> = {
  incomplete: "Pendiente de confirmación", active: "ACTIVO", past_due: "Pago pendiente", canceled: "Cancelado",
};

function InstitutionSubscriptionSection({ institution }: { institution: Institution }) {
  const { canBuyDigital } = useNative();
  const [sub, setSub] = useState<InstitutionSubRow | null>(null);
  const [memberCount, setMemberCount] = useState(0);
  const [coachCount, setCoachCount] = useState(0);
  const [currency, setCurrency] = useState("ARS");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [previewCount, setPreviewCount] = useState(0);

  const load = async () => {
    const [{ data: row }, { count: members }, { count: coaches }, { data: profile }] = await Promise.all([
      supabase.from("institution_subscriptions").select("*").eq("institution_id", institution.id).maybeSingle(),
      supabase.from("institution_members").select("*", { count: "exact", head: true }).eq("institution_id", institution.id),
      supabase.from("institution_coaches").select("*", { count: "exact", head: true }).eq("institution_id", institution.id),
      supabase.from("profiles").select("currency").eq("id", institution.ownerId).maybeSingle(),
    ]);
    setSub(row as InstitutionSubRow | null);
    setMemberCount(members ?? 0);
    setCoachCount(coaches ?? 0);
    setPreviewCount(members ?? 0);
    if (profile?.currency) setCurrency(billingCurrency(profile.currency));
    setLoading(false);
  };

  useEffect(() => { load(); }, [institution.id]);

  if (loading) return null;

  const isArs = currency === "ARS";
  const liveTier = resolveInstitutionTier(institution.mode, memberCount, coachCount);
  const status = sub?.status ?? "incomplete";
  const hasSub = status === "active" || status === "past_due";
  const displayTier = sub?.tier_key ? (INSTITUTION_PRICING_TIERS.find((t) => t.key === sub.tier_key) ?? liveTier) : liveTier;
  const liveIdx = INSTITUTION_PRICING_TIERS.indexOf(liveTier);

  const choosePlan = async (tierKey: InstitutionTierKey) => {
    setBusy(true);
    try {
      const data = { institutionId: institution.id, mode: institution.mode, memberCount, coachCount };
      if (hasSub) {
        if (sub?.processor === "stripe") await changeInstitutionStripeTier({ data: { ...data, tierKey } });
        else await changeInstitutionMpTier({ data: { ...data, tierKey } });
        sonnerToast.success("Plan actualizado ✓");
        load();
      } else {
        const { url } = isArs
          ? await startInstitutionMpSubscription({ data: { ...data, ownerId: institution.ownerId, tierKey } })
          : await startInstitutionStripeCheckout({ data: { ...data, ownerId: institution.ownerId, tierKey } });
        if (url) window.location.href = url;
        return;
      }
    } catch (err) {
      console.error(err);
      sonnerToast.error(err instanceof Error ? err.message : "No se pudo actualizar el plan");
    } finally {
      setBusy(false);
    }
  };

  const manage = async () => {
    setBusy(true);
    try {
      if (sub?.processor === "stripe") {
        const { url } = await createInstitutionStripePortalSession({ data: { institutionId: institution.id } });
        if (url) window.location.href = url;
      } else {
        setCancel(true);
        setBusy(false);
      }
    } catch {
      sonnerToast.error("No se pudo abrir la gestión de suscripción");
      setBusy(false);
    }
  };

  const confirmCancelMp = async () => {
    setBusy(true);
    try {
      await cancelInstitutionMpSubscription({ data: { institutionId: institution.id } });
      sonnerToast.success("Suscripción cancelada");
      setCancel(false);
      load();
    } catch {
      sonnerToast.error("No se pudo cancelar la suscripción");
    } finally {
      setBusy(false);
    }
  };

  // Store apps: TOGO plans are digital subscriptions, which Apple and Google only allow through their own billing.
  if (!canBuyDigital) return (
    <div style={{ maxWidth: 560, background: "#FFFFFF", borderRadius: 16, border: "1px solid #E2E8F0", padding: 20 }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#111827" }}>Estado del plan: {INST_SUB_STATUS_LABEL[status] ?? status}</p>
      <p style={{ fontSize: 13, color: "#64748B", marginTop: 6, lineHeight: 1.5 }}>La suscripción no se puede contratar ni modificar desde la app.</p>
    </div>
  );

  return (
    <div style={{ maxWidth: 560 }}>
      <div style={{ background: "#FFFFFF", borderRadius: 16, border: "2px solid #111827", padding: 24, marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>
            {memberCount} {institution.mode === "club" ? "miembros" : "socios"}{institution.mode === "gym" ? ` · ${coachCount} entrenadores/as` : ""}
          </span>
          <span style={{ background: status === "active" ? "#DCFCE7" : status === "past_due" ? "#FEF9C3" : "#F1F5F9", color: status === "active" ? "#16A34A" : status === "past_due" ? "#D97706" : "#94A3B8", fontSize: 10, fontWeight: 700, borderRadius: 4, padding: "2px 8px" }}>
            {INST_SUB_STATUS_LABEL[status] ?? status.toUpperCase()}
          </span>
        </div>
        <p style={{ fontSize: 28, fontWeight: 800, color: "#111827", marginTop: 8 }}>
          {isArs ? `$${displayTier.monthlyPriceArs.toLocaleString("es-AR")} ARS` : `$${displayTier.monthlyPriceUsd} USD`} <span style={{ fontSize: 13, color: "#94A3B8", fontWeight: 400 }}>/mes</span>
        </p>
        {sub?.current_period_end ? <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 2 }}>· próxima renovación: {new Date(sub.current_period_end).toLocaleDateString("es-AR")}</p> : null}

        {hasSub ? (
          <button type="button" onClick={manage} disabled={busy} style={{ display: "inline-block", fontSize: 13, color: "#94A3B8", marginTop: 16, background: "none", border: 0, cursor: "pointer", textDecoration: "underline" }}>
            Administrar suscripción
          </button>
        ) : (
          <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 16 }}>Elegí un plan abajo para activar la suscripción — no hay tramo gratis para instituciones.</p>
        )}
      </div>

      <p style={{ fontSize: 12, color: "#94A3B8", marginBottom: 12 }}>
        Podés elegir cualquier plan, incluso uno más grande del que necesitás hoy — nunca te vamos a bajar de categoría automáticamente, solo subir si tu cantidad de {institution.mode === "club" ? "miembros" : "socios o entrenadores"} lo supera.
      </p>

      {(() => {
        const SLIDER_MAX = 400;
        const previewTier = resolveInstitutionTier(institution.mode, previewCount, coachCount);
        return (
          <div style={{ background: "#F8FAFC", borderRadius: 14, border: "1px solid #E2E8F0", padding: 20, marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#64748B" }}>Cantidad de {institution.mode === "club" ? "miembros" : "socios"}</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: "#111827" }}>{previewCount}+</span>
            </div>
            <input
              type="range"
              min={1}
              max={SLIDER_MAX}
              value={Math.min(previewCount, SLIDER_MAX)}
              onChange={(e) => setPreviewCount(Number(e.target.value))}
              style={{ width: "100%", accentColor: "#111827" }}
            />
            <p style={{ fontSize: 12, color: "#64748B", marginTop: 10 }}>
              Con {previewCount} {institution.mode === "club" ? "miembros" : "socios"} pagarías{" "}
              <strong style={{ color: "#111827" }}>
                {isArs ? `$${previewTier.monthlyPriceArs.toLocaleString("es-AR")} ARS` : `$${previewTier.monthlyPriceUsd} USD`}/mes
              </strong>
              . Movela para ver qué plan te conviene, y tocá "Elegir este plan" abajo para confirmarlo.
            </p>
          </div>
        );
      })()}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
        {INSTITUTION_PRICING_TIERS.map((t, i) => {
          const isCurrent = t.key === displayTier.key;
          const belowLive = i < liveIdx;
          const isPreview = t.key === resolveInstitutionTier(institution.mode, previewCount, coachCount).key;
          const range = institution.mode === "club"
            ? `${t.clubMinMembers}${t.clubMaxMembers ? `–${t.clubMaxMembers}` : "+"} miembros`
            : `${t.gymMinMembers}${t.gymMaxMembers ? `–${t.gymMaxMembers}` : "+"} socios · ${t.gymMaxCoaches ?? "∞"} coaches`;
          const muted = belowLive && !isCurrent;
          return (
            <div
              key={t.key}
              onClick={() => setPreviewCount(institution.mode === "club" ? t.clubMinMembers : t.gymMinMembers)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                padding: "16px 20px",
                borderRadius: 14,
                border: isCurrent ? "2px solid #111827" : isPreview ? "2px solid #CBD5E1" : "1px solid #E2E8F0",
                background: muted ? "#F8FAFC" : "#FFFFFF",
                opacity: muted ? 0.55 : 1,
                cursor: "pointer",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: muted ? "#94A3B8" : "#111827" }}>Plan {i + 1}</span>
                  {isCurrent ? (
                    <span style={{ background: "#111827", color: "#FFFFFF", borderRadius: 4, padding: "1px 6px", fontSize: 10, fontWeight: 600 }}>Tu plan actual</span>
                  ) : null}
                </div>
                <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>{range}</p>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <p style={{ fontSize: 18, fontWeight: 800, color: muted ? "#94A3B8" : "#111827" }}>
                  {isArs ? `$${t.monthlyPriceArs.toLocaleString("es-AR")}` : `$${t.monthlyPriceUsd}`}
                  <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 400 }}> {isArs ? "ARS/mes" : "USD/mes"}</span>
                </p>
                {!isCurrent ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => {
                      e.stopPropagation();
                      choosePlan(t.key);
                    }}
                    style={{
                      marginTop: 4,
                      background: muted ? "#F1F5F9" : "#111827",
                      color: muted ? "#CBD5E1" : "#FFFFFF",
                      borderRadius: 6,
                      padding: "4px 12px",
                      fontSize: 11,
                      fontWeight: 600,
                      border: 0,
                      cursor: "pointer",
                    }}
                  >
                    Elegir este plan
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {hasSub && sub?.processor === "mercadopago" ? (
        <div style={{ textAlign: "center", marginTop: 8 }}>
          <button type="button" onClick={() => setCancel(true)} style={{ fontSize: 12, color: "#94A3B8" }}>Cancelar suscripción</button>
        </div>
      ) : null}

      {cancel ? (
        <Modal title="Cancelar suscripción" onClose={() => setCancel(false)} footer={<>
          <button type="button" style={outlineBtn} onClick={() => setCancel(false)}>Mantener plan</button>
          <button type="button" onClick={confirmCancelMp} disabled={busy} style={{ background: "#EF4444", color: "#FFFFFF", borderRadius: 8, padding: "0 16px", fontSize: 12, fontWeight: 600, border: 0, height: 36 }}>Sí, cancelar</button>
        </>}>
          <p style={{ fontSize: 13, color: "#64748B" }}>¿Querés cancelar la suscripción de Mercado Pago de tu institución?</p>
        </Modal>
      ) : null}
    </div>
  );
}

const INST_EMAIL_ROWS = [
  ["Nuevo socio", "Cuando se agrega un socio o atleta nuevo.", true],
  ["Pago de la institución", "Confirmación de cada cobro de tu suscripción a TOGO.", true],
  ["Pago pendiente", "Si tu suscripción tiene un pago rechazado o pendiente.", true],
  ["Novedades de TOGO", "Tips, nuevas funciones y actualizaciones.", false],
] as const;

const INST_PUSH_ROWS = [
  ["Reservas de clases", "Cuando un socio reserva o cancela una clase.", true],
  ["Actividad del staff", "Cuando alguien invitado acepta el acceso a la institución.", true],
] as const;

function InstitutionNotificationsSection({ institutionId, canWrite }: { institutionId: string; canWrite: boolean }) {
  const [state, setState] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    [...INST_EMAIL_ROWS, ...INST_PUSH_ROWS].forEach(([label, , on]) => { initial[label as string] = on as boolean; });
    return initial;
  });

  useEffect(() => {
    fetchInstitutionNotificationPrefs(institutionId).then((prefs) => { if (prefs) setState((s) => ({ ...s, ...prefs })); });
  }, [institutionId]);

  const toggle = (label: string, v: boolean) => {
    setState((s) => {
      const next = { ...s, [label]: v };
      setInstitutionNotificationPrefs(institutionId, next).catch(() => sonnerToast.error("No se pudo guardar"));
      return next;
    });
  };

  const rows = (list: typeof INST_EMAIL_ROWS | typeof INST_PUSH_ROWS) => (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {list.map(([label, desc]) => (
        <div key={label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 0", borderBottom: "1px solid #F8FAFC" }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 500, color: "#111827" }}>{label}</p>
            <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 2 }}>{desc}</p>
          </div>
          <input type="checkbox" checked={state[label] ?? false} disabled={!canWrite} onChange={(e) => toggle(label as string, e.target.checked)} style={{ width: 18, height: 18 }} />
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ maxWidth: 520 }}>
      <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", marginBottom: 8 }}>Por email</p>
      {rows(INST_EMAIL_ROWS)}
      <div style={{ height: 1, background: "#E2E8F0", margin: "20px 0" }} />
      <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", marginBottom: 8 }}>Push (app móvil)</p>
      {rows(INST_PUSH_ROWS)}
    </div>
  );
}

const PERMISSION_LABEL: Record<StaffPermission, string> = { full_access: "Acceso completo", reception: "Recepción", medical: "Cuerpo médico", nutrition: "Nutrición" };
const PERMISSION_HINT: Record<StaffPermission, string> = {
  reception: "Carga y edita socios, anota en clases y toma asistencia. No toca clases, entrenadores, configuración ni el plan.",
  full_access: "Puede hacer todo, igual que vos: clases, entrenadores, configuración, plan y personal.",
  medical: "Kinesiólogos y médicos: ven a los jugadores y llevan sus lesiones y la vuelta al campo.",
  nutrition: "Nutricionistas: ven a los jugadores y llevan sus mediciones y pautas.",
};
const STAFF_STATUS_LABEL: Record<StaffStatus, string> = { pending: "Invitación pendiente", active: "Activo", revoked: "Revocado" };

function InviteStaffModal({ mode, onClose, onSave }: { mode: InstitutionMode; onClose: () => void; onSave: (input: { email: string; fullName: string | null; permission: StaffPermission }) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<StaffPermission>("reception");
  const [saving, setSaving] = useState(false);
  return (
    <Modal title="Invitar a alguien" onClose={onClose} footer={<>
      <button type="button" style={outlineBtn} onClick={onClose}>Cancelar</button>
      <button
        type="button"
        disabled={saving || !email.trim()}
        onClick={async () => { setSaving(true); try { await onSave({ email: email.trim().toLowerCase(), fullName: null, permission }); } finally { setSaving(false); } }}
        style={{ background: "#111827", color: "#FFFFFF", borderRadius: 8, padding: "0 16px", fontSize: 12, fontWeight: 600, border: 0, height: 36 }}
      >
        {saving ? "..." : "Invitar"}
      </button>
    </>}>
      <Field label="Email">
        <input style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@email.com" />
      </Field>
      <Field label="Permiso">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {((mode === "club" ? ["reception", "medical", "nutrition", "full_access"] : ["reception", "full_access"]) as StaffPermission[]).map((p) => (
            <label key={p} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: "#374151", cursor: "pointer" }}>
              <input type="radio" name="permission" checked={permission === p} onChange={() => setPermission(p)} style={{ marginTop: 3 }} />
              <span>
                <span style={{ fontWeight: 600 }}>{PERMISSION_LABEL[p]}</span>
                <span style={{ display: "block", fontSize: 12, color: "#94A3B8", marginTop: 2 }}>{PERMISSION_HINT[p]}</span>
              </span>
            </label>
          ))}
        </div>
      </Field>
    </Modal>
  );
}

function InstitutionStaffSection({ institutionId, mode, canWrite }: { institutionId: string; mode: InstitutionMode; canWrite: boolean }) {
  const roleOptions: StaffPermission[] = mode === "club" ? ["reception", "medical", "nutrition", "full_access"] : ["reception", "full_access"];
  const [staff, setStaff] = useState<InstitutionStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);

  const load = () => fetchInstitutionStaff(institutionId).then((s) => { setStaff(s); setLoading(false); });
  useEffect(() => { load(); }, [institutionId]);

  const inviteLink = (token: string) => `${window.location.origin}/institucion-invitacion/${token}`;

  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <p style={{ fontSize: 13, color: "#94A3B8" }}>Invitá gente de tu equipo con el rol que necesite: acceso completo, recepción{mode === "club" ? ", cuerpo médico o nutrición" : ""}. Los entrenadores y preparadores físicos se cargan en "Entrenadores".</p>
        {canWrite ? <button style={darkBtn} onClick={() => setInviting(true)}>＋ Invitar</button> : null}
      </div>

      {loading ? null : staff.length === 0 ? (
        <div style={{ ...cardStyle, padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Todavía no invitaste a nadie.</div>
      ) : (
        <div style={{ ...cardStyle, overflow: "hidden" }}>
          {staff.map((s, i) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", borderBottom: i < staff.length - 1 ? "1px solid #F8FAFC" : "none" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{s.fullName || s.email}</p>
                <p style={{ fontSize: 11, color: "#94A3B8" }}>{s.email}</p>
                {s.status === "pending" ? (
                  <p style={{ fontSize: 11, color: "#3B82F6", marginTop: 4, wordBreak: "break-all" }}>{inviteLink(s.inviteToken)}</p>
                ) : null}
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#374151", background: "#F1F5F9", borderRadius: 6, padding: "3px 8px" }}>{PERMISSION_LABEL[s.permission]}</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: s.status === "active" ? "#16A34A" : "#D97706", background: s.status === "active" ? "#DCFCE7" : "#FFFBEB", borderRadius: 6, padding: "3px 8px" }}>{STAFF_STATUS_LABEL[s.status]}</span>
              {canWrite ? (
                <DotMenu
                  options={[...roleOptions.filter((p) => p !== s.permission).map((p) => `Cambiar a ${PERMISSION_LABEL[p].toLowerCase()}`), "Revocar acceso"]}
                  onPick={(o) => {
                    if (o === "Revocar acceso") { revokeInstitutionStaff(s.id).then(() => { sonnerToast.success("Acceso revocado"); load(); }); return; }
                    const next = roleOptions.find((p) => o === `Cambiar a ${PERMISSION_LABEL[p].toLowerCase()}`);
                    if (!next) return;
                    updateInstitutionStaffPermission(s.id, next).then(() => { sonnerToast.success("Permiso actualizado"); load(); });
                  }}
                />
              ) : null}
            </div>
          ))}
        </div>
      )}

      {inviting ? (
        <InviteStaffModal
          mode={mode}
          onClose={() => setInviting(false)}
          onSave={async (input) => {
            try {
              await inviteInstitutionStaff(institutionId, input);
              setInviting(false);
              const mailed = await sendInvite("staff", input.email, institutionId).catch(() => false);
              sonnerToast.success(mailed ? `Invitación enviada a ${input.email} ✓` : "Invitación creada ✓ — copiá el link de abajo y compartiselo");
              load();
            } catch (err) {
              sonnerToast.error(err instanceof Error ? err.message : "No se pudo invitar");
            }
          }}
        />
      ) : null}
    </div>
  );
}

const CAJA_STATUS_LABEL: Record<PaymentAccountStatus["status"], string> = {
  pending: "Todavía no activaste los cobros", onboarding: "Completá tu verificación",
  active: "Listo para cobrar cuotas", restricted: "Hay un problema con tu cuenta", disabled: "Cuenta deshabilitada",
};
const MEMBER_BILLING_LABEL: Record<string, string> = {
  none: "Sin configurar", pending: "Pendiente de autorización", active: "Al día", past_due: "Atrasado", canceled: "Cancelado",
};
const MEMBER_BILLING_COLOR: Record<string, [string, string]> = {
  none: ["#F1F5F9", "#94A3B8"], pending: ["#FFFBEB", "#D97706"], active: ["#F0FDF4", "#16A34A"],
  past_due: ["#FEF2F2", "#EF4444"], canceled: ["#F1F5F9", "#94A3B8"],
};

function InstitutionCajaSection({ institutionId, mode, canWrite }: { institutionId: string; mode: InstitutionMode; canWrite: boolean }) {
  const search = useSearch({ strict: false }) as { stripe?: string; mp?: string };
  const [currency, setCurrency] = useState("ARS");
  const [account, setAccount] = useState<PaymentAccountStatus>({ processor: null, status: "pending" });
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [charges, setCharges] = useState<InstitutionMemberCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const load = async () => {
    const [{ data: inst }, acc, m, c] = await Promise.all([
      supabase.from("institutions").select("owner_id").eq("id", institutionId).maybeSingle(),
      fetchInstitutionPaymentAccountStatus({ data: { institutionId } }),
      fetchInstitutionMembers(institutionId),
      fetchInstitutionMemberCharges(institutionId),
    ]);
    if (inst?.owner_id) {
      const { data: profile } = await supabase.from("profiles").select("currency").eq("id", inst.owner_id).maybeSingle();
      if (profile?.currency) setCurrency(billingCurrency(profile.currency));
    }
    setAccount(acc);
    setMembers(m);
    setCharges(c);
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      if (search.stripe === "return") await refreshInstitutionStripeAccountStatus({ data: { institutionId } });
      if (search.mp === "connected") sonnerToast.success("Mercado Pago conectado ✓");
      await load();
    })();
  }, [institutionId]);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = currency !== "ARS"
        ? await startInstitutionStripeConnectOnboarding({ data: { institutionId } })
        : await startInstitutionMercadoPagoOAuth({ data: { institutionId } });
      if (url) window.location.href = url;
    } catch {
      sonnerToast.error("No se pudo iniciar la conexión de cobros");
      setConnecting(false);
    }
  };

  const manage = async () => {
    setConnecting(true);
    try {
      if (account.processor === "stripe") {
        const { url } = await createInstitutionStripeExpressDashboardLink({ data: { institutionId } });
        if (url) window.open(url, "_blank");
      } else {
        window.open("https://www.mercadopago.com.ar/", "_blank");
      }
    } catch {
      sonnerToast.error("No se pudo abrir tu cuenta de cobros");
    } finally {
      setConnecting(false);
    }
  };

  const savePrice = async (memberId: string) => {
    const raw = priceDrafts[memberId];
    // "38.000" and "38.000,50" are Argentine thousands; a dot followed by exactly three digits is never a decimal here.
    const cleaned = String(raw ?? "").replace(/[^0-9.,]/g, "").replace(/\.(?=\d{3}(?:[.,]|$))/g, "").replace(",", ".");
    const amount = Math.round(Number(cleaned) * 100);
    if (!amount || amount <= 0) { sonnerToast.error("Ingresá un precio válido"); return; }
    try {
      await setMemberPlanPrice(memberId, amount, currency);
      sonnerToast.success("Precio de cuota guardado ✓");
      setPriceDrafts((d) => { const next = { ...d }; delete next[memberId]; return next; });
      load();
    } catch {
      sonnerToast.error("No se pudo guardar el precio");
    }
  };

  const copyLink = (memberId: string) => {
    navigator.clipboard?.writeText(`${window.location.origin}/completar-cuota/${memberId}`).catch(() => {});
    sonnerToast.success("Link copiado ✓");
  };

  if (loading) return null;
  const noun = mode === "club" ? "atleta" : "socio";

  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{ marginBottom: 24 }}>
        <p style={LABEL_STYLE}>Cobros de Caja</p>
        <div style={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{currency !== "ARS" ? "Stripe" : "Mercado Pago"}</p>
            <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>{CAJA_STATUS_LABEL[account.status]}</p>
          </div>
          {!canWrite ? null : account.status === "active" ? (
            <button type="button" onClick={manage} disabled={connecting} style={{ fontSize: 12, color: "#94A3B8", background: "none", border: 0, cursor: "pointer" }}>
              {account.processor === "stripe" ? "Ver mi cuenta de Stripe" : "Ir a Mercado Pago"}
            </button>
          ) : (
            <button type="button" onClick={connect} disabled={connecting} style={{ ...darkBtn }}>
              {connecting ? "Un momento…" : currency !== "ARS" ? "Conectar con Stripe" : "Conectar con Mercado Pago"}
            </button>
          )}
        </div>
        <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 8 }}>La cuota de cada {noun} se cobra directo a esta cuenta — TOGO no se queda con nada de Caja.</p>
      </div>

      <div style={{ marginBottom: 24 }}>
        <p style={LABEL_STYLE}>Cuota por {noun}</p>
        {members.length === 0 ? (
          <p style={{ fontSize: 13, color: "#94A3B8" }}>Todavía no tenés {noun}s cargados.</p>
        ) : (
          <div style={{ ...cardStyle, overflow: "hidden" }}>
            {members.map((m, i) => (
              <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", borderBottom: i < members.length - 1 ? "1px solid #F8FAFC" : "none" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{m.fullName}</p>
                  <p style={{ fontSize: 11, color: "#94A3B8" }}>{[m.plan, m.email ?? "Sin email"].filter(Boolean).join(" · ")}</p>
                </div>
                {canWrite ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ fontSize: 12, color: "#94A3B8" }}>$</span>
                    <input
                      style={{ ...inputStyle, height: 32, width: 100 }}
                      placeholder="por mes"
                      inputMode="decimal"
                      aria-label={`Cuota de ${m.fullName}`}
                      value={priceDrafts[m.id] ?? (m.planAmount ? formatCuota(m.planAmount) : "")}
                      onChange={(e) => setPriceDrafts((d) => ({ ...d, [m.id]: e.target.value }))}
                      onBlur={() => {
                        const draft = priceDrafts[m.id];
                        if (draft === undefined) return;
                        if (m.planAmount && draft === formatCuota(m.planAmount)) return;
                        if (draft.trim()) savePrice(m.id);
                      }}
                    />
                  </div>
                ) : m.planAmount ? (
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>${formatCuota(m.planAmount)}</span>
                ) : null}
                <span style={{ fontSize: 11, fontWeight: 600, color: MEMBER_BILLING_COLOR[m.billingStatus]?.[1] ?? "#94A3B8", background: MEMBER_BILLING_COLOR[m.billingStatus]?.[0] ?? "#F1F5F9", borderRadius: 6, padding: "3px 8px" }}>
                  {MEMBER_BILLING_LABEL[m.billingStatus] ?? "Sin configurar"}
                </span>
                {canWrite && account.status === "active" ? (
                  <button type="button" onClick={() => copyLink(m.id)} style={{ fontSize: 11, color: "#3B82F6", background: "none", border: 0, cursor: "pointer" }}>Copiar link</button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <p style={LABEL_STYLE}>Historial de cobros</p>
        {charges.length === 0 ? (
          <p style={{ fontSize: 13, color: "#94A3B8" }}>Todavía no hay cobros registrados.</p>
        ) : (
          <div style={{ ...cardStyle, overflow: "hidden" }}>
            {charges.map((c, i) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", borderBottom: i < charges.length - 1 ? "1px solid #F8FAFC" : "none", fontSize: 12 }}>
                <span style={{ flex: 1 }}>{c.memberName}</span>
                <span>{(c.amount / 100).toLocaleString("es-AR")} {c.currency}</span>
                <span style={{ color: c.status === "paid" ? "#16A34A" : c.status === "failed" ? "#EF4444" : "#94A3B8" }}>{c.status === "paid" ? "Pagado" : c.status === "failed" ? "Falló" : c.status}</span>
                <span style={{ color: "#CBD5E1" }}>{new Date(c.createdAt).toLocaleDateString("es-AR")}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InstitutionIntegrationsSection({ institutionId, canWrite }: { institutionId: string; canWrite: boolean }) {
  const search = useSearch({ strict: false }) as { google?: string };
  const [status, setStatus] = useState<IntegrationsStatus>({ googleConnected: false, whatsappConnected: false });
  const [waConnected, setWaConnected] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = () => Promise.all([fetchInstitutionIntegrationsStatus({ data: { institutionId } }), fetchWhatsAppStatus()])
    .then(([s, wa]) => { setStatus(s); setWaConnected(wa.connected); setLoading(false); });
  useEffect(() => {
    if (search.google === "connected") sonnerToast.success("Google Calendar conectado ✓");
    if (search.google === "error") sonnerToast.error("No se pudo conectar Google Calendar");
    load();
  }, [institutionId]);

  const sendTest = async () => {
    if (!testPhone.trim()) { sonnerToast.error("Ingresá un número con código de país (ej: 549291...)"); return; }
    setSendingTest(true);
    try {
      await sendTestWhatsAppMessage({ data: { toPhoneE164: testPhone.trim() } });
      sonnerToast.success("Mensaje de prueba enviado ✓");
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "No se pudo enviar el mensaje");
    } finally {
      setSendingTest(false);
    }
  };

  const connectGoogle = async () => {
    setBusy(true);
    try {
      const { url } = await startGoogleCalendarOAuth({ data: { institutionId } });
      if (url) window.location.href = url;
    } catch {
      sonnerToast.error("No se pudo iniciar la conexión con Google");
      setBusy(false);
    }
  };

  const disconnectGoogle = async () => {
    setBusy(true);
    try {
      await disconnectGoogleCalendar({ data: { institutionId } });
      sonnerToast.success("Google Calendar desconectado");
      load();
    } catch {
      sonnerToast.error("No se pudo desconectar");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return null;

  return (
    <div style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <p style={LABEL_STYLE}>Google Calendar</p>
        <div style={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Sincronizar clases y prácticas</p>
            <p style={{ fontSize: 11, color: status.googleConnected ? "#16A34A" : "#94A3B8", marginTop: 2 }}>
              {status.googleConnected ? "Conectado — cada clase o práctica nueva se agrega a tu Google Calendar" : "No conectado"}
            </p>
          </div>
          {!canWrite ? null : status.googleConnected ? (
            <button type="button" onClick={disconnectGoogle} disabled={busy} style={{ fontSize: 12, color: "#94A3B8", background: "none", border: 0, cursor: "pointer" }}>Desconectar</button>
          ) : (
            <button type="button" onClick={connectGoogle} disabled={busy} style={darkBtn}>{busy ? "Un momento…" : "Conectar"}</button>
          )}
        </div>
      </div>

      <div>
        <p style={LABEL_STYLE}>WhatsApp</p>
        <div style={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", padding: "16px 20px" }}>
          <p style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Notificaciones por WhatsApp</p>
          <p style={{ fontSize: 11, color: waConnected ? "#16A34A" : "#94A3B8", marginTop: 2 }}>
            {waConnected ? "Conectado (número único de TOGO, compartido por todas las instituciones)" : "Todavía no está disponible"}
          </p>
          {waConnected ? (
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <input
                style={{ ...inputStyle, height: 34, flex: 1 }}
                placeholder="Ej: 5492911234567"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
              <button type="button" onClick={sendTest} disabled={sendingTest} style={{ ...darkBtn, height: 34 }}>
                {sendingTest ? "Enviando…" : "Mandar prueba"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Deletes this login (and, for the owner, the club/gym with everything in it). Required by the App Store. */
function DeleteAccountButton() {
  const [step, setStep] = useState<"idle" | "confirm" | "deleting">("idle");
  if (step === "idle") {
    return (
      <button type="button" onClick={() => setStep("confirm")} style={{ marginTop: 16, padding: "4px 12px", background: "none", border: 0, textAlign: "left", fontSize: 12, color: "#94A3B8", textDecoration: "underline", cursor: "pointer" }}>
        Eliminar mi cuenta
      </button>
    );
  }
  return (
    <div style={{ marginTop: 16, padding: 12, borderRadius: 10, border: "1px solid #FEE2E2", background: "#FFF5F5" }}>
      <p style={{ fontSize: 12, color: "#B91C1C", lineHeight: 1.4 }}>
        Se borra tu cuenta y, si sos el dueño, la institución con sus socios, equipos y datos, y se cancela la suscripción a TOGO. No se puede deshacer.
      </p>
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <button type="button" disabled={step === "deleting"} onClick={() => setStep("idle")} style={{ flex: 1, height: 32, borderRadius: 8, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 12, cursor: "pointer" }}>Cancelar</button>
        <button
          type="button"
          disabled={step === "deleting"}
          onClick={() => {
            setStep("deleting");
            deleteCurrentAccount()
              .then(() => { window.location.href = "/"; })
              .catch((e: Error) => { toast.error(e.message); setStep("confirm"); });
          }}
          style={{ flex: 1, height: 32, borderRadius: 8, border: 0, background: "#EF4444", color: "#FFF", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
        >
          {step === "deleting" ? "Eliminando…" : "Eliminar"}
        </button>
      </div>
    </div>
  );
}

function SettingsPanel({ institution, onSaved, section, setSection, canWrite }: { institution: Institution; onSaved: (i: Institution) => void; section: string; setSection: (s: string) => void; canWrite: boolean }) {
  // Clubs don't collect fees through TOGO, so the Caja (member payments) section is gym-only.
  const sections = ["Institución", "Suscripción", "Accesos y roles", "Notificaciones", "Integraciones", ...(institution.mode === "gym" ? ["Cobros online"] : [])];
  return (
    <div style={{ display: "flex" }}>
      <nav style={{ width: 200, flexShrink: 0, display: "flex", flexDirection: "column", gap: 2, padding: "20px 12px" }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", padding: "4px 12px 10px" }}>Configuración</div>
        {sections.map((s) => (
          <button key={s} onClick={() => setSection(s)} className={section === s ? "" : "hover:bg-slate-50"} style={{ textAlign: "left", padding: "8px 12px", borderRadius: 8, border: 0, cursor: "pointer", fontSize: 13, fontWeight: section === s ? 600 : 500, color: section === s ? "#111827" : "#374151", background: section === s ? "#F1F5F9" : "transparent" }}>{s}</button>
        ))}
        <LanguagePicker className="mt-4 px-3" />
        <DeleteAccountButton />
      </nav>
      <div style={{ flex: 1, padding: "28px 32px 32px" }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: "#111827", marginBottom: 20 }}>{section}</h1>
        {section === "Institución" ? <InstitutionProfileSection institution={institution} onSaved={onSaved} />
          : section === "Suscripción" ? <InstitutionSubscriptionSection institution={institution} />
          : section === "Accesos y roles" ? <InstitutionStaffSection institutionId={institution.id} mode={institution.mode} canWrite={canWrite} />
          : section === "Notificaciones" ? <InstitutionNotificationsSection institutionId={institution.id} canWrite={canWrite} />
          : section === "Cobros online" && institution.mode === "gym" ? <InstitutionCajaSection institutionId={institution.id} mode={institution.mode} canWrite={canWrite} />
          : section === "Integraciones" ? <InstitutionIntegrationsSection institutionId={institution.id} canWrite={canWrite} />
          : (
          <p style={{ fontSize: 13, color: "#94A3B8" }}>Esta sección todavía no está conectada — llega en una próxima vuelta.</p>
        )}
      </div>
    </div>
  );
}

function ComingSoon({ label }: { label: string }) {
  return (
    <div style={{ padding: "28px 32px" }}>
      <h1 style={{ fontSize: 22, fontWeight: 800 }}>{label}</h1>
      <p style={{ fontSize: 13, color: "#94A3B8", marginTop: 4 }}>Esta sección todavía no está conectada — llega en una próxima vuelta.</p>
    </div>
  );
}

/** A member's monthly fee (cents) as typed in Caja: no thousands separator, so savePrice parses it back unchanged. */
function formatCuota(cents: number): string {
  // "38.000" / "38.000,50": how amounts are written in Argentina (savePrice reads both forms back).
  return (cents / 100).toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** One-line description of each section, for the quick-access cards on Resumen. */
const QUICK_HINTS: Record<string, string> = {
  Equipos: "Planteles y cuerpo técnico de cada equipo.",
  Entrenadores: "Tu staff de entrenadores y sus roles.",
  Atletas: "Jugadores del club y su equipo.",
  Socios: "Socios, su plan y su entrenador.",
  Calendario: "Prácticas de la semana y asistencia.",
  Clases: "Grilla de clases, cupos y reservas.",
  Partidos: "Resultados, convocados y minutos.",
  Lesiones: "Lesiones activas y disponibilidad.",
  Nutrición: "Mediciones y pautas de cada jugador.",
  "Cobros online": "Cobro de cuotas por Mercado Pago y precio de cada socio.",
  Reportes: "Actividad, asistencia y ocupación.",
};

function Dashboard({ institution: initialInstitution, permission, onSignOut }: { institution: Institution; permission: InstitutionAccess["permission"]; onSignOut: () => void }) {
  const navigate = useNavigate();
  const [institution, setInstitution] = useState(initialInstitution);
  // Recepción opera el día a día (socios, reservas, asistencia); la estructura, la configuración y el plan
  // quedan para el dueño y el acceso completo.
  const canWrite = permission === "owner" || permission === "full_access";
  // Recepción carga y edita socios; cuerpo médico y nutrición solo miran (sus secciones llegan después).
  const canEditMembers = canWrite || permission === "reception";
  const club = institution.mode === "club";
  const isHealthStaff = permission === "medical" || permission === "nutrition";
  // Cuerpo médico y nutrición arrancan en su sección.
  const [active, setActive] = useState(permission === "medical" ? "Lesiones" : permission === "nutrition" ? "Nutrición" : "Resumen");
  const [settingsSection, setSettingsSection] = useState("Institución");
  const goToSuscripcion = () => { setActive("Configuración"); setSettingsSection("Suscripción"); };
  const goToCaja = () => setActive("Caja");
  const goToCobrosOnline = () => { setActive("Configuración"); setSettingsSection("Cobros online"); };
  const [toast, setToast] = useState<string | null>(null);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);

  const notify = (m: string) => setToast(m);
  useEffect(() => { if (!toast) return; sonnerToast.success(toast); setToast(null); }, [toast]);

  useEffect(() => {
    Promise.all([fetchInstitutionMembers(institution.id), fetchInstitutionCoaches(institution.id)])
      .then(([m, c]) => { setMembers(m); setCoaches(c); });
  }, [institution.id, active]);

  const canSeeInjuries = club && (canWrite || permission === "medical");
  const nav: { icon: typeof Users2; label: string }[] = club
    ? isHealthStaff
      ? [
          ...(permission === "medical" ? [{ icon: HeartPulse, label: "Lesiones" }] : []),
          ...(permission === "nutrition" ? [{ icon: Apple, label: "Nutrición" }] : []),
          { icon: Users, label: "Atletas" },
          { icon: Users2, label: "Equipos" },
        ]
      : [
          { icon: LayoutDashboard, label: "Resumen" },
          { icon: Users2, label: "Equipos" },
          { icon: Dumbbell, label: "Entrenadores" },
          { icon: Users, label: "Atletas" },
          { icon: CalendarDays, label: "Calendario" },
          ...(canWrite ? [{ icon: Trophy, label: "Partidos" }] : []),
          ...(canSeeInjuries ? [{ icon: HeartPulse, label: "Lesiones" }] : []),
          ...(canWrite ? [{ icon: Apple, label: "Nutrición" }] : []),
          { icon: BarChart2, label: "Reportes" },
          { icon: Settings2, label: "Configuración" },
        ]
    : [
        { icon: LayoutDashboard, label: "Resumen" },
        { icon: Dumbbell, label: "Entrenadores" },
        { icon: CalendarDays, label: "Clases" },
        { icon: Clock, label: "Turnos" },
        { icon: Users, label: "Socios" },
        { icon: CreditCard, label: "Caja" },
        { icon: BarChart2, label: "Reportes" },
        { icon: Settings2, label: "Configuración" },
      ];

  const instIni = institution.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  // "Aire" finish (theme-brand.css), same as the coach web app.
  useEffect(() => {
    document.body.classList.add("togo-aire");
    return () => document.body.classList.remove("togo-aire");
  }, []);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#F8FAFC", color: "#111827" }}>
      <aside className="togo-inst-aside" style={{ width: 240, position: "fixed", top: 0, left: 0, height: "100vh", background: "#FFFFFF", borderRight: "1px solid #E2E8F0", display: "flex", flexDirection: "column", padding: "20px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 8px", marginBottom: 28 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: "#111827", color: "#FFFFFF", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700, flexShrink: 0, overflow: "hidden" }}>
            {institution.logoUrl ? <img src={institution.logoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : instIni}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{institution.name}</div>
            <span style={{ display: "inline-block", marginTop: 3, fontSize: 9, borderRadius: 4, padding: "1px 6px", color: club ? "#3B82F6" : "#D97706", background: club ? "#EFF6FF" : "#FFFBEB" }}>{club ? "Club deportivo" : "Gimnasio"}</span>
          </div>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {nav.map((n) => (
            <button key={n.label} onClick={() => n.label === "Caja" ? goToCaja() : setActive(n.label)} className={(active === n.label || (n.label === "Caja" && active === "Configuración" && settingsSection === "Cobros online")) ? "" : "hover:bg-slate-50"}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 9, border: 0, cursor: "pointer", fontSize: 13, fontWeight: (active === n.label || (n.label === "Caja" && active === "Configuración" && settingsSection === "Cobros online")) ? 600 : 500, color: (active === n.label || (n.label === "Caja" && active === "Configuración" && settingsSection === "Cobros online")) ? "#FFFFFF" : "#374151", background: (active === n.label || (n.label === "Caja" && active === "Configuración" && settingsSection === "Cobros online")) ? "#011726" : "transparent", boxShadow: (active === n.label || (n.label === "Caja" && active === "Configuración" && settingsSection === "Cobros online")) ? "0 6px 16px rgba(1,23,38,.18)" : "none", textAlign: "left" }}>
              <n.icon size={16} />
              <span style={{ flex: 1 }}>{n.label}</span>
            </button>
          ))}
        </nav>

        <div style={{ marginTop: "auto", paddingTop: 8, borderTop: "1px solid #E2E8F0" }}>
          <AccountSwitcher
            userId={null}
            name={institution.name}
            subtitle={institution.mode === "gym" ? "Gimnasio" : "Club"}
            kind={institution.mode === "gym" ? "Gimnasio" : "Club"}
            {...(canWrite ? { onSettings: () => setActive("Configuración") } : {})}
          />
        </div>
      </aside>

      <main style={{ marginLeft: 240, flex: 1, minWidth: 0 }}>
        {active === "Entrenadores" ? (
          <CoachesPanel institutionId={institution.id} institutionMode={institution.mode} notify={notify} goToSuscripcion={goToSuscripcion} canWrite={canWrite} />
        ) : active === "Equipos" ? (
          <TeamsPanel institutionId={institution.id} notify={notify} canWrite={canWrite} canLoadInjuries={permission === "medical"} canNutrition={permission === "nutrition"} />
        ) : active === "Clases" ? (
          <ClassesPanel institutionId={institution.id} notify={notify} canWrite={canWrite} />
        ) : active === "Caja" && institution.mode === "gym" ? (
          <CashRegisterPanel institutionId={institution.id} notify={notify} goToOnline={goToCobrosOnline} />
        ) : active === "Turnos" ? (
          <ShiftsPanel institutionId={institution.id} notify={notify} canWrite={canWrite} />
        ) : active === "Calendario" ? (
          <PracticesPanel institutionId={institution.id} notify={notify} canWrite={canWrite} />
        ) : active === "Atletas" || active === "Socios" ? (
          <MembersPanel institutionId={institution.id} mode={institution.mode} notify={notify} goToSuscripcion={goToSuscripcion} canWrite={canEditMembers} canDelete={canWrite} canLoadInjuries={club && permission === "medical"} canNutrition={club && permission === "nutrition"} />
        ) : active === "Partidos" && club && canWrite ? (
          <InstMatchesPanel institutionId={institution.id} />
        ) : active === "Nutrición" && club && (canWrite || permission === "nutrition") ? (
          <InstNutritionPanel
            institutionId={institution.id}
            canManage={permission === "nutrition"}
            staffBar={canWrite ? (
              <StaffTeamBar
                institutionId={institution.id}
                permission="nutrition"
                title="Nutricionistas"
                addLabel="Agregar nutricionista"
                roleHint="Va a poder cargar mediciones y pautas de los jugadores. Al invitarlo copiamos un link para que cree su cuenta."
              />
            ) : null}
          />
        ) : active === "Lesiones" && canSeeInjuries ? (
          <InjuriesPanel
            institutionId={institution.id}
            canManage={permission === "medical"}
            staffBar={canWrite ? (
              <StaffTeamBar
                institutionId={institution.id}
                permission="medical"
                title="Cuerpo médico"
                addLabel="Agregar médico/a o kinesiólogo/a"
                roleHint="Va a poder cargar lesiones, evoluciones y altas, y ver a todos los jugadores. Al invitarlo copiamos un link para que cree su cuenta."
              />
            ) : null}
          />
        ) : active === "Reportes" ? (
          <ReportsPanel institutionId={institution.id} mode={institution.mode} />
        ) : active === "Configuración" ? (
          <SettingsPanel institution={institution} onSaved={setInstitution} section={settingsSection} setSection={setSettingsSection} canWrite={canWrite} />
        ) : active !== "Resumen" ? (
          <ComingSoon label={active} />
        ) : (
          <>
            <header style={{ padding: "28px 32px 0", marginBottom: 22 }}>
              <h1 style={{ fontSize: 22, fontWeight: 800 }}>{institution.name}</h1>
              <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 6 }}>{coaches.length} entrenadores/as · {members.length} {club ? "atletas" : "socios"}</p>
            </header>
            <section style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, padding: "0 32px", marginBottom: 22 }}>
              <Kpi label={club ? "Atletas activos" : "Socios activos"} Icon={Users} value={members.filter((m) => m.status === "active").length} />
              <Kpi label="Entrenadores" Icon={Dumbbell} value={coaches.length} />
              <Kpi label={club ? "Atletas pausados" : "Socios pausados"} Icon={Users2} value={members.filter((m) => m.status === "paused").length} />
            </section>
            <section style={{ padding: "0 32px 32px" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 10 }}>Accesos rápidos</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
                {nav.filter((n) => n.label !== "Resumen" && n.label !== "Configuración").map(({ icon: Icon, label }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => (label === "Caja" ? goToCaja() : setActive(label))}
                    style={{ ...cardStyle, padding: 16, display: "flex", alignItems: "flex-start", gap: 12, textAlign: "left", cursor: "pointer", background: "#FFFFFF" }}
                  >
                    <span style={{ width: 34, height: 34, borderRadius: 9, background: "#F1F5F9", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Icon size={16} color="#374151" />
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{label}</span>
                      <span style={{ fontSize: 12, color: "#64748B", lineHeight: 1.4 }}>{QUICK_HINTS[label] ?? ""}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {toast && <Toast text={toast} />}
    </div>
  );
}

function OnboardingFlow({ ownerId, onCreated }: { ownerId: string; onCreated: (i: Institution) => void }) {
  const [mode, setMode] = useState<InstitutionMode | null>(null);
  if (!mode) return <TypeSelector onChoose={setMode} />;
  return (
    <InstOnboarding
      mode={mode}
      onFinish={async (name) => {
        const inst = await createInstitution(ownerId, name, mode);
        onCreated(inst);
      }}
    />
  );
}

function InstitucionPage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [permission, setPermission] = useState<InstitutionAccess["permission"]>("owner");

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }
      setUserId(session.user.id);
      const [{ data: profile }, access] = await Promise.all([
        supabase.from("profiles").select("role").eq("id", session.user.id).maybeSingle(),
        fetchInstitutionAccessForUser(session.user.id),
      ]);
      setRole(profile?.role ?? null);
      if (access) {
        setInstitution(access.institution);
        setPermission(access.permission);
      }
      setLoading(false);
    })();
  }, []);

  if (loading) return <div style={{ minHeight: "100vh", background: "#F8FAFC" }} />;
  if (!userId) return <GateMessage text="Necesitás iniciar sesión para administrar tu institución." linkTo="/ingresar" linkLabel="Ingresar" />;
  if (!institution && role !== "institution") return <GateMessage text="Esta sección es para cuentas de institución (club o gimnasio). Tu cuenta actual es de coach individual." linkTo="/ingresar" linkLabel="Crear cuenta de institución" />;
  if (!institution) return <OnboardingFlow ownerId={userId} onCreated={setInstitution} />;

  return <Dashboard institution={institution} permission={permission} onSignOut={() => { setUserId(null); setInstitution(null); }} />;
}
