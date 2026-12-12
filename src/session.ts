import { characterForPlayer, type Character } from "./data";
import { createStore, emptyTurn, merge, type Patch, type Snapshot, type Store } from "./store";

/** Shared state of one window: who is looking, and the live room data. */
export interface Session {
  store: Store;
  snap: Snapshot;
  me: Character | undefined;
  isGM: boolean;
  /** Players edit their own character, the GM edits everyone. */
  canEdit(charId: string): boolean;
  commit(patch: Patch, redraw?: boolean): Promise<void>;
}

export async function startSession(render: () => void): Promise<Session> {
  const store = await createStore();
  const isGM = store.role === "GM";
  const s: Session = {
    store,
    snap: { turn: emptyTurn(), used: {}, res: {}, inv: {}, init: {}, ready: {}, react: {}, gm: { enemies: [] } },
    me: isGM ? undefined : characterForPlayer(store.playerName),
    isGM,
    canEdit: (id) => isGM || s.me?.id === id,
    commit: async (patch, redraw = true) => {
      s.snap = merge(s.snap, patch);
      if (redraw) render();
      await store.save(patch);
    },
  };
  s.snap = await store.load();
  store.subscribe((incoming) => {
    if (JSON.stringify(incoming) === JSON.stringify(s.snap)) return; // own echo
    s.snap = incoming;
    render();
  });
  return s;
}
