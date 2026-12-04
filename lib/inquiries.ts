import { supabase } from "@/lib/supabase";

// Consultas del marketplace (migración 0066): alguien que todavía no es atleta del coach le escribe desde su perfil.

export type InquiryMessage = { id: string; sender: "coach" | "explorer"; body: string; createdAt: string; readAt: string | null };
export type Inquiry = {
  id: string;
  coachId: string;
  userId: string;
  name: string;
  email: string | null;
  athleteId: string | null;
  messages: InquiryMessage[];
};

// The generated Supabase types don't know these tables yet.
const db = supabase as unknown as {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
};

type Row = {
  id: string; coach_id: string; user_id: string; full_name: string; email: string | null; athlete_id: string | null;
  coach_inquiry_messages: { id: string; sender: "coach" | "explorer"; body: string; created_at: string; read_at: string | null }[] | null;
};

function toInquiry(r: Row): Inquiry {
  return {
    id: r.id, coachId: r.coach_id, userId: r.user_id, name: r.full_name, email: r.email, athleteId: r.athlete_id,
    messages: (r.coach_inquiry_messages ?? [])
      .map((m) => ({ id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at, readAt: m.read_at }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

const SELECT = "id, coach_id, user_id, full_name, email, athlete_id, coach_inquiry_messages(id, sender, body, created_at, read_at)";

/** Open inquiries the coach received (the ones already turned into athletes live in the regular chat). */
export async function fetchCoachInquiries(coachId: string): Promise<Inquiry[]> {
  const { data, error } = await db.from("coach_inquiries").select(SELECT).eq("coach_id", coachId).is("athlete_id", null);
  if (error || !data) return [];
  return (data as Row[]).map(toInquiry);
}

/** The logged-in person's open inquiries, one per coach. */
export async function fetchMyInquiries(userId: string): Promise<Inquiry[]> {
  const { data, error } = await db.from("coach_inquiries").select(SELECT).eq("user_id", userId).is("athlete_id", null);
  if (error || !data) return [];
  return (data as Row[]).map(toInquiry);
}

export async function fetchMyInquiryWith(userId: string, coachId: string): Promise<Inquiry | null> {
  const { data } = await db.from("coach_inquiries").select(SELECT).eq("user_id", userId).eq("coach_id", coachId).maybeSingle();
  return data ? toInquiry(data as Row) : null;
}

/** First message to a coach (creates the inquiry) or a follow-up from the same person. */
export async function sendInquiryAsExplorer(coachId: string, body: string): Promise<string> {
  const { data, error } = await db.rpc("start_coach_inquiry", { p_coach_id: coachId, p_body: body });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function replyToInquiry(inquiryId: string, body: string) {
  const { error } = await db.from("coach_inquiry_messages").insert({ inquiry_id: inquiryId, sender: "coach", body });
  if (error) throw new Error(error.message);
}

export async function markInquiryRead(inquiryId: string) {
  await db.rpc("mark_inquiry_read", { p_inquiry_id: inquiryId });
}

/** Coach adds the person as an athlete: returns the new athlete id (chat history moves to the regular chat). */
export async function acceptInquiry(inquiryId: string, level = "intermedio"): Promise<string> {
  const { data, error } = await db.rpc("accept_coach_inquiry", { p_inquiry_id: inquiryId, p_level: level });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function hasUnreadInquiryReplies(userId: string): Promise<boolean> {
  const list = await fetchMyInquiries(userId);
  return list.some((i) => i.messages.some((m) => m.sender === "coach" && !m.readAt));
}

// --- Código del coach (migración 0067) ---

/** The logged-in coach's link code (created on first use). */
export async function fetchMyCoachLinkCode(): Promise<string | null> {
  const { data, error } = await db.rpc("my_coach_link_code");
  return error ? null : (data as string);
}

export type LinkResult = { athleteId: string; coachId: string; coachName: string };

/** Athlete enters a coach's code. Throws Error with message "invalid_code" | "own_code" | "coach_full" | other. */
export async function linkWithCoachCode(code: string): Promise<LinkResult> {
  const { data, error } = await db.rpc("link_with_coach_code", { p_code: code });
  if (error) {
    const known = ["invalid_code", "own_code", "coach_full"].find((k) => error.message.includes(k));
    throw new Error(known ?? error.message);
  }
  const row = (Array.isArray(data) ? data[0] : data) as { athlete_id: string; coach_id: string; coach_name: string } | undefined;
  if (!row) throw new Error("invalid_code");
  return { athleteId: row.athlete_id, coachId: row.coach_id, coachName: row.coach_name };
}
