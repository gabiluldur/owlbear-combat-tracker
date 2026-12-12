import "./style.css";
import { closeGm } from "./popovers";
import { startSession, type Session } from "./session";
import type { Check, Enemy } from "./store";
import { confirmButton, el } from "./ui";

document.body.classList.add("gm-page");
const app = document.getElementById("app")!;
let s: Session;
let editingHp: string | null = null;

const uid = () => Math.random().toString(36).slice(2, 9);
const enemies = () => s.snap.gm.enemies;

function save(list: Enemy[]) {
  s.commit({ gm: { enemies: list } });
}
function update(id: string, fn: (e: Enemy) => Enemy) {
  save(enemies().map((e) => (e.id === id ? fn(e) : e)));
}

/* ---------- pieces ---------- */

function checkRow(e: Enemy, kind: "skills" | "reactions", k: Check) {
  const box = el("input", { type: "checkbox", checked: k.done });
  box.addEventListener("change", () =>
    update(e.id, (x) => ({ ...x, [kind]: x[kind].map((y) => (y.id === k.id ? { ...y, done: box.checked } : y)) })),
  );
  const del = el("button", { className: "x", textContent: "✕", title: "Supprimer" });
  del.addEventListener("click", () => update(e.id, (x) => ({ ...x, [kind]: x[kind].filter((y) => y.id !== k.id) })));
  return el("label", { className: `chk ${k.done ? "done" : ""}` }, box, el("span", { textContent: k.text }), del);
}

function addLine(e: Enemy, kind: "skills" | "reactions") {
  const input = el("input", { className: "add-line", placeholder: "+", maxLength: 60 });
  input.dataset.fk = `${e.id}-${kind}`;
  input.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || !input.value.trim()) return;
    const text = input.value.trim();
    update(e.id, (x) => ({ ...x, [kind]: [...x[kind], { id: uid(), text, done: false }] }));
  });
  return input;
}

function list(e: Enemy, kind: "skills" | "reactions", title: string, cls: string) {
  return el(
    "div",
    { className: `gm-list ${cls}` },
    el("h3", { textContent: title }),
    ...e[kind].map((k) => checkRow(e, kind, k)),
    addLine(e, kind),
  );
}

function hpRow(e: Enemy) {
  const set = (v: number) => update(e.id, (x) => ({ ...x, hp: Math.max(0, Math.min(x.hpMax, v)) }));
  const fill = el("span", { className: "fill" });
  fill.style.width = `${e.hpMax ? (e.hp / e.hpMax) * 100 : 0}%`;
  let val: HTMLElement;
  if (editingHp === e.id) {
    const input = el("input", { className: "val-input", inputMode: "numeric", value: String(e.hp) });
    input.addEventListener("keydown", (ev) => ev.key === "Enter" && input.blur());
    input.addEventListener("blur", () => {
      editingHp = null;
      const n = parseInt(input.value, 10);
      if (Number.isFinite(n)) set(n);
      else render();
    });
    requestAnimationFrame(() => input.select());
    val = input;
  } else {
    val = el("span", { className: "val editable" }, String(e.hp), el("small", { textContent: `/${e.hpMax}` }));
    val.addEventListener("click", () => {
      editingHp = e.id;
      render();
    });
  }
  const step = (d: number, t: string) => {
    const b = el("button", { className: "step", textContent: t });
    b.addEventListener("click", () => set(e.hp + d));
    return b;
  };
  return el("div", { className: "g-row" }, el("span", { className: "bar hp" }, fill), val, step(-1, "−"), step(1, "+"));
}

function enemyCard(e: Enemy) {
  return el(
    "section",
    { className: `card enemy-card ${e.hp <= 0 ? "down" : ""}` },
    el(
      "div",
      { className: "card-top" },
      el("strong", { className: "enemy-name", textContent: e.name }),
      confirmButton(`del-${e.id}`, "✕", () => save(enemies().filter((x) => x.id !== e.id)), render, "mini ghost"),
    ),
    hpRow(e),
    list(e, "skills", "Compétences", "sec-skill"),
    list(e, "reactions", "Réactions", "sec-react"),
  );
}

/** During the players' turn: every enemy reaction in one place. */
function reactionsBlock() {
  const withReactions = enemies().filter((e) => e.reactions.length);
  if (!withReactions.length) return null;
  return el(
    "section",
    { className: "card gm-react sec-react" },
    el("h3", { textContent: "🪃 Réactions" }),
    ...withReactions.map((e) =>
      el("div", { className: "gm-list" }, el("span", { className: "react-of", textContent: e.name }), ...e.reactions.map((k) => checkRow(e, "reactions", k))),
    ),
  );
}

function addEnemyForm() {
  const name = el("input", { className: "f-name", placeholder: "Ennemi", maxLength: 30 });
  name.dataset.fk = "new-name";
  const hp = el("input", { className: "f-qty", inputMode: "numeric", placeholder: "PV", title: "PV" });
  const ok = el("button", { className: "mini primary", type: "submit", textContent: "+" });
  const form = el("form", { className: "add-enemy" }, name, hp, ok);
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const n = name.value.trim();
    if (!n) return;
    const max = Math.max(1, parseInt(hp.value, 10) || 10);
    save([...enemies(), { id: uid(), name: n, hp: max, hpMax: max, skills: [], reactions: [] }]);
  });
  return form;
}

function render() {
  const close = el("button", { className: "t-btn", textContent: "✕", title: "Fermer" });
  close.addEventListener("click", closeGm);
  if (!s.isGM) {
    app.replaceChildren(el("p", { className: "empty", textContent: "—" }));
    return;
  }
  const t = s.snap.turn;
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.fk;
  app.replaceChildren(
    el(
      "div",
      { className: "gm" },
      el("div", { className: "sheet-head" }, el("h2", { textContent: "👁 Ennemis" }), close),
      t.round > 0 && t.phase === "allies" && reactionsBlock(),
      ...enemies().map(enemyCard),
      addEnemyForm(),
    ),
  );
  if (focused) app.querySelector<HTMLInputElement>(`[data-fk="${focused}"]`)?.focus();
}

startSession(() => render()).then((session) => {
  s = session;
  render();
});
