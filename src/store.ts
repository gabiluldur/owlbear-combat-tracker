import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS } from "./data";

export type Phase = "allies" | "enemies";

/** Written by the GM only. round 0 = out of combat. */
export interface TurnState {
  round: number;
  phase: Phase;
  activeId: string | null;
  initiative: Record<string, number | null>;
}

/** Used "1C" abilities, one entry per character, so each player only writes their own key. */
export type UsedState = Record<string, string[]>;

export interface Snapshot {
  turn: TurnState;
  used: UsedState;
}

export interface Patch {
  turn?: TurnState;
  used?: UsedState;
}

export type Role = "GM" | "PLAYER";

export interface Store {
  role: Role;
  playerName: string;
  load(): Promise<Snapshot>;
  save(patch: Patch): Promise<void>;
  subscribe(cb: (snap: Snapshot) => void): void;
}

const NS = "com.gabiluldur.tour-par-tour";
const TURN_KEY = `${NS}/turn`;
const usedKey = (charId: string) => `${NS}/used/${charId}`;

export const emptyTurn = (): TurnState => ({ round: 0, phase: "allies", activeId: null, initiative: {} });

function parseTurn(raw: unknown): TurnState {
  if (!raw || typeof raw !== "object") return emptyTurn();
  const s = raw as Partial<TurnState>;
  return {
    round: typeof s.round === "number" ? s.round : 0,
    phase: s.phase === "enemies" ? "enemies" : "allies",
    activeId: typeof s.activeId === "string" ? s.activeId : null,
    initiative: s.initiative && typeof s.initiative === "object" ? s.initiative : {},
  };
}

function fromRecord(meta: Record<string, unknown>): Snapshot {
  const used: UsedState = {};
  for (const c of CHARACTERS) {
    const v = meta[usedKey(c.id)];
    used[c.id] = Array.isArray(v) ? (v as string[]) : [];
  }
  return { turn: parseTurn(meta[TURN_KEY]), used };
}

function toRecord(patch: Patch): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.turn) out[TURN_KEY] = patch.turn;
  if (patch.used) for (const [id, list] of Object.entries(patch.used)) out[usedKey(id)] = list;
  return out;
}

/** Real store: room metadata, shared live with every player and kept between sessions. */
async function obrStore(): Promise<Store> {
  const [role, playerName] = await Promise.all([OBR.player.getRole(), OBR.player.getName()]);
  return {
    role,
    playerName,
    load: async () => fromRecord(await OBR.room.getMetadata()),
    save: (patch) => OBR.room.setMetadata(toRecord(patch)),
    subscribe: (cb) => {
      OBR.room.onMetadataChange((meta) => cb(fromRecord(meta)));
    },
  };
}

/** Local preview outside Owlbear: localStorage, ?role=player&name=Grim for a player view. */
function localStore(): Store {
  const params = new URLSearchParams(location.search);
  const role: Role = params.get("role") === "player" ? "PLAYER" : "GM";
  const read = () => {
    const meta: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith(NS)) meta[k] = JSON.parse(localStorage.getItem(k)!);
    }
    return fromRecord(meta);
  };
  return {
    role,
    playerName: params.get("name") ?? "MJ",
    load: async () => read(),
    save: async (patch) => {
      for (const [k, v] of Object.entries(toRecord(patch))) localStorage.setItem(k, JSON.stringify(v));
    },
    subscribe: (cb) => {
      addEventListener("storage", (e) => {
        if (e.key?.startsWith(NS)) cb(read());
      });
    },
  };
}

export function createStore(): Promise<Store> {
  if (!OBR.isAvailable) return Promise.resolve(localStore());
  return new Promise((resolve) =>
    OBR.onReady(() => {
      // Room for a full sheet; no need to reinstall the extension for this.
      OBR.action.setWidth(420).catch(() => {});
      OBR.action.setHeight(720).catch(() => {});
      resolve(obrStore());
    }),
  );
}
