import "./style.css";
import { CHARACTERS, GROUP_MAX, type Ability } from "./data";
import { closeSheet } from "./popovers";
import { startSession, type Session } from "./session";
import { el, icon } from "./ui";

const app = document.getElementById("app")!;
let c = CHARACTERS.find((x) => x.id === new URLSearchParams(location.search).get("c")) ?? CHARACTERS[0];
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

/** One line of the sheet: label, bar scaled to the group's best, value. */
function sbRow(label: string, value: number, max: number, kind: string, text: string, ico?: HTMLElement) {
  const fill = el("span", { className: "fill" });
  fill.style.width = `${Math.min(100, (value / max) * 100)}%`;
  return el(
    "div",
    { className: "sb-row" },
    el("span", { className: "sb-label" }, ico, label),
    el("span", { className: `bar ${kind}` }, fill),
    el("strong", { textContent: text }),
  );
}


const emo = (e: string) => el("span", { className: "sb-emo", textContent: e });

/** Title that doubles as a menu to open another character's sheet. */
function switcher() {
  const sel = el(
    "select",
    { className: "sheet-select" },
    ...CHARACTERS.map((o) => el("option", { value: o.id, textContent: o.name, selected: o.id === c.id })),
  );
  sel.addEventListener("change", () => {
    c = CHARACTERS.find((x) => x.id === sel.value) ?? c;
    render();
    window.scrollTo(0, 0);
  });
  return sel;
}

function render() {
  const close = el("button", { className: "t-btn", textContent: "✕", title: "Fermer" });
  close.addEventListener("click", closeSheet);
  const inv = s.snap.inv[c.id] ?? [];
  app.replaceChildren(
    el(
      "div",
      { className: "sheet-page" },
      el("div", { className: "sheet-head" }, el("span", { className: "avatar", textContent: c.emoji }), switcher(), close),
      el(
        "div",
        { className: "sheet-bars" },
        sbRow("PV", c.hp, GROUP_MAX.hp, "hp", String(c.hp), icon("heart", "ico xs")),
        sbRow("PSY", c.psy, GROUP_MAX.psy, "psy", String(c.psy), icon("psy", "ico xs")),
        c.rage ? sbRow("Rage", c.rage, c.rage, "rage", String(c.rage), icon("rage", "ico xs")) : null,
        el("div", { className: "sb-sep" }),
        sbRow("Physique", c.attrs.physique, 100, "attr", `${c.attrs.physique}%`, emo("💪")),
        sbRow("Mental", c.attrs.mental, 100, "attr", `${c.attrs.mental}%`, emo("🧠")),
        sbRow("Social", c.attrs.social, 100, "attr", `${c.attrs.social}%`, emo("🦚")),
      ),
      el("section", { className: "section" }, el("h3", { textContent: "Avantages" }), chips(c.advantages)),
      el("section", { className: "section" }, el("h3", { textContent: "Difficultés" }), chips(c.difficulties, "bad")),
      el("section", { className: "section" }, el("h3", { textContent: "Équipement" }), chips([...(c.tokens ?? []).map((t) => t.name), ...inv.filter((i) => i.fixed).map((i) => i.name)])),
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
