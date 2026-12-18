import { supabase } from "@/lib/supabase";
import { libraryCoachIds } from "@/lib/library-share";

export type CoachVideo = {
  id: string;
  coachId: string;
  coachName: string;
  name: string;
  pattern: string;
  equipment: string;
  laterality: string;
  description: string;
  videoUrl: string;
  imageUrl: string;
  /** Shared with the whole coach community (false = only the coach and their shared library). */
  shared: boolean;
};

type CoachVideoRow = {
  id: string;
  coach_id: string;
  name: string;
  pattern: string | null;
  equipment: string | null;
  laterality: string | null;
  description: string | null;
  video_url: string | null;
  image_url: string | null;
  visibility?: string | null;
};

function rowToVideo(row: CoachVideoRow, coachName: string): CoachVideo {
  return {
    id: row.id,
    coachId: row.coach_id,
    coachName,
    name: row.name,
    pattern: row.pattern ?? "",
    equipment: row.equipment ?? "",
    laterality: row.laterality ?? "",
    description: row.description ?? "",
    videoUrl: row.video_url ?? "",
    imageUrl: row.image_url ?? "",
    shared: row.visibility !== "private",
  };
}

// "*" so visibility (migration 0080) comes along when it exists without breaking the query when it doesn't yet.
const COLUMNS = "*";

/** The coach's own videos, plus those of coaches sharing a library with them (tagged with their name). */
export async function fetchOwnVideos(coachId: string): Promise<CoachVideo[]> {
  const ids = await libraryCoachIds(coachId);
  const { data, error } = await supabase
    .from("coach_videos")
    .select(`${COLUMNS}, profiles(full_name)`)
    .in("coach_id", ids)
    .order("name", { ascending: true });
  if (error || !data) return [];
  return data.map((row) =>
    rowToVideo(row, row.coach_id === coachId ? "Mío" : ((row.profiles as unknown as { full_name: string | null } | null)?.full_name ?? "Compartido")),
  );
}

export type FollowedCoach = { id: string; fullName: string };

export async function fetchFollowedCoaches(coachId: string): Promise<FollowedCoach[]> {
  const { data, error } = await supabase
    .from("coach_follows")
    .select("followed_id, profiles!coach_follows_followed_id_fkey(full_name)")
    .eq("follower_id", coachId);
  if (error || !data) return [];
  return data.map((row) => ({
    id: row.followed_id as string,
    fullName: (row.profiles as unknown as { full_name: string | null })?.full_name ?? "Coach",
  }));
}

/** All other coaches' videos (visible community-wide), each tagged with its author's name. */
export async function fetchCommunityVideos(excludeId: string): Promise<CoachVideo[]> {
  const ids = await libraryCoachIds(excludeId); // shared-library partners are already in "own"
  const { data, error } = await supabase
    .from("coach_videos")
    .select(`${COLUMNS}, profiles(full_name)`)
    .not("coach_id", "in", `(${ids.join(",")})`)
    .order("name", { ascending: true });
  if (error || !data) return [];
  return data.map((row) =>
    rowToVideo(row, (row.profiles as unknown as { full_name: string | null } | null)?.full_name ?? "Coach"),
  );
}

export async function searchCoaches(query: string, excludeId: string): Promise<FollowedCoach[]> {
  if (!query.trim()) return [];
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "coach")
    .neq("id", excludeId)
    .ilike("full_name", `%${query.trim()}%`)
    .limit(20);
  if (error || !data) return [];
  return data.map((row) => ({ id: row.id, fullName: row.full_name ?? "Coach" }));
}

export async function followCoach(followerId: string, followedId: string) {
  const { error } = await supabase.from("coach_follows").insert({ follower_id: followerId, followed_id: followedId });
  if (error) throw error;
}

export async function unfollowCoach(followerId: string, followedId: string) {
  const { error } = await supabase
    .from("coach_follows")
    .delete()
    .eq("follower_id", followerId)
    .eq("followed_id", followedId);
  if (error) throw error;
}

export type CoachVideoInput = {
  name: string;
  pattern: string;
  equipment: string;
  laterality: string;
  description: string;
  videoUrl: string;
  /** true = shared with the community, false = only for the coach (and their shared library). */
  shared?: boolean;
};

const visibilityOf = (input: CoachVideoInput) =>
  input.shared === undefined ? {} : { visibility: input.shared ? "community" : "private" };
/** Retries without `visibility` while migration 0080 isn't applied (the column doesn't exist yet). */
const missingVisibility = (e: { message?: string } | null) => !!e?.message && e.message.includes("visibility");


export async function createCoachVideo(coachId: string, input: CoachVideoInput): Promise<string> {
  const row = {
    coach_id: coachId,
    name: input.name,
    pattern: input.pattern || null,
    equipment: input.equipment || null,
    laterality: input.laterality || null,
    description: input.description || null,
    video_url: input.videoUrl || null,
  };
  let { data, error } = await supabase.from("coach_videos").insert({ ...row, ...visibilityOf(input) }).select("id").single();
  if (error && missingVisibility(error)) ({ data, error } = await supabase.from("coach_videos").insert(row).select("id").single());
  if (error || !data) throw error ?? new Error("No se pudo guardar");
  // Followers are notified by the database (migration 0051).
  return data.id as string;
}

export async function updateCoachVideo(id: string, input: CoachVideoInput) {
  const row = {
    name: input.name,
    pattern: input.pattern || null,
    equipment: input.equipment || null,
    laterality: input.laterality || null,
    description: input.description || null,
    video_url: input.videoUrl || null,
  };
  let { error } = await supabase.from("coach_videos").update({ ...row, ...visibilityOf(input) }).eq("id", id);
  if (error && missingVisibility(error)) ({ error } = await supabase.from("coach_videos").update(row).eq("id", id));
  if (error) throw error;
}

export async function deleteCoachVideo(id: string) {
  const { error } = await supabase.from("coach_videos").delete().eq("id", id);
  if (error) throw error;
}
