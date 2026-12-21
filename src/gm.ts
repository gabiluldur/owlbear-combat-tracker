import "./style.css";
import OBR from "@owlbear-rodeo/sdk";
import { closeGm, closeTimer, ENEMY_REACT_CHANNEL, openBanner, type EnemyReact, LETTER_CHANNEL, openLetter, openTimer, TIMER_CHANNEL, type Letter, type TimerMsg } from "./popovers";
import { startSession, type Session } from "./session";
import type { Check, Enemy } from "./store";
import { confirmButton, el, playEnemyReact, unlockAudio } from "./ui";

unlockAudio();

document.body.classList.add("gm-page");
const app = document.getElementById("app")!;
let s: Session;
let editingHp: string | null = null;
let tab: "enemies" | "msg" | "gold" | "timer" = "enemies";

/* ---------- message (old-RPG letter to chosen players) ---------- */

interface Target {
  id: string;
  name: string;
}
let me: Target = { id: "local-me", name: "Moi" };
let players: Target[] = [];
const draft = { to: new Set<string>(), title: "", text: "" };
let sent = false;

async function loadPlayers() {
  if (!OBR.isAvailable) {
    players = [
      { id: "p1", name: "Tilun" },
      { id: "p2", name: "Grim" },
    ];
    return;
  }
  me = { id: await OBR.player.getId(), name: "Moi" };
  const update = (list: { id: string; name: string }[]) => {
    players = list.map((p) => ({ id: p.id, name: p.name }));
    if (tab === "msg") renderNow();
  };
  update(await OBR.party.getPlayers());
  OBR.party.onChange(update);
}

async function send() {
  const to = [...draft.to];
  if (!to.length || !draft.text.trim()) return;
  const letter: Letter = { to, title: draft.title.trim(), text: draft.text.trim() };
  if (OBR.isAvailable) await OBR.broadcast.sendMessage(LETTER_CHANNEL, letter, { destination: "ALL" });
  else if (to.includes(me.id)) openLetter(letter.title, letter.text);
  draft.text = "";
  sent = true;
  renderNow();
  setTimeout(() => {
    sent = false;
    renderNow();
  }, 2000);
}

function messageTab() {
  const who = [me, ...players].map((p) => {
    const box = el("input", { type: "checkbox", checked: draft.to.has(p.id) });
    box.addEventListener("change", () => {
      if (box.checked) draft.to.add(p.id);
      else draft.to.delete(p.id);
      renderNow();
    });
    return el("label", { className: `who ${p.id === me.id ? "self" : ""}` }, box, el("span", { textContent: p.name }));
  });
  const title = el("input", { className: "msg-title", placeholder: "Titre", maxLength: 60, value: draft.title });
  title.addEventListener("input", () => (draft.title = title.value));
  const text = el("textarea", { className: "msg-text", placeholder: "Texte", maxLength: 600, value: draft.text });
  text.addEventListener("input", () => {
    draft.text = text.value;
    go.disabled = !draft.to.size || !draft.text.trim();
  });
  const go = el("button", {
    className: `btn primary ${sent ? "ok" : ""}`,
    textContent: sent ? "Envoyé ✓" : "Envoyer",
    disabled: !draft.to.size || !draft.text.trim(),
  });
  go.addEventListener("click", send);
  return el("section", { className: "msg" }, el("div", { className: "who-list" }, ...who), title, text, go);
}

const uid = () => Math.random().toString(36).slice(2, 9);
const enemies = () => s.snap.gm.enemies;

function save(list: Enemy[]) {
  s.commit({ gm: { ...s.snap.gm, enemies: list } });
}
function update(id: string, fn: (e: Enemy) => Enemy) {
  save(enemies().map((e) => (e.id === id ? fn(e) : e)));
}

/* ---------- pieces ---------- */

function checkRow(e: Enemy, kind: "skills" | "reactions", k: Check) {
  const box = el("input", { type: "checkbox", checked: k.done });
  box.addEventListener("change", () => {
    update(e.id, (x) => ({ ...x, [kind]: x[kind].map((y) => (y.id === k.id ? { ...y, done: box.checked } : y)) }));
    if (kind === "reactions" && box.checked) announceReaction(e, k);
  });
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

/* ---------- timer ---------- */

const timer = { min: 0, sec: 0 };
/** End of the running countdown, kept outside this window: it reopens at every phase. */
const TIMER_END = "tpt-ui/timer-end";
const timerLeft = () => Math.max(0, Math.ceil((Number(localStorage.getItem(TIMER_END)) - Date.now()) / 1000));
const setTimerLeft = (sec: number) => localStorage.setItem(TIMER_END, String(sec > 0 ? Date.now() + sec * 1000 : 0));
const fmtTime = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
setInterval(() => {
  const live = app.querySelector(".t-live");
  if (!live) return;
  if (timerLeft() > 0) live.textContent = fmtTime(timerLeft());
  else if (tab === "timer") renderNow();
}, 250);

/** Red alert for everyone (GM included) when an enemy reaction is ticked. */
function announceReaction(e: Enemy, k: Check) {
  const msg: EnemyReact = { key: `${k.id}-${Date.now()}`, enemy: e.name, text: k.text };
  playEnemyReact(msg.key);
  if (OBR.isAvailable) OBR.broadcast.sendMessage(ENEMY_REACT_CHANNEL, msg, { destination: "ALL" });
  else openBanner("", true, msg);
}

async function broadcastTimer(seconds: number, add = false) {
  const msg: TimerMsg = { seconds, add };
  if (OBR.isAvailable) await OBR.broadcast.sendMessage(TIMER_CHANNEL, msg, { destination: "ALL" });
  else if (seconds > 0) openTimer(seconds);
  else closeTimer();
}
function timerTab() {
  const running = timerLeft() > 0;
  const num = (key: "min" | "sec", max: number) => {
    const i = el("input", { className: "t-num", inputMode: "numeric", value: String(timer[key]).padStart(2, "0") });
    i.dataset.fk = `timer-${key}`;
    i.addEventListener("change", () => {
      timer[key] = Math.max(0, Math.min(max, parseInt(i.value, 10) || 0));
      renderNow();
    });
    i.addEventListener("focus", () => i.select());
    return i;
  };
  const presets = [30, 60, 120, 300].map((sec) => {
    const b = el("button", { className: "chip-btn", textContent: sec < 60 ? `${sec} s` : `${sec / 60} min` });
    b.textContent = `+ ${b.textContent}`;
    b.addEventListener("click", () => {
      if (timerLeft() > 0) {
        setTimerLeft(timerLeft() + sec);
        broadcastTimer(sec, true);
        renderNow();
        return;
      }
      const t = Math.min(99 * 60 + 59, timer.min * 60 + timer.sec + sec);
      timer.min = Math.floor(t / 60);
      timer.sec = t % 60;
      renderNow();
    });
    return b;
  });
  const reset = el("button", { className: "chip-btn", textContent: "0", title: "Remettre à zéro" });
  reset.addEventListener("click", () => {
    timer.min = 0;
    timer.sec = 0;
    renderNow();
  });
  if (!running) presets.push(reset);
  const total = timer.min * 60 + timer.sec;
  const go = el("button", {
    className: `btn primary wide ${running ? "danger" : ""}`,
    textContent: running ? "■ Arrêter" : "▶ Lancer",
    disabled: !running && total <= 0,
  });
  go.addEventListener("click", () => {
    const sec = timerLeft() > 0 ? 0 : total;
    setTimerLeft(sec);
    broadcastTimer(sec);
    renderNow();
  });
  return el(
    "section",
    { className: "timer-tab" },
    running
      ? el("div", { className: "t-set t-live", textContent: fmtTime(timerLeft()) })
      : el("div", { className: "t-set" }, num("min", 99), el("span", { textContent: ":" }), num("sec", 59)),
    el("div", { className: "chips" }, ...presets),
    go,
  );
}

/* ---------- gold ---------- */

const GOLD_MAX = 15;
function goldTab() {
  const gold = s.snap.gm.gold ?? 0;
  const set = (n: number) => s.commit({ gm: { ...s.snap.gm, gold: Math.max(0, Math.min(GOLD_MAX, n)) } });
  const step = (txt: string, d: number) => {
    const b = el("button", { className: "mini", textContent: txt });
    b.addEventListener("click", () => set(gold + d));
    return b;
  };
  const coins = Array.from({ length: GOLD_MAX }, (_, i) => {
    const c = el("button", { className: `coin ${i < gold ? "on" : ""}`, title: String(i + 1) });
    c.addEventListener("click", () => set(i + 1 === gold ? i : i + 1));
    return c;
  });
  return el(
    "section",
    { className: "gold" },
    el("div", { className: "gold-top" }, step("−", -1), el("strong", { className: "gold-val" }, String(gold), el("small", { textContent: `/${GOLD_MAX}` })), step("+", 1)),
    el("div", { className: "coins" }, ...coins),
  );
}

/** Room changes do not redraw the message form, so typing is never interrupted. */
function render() {
  if (tab === "msg" || tab === "timer") return;
  renderNow();
}

function tabs() {
  const b = (id: typeof tab, label: string) => {
    const x = el("button", { className: `tab ${tab === id ? "on" : ""}`, textContent: label });
    x.addEventListener("click", () => {
      tab = id;
      renderNow();
    });
    return x;
  };
  return el("div", { className: "tabs" }, b("enemies", "👁 Ennemis"), b("msg", "📜 Message"), b("gold", "🪙 Or"), b("timer", "⏱ Chrono"));
}

function renderNow() {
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
      el("div", { className: "sheet-head" }, tabs(), close),
      ...(tab === "timer"
        ? [timerTab()]
        : tab === "gold"
        ? [goldTab()]
        : tab === "msg"
        ? [messageTab()]
        : [t.round > 0 && t.phase === "allies" && reactionsBlock(), ...enemies().map(enemyCard), addEnemyForm()]),
    ),
  );
  if (focused) app.querySelector<HTMLInputElement>(`[data-fk="${focused}"]`)?.focus();
}

startSession(() => render()).then((session) => {
  s = session;
  renderNow();
  if (s.isGM) loadPlayers();
});
