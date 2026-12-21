import "./style.css";
import OBR from "@owlbear-rodeo/sdk";
import { CHARACTERS, ELEMENT_EMOJI, WHEEL, psyCost, type Ability, type Character, type Item } from "./data";
import { linkedItem, spent, spentToken, usable } from "./inventory";
import { ENEMY_REACT_CHANNEL, openGm, openNotes, openSheet, openTracker } from "./popovers";
import { startSession, type Session } from "./session";
import type { Patch } from "./store";
import { el, icon, actionSoundsFor, playEnemyReact, rollD20, turnSoundFor, unlockAudio, type IconName } from "./ui";

unlockAudio();
if (OBR.isAvailable)
  OBR.onReady(() =>
    OBR.broadcast.onMessage(ENEMY_REACT_CHANNEL, (ev) => {
      const key = (ev.data as { key?: string })?.key;
      if (key) playEnemyReact(key);
    }),
  );

const app = document.getElementById("app")!;
let S: Session;
let confirmEnd = false;
let invOpen = false;
/** What the active player is picking for their turn (local until confirmed). */
let pick: { key: string; skill: string | null; bonus: string | null } = { key: "", skill: null, bonus: null };

/** Anti-spam: a player can signal one reaction every few seconds. */
const REACT_COOLDOWN = 6000;
let cooldownUntil = 0;
/** Reactions that just fired, highlighted for everyone for a few seconds. */
const fired: Record<string, { id: string; until: number }> = {};
const seenReact: Record<string, number> = {};
let reactReady = false;

const isGM = () => S.isGM;
const byId = (id: string | null) => CHARACTERS.find((c) => c.id === id);
const turnKey = () => `${S.snap.turn.round}-${S.snap.turn.activeId}`;

/** Ally order: "always first" characters, then lowest initiative first; no roll goes last; ties keep sheet order. */
function order(): Character[] {
  const init = S.snap.init;
  const val = (c: Character) => (c.alwaysFirst ? -Infinity : init[c.id] ?? Infinity);
  return CHARACTERS.map((c, i) => ({ c, i }))
    .sort((a, b) => val(a.c) - val(b.c) || a.i - b.i)
    .map(({ c }) => c);
}

/** Shortest prefix that tells characters apart: "T", "A", "C", but "Go" / "Gr". */
function initial(c: Character) {
  for (let n = 1; n <= c.name.length; n++) {
    const p = c.name.slice(0, n).toLowerCase();
    if (!CHARACTERS.some((o) => o !== c && o.name.toLowerCase().startsWith(p))) {
      return c.name[0].toUpperCase() + c.name.slice(1, n);
    }
  }
  return c.name;
}

/** The active character's confirmed end of turn, if any. */
function readyOf(c: Character) {
  const t = S.snap.turn;
  const r = S.snap.ready[c.id];
  return r && t.round > 0 && t.phase === "allies" && t.activeId === c.id && r.round === t.round ? r : null;
}

/** It is this player's turn and they have not confirmed yet. */
function picking(c: Character) {
  const t = S.snap.turn;
  return !isGM() && S.me?.id === c.id && t.round > 0 && t.phase === "allies" && t.activeId === c.id && !readyOf(c);
}

const items = (c: Character) => S.snap.inv[c.id] ?? [];
const linkedIds = (c: Character) => new Set([...c.skills, ...c.bonus].map((a) => a.item).filter(Boolean));

const wheelPos = (c: Character) => S.snap.res[c.id]?.wheel ?? 0;

/** Rows with a small heading before each group of actions ("Flûte :"); the drum wheel only offers its current pair. */
function grouped(c: Character, list: Ability[], row: (a: Ability) => Node): Node[] {
  const out: Node[] = [];
  let last: string | undefined;
  for (const a of list) {
    if (a.group && a.group !== last) {
      out.push(a.wheel !== undefined ? wheelHead(c, a.group) : el("div", { className: "group-label", textContent: `${a.group} :` }));
    }
    last = a.group;
    if (a.wheel === undefined || a.wheel === wheelPos(c)) out.push(row(a));
  }
  return out;
}

/** The player turned the wheel this round: it is set for their next turn, no drum until then. */
const spunNow = (c: Character) => S.snap.turn.round > 0 && S.snap.res[c.id]?.spun === S.snap.turn.round;

function turnWheel(c: Character) {
  const res = S.snap.res[c.id];
  const wheel = (wheelPos(c) + 1) % WHEEL.length;
  if (c.skills.find((x) => x.id === pick.skill)?.wheel !== undefined) pick.skill = null;
  S.commit({ res: { [c.id]: { ...res, wheel, spun: isGM() ? res.spun : S.snap.turn.round } } });
}

/** "Tambour des Esprits" with the three positions of the wheel, and a button to turn it. */
function wheelHead(c: Character, group: string) {
  const pos = wheelPos(c);
  const canTurn = isGM() || (S.me?.id === c.id && !spunNow(c));
  const turn = S.canEdit(c.id) && el("button", { className: "wheel-turn", title: "Tourner la roue", textContent: "↻", disabled: !canTurn });
  if (turn) turn.addEventListener("click", () => turnWheel(c));
  return el(
    "div",
    { className: "group-label wheel-head" },
    el("span", { textContent: `${group} :` }),
    el(
      "span",
      { className: "wheel" },
      ...WHEEL.map((pair, i) => el("span", { className: `wheel-slot ${i === pos ? "on" : ""}`, textContent: pair.map((e) => ELEMENT_EMOJI[e]).join("") })),
    ),
    turn,
  );
}
/** Usable items not already behind an action of their own (Fiole, Flûte...). */
const freeItems = (c: Character) => items(c).filter((i) => usable(i) && !linkedIds(c).has(i.id));

/* ---------- actions ---------- */

function setInitiative(id: string, raw: string) {
  const n = parseInt(raw, 10);
  S.commit({ init: { [id]: Number.isFinite(n) ? n : null } }, false);
}

function next() {
  const t = S.snap.turn;
  const list = order();
  if (t.round === 0) {
    S.commit({ turn: { ...t, round: 1, phase: "allies", activeId: list[0].id } });
  } else if (t.phase === "allies") {
    spendPsy();
    const idx = list.findIndex((c) => c.id === t.activeId);
    if (idx >= list.length - 1) S.commit({ turn: { ...t, phase: "enemies", activeId: null } });
    else S.commit({ turn: { ...t, activeId: list[idx + 1].id } });
  } else {
    S.commit({ turn: { ...t, round: t.round + 1, phase: "allies", activeId: list[0].id } });
  }
}

/** The GM validates the active player's confirmed turn: their PSY costs are paid. */
function spendPsy() {
  const c = CHARACTERS.find((x) => x.id === S.snap.turn.activeId);
  const r = c && readyOf(c);
  if (!c || !r || r.paid) return;
  const res = S.snap.res[c.id];
  let psy = res.psy;
  for (const id of [r.skill, r.bonus]) {
    const { spend } = psyCost([...c.skills, ...c.bonus].find((a) => a.id === id));
    psy = spend === "all" ? 0 : Math.max(0, psy - spend);
  }
  const drum = c.skills.find((a) => a.id === r.skill)?.wheel !== undefined;
  const wheel = drum ? (res.wheel + 1) % WHEEL.length : res.wheel;
  S.commit({
    res: { [c.id]: { ...res, psy, wheel } },
    ready: { [c.id]: { ...r, paid: { psy: res.psy - psy, ...(drum ? { wheel: res.wheel } : {}) } } },
  });
}

/** The GM jumps to a player's turn in this round; if it was already played, its costs are given back. */
function goToTurn(c: Character) {
  const t = S.snap.turn;
  if (t.round === 0 || (t.phase === "allies" && t.activeId === c.id)) return;
  const list = order();
  if (t.phase === "allies" && list.indexOf(c) > list.findIndex((x) => x.id === t.activeId)) spendPsy();
  const patch: Patch = { turn: { ...t, phase: "allies", activeId: c.id }, ready: { [c.id]: null } };
  const r = S.snap.ready[c.id];
  if (r?.round === t.round) {
    const res = { ...S.snap.res[c.id], tok: { ...S.snap.res[c.id].tok } };
    if (r.paid) {
      res.psy = Math.min(c.psy, res.psy + r.paid.psy);
      if (r.paid.wheel !== undefined) {
        res.wheel = r.paid.wheel;
        res.spun = undefined;
      }
    }
    if (r.spent) {
      for (const tk of c.tokens ?? []) res.tok[tk.id] = Math.min(tk.max, (res.tok[tk.id] ?? 0) + (r.spent.tok[tk.id] ?? 0));
      const inv = items(c).map((i) => ({ ...i }));
      for (const one of r.spent.items) {
        const have = inv.find((i) => i.id === one.id);
        if (have) have.qty = Math.min(have.max, have.qty + 1);
        else inv.push({ ...one, qty: 1 });
      }
      patch.inv = { [c.id]: inv };
      const back = r.spent.used;
      patch.used = { [c.id]: (S.snap.used[c.id] ?? []).filter((id) => !back.includes(id)) };
    }
    patch.res = { [c.id]: res };
  }
  S.commit(patch);
}

/** PSY left for this action once the other pick (skill or bonus) is paid. */
function psyShort(c: Character, a: Ability, kind: "skill" | "bonus") {
  const { need } = psyCost(a);
  if (!need) return false;
  const otherId = kind === "skill" ? pick.bonus : pick.skill;
  const other = psyCost([...c.skills, ...c.bonus].find((x) => x.id === otherId));
  const left = S.snap.res[c.id].psy - (other.spend === "all" ? Infinity : other.spend);
  return left < need;
}

function endCombat() {
  if (!confirmEnd) {
    confirmEnd = true;
    render();
    setTimeout(() => {
      confirmEnd = false;
      render();
    }, 3000);
    return;
  }
  confirmEnd = false;
  const all = <T,>(v: T) => Object.fromEntries(CHARACTERS.map((c) => [c.id, v]));
  const enemies = S.snap.gm.enemies.map((e) => ({
    ...e,
    skills: e.skills.map((k) => ({ ...k, done: false })),
    reactions: e.reactions.map((k) => ({ ...k, done: false })),
  }));
  S.commit({
    turn: { ...S.snap.turn, round: 0, phase: "allies", activeId: null },
    used: all<string[]>([]),
    init: all<number | null>(null),
    ready: all(null),
    gm: { ...S.snap.gm, enemies },
  });
}

/** Outside their own turn: a player ticks their unused 1C reaction; the GM ticks and unticks anything. */
function canToggle(c: Character, used: boolean) {
  if (isGM()) return true;
  return !used && S.me?.id === c.id;
}

function toggleOnce(c: Character, a: Ability) {
  const list = S.snap.used[c.id] ?? [];
  const used = list.includes(a.id);
  if (!canToggle(c, used)) return;
  S.commit({ used: { [c.id]: used ? list.filter((x) => x !== a.id) : [...list, a.id] } });
}

function fireReaction(c: Character, a: Ability) {
  if (Date.now() < cooldownUntil) return;
  cooldownUntil = Date.now() + REACT_COOLDOWN;
  setTimeout(render, REACT_COOLDOWN + 50);
  const used = S.snap.used[c.id] ?? [];
  const patch: Patch = { react: { [c.id]: { id: a.id, at: Date.now() } } };
  if (a.once && !used.includes(a.id)) patch.used = { [c.id]: [...used, a.id] };
  S.commit(patch);
}

/** Notices reactions sent by anyone since last render. */
function trackReactions() {
  for (const c of CHARACTERS) {
    const r = S.snap.react[c.id];
    if (!r || seenReact[c.id] === r.at) continue;
    seenReact[c.id] = r.at;
    if (!reactReady) continue;
    fired[c.id] = { id: r.id, until: Date.now() + 5000 };
    setTimeout(render, 5050);
  }
  reactReady = true;
}

function togglePick(kind: "skill" | "bonus", id: string) {
  pick[kind] = pick[kind] === id ? null : id;
  render();
}

/** Ends the player's turn: spends 1C and items, then tells the GM they are ready. */
function confirmTurn(c: Character) {
  if (!pick.skill) return;
  const chosen = [...c.skills, ...c.bonus].filter((a) => a.id === pick.skill || a.id === pick.bonus);
  const used = S.snap.used[c.id] ?? [];
  const newUsed = [...used, ...chosen.filter((a) => a.once && !used.includes(a.id)).map((a) => a.id)];
  let inv = items(c);
  let tok = S.snap.res[c.id].tok;
  for (const a of chosen) {
    if (a.item) inv = spent(inv, a.item);
    if (a.token) tok = spentToken(tok, a.token, a.tokenAll);
  }
  if (pick.bonus?.startsWith("item:")) inv = spent(inv, pick.bonus.slice(5));
  const before = S.snap.res[c.id].tok;
  const itemIds = [...chosen.map((a) => a.item), pick.bonus?.startsWith("item:") ? pick.bonus.slice(5) : undefined];
  const cost = {
    used: newUsed.filter((id) => !used.includes(id)),
    tok: Object.fromEntries(Object.keys(before).map((id) => [id, before[id] - (tok[id] ?? 0)]).filter(([, n]) => (n as number) > 0)),
    items: itemIds.flatMap((id) => items(c).filter((i) => i.id === id && i.qty > 0)),
  };
  const patch: Patch = {
    used: { [c.id]: newUsed },
    inv: { [c.id]: inv },
    res: { [c.id]: { ...S.snap.res[c.id], tok } },
    ready: { [c.id]: { round: S.snap.turn.round, skill: pick.skill, bonus: pick.bonus, spent: cost } },
  };
  S.commit(patch);
}

/* ---------- pieces ---------- */

function headBtn(content: Node | string, title: string, fn: () => void) {
  const b = el("button", { className: "t-btn", title }, content);
  b.addEventListener("click", fn);
  return b;
}

function header() {
  const t = S.snap.turn;
  const label = t.round === 0 ? "Hors combat" : `Round ${t.round} · ${t.phase === "allies" ? "Alliés" : "Ennemis"}`;
  return el(
    "header",
    { className: "header" },
    el("h1", { textContent: S.me ? `${S.me.emoji} ${S.me.name}` : "All In One" }),
    el(
      "span",
      { className: "head-btns" },
      headBtn(icon("heart", "ico sm"), "Tracker", () => openTracker()),
      headBtn("📝", "Notes communes", () => openNotes()),
      isGM() && headBtn("👁", "MJ", () => openGm()),
    ),
    el("span", { className: `round ${t.round ? (t.phase === "enemies" ? "enemy" : "on") : ""}`, textContent: label }),
  );
}

function orderBar() {
  const t = S.snap.turn;
  const list = order();
  const activeIdx = list.findIndex((c) => c.id === t.activeId);
  const nodes: Node[] = [];
  list.forEach((c, i) => {
    let state = "next";
    if (t.round === 0) state = c.alwaysFirst || S.snap.init[c.id] != null ? "next" : "wait";
    else if (t.phase === "enemies" || (activeIdx !== -1 && i < activeIdx)) state = "done";
    else if (i === activeIdx) state = readyOf(c) ? "now ready" : "now";
    if (i > 0) nodes.push(el("span", { className: "arrow", textContent: "›" }));
    const jump = isGM() && t.round > 0;
    const chip = el(jump ? "button" : "span", { className: `chip ${state} ${S.me?.id === c.id ? "mine" : ""} ${jump ? "jump" : ""}`, textContent: initial(c), title: c.name });
    if (jump) chip.addEventListener("click", () => goToTurn(c));
    nodes.push(chip);
  });
  nodes.push(el("span", { className: "arrow", textContent: "›" }));
  nodes.push(
    el("span", { className: `chip enemy ${t.phase === "enemies" && t.round ? "now" : "next"}`, textContent: "E", title: "Phase ennemie" }),
  );
  return el("nav", { className: "order" }, ...nodes);
}

function itemBadge(i: Item | undefined) {
  return el("span", { className: `pill item ${i && i.qty > 0 ? "" : "out"}` }, icon("potion", "ico xxs"), i ? `${i.qty}/${i.max}` : "0");
}

function tokenBadge(c: Character, id: string) {
  const t = c.tokens?.find((x) => x.id === id);
  const n = S.snap.res[c.id].tok[id] ?? 0;
  return el("span", { className: `pill item ${n > 0 ? "" : "out"}` }, icon((t?.icon ?? "potion") as IconName, "ico xxs"), `${n}/${t?.max ?? 0}`);
}

function abilityRow(c: Character, a: Ability, kind: "skill" | "bonus" | "react") {
  const used = !!a.once && (S.snap.used[c.id] ?? []).includes(a.id);
  const item = linkedItem(S, c.id, a);
  const empty = (!!a.item && !(item && item.qty > 0)) || (!!a.token && !(S.snap.res[c.id].tok[a.token] > 0));
  const ready = readyOf(c);
  const choosing = kind !== "react" && picking(c);
  const short =
    choosing && pick[kind as "skill" | "bonus"] !== a.id && (psyShort(c, a, kind as "skill" | "bonus") || (a.wheel !== undefined && spunNow(c)));
  const picked = choosing ? pick[kind as "skill" | "bonus"] === a.id : !!ready && (ready.skill === a.id || ready.bonus === a.id);

  const cooling = kind === "react" && Date.now() < cooldownUntil;
  const flash = kind === "react" && fired[c.id]?.id === a.id && fired[c.id].until > Date.now();
  let onClick: (() => void) | null = null;
  if (choosing && !used && !empty && !short) onClick = () => togglePick(kind as "skill" | "bonus", a.id);
  else if (kind === "react" && !isGM() && S.me?.id === c.id && !used && !cooling) onClick = () => fireReaction(c, a);
  else if (!choosing && a.once && isGM()) onClick = () => toggleOnce(c, a);

  const showCheck = choosing || !!a.once;
  const row = el(
    onClick ? "button" : "div",
    {
      className: `ability ${a.once ? "once" : ""} ${used ? "used" : ""} ${empty || short ? "no-item" : ""} ${onClick ? "clickable" : ""} ${picked ? "picked" : ""} ${choosing ? "radio" : ""} ${flash ? "fired" : ""} ${cooling && S.me?.id === c.id ? "cooling" : ""}`,
    },
    showCheck && el("span", { className: "check", textContent: choosing ? (picked ? "●" : "") : used ? "✓" : "" }),
    a.element && el("span", { className: `el-orb el-${a.element}` }, el("span", { className: "el-emo", textContent: ELEMENT_EMOJI[a.element] })),
    el(
      "span",
      { className: "ability-main" },
      el("span", { className: "ability-name", textContent: a.name }),
      a.note && el("span", { className: "ability-note", textContent: a.note }),
    ),
    el(
      "span",
      { className: "ability-tags" },
      a.base && el("span", { className: "pill base", textContent: "Défaut" }),
      a.cost && el("span", { className: "pill cost", textContent: a.cost }),
      a.item && itemBadge(item),
      a.token && tokenBadge(c, a.token),
      a.once && el("span", { className: "pill once", textContent: used ? "Utilisé" : "1C" }),
    ),
  );
  if (onClick) row.addEventListener("click", onClick);
  return row;
}

function inventoryRow(c: Character) {
  const choosing = picking(c);
  const ready = readyOf(c);
  const chosenId = choosing ? pick.bonus : ready?.bonus;
  const chosen = chosenId?.startsWith("item:") ? items(c).find((i) => `item:${i.id}` === chosenId) : undefined;
  const pickedName = chosen?.name ?? (chosenId?.startsWith("item:") ? "Objet" : null);
  const b = el(
    "button",
    { className: `ability clickable inv-row ${pickedName ? "picked" : ""} ${choosing ? "radio" : ""}` },
    choosing && el("span", { className: "check", textContent: pickedName ? "●" : "" }),
    icon("bag", "ico sm"),
    el(
      "span",
      { className: "ability-main" },
      el("span", { className: "ability-name", textContent: "Inventaire" }),
      pickedName && el("span", { className: "ability-note", textContent: pickedName }),
    ),
    el("span", { className: "ability-tags" }, el("span", { className: "pill base", textContent: String(freeItems(c).length) })),
  );
  b.addEventListener("click", () => {
    invOpen = true;
    render();
  });
  return b;
}

function inventoryOverlay(c: Character) {
  const close = el("button", { className: "t-btn", textContent: "✕", title: "Fermer" });
  close.addEventListener("click", () => {
    invOpen = false;
    render();
  });
  const choosing = picking(c);
  const list = freeItems(c);
  return el(
    "div",
    { className: "overlay" },
    el(
      "div",
      { className: "overlay-card" },
      el("div", { className: "sheet-head" }, icon("bag", "ico"), el("h2", { textContent: "Inventaire" }), close),
      list.length
        ? el(
            "div",
            { className: "abilities sec-bonus" },
            ...list.map((i) => {
              const picked = pick.bonus === `item:${i.id}`;
              const row = el(
                choosing ? "button" : "div",
                { className: `ability ${choosing ? "clickable radio" : ""} ${picked ? "picked" : ""}` },
                choosing && el("span", { className: "check", textContent: picked ? "●" : "" }),
                el("span", { className: "ability-main" }, el("span", { className: "ability-name", textContent: i.name })),
                el("span", { className: "pill base", textContent: `×${i.qty}` }),
              );
              if (choosing)
                row.addEventListener("click", () => {
                  pick.bonus = picked ? null : `item:${i.id}`;
                  invOpen = false;
                  render();
                });
              return row;
            }),
          )
        : el("p", { className: "empty", textContent: "—" }),
    ),
  );
}

function section(title: string, cls: string, ...rows: Node[]) {
  return el("section", { className: `section ${cls}` }, el("h3", { textContent: title }), el("div", { className: "abilities" }, ...rows));
}

function damage(c: Character) {
  const d = c.damage;
  return el(
    "section",
    { className: "section" },
    el("h3", { textContent: "Dégâts" }),
    el(
      "div",
      { className: "damage" },
      el("div", { className: "dmg base" }, el("span", { className: "dmg-label", textContent: "Base ⚔️" }), el("strong", { textContent: d.base })),
      el(
        "div",
        { className: "dmg bonus" },
        el("span", { className: "dmg-label", textContent: "Bonus 🎲" }),
        el("strong", { textContent: d.bonus }),
        d.bonusNote && el("span", { className: "dmg-note", textContent: d.bonusNote }),
      ),
    ),
    d.tiers &&
      el(
        "div",
        { className: "tiers" },
        ...d.tiers.map(([r, dice]) => el("span", { className: "tier" }, el("small", { textContent: r }), el("strong", { textContent: dice }))),
      ),
  );
}

function sheet(c: Character) {
  const mine = S.me?.id === c.id;
  const nameLink = el("h2", { className: "name-link", textContent: c.name, title: "Fiche" });
  nameLink.addEventListener("click", () => openSheet(c.id));
  return el(
    "article",
    { className: `sheet ${mine ? "mine" : ""}` },
    el(
      "div",
      { className: "sheet-head" },
      el("span", { className: "avatar", textContent: c.emoji }),
      nameLink,
      mine && !readyOf(c) && el("span", { className: "tag you", textContent: "C'est ton tour !" }),
      readyOf(c) && el("span", { className: "tag ok", textContent: "Prêt ✓" }),
    ),
    section("Compétences", "sec-skill", ...grouped(c, c.skills, (a) => abilityRow(c, a, "skill"))),
    section("Actions bonus", "sec-bonus", ...grouped(c, c.bonus, (a) => abilityRow(c, a, "bonus")), inventoryRow(c)),
    damage(c),
  );
}

function reactions() {
  return el(
    "article",
    { className: "reactions sec-react" },
    el("div", { className: "react-title" }, el("h2", { textContent: "🪃 Réactions" })),
    ...CHARACTERS.map((c) => {
      const name = el("h3", { className: "name-link", textContent: `${c.emoji} ${c.name}`, title: "Fiche" });
      name.addEventListener("click", () => openSheet(c.id));
      return el(
        "div",
        { className: `react-block ${S.me?.id === c.id ? "mine" : ""}` },
        name,
        el("div", { className: "abilities" }, ...c.reactions.map((a) => abilityRow(c, a, "react"))),
      );
    }),
  );
}

function setup() {
  const rows = CHARACTERS.map((c) => {
    const v = S.snap.init[c.id];
    let field: Node;
    if (c.alwaysFirst) field = el("span", { className: "pill first", textContent: "Toujours 1er" });
    else if (isGM()) {
      const input = el("input", {
        className: "init-input",
        inputMode: "numeric",
        placeholder: "—",
        value: v == null ? "" : String(v),
        title: "Initiative",
      });
      input.dataset.fk = `init-${c.id}`;
      input.addEventListener("input", () => setInitiative(c.id, input.value));
      field = input;
    } else if (S.me?.id === c.id && v == null) {
      const roll = el("button", { className: "btn primary roll", textContent: "🎲 Initiative" });
      roll.addEventListener("click", () => S.commit({ init: { [c.id]: rollD20() } }));
      field = roll;
    } else field = el("span", { className: `init-val ${v == null ? "none" : ""}`, textContent: v == null ? "—" : `🎲 ${v}` });
    return el(
      "li",
      { className: `init-row ${S.me?.id === c.id ? "mine" : ""}` },
      el("span", { className: "avatar sm", textContent: c.emoji }),
      el("span", { className: "init-name", textContent: c.name }),
      field,
    );
  });
  return el("section", { className: "setup" }, el("h3", { textContent: "Initiative" }), el("ol", { className: "init-list" }, ...rows));
}

function footer() {
  const t = S.snap.turn;
  const list = order();
  let label = "Lancer le combat ▶";
  if (t.round > 0) {
    if (t.phase === "enemies") label = "Round suivant ▶";
    else if (list.findIndex((c) => c.id === t.activeId) >= list.length - 1) label = "Phase ennemie ▶";
    else label = "Suivant ▶";
  }
  const active = byId(t.activeId);
  const ready = active && readyOf(active);
  const nextBtn = el("button", { className: `btn primary ${ready ? "ok" : ""}`, textContent: ready ? `✓ ${active.name} · ${label}` : label });
  nextBtn.addEventListener("click", next);
  const end = el("button", {
    className: `btn ghost ${confirmEnd ? "danger" : ""}`,
    disabled: t.round === 0,
    textContent: confirmEnd ? "Confirmer ?" : "Fin du combat",
  });
  end.addEventListener("click", endCombat);
  return el("footer", { className: "footer" }, el("div", { className: "row" }, end, nextBtn));
}

/** The active player's own footer: confirms their turn. */
function playerFooter(c: Character) {
  if (readyOf(c)) return el("footer", { className: "footer" }, el("div", { className: "ready-banner", textContent: "✓ Prêt" }));
  const b = el("button", { className: "btn primary", textContent: "Confirmer", disabled: !pick.skill });
  b.addEventListener("click", () => confirmTurn(c));
  return el("footer", { className: "footer" }, el("div", { className: "row" }, b));
}

/* ---------- render ---------- */

function render() {
  turnSoundFor(S.snap.turn);
  actionSoundsFor(S.snap.ready);
  trackReactions();
  const t = S.snap.turn;
  if (pick.key !== turnKey()) pick = { key: turnKey(), skill: null, bonus: null };
  const active = t.round > 0 && t.phase === "allies" ? byId(t.activeId) : undefined;
  let body: Node;
  if (t.round === 0) body = setup();
  else if (t.phase === "enemies") body = reactions();
  else body = active ? sheet(active) : el("div");
  if (!active) invOpen = false;

  let foot: Node = el("div");
  if (isGM()) foot = footer();
  else if (active && S.me?.id === active.id) foot = playerFooter(active);

  // Keep focus (GM typing initiatives) across re-renders caused by other players.
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.fk;
  app.replaceChildren(
    header(),
    orderBar(),
    el("main", { className: "content" }, body, active && invOpen && inventoryOverlay(active)),
    foot,
  );
  if (focused) {
    const f = app.querySelector<HTMLInputElement>(`[data-fk="${focused}"]`);
    if (f) {
      f.focus();
      f.setSelectionRange(f.value.length, f.value.length);
    }
  }
}

startSession(() => render()).then((session) => {
  S = session;
  render();
});
