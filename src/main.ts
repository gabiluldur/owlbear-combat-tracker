import "./style.css";
import { CHARACTERS, characterForPlayer, type Ability, type Character } from "./data";
import { createStore, emptyTurn, type Patch, type Snapshot, type Store } from "./store";

const app = document.getElementById("app")!;
let store: Store;
let snap: Snapshot = { turn: emptyTurn(), used: {} };
let me: Character | undefined;
let confirmEnd = false;

/* ---------- helpers ---------- */

type Child = Node | string | null | false | undefined;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of children) if (c) node.append(c);
  return node;
}

const isGM = () => store.role === "GM";
const byId = (id: string | null) => CHARACTERS.find((c) => c.id === id);

/** Ally order: "always first" characters, then lowest initiative first; ties keep sheet order. */
function order(): Character[] {
  const init = snap.turn.initiative;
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

async function commit(patch: Patch, redraw = true) {
  snap = {
    turn: patch.turn ?? snap.turn,
    used: { ...snap.used, ...(patch.used ?? {}) },
  };
  if (redraw) render();
  await store.save(patch);
}

/* ---------- actions ---------- */

function setInitiative(id: string, raw: string) {
  const n = parseInt(raw, 10);
  const initiative = { ...snap.turn.initiative, [id]: Number.isFinite(n) ? n : null };
  // No redraw: keeps the cursor in place while the GM tabs through the fields.
  commit({ turn: { ...snap.turn, initiative } }, false);
}

function next() {
  const t = snap.turn;
  const list = order();
  if (t.round === 0) {
    commit({ turn: { ...t, round: 1, phase: "allies", activeId: list[0].id } });
  } else if (t.phase === "allies") {
    const idx = list.findIndex((c) => c.id === t.activeId);
    if (idx >= list.length - 1) commit({ turn: { ...t, phase: "enemies", activeId: null } });
    else commit({ turn: { ...t, activeId: list[idx + 1].id } });
  } else {
    commit({ turn: { ...t, round: t.round + 1, phase: "allies", activeId: list[0].id } });
  }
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
  const used = Object.fromEntries(CHARACTERS.map((c) => [c.id, [] as string[]]));
  commit({ turn: { ...snap.turn, round: 0, phase: "allies", activeId: null }, used });
}

/** The character's player can tick an unused 1C; the GM can tick and untick anything. */
function canToggle(c: Character, used: boolean) {
  if (isGM()) return true;
  return !used && me?.id === c.id;
}

function toggleOnce(c: Character, a: Ability) {
  const list = snap.used[c.id] ?? [];
  const used = list.includes(a.id);
  if (!canToggle(c, used)) return;
  commit({ used: { [c.id]: used ? list.filter((x) => x !== a.id) : [...list, a.id] } });
}

/* ---------- pieces ---------- */

function header() {
  const t = snap.turn;
  const label = t.round === 0 ? "Hors combat" : `Round ${t.round} · ${t.phase === "allies" ? "Alliés" : "Ennemis"}`;
  const sub = isGM() ? "Vue MJ" : me ? `Joueur · ${me.name}` : `Spectateur · ${store.playerName}`;
  return el(
    "header",
    { className: "header" },
    el("div", {}, el("h1", { textContent: "Tour par tour" }), el("p", { className: "sub", textContent: sub })),
    el("span", { className: `round ${t.round ? (t.phase === "enemies" ? "enemy" : "on") : ""}`, textContent: label }),
  );
}

function orderBar() {
  const t = snap.turn;
  const list = order();
  const activeIdx = list.findIndex((c) => c.id === t.activeId);
  const chips = list.map((c, i) => {
    const state =
      t.phase === "enemies" || (activeIdx !== -1 && i < activeIdx) ? "done" : i === activeIdx ? "now" : "next";
    return el("span", {
      className: `chip ${state} ${me?.id === c.id ? "mine" : ""}`,
      textContent: initial(c),
      title: c.name,
    });
  });
  const enemy = el("span", {
    className: `chip enemy ${t.phase === "enemies" ? "now" : "next"}`,
    textContent: "E",
    title: "Phase ennemie",
  });
  return el("nav", { className: "order" }, ...chips, el("span", { className: "sep" }), enemy);
}

function abilityRow(c: Character, a: Ability) {
  const used = !!a.once && (snap.used[c.id] ?? []).includes(a.id);
  const clickable = !!a.once && canToggle(c, used);
  const row = el(
    clickable ? "button" : "div",
    { className: `ability ${a.once ? "once" : ""} ${used ? "used" : ""} ${clickable ? "clickable" : ""}` },
    a.once && el("span", { className: "check", textContent: used ? "✓" : "" }),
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
      a.once && el("span", { className: "pill once", textContent: used ? "Utilisé" : "1C" }),
    ),
  );
  if (clickable) {
    row.title = used ? "Annuler (MJ)" : "Utiliser (1 fois par combat)";
    row.addEventListener("click", () => toggleOnce(c, a));
  }
  return row;
}

function section(title: string, c: Character, items: Ability[]) {
  return el(
    "section",
    { className: "section" },
    el("h3", { textContent: title }),
    el("div", { className: "abilities" }, ...items.map((a) => abilityRow(c, a))),
  );
}

function sheet(c: Character) {
  const mine = me?.id === c.id;
  return el(
    "article",
    { className: `sheet ${mine ? "mine" : ""}` },
    el(
      "div",
      { className: "sheet-head" },
      el("span", { className: "avatar", textContent: c.emoji }),
      el("h2", { textContent: c.name }),
      mine && el("span", { className: "tag you", textContent: "C'est ton tour !" }),
    ),
    section("Compétences", c, c.skills),
    section("Actions bonus", c, c.bonus),
    el(
      "section",
      { className: "section" },
      el("h3", { textContent: "Dégâts" }),
      el(
        "div",
        { className: "damage" },
        el("div", { className: "dmg" }, el("span", { className: "dmg-label", textContent: "Base ⚔️" }), el("strong", { textContent: c.damage.base })),
        el(
          "div",
          { className: "dmg" },
          el("span", { className: "dmg-label", textContent: "Bonus 🎲" }),
          el("strong", { textContent: c.damage.bonus }),
          c.damage.bonusNote && el("span", { className: "dmg-note", textContent: c.damage.bonusNote }),
        ),
      ),
    ),
  );
}

function reactions() {
  return el(
    "article",
    { className: "reactions" },
    el(
      "div",
      { className: "react-title" },
      el("h2", { textContent: "🪃 Réactions" }),
      el("span", { className: "hint", textContent: "si leur condition se déclenche" }),
    ),
    ...CHARACTERS.map((c) =>
      el(
        "div",
        { className: `react-block ${me?.id === c.id ? "mine" : ""}` },
        el("h3", { textContent: `${c.emoji} ${c.name}` }),
        el("div", { className: "abilities" }, ...c.reactions.map((a) => abilityRow(c, a))),
      ),
    ),
  );
}

function setup() {
  const list = CHARACTERS; // fixed order while typing; the real order shows once combat starts
  if (!isGM()) {
    return el(
      "div",
      { className: "empty" },
      el("p", { textContent: "Le combat n'a pas encore commencé." }),
      el("p", { className: "hint", textContent: "Ta fiche s'affichera ici quand ce sera ton tour." }),
    );
  }
  return el(
    "section",
    { className: "setup" },
    el("h3", { textContent: "Initiative" }),
    el("p", { className: "hint", textContent: "La plus basse joue en premier. Entrée ou Tab pour valider." }),
    el(
      "ol",
      { className: "init-list" },
      ...list.map((c) => {
        const field = c.alwaysFirst
          ? el("span", { className: "pill first", textContent: "Toujours 1er" })
          : (() => {
              const v = snap.turn.initiative[c.id];
              const input = el("input", {
                className: "init-input",
                inputMode: "numeric",
                placeholder: "—",
                value: v == null ? "" : String(v),
                title: "Initiative",
              });
              input.addEventListener("change", () => setInitiative(c.id, input.value));
              return input;
            })();
        return el(
          "li",
          { className: "init-row" },
          el("span", { className: "avatar sm", textContent: c.emoji }),
          el("span", { className: "init-name", textContent: c.name }),
          field,
        );
      }),
    ),
  );
}

function footer() {
  const t = snap.turn;
  const list = order();
  let label = "Lancer le combat ▶";
  if (t.round > 0) {
    if (t.phase === "enemies") label = "Round suivant ▶";
    else if (list.findIndex((c) => c.id === t.activeId) >= list.length - 1) label = "Phase ennemie ▶";
    else label = "Suivant ▶";
  }
  const nextBtn = el("button", { className: "btn primary", textContent: label });
  nextBtn.addEventListener("click", next);
  const end = el("button", {
    className: `btn ghost ${confirmEnd ? "danger" : ""}`,
    disabled: t.round === 0,
    textContent: confirmEnd ? "Confirmer ?" : "Fin du combat",
    title: "Remet les 1C à zéro",
  });
  end.addEventListener("click", endCombat);
  return el("footer", { className: "footer" }, el("div", { className: "row" }, end, nextBtn));
}

/* ---------- render ---------- */

function render() {
  const t = snap.turn;
  let body: Node;
  if (t.round === 0) body = setup();
  else if (t.phase === "enemies") body = reactions();
  else body = byId(t.activeId) ? sheet(byId(t.activeId)!) : el("div");

  app.replaceChildren(
    header(),
    t.round > 0 ? orderBar() : el("div"),
    el("main", { className: "content" }, body),
    isGM() ? footer() : el("div"),
  );
}

createStore().then(async (s) => {
  store = s;
  me = isGM() ? undefined : characterForPlayer(store.playerName);
  snap = await store.load();
  render();
  store.subscribe((incoming) => {
    if (JSON.stringify(incoming) === JSON.stringify(snap)) return; // own echo
    snap = incoming;
    render();
  });
});
