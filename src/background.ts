import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS, characterForPlayer } from "./data";
import { openTracker } from "./popovers";
import { createStore, type Snapshot } from "./store";

// Runs for everyone in the room: puts the tracker on screen, and announces turns.
OBR.onReady(async () => {
  openTracker();
  const store = await createStore();
  const me = store.role === "GM" ? undefined : characterForPlayer(store.playerName);

  const readyKey = (s: Snapshot) => {
    const t = s.turn;
    const r = t.activeId ? s.ready[t.activeId] : null;
    return r && t.phase === "allies" && r.round === t.round ? `${t.round}-${t.activeId}` : null;
  };
  let prev = await store.load();

  store.subscribe((snap) => {
    const t = snap.turn;
    const was = prev.turn;
    if (me && t.round > 0 && t.phase === "allies" && t.activeId === me.id && (was.activeId !== me.id || was.round !== t.round)) {
      OBR.notification.show("C'est ton tour !", "INFO");
    }
    if (store.role === "GM") {
      const k = readyKey(snap);
      if (k && k !== readyKey(prev)) {
        const c = CHARACTERS.find((x) => x.id === t.activeId);
        OBR.notification.show(`${c?.name ?? "?"} est prêt`, "SUCCESS");
      }
    }
    prev = snap;
  });
});
