import { supabase } from "@/lib/supabase";

/**
 * Several TOGO accounts open on one device, like Instagram: someone who runs a gym and also coaches switches from
 * their profile without typing the password again. Each account's session (the refresh token) is kept on this
 * device only; switching sets that session and opens the account's home.
 */
export type SavedAccount = {
  userId: string;
  email: string;
  name: string;
  accessToken: string;
  refreshToken: string;
  /** "Coach", "Gimnasio", "Club"… for the switcher. */
  kind: string;
};

const KEY = "togo_accounts_v1";

function read(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as SavedAccount[]) : [];
    return Array.isArray(list) ? list.filter((a) => a && a.userId && a.refreshToken) : [];
  } catch {
    return [];
  }
}

function write(list: SavedAccount[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event("togo-accounts"));
  } catch {
    /* private mode: switching just isn't available */
  }
}

export const savedAccounts = () => read();

function upsert(a: Omit<SavedAccount, "kind"> & { kind?: string }) {
  const list = read();
  const prev = list.find((x) => x.userId === a.userId);
  const next: SavedAccount = { ...prev, ...a, kind: a.kind ?? prev?.kind ?? "" } as SavedAccount;
  write([next, ...list.filter((x) => x.userId !== a.userId)].sort((x, y) => (x.userId === a.userId ? -1 : y.userId === a.userId ? 1 : 0)));
}

/** Keeps the signed-in account's latest tokens saved (tokens rotate on refresh). Call once at startup. */
export function startAccountSync(): () => void {
  const save = (s: { user: { id: string; email?: string; user_metadata?: Record<string, unknown> }; access_token: string; refresh_token: string } | null) => {
    if (!s) return;
    const meta = s.user.user_metadata ?? {};
    upsert({
      userId: s.user.id,
      email: s.user.email ?? "",
      name: String(meta["full_name"] ?? "").trim() || (s.user.email ?? "").split("@")[0] || "Cuenta",
      accessToken: s.access_token,
      refreshToken: s.refresh_token,
    });
  };
  void supabase.auth.getSession().then(({ data }) => save(data.session));
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") save(session);
  });
  return () => data.subscription.unsubscribe();
}

/** Labels the current account ("Coach", "Gimnasio"…) so the switcher can show it. */
export function labelCurrentAccount(userId: string, kind: string) {
  const list = read();
  const a = list.find((x) => x.userId === userId);
  if (a && a.kind !== kind) write(list.map((x) => (x.userId === userId ? { ...x, kind } : x)));
}

/** Where an account lands: institution panel, coach app, or the member/athlete app. */
async function homeFor(userId: string): Promise<string> {
  const [{ data: profile }, { data: staff }, { data: owner }, { data: member }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", userId).maybeSingle(),
    supabase.from("institution_staff").select("id").eq("auth_user_id", userId).eq("status", "active").limit(1).maybeSingle(),
    supabase.from("institutions").select("id").eq("owner_id", userId).limit(1).maybeSingle(),
    supabase.from("institution_members").select("institution_id, institutions(mode)").eq("auth_user_id", userId).limit(1).maybeSingle(),
  ]);
  const role = (profile as { role?: string } | null)?.role;
  if (role === "institution" || owner || staff) return "/institucion";
  if (role === "athlete" || (member && role !== "coach")) {
    const inst = (member as { institutions?: { mode?: string } | { mode?: string }[] | null } | null)?.institutions;
    const mode = Array.isArray(inst) ? inst[0]?.mode : inst?.mode;
    return mode === "gym" ? "/clases" : "/hoy";
  }
  return window.innerWidth < 768 ? "/coach-app" : "/";
}

/** Switches to another saved account and opens its home. */
export async function switchAccount(userId: string): Promise<void> {
  const target = read().find((a) => a.userId === userId);
  if (!target) throw new Error("Esa cuenta ya no está guardada");
  const { data, error } = await supabase.auth.setSession({ access_token: target.accessToken, refresh_token: target.refreshToken });
  if (error || !data.session) {
    write(read().filter((a) => a.userId !== userId));
    throw new Error("La sesión de esa cuenta venció: volvé a ingresar con ella.");
  }
  upsert({ userId, email: target.email, name: target.name, accessToken: data.session.access_token, refreshToken: data.session.refresh_token });
  window.location.href = await homeFor(userId);
}

/** "Agregar otra cuenta": the current one stays saved; the login page signs the new one in. */
export function addAnotherAccount() {
  window.location.href = "/ingresar";
}

/**
 * Signs out of the current account only. With other accounts saved, it switches to the next one; otherwise it goes
 * to the login page.
 */
export async function signOutCurrent(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const me = data.session?.user.id;
  const rest = read().filter((a) => a.userId !== me);
  write(rest);
  // Only this device's session of this account (the other saved accounts keep theirs).
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  for (const a of rest) {
    try {
      await switchAccount(a.userId);
      return;
    } catch {
      /* try the next one */
    }
  }
  window.location.href = "/ingresar";
}
