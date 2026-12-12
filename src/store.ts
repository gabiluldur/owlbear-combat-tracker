import OBR from "@owlbear-rodeo/sdk";

export interface TurnWindow {
  id: string;
  name: string;
  priority: number;
}

export interface TurnState {
  windows: TurnWindow[];
  activeId: string | null;
  round: number;
}

export type Role = "GM" | "PLAYER";

export interface Store {
  role: Role;
  playerName: string;
  load(): Promise<TurnState>;
  save(state: TurnState): Promise<void>;
  subscribe(cb: (state: TurnState) => void): void;
}

const KEY = "com.gabiluldur.tour-par-tour/state";

export const emptyState = (): TurnState => ({ windows: [], activeId: null, round: 0 });

function parse(raw: unknown): TurnState {
  if (!raw || typeof raw !== "object") return emptyState();
  const s = raw as Partial<TurnState>;
  return {
    windows: Array.isArray(s.windows) ? s.windows : [],
    activeId: typeof s.activeId === "string" ? s.activeId : null,
    round: typeof s.round === "number" ? s.round : 0,
  };
}

/** Real store: room metadata, shared live with every player in the room. */
async function obrStore(): Promise<Store> {
  const [role, playerName] = await Promise.all([OBR.player.getRole(), OBR.player.getName()]);
  return {
    role,
    playerName,
    load: async () => parse((await OBR.room.getMetadata())[KEY]),
    save: (state) => OBR.room.setMetadata({ [KEY]: state }),
    subscribe: (cb) => {
      OBR.room.onMetadataChange((meta) => cb(parse(meta[KEY])));
    },
  };
}

/** Local preview outside Owlbear: localStorage, role from ?role=player. */
function localStore(): Store {
  const params = new URLSearchParams(location.search);
  const role: Role = params.get("role") === "player" ? "PLAYER" : "GM";
  return {
    role,
    playerName: params.get("name") ?? "Aria",
    load: async () => parse(JSON.parse(localStorage.getItem(KEY) ?? "null")),
    save: async (state) => localStorage.setItem(KEY, JSON.stringify(state)),
    subscribe: (cb) => {
      addEventListener("storage", (e) => {
        if (e.key === KEY) cb(parse(JSON.parse(e.newValue ?? "null")));
      });
    },
  };
}

export function createStore(): Promise<Store> {
  if (!OBR.isAvailable) return Promise.resolve(localStore());
  return new Promise((resolve) => OBR.onReady(() => resolve(obrStore())));
}
