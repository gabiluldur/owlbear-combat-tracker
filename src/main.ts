import "./style.css";
import { CHARACTERS, type Ability, type Character } from "./data";
import { usable, useItem } from "./inventory";
import { openSheet, openTracker } from "./popovers";
import { startSession, type Session } from "./session";
import { confirmButton, el, icon } from "./ui";

const app = document.getElementById("app")!;
let S: Session;
let confirmEnd = false;
let invOpen: string | null = null; // character whose inventory overlay is open

const isGM = () => S.isGM;
const byId = (id: string | null) => CHARACTERS.find((c) => c.id === id);

/** Ally order: "always first" characters, then lowest initiative first; ties keep sheet order. */
function order(): Character[] {
  const init = S.snap.turn.initiative;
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

/* ---------- actions ---------- */

function setInitiative(id: string, raw: string) {
  const n = parseInt(raw, 10);
  const initiative = { ...S.snap.turn.initiative, [id]: Number.isFinite(n) ? n : null };
  // No redraw: keeps the cursor in place while the GM tabs through the fields.
  S.commit({ turn: { ...S.snap.turn, initiative } }, false);
}

function next() {
  const t = S.snap.turn;
  const list = order();
  if (t.round === 0) {
    S.commit({ turn: { ...t, round: 1, phase: "allies", activeId: list[0].id } });
  } else if (t.phase === "allies") {
    const idx = list.findIndex((c) => c.id === t.activeId);
    if (idx >= list.length - 1) S.commit({ turn: { ...t, phase: "enemies", activeId: null } });
    else S.commit({ turn: { ...t, activeId: list[idx + 1].id } });
  } else {
    S.commit({ turn: { ...t, round: t.round + 1, phase: "allies", activeId: list[0].id } });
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
  S.commit({ turn: { ...S.snap.turn, round: 0, phase: "allies", activeId: null }, used });
}

/** The character's player can tick an unused 1C; the GM can tick and untick anything. */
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

/* ---------- pieces ---------- */

function header() {
  const t = S.snap.turn;
  const label = t.round === 0 ? "Hors combat" : `Round ${t.round} · ${t.phase === "allies" ? "Alliés" : "Ennemis"}`;
  return el(
    "header",
    { className: "header" },
    el("h1", { textContent: S.me ? `${S.me.emoji} ${S.me.name}` : "Tour par tour" }),
    trackerButton(),
    el("span", { className: `round ${t.round ? (t.phase === "enemies" ? "enemy" : "on") : ""}`, textContent: label }),
  );
}

function trackerButton() {
  const b = el("button", { className: "t-btn ico-btn", title: "Tracker" }, icon("heart", "ico sm"));
  b.addEventListener("click", () => openTracker());
  return b;
}

/** A character name that opens their sheet. */
function nameLink(c: Character, tag: "h2" | "h3", text = c.name) {
  const n = el(tag, { className: "name-link", textContent: text, title: "Fiche" });
  n.addEventListener("click", () => openSheet(c.id));
  return n;
}

function inventoryRow(c: Character) {
  const count = (S.snap.inv[c.id] ?? []).filter(usable).length;
  const b = el(
    "button",
    { className: "inv-btn", title: "Inventaire" },
    icon("bag", "ico sm"),
    "Inventaire",
    el("span", { className: "inv-count", textContent: String(count) }),
  );
  b.addEventListener("click", () => {
    invOpen = c.id;
    render();
  });
  return b;
}

function inventoryOverlay(c: Character) {
  const close = el("button", { className: "t-btn", textContent: "✕", title: "Fermer" });
  close.addEventListener("click", () => {
    invOpen = null;
    render();
  });
  const items = (S.snap.inv[c.id] ?? []).filter(usable);
  return el(
    "div",
    { className: "overlay" },
    el(
      "div",
      { className: "overlay-card" },
      el("div", { className: "sheet-head" }, icon("bag", "ico"), el("h2", { textContent: "Inventaire" }), close),
      items.length
        ? el(
            "div",
            { className: "abilities" },
            ...items.map((i) =>
              el(
                "div",
                { className: "ability" },
                el("span", { className: "ability-main" }, el("span", { className: "ability-name", textContent: i.name })),
                el("span", { className: "pill base", textContent: `×${i.qty}` }),
                S.canEdit(c.id) && confirmButton(`use-${i.id}`, "Utiliser", () => useItem(S, c.id, i.id), render, "mini primary"),
              ),
            ),
          )
        : el("p", { className: "empty", textContent: "Rien d'utilisable" }),
    ),
  );
}

function orderBar() {
  const t = S.snap.turn;
  const list = order();
  const activeIdx = list.findIndex((c) => c.id === t.activeId);
  const chips = list.map((c, i) => {
    const state =
      t.phase === "enemies" || (activeIdx !== -1 && i < activeIdx) ? "done" : i === activeIdx ? "now" : "next";
    return el("span", {
      className: `chip ${state} ${S.me?.id === c.id ? "mine" : ""}`,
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
  const used = !!a.once && (S.snap.used[c.id] ?? []).includes(a.id);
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
  const mine = S.me?.id === c.id;
  return el(
    "article",
    { className: `sheet ${mine ? "mine" : ""}` },
    el(
      "div",
      { className: "sheet-head" },
      el("span", { className: "avatar", textContent: c.emoji }),
      nameLink(c, "h2"),
      mine && el("span", { className: "tag you", textContent: "C'est ton tour !" }),
    ),
    section("Compétences", c, c.skills),
    el(
      "section",
      { className: "section" },
      el("div", { className: "section-head" }, el("h3", { textContent: "Actions bonus" }), inventoryRow(c)),
      el("div", { className: "abilities" }, ...c.bonus.map((a) => abilityRow(c, a))),
    ),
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
    ),
    ...CHARACTERS.map((c) =>
      el(
        "div",
        { className: `react-block ${S.me?.id === c.id ? "mine" : ""}` },
        nameLink(c, "h3", `${c.emoji} ${c.name}`),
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
      el("p", { textContent: "En attente du combat" }),
    );
  }
  return el(
    "section",
    { className: "setup" },
    el("h3", { textContent: "Initiative" }),
    el(
      "ol",
      { className: "init-list" },
      ...list.map((c) => {
        const field = c.alwaysFirst
          ? el("span", { className: "pill first", textContent: "Toujours 1er" })
          : (() => {
              const v = S.snap.turn.initiative[c.id];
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
  const t = S.snap.turn;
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
  const t = S.snap.turn;
  let body: Node;
  if (t.round === 0) body = setup();
  else if (t.phase === "enemies") body = reactions();
  else body = byId(t.activeId) ? sheet(byId(t.activeId)!) : el("div");
  const inv = invOpen && t.phase === "allies" && invOpen === t.activeId ? byId(invOpen) : undefined;
  if (!inv) invOpen = null;

  app.replaceChildren(
    header(),
    t.round > 0 ? orderBar() : el("div"),
    el("main", { className: "content" }, body, inv && inventoryOverlay(inv)),
    isGM() ? footer() : el("div"),
  );
}

startSession(() => render()).then((session) => {
  S = session;
  render();
});
