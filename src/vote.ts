import "./vote.css";
import OBR from "@owlbear-rodeo/sdk";
import { characterForPlayer } from "./data";
import { choicesOf } from "./choices";
import { makeDraggable } from "./draggable";
import { dropVoteButton, openVoteBanner, toggleVoteAsk, voteBox, VOTE_ASK_CHANNEL, VOTE_BAR_ID } from "./popovers";
import { el } from "./ui";
import { ask, type Ballots, cast, COOLDOWN_SECONDS, endVote, QUESTION_MAX, readVote, type Vote, VOTE_SECONDS } from "./votes";

// One page, three small windows: the button, the question field, the vote itself (top).
const params = new URLSearchParams(location.search);
const mode = params.get("m");
const app = document.getElementById("app")!;
document.body.classList.add(`m-${mode}`);

const svg = (cls: string, body: string) => {
  const box = el("span", { className: cls });
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  return box;
};
const CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
const CROSS = '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>';

/* ---------- button ---------- */

async function button() {
  let open = false;
  const b = el("button", { className: "v-open", title: "Vote" });
  b.append(svg("v-ico", '<g stroke-width="2"><path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M8.5 10.5l2.3 2.3 4.7-4.6"/></g>'));
  const toggle = () => !b.disabled && toggleVoteAsk(!open);
  b.addEventListener("click", (e) => e.detail === 0 && toggle()); // keyboard; the mouse goes through the drag below
  makeDraggable({
    grab: () => true,
    box: voteBox,
    drop: async (box) => {
      if (open) await toggleVoteAsk(false);
      await dropVoteButton(box);
    },
    tap: toggle,
  });
  app.append(b);
  // Also opened from the combat window; it closes itself once sent.
  OBR.broadcast.onMessage(VOTE_ASK_CHANNEL, (ev) => (open = !!(ev.data as { open?: boolean })?.open));
  const update = (meta: Record<string, unknown>) => {
    b.disabled = !!readVote(meta).vote;
    if (b.disabled && open) {
      toggleVoteAsk(false);
    }
  };
  OBR.room.onMetadataChange(update);
  update(await OBR.room.getMetadata());
}

/* ---------- question field ---------- */

const ASKED = "tpt-ui/vote-asked";

async function question() {
  const isGM = (await OBR.player.getRole()) === "GM";
  const input = el("input", { className: "v-input", maxLength: QUESTION_MAX, placeholder: "Question", autocomplete: "off" });
  const go = el("button", { className: "v-send", type: "submit" });
  const wait = () => (isGM ? 0 : Math.ceil((Number(localStorage.getItem(ASKED)) + COOLDOWN_SECONDS * 1000 - Date.now()) / 1000));
  let sending = false;
  const tick = () => {
    const w = wait();
    go.textContent = w > 0 ? String(w) : "➤";
    go.disabled = sending || w > 0 || !input.value.trim();
  };
  const close = () => toggleVoteAsk(false);
  const form = el("form", { className: "v-form" }, input, go);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || sending || wait() > 0) return;
    sending = true;
    tick();
    try {
      if (await ask(q)) localStorage.setItem(ASKED, String(Date.now()));
      await close();
    } finally {
      sending = false;
      tick();
    }
  });
  input.addEventListener("input", tick);
  input.addEventListener("keydown", (e) => e.key === "Escape" && close());
  app.append(form);
  tick();
  setInterval(tick, 500);
  input.focus();
}

/* ---------- vote ---------- */

interface Voter {
  id: string;
  name: string;
}

async function bar() {
  const [role, name, others, meta0] = await Promise.all([OBR.player.getRole(), OBR.player.getName(), OBR.party.getPlayers(), OBR.room.getMetadata()]);
  const me = { id: OBR.player.id, name, role };
  const since = Number(params.get("t")) || Date.now();
  let party = others;
  let { vote, ballots } = readVote(meta0);
  if (!vote) return void OBR.popover.close(VOTE_BAR_ID);
  const current: Vote = vote;
  const choices = choicesOf(current.q);
  let finished = false;

  /** Players vote; the GM only does when nobody else is there (to try it out). */
  const voters = (): Voter[] => {
    const all = [me, ...party.filter((p) => p.id !== me.id)];
    const players = all.filter((p) => p.role === "PLAYER");
    const list = players.length ? players : all;
    return [...new Map(list.map((p) => [p.id, p])).values()];
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    render();
    const all = Object.values(ballots);
    const yes = all.filter(Boolean).length;
    const no = all.length - yes;
    if (all.length) openVoteBanner(yes > no ? "yes" : no > yes ? "no" : "tie", current.q, choices && yes !== no ? choices[yes > no ? 0 : 1] : undefined);
    setTimeout(() => endVote(current.id), 5000);
  };

  function render() {
    const list = voters();
    const mine = ballots[me.id];
    const count = (yes: boolean) => Object.values(ballots).filter((b) => b === yes).length;
    const [yes, no] = [count(true), count(false)];
    const canVote = list.some((v) => v.id === me.id);
    const choice = (value: boolean) => {
      const won = finished && (value ? yes > no : no > yes);
      const b = el(
        "button",
        { className: `v-choice ${value ? "yes" : "no"} ${mine === value ? "on" : ""} ${won ? "won" : ""}`, disabled: !canVote || finished, title: choices ? choices[value ? 0 : 1] : value ? "Oui" : "Non" },
        choices ? el("span", { className: "v-word", textContent: choices[value ? 0 : 1] }) : svg("v-mark", value ? CHECK : CROSS),
        el("b", { textContent: String(value ? yes : no) }),
      );
      b.addEventListener("click", () => {
        if (ballots[me.id] === value) return;
        ballots = { ...ballots, [me.id]: value };
        cast(current.id, value);
        update();
      });
      return b;
    };
    const chips = list.map((v) => {
      const c = characterForPlayer(v.name);
      const b = ballots[v.id];
      return el(
        "span",
        { className: `v-chip ${b === undefined ? "" : b ? "yes" : "no"}`, title: v.name },
        el("span", { textContent: c?.emoji ?? v.name.slice(0, 1).toUpperCase() }),
        b !== undefined && (choices ? el("span", { className: "v-badge" }) : svg("v-badge", b ? CHECK : CROSS)),
      );
    });
    const close = (role === "GM" || current.byId === me.id) && el("button", { className: "v-close", textContent: "✕", title: "Fermer" });
    if (close) close.addEventListener("click", () => endVote(current.id));
    const left = el("span");
    const card = el(
      "div",
      { className: `v-card ${finished ? "finished" : ""} ${choices ? "choices" : ""}` },
      close,
      el("small", { textContent: characterForPlayer(current.byName)?.name ?? current.byName }),
      el("p", { textContent: current.q }),
      el("div", { className: "v-row" }, choice(true), el("div", { className: "v-chips" }, ...chips), choice(false)),
      el("span", { className: "v-time" }, left),
    );
    app.replaceChildren(card);
    tick();
    requestAnimationFrame(() => OBR.popover.setHeight(VOTE_BAR_ID, Math.ceil(card.getBoundingClientRect().height) + 20).catch(() => {}));
  }

  function tick() {
    const left = Math.max(0, VOTE_SECONDS - (Date.now() - since) / 1000);
    const fill = app.querySelector<HTMLElement>(".v-time span");
    if (fill) fill.style.width = finished ? "0" : `${(left / VOTE_SECONDS) * 100}%`;
    if (left === 0) finish();
  }

  function update() {
    if (voters().every((v) => ballots[v.id] !== undefined)) finish();
    render();
  }

  OBR.room.onMetadataChange((meta) => {
    const next = readVote(meta) as { vote: Vote | null; ballots: Ballots };
    if (next.vote?.id !== current.id) return; // the background closes or replaces this window
    if (JSON.stringify(next.ballots) === JSON.stringify(ballots)) return;
    ballots = next.ballots;
    update();
  });
  OBR.party.onChange((p) => {
    party = p;
    update();
  });
  update();
  setInterval(tick, 250);
}

OBR.onReady(() => (mode === "ask" ? question() : mode === "bar" ? bar() : button()));
