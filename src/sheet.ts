import "./style.css";
import { CHARACTERS, type Ability } from "./data";
import { closeSheet } from "./popovers";
import { startSession, type Session } from "./session";
import { el, icon } from "./ui";

const app = document.getElementById("app")!;
const c = CHARACTERS.find((x) => x.id === new URLSearchParams(location.search).get("c")) ?? CHARACTERS[0];
let s: Session;

const chips = (items: string[], cls = "") =>
  el("div", { className: "chips" }, ...items.map((t) => el("span", { className: `chip-txt ${cls}`, textContent: t })));

function abilities(title: string, cls: string, items: Ability[]) {
  return el(
    "section",
    { className: `section ${cls}` },
    el("h3", { textContent: title }),
    el(
      "div",
      { className: "abilities" },
      ...items.map((a) =>
        el(
          "div",
          { className: "ability" },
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
            a.once && el("span", { className: "pill once", textContent: "1C" }),
          ),
        ),
      ),
    ),
  );
}

function stat(label: string, value: string, ico?: HTMLElement) {
  return el("div", { className: "stat" }, ico, el("span", { className: "dmg-label", textContent: label }), el("strong", { textContent: value }));
}

function render() {
  const close = el("button", { className: "t-btn", textContent: "✕", title: "Fermer" });
  close.addEventListener("click", closeSheet);
  const inv = s.snap.inv[c.id] ?? [];
  app.replaceChildren(
    el(
      "div",
      { className: "sheet-page" },
      el("div", { className: "sheet-head" }, el("span", { className: "avatar", textContent: c.emoji }), el("h2", { textContent: c.name }), close),
      el(
        "div",
        { className: "stats" },
        stat("PV", String(c.hp), icon("heart", "ico sm")),
        stat("PSY", String(c.psy), icon("psy", "ico sm")),
        c.rage ? stat("Rage", String(c.rage), icon("rage", "ico sm")) : null,
      ),
      el(
        "div",
        { className: "stats" },
        stat("Physique 💪", `${c.attrs.physique}%`),
        stat("Mental 🧠", `${c.attrs.mental}%`),
        stat("Social 🦚", `${c.attrs.social}%`),
      ),
      el("section", { className: "section" }, el("h3", { textContent: "Avantages" }), chips(c.advantages)),
      el("section", { className: "section" }, el("h3", { textContent: "Difficultés" }), chips(c.difficulties, "bad")),
      el("section", { className: "section" }, el("h3", { textContent: "Équipement" }), chips(inv.filter((i) => i.kind !== "conso").map((i) => i.name))),
      abilities("Compétences", "sec-skill", c.skills),
      abilities("Actions bonus", "sec-bonus", c.bonus),
      abilities("Réactions", "sec-react", c.reactions),
      el(
        "section",
        { className: "section" },
        el("h3", { textContent: "Dégâts" }),
        el(
          "div",
          { className: "damage" },
          el("div", { className: "dmg base" }, el("span", { className: "dmg-label", textContent: "Base ⚔️" }), el("strong", { textContent: c.damage.base })),
          el(
            "div",
            { className: "dmg bonus" },
            el("span", { className: "dmg-label", textContent: "Bonus 🎲" }),
            el("strong", { textContent: c.damage.bonus }),
            c.damage.bonusNote && el("span", { className: "dmg-note", textContent: c.damage.bonusNote }),
          ),
        ),
        c.damage.tiers &&
          el(
            "div",
            { className: "tiers" },
            ...c.damage.tiers.map(([r, d]) => el("span", { className: "tier" }, el("small", { textContent: r }), el("strong", { textContent: d }))),
          ),
      ),
    ),
  );
}

startSession(() => render()).then((session) => {
  s = session;
  render();
});
