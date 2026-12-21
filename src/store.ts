import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS, type Item } from "./data";

export type Phase = "allies" | "enemies";

/** Written by the GM only. round 0 = out of combat. */
export interface TurnState {
  round: number;
  phase: Phase;
  activeId: string | null;
  initiative: Record<string, number | null>;
}

/** Current values of a character's gauges. */
export interface Resources {
  hp: number;
  psy: number;
  rage: number;
  /** Shield points, absorbed before HP. */
  sh: number;
  /** Drum wheel position (Akane), 0–2. */
  wheel: number;
  /** Round in which the player turned the wheel by hand (once per round, no drum that round). */
  spun?: number;
  /** Permanent tokens left (Fiole, Flûte, Saké), by token id. */
  tok: Record<string, number>;
}

/** A player's reaction signal (anti-spam on the sender side). */
export interface Reaction {
  id: string;
  at: number;
}

/** A player's end of turn: the skill and optional bonus action they confirmed. */
export interface Ready {
  round: number;
  skill: string;
  /** Ability id, or "item:<itemId>" for something taken from the inventory. */
  bonus: string | null;
  /** What confirming cost, given back if the GM returns to this turn. */
  spent?: { used: string[]; tok: Record<string, number>; items: Item[] };
  /** Set once the GM validated the turn: PSY paid, and the wheel position before a drum. */
  paid?: { psy: number; wheel?: number };
}

export interface Check {
  id: string;
  text: string;
  done: boolean;
}

export interface Enemy {
  id: string;
  name: string;
  hp: number;
  hpMax: number;
  skills: Check[];
  reactions: Check[];
}

/** GM-only data, never shown in players' windows. */
export interface GmState {
  enemies: Enemy[];
  /** Party gold, 0–20. */
  gold?: number;
}

/**
 * Everything lives in the room's metadata (Owlbear's servers), one key per character for
 * what players write, so two people never overwrite each other and nothing depends on a browser.
 */
export interface Snapshot {
  turn: TurnState;
  used: Record<string, string[]>;
  res: Record<string, Resources>;
  inv: Record<string, Item[]>;
  init: Record<string, number | null>;
  ready: Record<string, Ready | null>;
  react: Record<string, Reaction | null>;
  gm: GmState;
}

export interface Patch {
  turn?: TurnState;
  used?: Record<string, string[]>;
  res?: Record<string, Resources>;
  inv?: Record<string, Item[]>;
  init?: Record<string, number | null>;
  ready?: Record<string, Ready | null>;
  react?: Record<string, Reaction | null>;
  gm?: GmState;
}

export type Role = "GM" | "PLAYER";

export interface Store {
  role: Role;
  playerName: string;
  load(): Promise<Snapshot>;
  save(patch: Patch): Promise<void>;
  subscribe(cb: (snap: Snapshot) => void): void;
}

export const NS = "com.gabiluldur.tour-par-tour";
const TURN_KEY = `${NS}/turn`;
const GM_KEY = `${NS}/gm`;
type Kind = "used" | "res" | "inv" | "init" | "ready" | "react";
// "inv3": inventories restart from the updated sheet defaults.
const key = (kind: Kind, charId: string) => `${NS}/${kind === "inv" ? "inv3" : kind}/${charId}`;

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
  const gm = meta[GM_KEY] as Partial<GmState> | undefined;
  const snap: Snapshot = {
    turn: parseTurn(meta[TURN_KEY]),
    used: {},
    res: {},
    inv: {},
    init: {},
    ready: {},
    react: {},
    gm: { enemies: Array.isArray(gm?.enemies) ? gm.enemies : [], gold: typeof gm?.gold === "number" ? gm.gold : 0 },
  };
  for (const c of CHARACTERS) {
    const used = meta[key("used", c.id)];
    snap.used[c.id] = Array.isArray(used) ? (used as string[]) : [];
    const res = meta[key("res", c.id)] as Partial<Resources> | undefined;
    snap.res[c.id] = {
      hp: typeof res?.hp === "number" ? res.hp : c.hp,
      psy: typeof res?.psy === "number" ? res.psy : c.psy,
      rage: typeof res?.rage === "number" ? res.rage : 0,
      sh: typeof res?.sh === "number" ? res.sh : 0,
      wheel: typeof res?.wheel === "number" ? res.wheel % 3 : 0,
      spun: typeof res?.spun === "number" ? res.spun : undefined,
      tok: Object.fromEntries(
        (c.tokens ?? []).map((t) => [t.id, typeof res?.tok?.[t.id] === "number" ? res.tok[t.id] : t.max]),
      ),
    };
    const inv = meta[key("inv", c.id)];
    snap.inv[c.id] = Array.isArray(inv) ? (inv as Item[]) : c.inventory.map((i) => ({ ...i }));
    const init = meta[key("init", c.id)];
    snap.init[c.id] = typeof init === "number" ? init : null;
    const ready = meta[key("ready", c.id)] as Ready | null | undefined;
    snap.ready[c.id] = ready && typeof ready.round === "number" ? ready : null;
    const react = meta[key("react", c.id)] as Reaction | null | undefined;
    snap.react[c.id] = react && typeof react.at === "number" ? react : null;
  }
  return snap;
}

function toRecord(patch: Patch): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.turn) out[TURN_KEY] = patch.turn;
  if (patch.gm) out[GM_KEY] = patch.gm;
  for (const kind of ["used", "res", "inv", "init", "ready", "react"] as const) {
    for (const [id, v] of Object.entries(patch[kind] ?? {})) out[key(kind, id)] = v;
  }
  return out;
}

export function merge(snap: Snapshot, patch: Patch): Snapshot {
  return {
    turn: patch.turn ?? snap.turn,
    used: { ...snap.used, ...patch.used },
    res: { ...snap.res, ...patch.res },
    inv: { ...snap.inv, ...patch.inv },
    init: { ...snap.init, ...patch.init },
    ready: { ...snap.ready, ...patch.ready },
    react: { ...snap.react, ...patch.react },
    gm: patch.gm ?? snap.gm,
  };
}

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
  return new Promise((resolve) => OBR.onReady(() => resolve(obrStore())));
}
