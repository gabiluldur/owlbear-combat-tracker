import OBR from "@owlbear-rodeo/sdk";
import { NS } from "./store";

// Yes/no vote shared through the room's metadata: one question at a time, one key per voter.
const VOTE_KEY = `${NS}/vote`;
const BY = `${NS}/vote-by/`;

export const QUESTION_MAX = 120;
/** A question closes by itself after this long, so nobody can block the vote. */
export const VOTE_SECONDS = 60;
/** Anti-spam: wait between two questions from the same player (the GM has none). */
export const COOLDOWN_SECONDS = 60;

export interface Vote {
  id: string;
  q: string;
  byId: string;
  byName: string;
}
export type Ballots = Record<string, boolean>;

export function readVote(meta: Record<string, unknown>): { vote: Vote | null; ballots: Ballots } {
  const v = meta[VOTE_KEY] as Partial<Vote> | undefined;
  if (!v || typeof v.id !== "string" || typeof v.q !== "string") return { vote: null, ballots: {} };
  const vote: Vote = { id: v.id, q: v.q.slice(0, QUESTION_MAX), byId: String(v.byId ?? ""), byName: String(v.byName ?? "") };
  const ballots: Ballots = {};
  for (const [k, raw] of Object.entries(meta)) {
    if (!k.startsWith(BY)) continue;
    const b = raw as { id?: string; yes?: boolean } | undefined;
    if (b?.id === vote.id && typeof b.yes === "boolean") ballots[k.slice(BY.length)] = b.yes;
  }
  return { vote, ballots };
}

const oldBallots = (meta: Record<string, unknown>) =>
  Object.fromEntries(Object.keys(meta).filter((k) => k.startsWith(BY)).map((k) => [k, undefined]));

/** False when a question is already running. */
export async function ask(q: string): Promise<boolean> {
  const meta = await OBR.room.getMetadata();
  if (readVote(meta).vote) return false;
  const vote: Vote = { id: crypto.randomUUID().slice(0, 8), q, byId: OBR.player.id, byName: await OBR.player.getName() };
  await OBR.room.setMetadata({ ...oldBallots(meta), [VOTE_KEY]: vote });
  return true;
}

export const cast = (voteId: string, yes: boolean) => OBR.room.setMetadata({ [BY + OBR.player.id]: { id: voteId, yes } });

/** Ends this question only: a newer one is left alone. */
export async function endVote(voteId: string) {
  const meta = await OBR.room.getMetadata();
  if (readVote(meta).vote?.id !== voteId) return;
  await OBR.room.setMetadata({ ...oldBallots(meta), [VOTE_KEY]: undefined });
}
