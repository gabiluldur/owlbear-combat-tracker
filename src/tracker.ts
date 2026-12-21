import "./style.css";
import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS, type Character, type Item, type ItemKind } from "./data";
import { addItem, NAME_MAX, refillItem, removeItem, useItem } from "./inventory";
import { DRAG_CHANNEL, DRAG_ID, dropTracker, ENEMY_REACT_CHANNEL, getCorner, openDrag, trackerBox, nextCorner, openGm, openNotes, openSheet, openTracker, TRACKER_ID } from "./popovers";
import { startSession, type Session } from "./session";
import type { Resources } from "./store";
import { confirmButton, el, icon, actionSoundsFor, playEnemyReact, playReact, turnSoundFor, unlockAudio, type IconName } from "./ui";

document.body.classList.add("tracker-page");
const app = document.getElementById("app")!;
let s: Session;
let selected = "";
let editing: string | null = null; // "hp" | "psy" while typing a value
let adding = false;
unlockAudio();
if (OBR.isAvailable)
  OBR.onReady(() =>
    OBR.broadcast.onMessage(ENEMY_REACT_CHANNEL, (ev) => {
      const key = (ev.data as { key?: string })?.key;
      if (key) playEnemyReact(key);
    }),
  );
const seenReact: Record<string, number> = {};
let reactReady = false;

const UI = "tpt-ui/";
const pref = (k: string, d: boolean) => (localStorage.getItem(UI + k) ?? String(d)) === "true";
const setPref = (k: string, v: boolean) => localStorage.setItem(UI + k, String(v));
let minimized = pref("min", false);
let groupOpen = pref("group", false);
let invOpen = pref("inv", true);

const char = () => CHARACTERS.find((c) => c.id === selected) ?? CHARACTERS[0];

function btn(text: string | Node, title: string, fn: () => void, cls = "t-btn") {
  const b = el("button", { className: cls, title }, text);
  b.addEventListener("click", fn);
  return b;
}

/* ---------- gauges ---------- */

function setRes(c: Character, patch: Partial<Resources>) {
  s.commit({ res: { [c.id]: { ...s.snap.res[c.id], ...patch } } });
}

const pct = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;

/** Gauge; on HP, the shield slides over the bar in glowing blue. */
function bar(kind: "hp" | "psy", value: number, max: number, shield = 0) {
  const fill = el("span", { className: "fill" });
  fill.style.width = pct(value, max);
  const sh = shield > 0 && el("span", { className: "shield" });
  if (sh) sh.style.width = pct(shield, max);
  return el("span", { className: `bar ${kind} ${sh ? "shielded" : ""}` }, fill, sh);
}

function shieldRow(c: Character) {
  const value = s.snap.res[c.id].sh;
  const edit = s.canEdit(c.id);
  const set = (v: number) => setRes(c, { sh: Math.max(0, Math.min(99, v)) });
  return el(
    "div",
    { className: "g-row sh-row" },
    icon("shield", "ico xs"),
    el("span", { className: "sh-val", textContent: `+${value}` }),
    edit && btn("−", "−1", () => set(value - 1), "step"),
    edit && btn("+", "+1", () => set(value + 1), "step"),
  );
}

function gaugeRow(c: Character, kind: "hp" | "psy") {
  const max = c[kind];
  const value = s.snap.res[c.id][kind];
  const edit = s.canEdit(c.id);
  const set = (v: number) => setRes(c, { [kind]: Math.max(0, Math.min(max, v)) });

  let val: HTMLElement;
  if (editing === kind && edit) {
    const input = el("input", { className: "val-input", inputMode: "numeric", value: String(value) });
    const done = () => {
      editing = null;
      const n = parseInt(input.value, 10);
      if (Number.isFinite(n)) set(n);
      else render();
    };
    input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
    input.addEventListener("blur", done);
    requestAnimationFrame(() => input.select());
    val = input;
  } else {
    val = el("span", { className: `val ${edit ? "editable" : ""}` }, String(value), el("small", { textContent: `/${max}` }));
    if (edit)
      val.addEventListener("click", () => {
        editing = kind;
        render();
      });
  }
  return el(
    "div",
    { className: "g-row" },
    icon(kind === "hp" ? "heart" : "psy", "ico xs"),
    bar(kind, value, max, kind === "hp" ? s.snap.res[c.id].sh : 0),
    val,
    edit && btn("−", "−1", () => set(value - 1), "step"),
    edit && btn("+", "+1", () => set(value + 1), "step"),
    kind === "hp" && edit && !s.snap.res[c.id].sh && btn(icon("shield", "ico xs"), "", () => setRes(c, { sh: 1 }), "step sh-add"),
  );
}

function rageRow(c: Character) {
  const max = c.rage!;
  const value = s.snap.res[c.id].rage;
  const edit = s.canEdit(c.id);
  return el(
    "div",
    { className: "g-row" },
    el(
      "span",
      { className: "pips" },
      ...Array.from({ length: max }, (_, i) => {
        const b = el("button", { className: `pip ${i < value ? "on" : ""}`, disabled: !edit, title: `Rage ${i + 1}` }, icon("rage"));
        b.addEventListener("click", () => setRes(c, { rage: value === i + 1 ? i : i + 1 }));
        return b;
      }),
    ),
    el("span", { className: "val" }, String(value), el("small", { textContent: `/${max}` })),
  );
}

/** Permanent tokens (Fiole, Flûte, Saké): click an icon to set how many are left. */
function tokenRow(c: Character, t: NonNullable<Character["tokens"]>[number]) {
  const value = s.snap.res[c.id].tok[t.id] ?? 0;
  const edit = s.canEdit(c.id);
  const setTok = (n: number) => setRes(c, { tok: { ...s.snap.res[c.id].tok, [t.id]: n } });
  return el(
    "div",
    { className: "g-row", title: t.name },
    el(
      "span",
      { className: "pips" },
      ...Array.from({ length: t.max }, (_, i) => {
        const b = el("button", { className: `pip ${i < value ? "on" : ""}`, disabled: !edit, title: t.name }, icon(t.icon as IconName));
        b.addEventListener("click", () => setTok(value === i + 1 ? i : i + 1));
        return b;
      }),
    ),
    el("span", { className: "tok-name", textContent: t.name }),
    el("span", { className: "val" }, String(value), el("small", { textContent: `/${t.max}` })),
  );
}

/* ---------- group overview ---------- */

function group() {
  return el(
    "section",
    { className: "card group" },
    ...CHARACTERS.map((c) => {
      const r = s.snap.res[c.id];
      const row = el(
        s.isGM ? "button" : "div",
        { className: `grp-row ${c.id === selected && s.isGM ? "sel" : ""} ${s.me?.id === c.id ? "mine" : ""}` },
        el("span", { className: "grp-emo", textContent: c.emoji }),
        el("span", { className: "grp-name", textContent: c.name }),
        el(
          "span",
          { className: "grp-bars" },
          el("span", { className: "grp-line" }, bar("hp", r.hp, c.hp, r.sh), el("span", { className: "grp-num", textContent: `${r.hp}` })),
          el("span", { className: "grp-line" }, bar("psy", r.psy, c.psy), el("span", { className: "grp-num", textContent: `${r.psy}` })),
        ),
      );
      if (s.isGM)
        row.addEventListener("click", () => {
          selected = c.id;
          localStorage.setItem(UI + "char", selected);
          adding = false;
          render();
        });
      return row;
    }),
  );
}

/* ---------- inventory ---------- */

function units(i: Item) {
  if (i.kind === "objet") return null;
  if (i.max > 6) return el("span", { className: "qty", textContent: `${i.qty}/${i.max}` });
  return el(
    "span",
    { className: "units" },
    ...Array.from({ length: i.kind === "recharge" ? i.max : i.qty }, (_, n) => icon("potion", `unit ${n < i.qty ? "on" : ""}`)),
  );
}

function itemRow(c: Character, i: Item) {
  const edit = s.canEdit(c.id);
  return el(
    "div",
    { className: `item ${i.kind}` },
    el("span", { className: "item-name", textContent: i.name }),
    units(i),
    edit && i.kind !== "objet" && i.qty > 0 && confirmButton(`use-${i.id}`, "Utiliser", () => useItem(s, c.id, i.id), render, "mini"),
    edit && i.kind === "recharge" && i.qty < i.max && btn("↻", "Remplir", () => refillItem(s, c.id, i.id), "mini"),
    edit && !i.fixed && confirmButton(`del-${i.id}`, "✕", () => removeItem(s, c.id, i.id), render, "mini ghost"),
  );
}

function addForm(c: Character) {
  const name = el("input", { className: "f-name", placeholder: "Nom", maxLength: NAME_MAX });
  const kind = el(
    "select",
    { className: "f-kind" },
    el("option", { value: "objet", textContent: "Objet" }),
    el("option", { value: "conso", textContent: "Consommable" }),
    el("option", { value: "recharge", textContent: "Rechargeable" }),
  );
  const qty = el("input", { className: "f-qty", inputMode: "numeric", value: "1", title: "Quantité" });
  const sync = () => (qty.style.visibility = kind.value === "objet" ? "hidden" : "visible");
  kind.addEventListener("change", sync);
  sync();
  const form = el(
    "form",
    { className: "add-item" },
    name,
    el("div", { className: "f-line" }, kind, qty, el("button", { className: "mini primary", type: "submit", textContent: "OK" })),
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!name.value.trim()) return;
    adding = false;
    addItem(s, c.id, name.value, kind.value as ItemKind, parseInt(qty.value, 10));
  });
  requestAnimationFrame(() => name.focus());
  return form;
}

function inventory(c: Character) {
  const edit = s.canEdit(c.id);
  const items = s.snap.inv[c.id] ?? [];
  const head = el(
    "button",
    { className: "inv-head" },
    icon("bag", "ico xs"),
    el("span", { textContent: "Inventaire" }),
    el("span", { className: "inv-n", textContent: String(items.length) }),
    el("span", { className: "caret", textContent: invOpen ? "▾" : "▸" }),
  );
  head.addEventListener("click", () => {
    invOpen = !invOpen;
    setPref("inv", invOpen);
    if (!invOpen) adding = false;
    render();
  });
  return el(
    "section",
    { className: "card" },
    el(
      "div",
      { className: "card-top" },
      head,
      invOpen &&
        edit &&
        btn(adding ? "✕" : "+", adding ? "Annuler" : "Ajouter", () => {
          adding = !adding;
          render();
        }, "mini ghost"),
    ),
    invOpen && adding && edit && addForm(c),
    invOpen && el("div", { className: "items" }, ...items.map((i) => itemRow(c, i))),
  );
}

/* ---------- frame ---------- */

function header(c: Character | undefined) {
  let title: HTMLElement;
  if (s.isGM) {
    const select = el(
      "select",
      { className: "char-select" },
      ...CHARACTERS.map((o) => el("option", { value: o.id, textContent: `${o.emoji} ${o.name}`, selected: o.id === c?.id })),
    );
    select.addEventListener("change", () => {
      selected = select.value;
      localStorage.setItem(UI + "char", selected);
      adding = false;
      render();
    });
    title = select;
  } else {
    title = el("span", { className: "t-title", textContent: c ? `${c.emoji} ${c.name}` : "Groupe" });
  }
  return el(
    "header",
    { className: "t-head" },
    title,
    c &&
      btn("👥", "Groupe", () => {
        groupOpen = !groupOpen;
        setPref("group", groupOpen);
        render();
      }, `t-btn ${groupOpen ? "on" : ""}`),
    c && btn("📜", "Fiche", () => openSheet(c.id)),
    btn("📝", "Notes communes", () => openNotes()),
    s.isGM && btn("👁", "MJ", () => openGm()),
    OBR.isAvailable && btn("⇲", "Déplacer", () => openTracker(nextCorner(getCorner()), app.offsetHeight + 16)),
    btn(minimized ? "▴" : "▾", minimized ? "Ouvrir" : "Réduire", () => {
      minimized = !minimized;
      setPref("min", minimized);
      render();
    }),
  );
}

function render() {
  // Fanfare for everyone when a player's turn starts.
  turnSoundFor(s.snap.turn);
  actionSoundsFor(s.snap.ready);
  // Reaction sound for everyone when someone reacts.
  for (const ch of CHARACTERS) {
    const r = s.snap.react[ch.id];
    if (!r || seenReact[ch.id] === r.at) continue;
    seenReact[ch.id] = r.at;
    if (reactReady) playReact();
  }
  reactReady = true;

  const c = s.isGM ? char() : s.me;
  app.replaceChildren(
    el(
      "div",
      { className: "panel" },
      header(c),
      !minimized && (groupOpen || !c) && group(),
      !minimized &&
        c &&
        el(
          "section",
          { className: "card gauges" },
          gaugeRow(c, "hp"),
          s.snap.res[c.id].sh > 0 && shieldRow(c),
          gaugeRow(c, "psy"),
          !!c.rage && rageRow(c),
          ...(c.tokens ?? []).map((t) => tokenRow(c, t)),
        ),
      !minimized && c && inventory(c),
    ),
  );
  fit();
}

/** Keeps the popover exactly as tall as its content, so it never covers the map for nothing. */
function fit() {
  if (!OBR.isAvailable) return;
  requestAnimationFrame(() => {
    const h = Math.ceil((app.firstElementChild as HTMLElement).getBoundingClientRect().height) + 16;
    OBR.popover.setHeight(TRACKER_ID, h).catch(() => {});
  });
}

/* ---------- drag by the edges ---------- */

/** Grab the border, the gaps or the title bar; buttons and gauges keep their own clicks. */
const grabbable = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("html, body, #app, .panel, .t-head, .t-title"));

if (OBR.isAvailable) {
  const root = document.documentElement;
  root.addEventListener("pointerdown", async (e) => {
    if (e.button !== 0 || !grabbable(e.target)) return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    const from = { x: e.screenX, y: e.screenY };
    let to = from;
    let moved = false;
    let ended = false;
    let sentAt = 0;
    let layer: Promise<void> | undefined;
    const box = trackerBox(innerHeight);
    const at = async () => {
      const b = await box;
      return { ...b, left: b.left + to.x - from.x, top: b.top + to.y - from.y };
    };
    const move = async (m: PointerEvent) => {
      to = { x: m.screenX, y: m.screenY };
      if (!moved && Math.hypot(to.x - from.x, to.y - from.y) < 5) return;
      if (!moved) {
        moved = true;
        document.body.classList.add("dragging");
        const b = await at();
        if (!ended) layer = openDrag(b);
        return;
      }
      if (Date.now() - sentAt < 40) return;
      sentAt = Date.now();
      OBR.broadcast.sendMessage(DRAG_CHANNEL, await at(), { destination: "LOCAL" }).catch(() => {});
    };
    const end = async () => {
      if (ended) return;
      ended = true;
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", end);
      root.removeEventListener("lostpointercapture", end);
      if (!moved) return;
      document.body.classList.remove("dragging");
      const b = await at();
      await layer?.catch(() => {});
      await OBR.popover.close(DRAG_ID).catch(() => {});
      await dropTracker(b);
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", end);
    root.addEventListener("lostpointercapture", end);
  });
}

startSession(() => render()).then((session) => {
  s = session;
  selected = localStorage.getItem(UI + "char") ?? CHARACTERS[0].id;
  render();
});
