import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS } from "./data";
import { closeTimer, closeVoteBar, openVoteBar, openVoteButton, ENEMY_REACT_CHANNEL, type EnemyReact, LETTER_CHANNEL, openBanner, openTimer, TIMER_CHANNEL, type TimerMsg, openGm, openLetter, openTracker, type Letter } from "./popovers";
import { noticeUpdate } from "./fresh";
import { createStore, type Snapshot } from "./store";
import { readVote } from "./votes";

// Runs for everyone in the room: puts the tracker on screen, announces turns and reactions,
// opens the GM window when the phase changes, and shows GM messages.
OBR.onReady(async () => {
  openTracker();
  openVoteButton();
  noticeUpdate();
  const store = await createStore();
  const isGM = store.role === "GM";
  const myId = await OBR.player.getId();

  OBR.broadcast.onMessage(LETTER_CHANNEL, (ev) => {
    const l = ev.data as Letter;
    if (l?.to?.includes(myId)) openLetter(l.title, l.text);
  });

  OBR.broadcast.onMessage(ENEMY_REACT_CHANNEL, (ev) => {
    const m = ev.data as EnemyReact;
    if (m?.key) openBanner("", true, m);
  });

  OBR.broadcast.onMessage(TIMER_CHANNEL, (ev) => {
    const m = ev.data as TimerMsg;
    if (m?.seconds > 0) {
      if (m.add) return void (timerEnd += m.seconds * 1000); // the countdown extends itself
      timerEnd = Date.now() + (m.seconds + 4) * 1000;
      openTimer(m.seconds);
      if (vote) closeVoteBar().then(showVote);
    } else {
      timerEnd = 0;
      closeTimer();
    }
  });

  // Vote: everyone sees the running question, under the countdown when there is one.
  let timerEnd = 0;
  let vote: { id: string; since: number } | null = null;
  const showVote = () => vote && openVoteBar(vote.since, Date.now() < timerEnd ? 98 : 8);
  const onVote = (meta: Record<string, unknown>) => {
    const id = readVote(meta).vote?.id;
    if (id === vote?.id) return;
    const had = !!vote;
    vote = id ? { id, since: Date.now() } : null;
    if (had) closeVoteBar().then(showVote);
    else showVote();
  };
  OBR.room.onMetadataChange(onVote);
  OBR.room.getMetadata().then(onVote);

  const readyKey = (s: Snapshot) => {
    const t = s.turn;
    const r = t.activeId ? s.ready[t.activeId] : null;
    return r && t.phase === "allies" && r.round === t.round ? `${t.round}-${t.activeId}` : null;
  };
  let prev = await store.load();

  store.subscribe((snap) => {
    const t = snap.turn;
    const was = prev.turn;
    if (t.round > 0 && t.phase === "enemies" && (was.phase !== "enemies" || was.round !== t.round)) openBanner("", true);
    const newTurn = t.round > 0 && t.phase === "allies" && t.activeId && (was.activeId !== t.activeId || was.round !== t.round || was.phase !== t.phase);
    if (newTurn) {
      const c = CHARACTERS.find((x) => x.id === t.activeId);
      if (c) openBanner(c.name);
    }
    for (const c of CHARACTERS) {
      const r = snap.react[c.id];
      if (r && r.at !== prev.react[c.id]?.at) {
        const a = c.reactions.find((x) => x.id === r.id);
        OBR.notification.show(`🪃 ${c.name} : ${a?.name ?? "réaction"}`, "WARNING");
      }
    }
    if (isGM) {
      const k = readyKey(snap);
      if (k && k !== readyKey(prev)) {
        const c = CHARACTERS.find((x) => x.id === t.activeId);
        OBR.notification.show(`${c?.name ?? "?"} est prêt`, "SUCCESS");
      }
      // Enemy phase: enemies window. Back to the players: their reactions in the same window.
      if (t.round > 0 && (t.phase !== was.phase || was.round === 0)) openGm();
    }
    prev = snap;
  });
});
