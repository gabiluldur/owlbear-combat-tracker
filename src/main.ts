import "./style.css";
import { createStore, emptyState, type Store, type TurnState, type TurnWindow } from "./store";

const app = document.getElementById("app")!;
let store: Store;
let state: TurnState = emptyState();

/* ---------- helpers ---------- */

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  ...children: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of children) if (c !== null) node.append(c);
  return node;
}

/** Highest priority first; equal priorities keep the order they were added in. */
const ordered = (s: TurnState) => [...s.windows].sort((a, b) => b.priority - a.priority);

const toInt = (v: string) => {
  const n = parseInt(v.replace(",", "."), 10);
  return Number.isFinite(n) ? n : 0;
};

const isMe =(w: TurnWindow) =>
  w.name.trim().toLowerCase() === store.playerName.trim().toLowerCase();

async function commit(next: TurnState) {
  state = next;
  render();
  await store.save(state);
}

/* ---------- GM actions ---------- */

function addWindow(name: string, priority: number) {
  const w: TurnWindow = { id: crypto.randomUUID(), name, priority };
  commit({ ...state, windows: [...state.windows, w] });
}

function updateWindow(id: string, patch: Partial<TurnWindow>) {
  commit({ ...state, windows: state.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
}

function removeWindow(id: string) {
  const list = ordered(state);
  let activeId = state.activeId;
  if (activeId === id) {
    // Hand the turn to the next window in order.
    const rest = list.filter((w) => w.id !== id);
    const idx = list.findIndex((w) => w.id === id);
    activeId = rest.length ? (rest[idx] ?? rest[0]).id : null;
  }
  commit({ ...state, windows: state.windows.filter((w) => w.id !== id), activeId });
}

function nextTurn() {
  const list = ordered(state);
  if (!list.length) return;
  const idx = list.findIndex((w) => w.id === state.activeId);
  if (idx === -1) commit({ ...state, activeId: list[0].id, round: Math.max(state.round, 1) });
  else if (idx === list.length - 1) commit({ ...state, activeId: list[0].id, round: state.round + 1 });
  else commit({ ...state, activeId: list[idx + 1].id });
}

function endCombat() {
  commit({ ...state, activeId: null, round: 0 });
}

/* ---------- rendering ---------- */

function header() {
  const inCombat = state.round > 0;
  return el(
    "header",
    { className: "header" },
    el("div", {},
      el("h1", { textContent: "Tour par tour" }),
      el("p", { className: "sub", textContent: store.role === "GM" ? "Vue MJ" : `Joueur · ${store.playerName}` }),
    ),
    el("span", {
      className: `round ${inCombat ? "on" : ""}`,
      textContent: inCombat ? `Round ${state.round}` : "Hors combat",
    }),
  );
}

function card(w: TurnWindow, gm: boolean) {
  const active = w.id === state.activeId;
  const mine = !gm && isMe(w);
  const cls = ["card", active && "active", mine && "mine"].filter(Boolean).join(" ");

  if (!gm) {
    return el("li", { className: cls },
      el("span", { className: "prio", textContent: String(w.priority) }),
      el("span", { className: "name", textContent: w.name }),
      mine ? el("span", { className: "tag you", textContent: "Toi" }) : null,
      active ? el("span", { className: "tag now", textContent: "En cours" }) : null,
    );
  }

  const prio = el("input", { className: "prio-input", type: "text", inputMode: "numeric", value: String(w.priority), title: "Initiative" });
  prio.addEventListener("change", () => updateWindow(w.id, { priority: toInt(prio.value) }));

  const name = el("input", { className: "name-input", value: w.name, placeholder: "Nom", maxLength: 40 });
  name.addEventListener("change", () => {
    const v = name.value.trim();
    if (v) updateWindow(w.id, { name: v });
    else name.value = w.name;
  });

  const del = el("button", { className: "icon-btn", title: "Supprimer", textContent: "✕" });
  del.addEventListener("click", () => removeWindow(w.id));

  return el("li", { className: cls },
    prio,
    name,
    active ? el("span", { className: "tag now", textContent: "En cours" }) : null,
    del,
  );
}

function list(gm: boolean) {
  const items = ordered(state);
  if (!items.length) {
    return el("div", { className: "empty" },
      el("p", { textContent: gm ? "Aucune fenêtre pour l'instant." : "Le MJ n'a pas encore préparé de tour." }),
      gm ? el("p", { className: "hint", textContent: "Ajoute un nom et son initiative ci-dessous." }) : null,
    );
  }
  return el("ol", { className: "list" }, ...items.map((w) => card(w, gm)));
}

function playerBanner() {
  const active = state.windows.find((w) => w.id === state.activeId);
  if (!active) return null;
  if (isMe(active)) return el("div", { className: "banner me", textContent: "C'est ton tour !" });
  return el("div", { className: "banner" }, "Au tour de ", el("strong", { textContent: active.name }));
}

function gmControls() {
  const name = el("input", { className: "name-input", placeholder: "Nom du joueur", maxLength: 40, required: true });
  const prio = el("input", { className: "prio-input", type: "text", inputMode: "numeric", placeholder: "Init", title: "Initiative" });
  const add = el("button", { className: "btn", type: "submit", textContent: "Ajouter" });
  const form = el("form", { className: "add" }, prio, name, add);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const n = name.value.trim();
    if (!n) return;
    addWindow(n, toInt(prio.value));
    requestAnimationFrame(() => (app.querySelector(".add .prio-input") as HTMLInputElement | null)?.focus());
  });

  const hasWindows = state.windows.length > 0;
  const next = el("button", {
    className: "btn primary",
    disabled: !hasWindows,
    textContent: state.activeId ? "Suivant ▶" : "Lancer le combat ▶",
  });
  next.addEventListener("click", nextTurn);

  const end = el("button", { className: "btn ghost", disabled: state.round === 0, textContent: "Fin du combat" });
  end.addEventListener("click", endCombat);

  return el("footer", { className: "footer" }, form, el("div", { className: "row" }, end, next));
}

function render() {
  const gm = store.role === "GM";
  app.replaceChildren(
    header(),
    gm ? el("div") : playerBanner() ?? el("div"),
    el("main", { className: "content" }, list(gm)),
    gm ? gmControls() : el("div"),
  );
}

/* ---------- boot ---------- */

createStore().then(async (s) => {
  store = s;
  state = await store.load();
  render();
  store.subscribe((incoming) => {
    if (JSON.stringify(incoming) === JSON.stringify(state)) return; // own echo
    state = incoming;
    render();
  });
});
