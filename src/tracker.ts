import "./style.css";
import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS, type Character, type Item, type ItemKind } from "./data";
import { addItem, refillItem, removeItem, useItem } from "./inventory";
import { getCorner, nextCorner, openSheet, openTracker, TRACKER_ID } from "./popovers";
import { startSession, type Session } from "./session";
import type { Resources } from "./store";
import { confirmButton, el, icon } from "./ui";

document.body.classList.add("tracker-page");
const app = document.getElementById("app")!;
let s: Session;
let selected = "";
let minimized = false;
let adding = false;
let editing: string | null = null; // "hp" | "psy" while typing a value

const SEL_KEY = "tpt-ui/tracker-char";
const char = () => CHARACTERS.find((c) => c.id === selected) ?? CHARACTERS[0];

/* ---------- gauges ---------- */

function setRes(c: Character, patch: Partial<Resources>) {
  const cur = s.snap.res[c.id];
  s.commit({ res: { [c.id]: { ...cur, ...patch } } });
}

function gauge(c: Character, kind: "hp" | "psy", label: string) {
  const max = c[kind];
  const value = s.snap.res[c.id][kind];
  const edit = s.canEdit(c.id);
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const set = (v: number) => setRes(c, { [kind]: Math.max(0, Math.min(max, v)) });

  let valueNode: HTMLElement;
  if (editing === kind && edit) {
    const input = el("input", { className: "g-input", inputMode: "numeric", value: String(value) });
    const done = () => {
      editing = null;
      const n = parseInt(input.value, 10);
      if (Number.isFinite(n)) set(n);
      else render();
    };
    input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
    input.addEventListener("blur", done);
    requestAnimationFrame(() => input.select());
    valueNode = input;
  } else {
    valueNode = el("span", { className: `g-val ${edit ? "editable" : ""}`, textContent: String(value) });
    if (edit)
      valueNode.addEventListener("click", () => {
        editing = kind;
        render();
      });
  }

  const step = (d: number, text: string) => {
    const b = el("button", { className: "g-step", textContent: text, disabled: !edit });
    b.addEventListener("click", () => set(value + d));
    return b;
  };

  return el(
    "section",
    { className: "card" },
    el("div", { className: "card-title", textContent: label }),
    el(
      "div",
      { className: `gauge ${kind}` },
      el("span", { className: "g-icon" }, icon(kind === "hp" ? "heart" : "psy")),
      el(
        "div",
        { className: "g-bar" },
        (() => {
          const f = el("span", { className: "g-fill" });
          f.style.width = `${pct}%`;
          return f;
        })(),
        edit && step(-1, "−"),
        valueNode,
        el("span", { className: "g-max", textContent: `max ${max}` }),
        edit && step(+1, "+"),
      ),
    ),
  );
}

function rage(c: Character) {
  const max = c.rage!;
  const value = s.snap.res[c.id].rage;
  const edit = s.canEdit(c.id);
  const pips = Array.from({ length: max }, (_, i) => {
    const on = i < value;
    const b = el("button", { className: `pip ${on ? "on" : ""}`, disabled: !edit, title: `Rage ${i + 1}` }, icon("rage"));
    b.addEventListener("click", () => setRes(c, { rage: value === i + 1 ? i : i + 1 }));
    return b;
  });
  return el(
    "section",
    { className: "card" },
    el("div", { className: "card-title" }, "Rage", el("span", { className: "card-count", textContent: `${value}/${max}` })),
    el("div", { className: "pips" }, ...pips),
  );
}

/* ---------- inventory ---------- */

function units(i: Item) {
  if (i.kind === "objet") return null;
  if (i.max > 8) return el("span", { className: "qty", textContent: `${i.qty}/${i.max}` });
  return el(
    "span",
    { className: "units" },
    ...Array.from({ length: i.kind === "recharge" ? i.max : i.qty }, (_, n) =>
      icon("potion", `unit ${n < i.qty ? "on" : ""}`),
    ),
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
    edit &&
      i.kind === "recharge" &&
      i.qty < i.max &&
      (() => {
        const b = el("button", { className: "mini", textContent: "Remplir" });
        b.addEventListener("click", () => refillItem(s, c.id, i.id));
        return b;
      })(),
    edit && confirmButton(`del-${i.id}`, "✕", () => removeItem(s, c.id, i.id), render, "mini ghost"),
  );
}

function addForm(c: Character) {
  const name = el("input", { className: "f-name", placeholder: "Objet", maxLength: 40 });
  const kind = el(
    "select",
    { className: "f-kind" },
    el("option", { value: "objet", textContent: "Objet" }),
    el("option", { value: "conso", textContent: "Consommable" }),
    el("option", { value: "recharge", textContent: "Rechargeable" }),
  );
  const qty = el("input", { className: "f-qty", inputMode: "numeric", value: "1", title: "Quantité" });
  const sync = () => (qty.style.display = kind.value === "objet" ? "none" : "");
  kind.addEventListener("change", sync);
  sync();
  const ok = el("button", { className: "mini primary", type: "submit", textContent: "OK" });
  const form = el("form", { className: "add-item" }, name, kind, qty, ok);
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
  const plus = edit && el("button", { className: "mini ghost", textContent: adding ? "Annuler" : "+" });
  if (plus)
    plus.addEventListener("click", () => {
      adding = !adding;
      render();
    });
  return el(
    "section",
    { className: "card" },
    el("div", { className: "card-title" }, icon("bag", "ico sm"), "Inventaire", el("span", { className: "spacer" }), plus),
    adding && edit && addForm(c),
    el("div", { className: "items" }, ...items.map((i) => itemRow(c, i))),
  );
}

/* ---------- frame ---------- */

function header(c: Character) {
  const select = el(
    "select",
    { className: "char-select" },
    ...CHARACTERS.map((o) =>
      el("option", { value: o.id, textContent: `${o.emoji} ${o.name}`, selected: o.id === c.id }),
    ),
  );
  select.addEventListener("change", () => {
    selected = select.value;
    localStorage.setItem(SEL_KEY, selected);
    adding = false;
    render();
  });
  const btn = (text: string, title: string, fn: () => void) => {
    const b = el("button", { className: "t-btn", textContent: text, title });
    b.addEventListener("click", fn);
    return b;
  };
  return el(
    "header",
    { className: "t-head" },
    select,
    btn("📜", "Fiche", () => openSheet(c.id)),
    OBR.isAvailable && btn("⇲", "Déplacer", () => openTracker(nextCorner(getCorner()), app.offsetHeight + 16)),
    btn(minimized ? "▴" : "▾", minimized ? "Ouvrir" : "Réduire", () => {
      minimized = !minimized;
      render();
    }),
  );
}

function render() {
  const c = char();
  app.replaceChildren(
    el(
      "div",
      { className: "panel" },
      header(c),
      !minimized && gauge(c, "hp", "PV"),
      !minimized && gauge(c, "psy", "PSY"),
      !minimized && !!c.rage && rage(c),
      !minimized && inventory(c),
    ),
  );
  fit();
}

/** Keeps the popover exactly as tall as its content, so it never blocks the map for nothing. */
function fit() {
  if (!OBR.isAvailable) return;
  requestAnimationFrame(() => {
    const h = Math.ceil((app.firstElementChild as HTMLElement).getBoundingClientRect().height) + 16;
    OBR.popover.setHeight(TRACKER_ID, h).catch(() => {});
  });
}

startSession(() => render()).then((session) => {
  s = session;
  selected = localStorage.getItem(SEL_KEY) ?? s.me?.id ?? CHARACTERS[0].id;
  if (s.me && !localStorage.getItem(SEL_KEY)) selected = s.me.id;
  render();
});
