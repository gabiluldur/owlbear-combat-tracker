// Combat sheets, transcribed from the "JDR 5 Joueurs STATS" Google Sheet (Fiche Personnage).
// Only what matters in combat.

export interface Ability {
  id: string;
  name: string;
  /** Cost shown next to the name, e.g. "PSY 5". */
  cost?: string;
  /** Short effect / note shown under the name. */
  note?: string;
  /** Usable once per combat ("1C" in the sheet). */
  once?: boolean;
  /** Default skill (always available, no cost). */
  base?: boolean;
  /** Shown under a small heading, e.g. the item the action comes from ("Flûte"). */
  group?: string;
  /** Position on Akane's drum wheel (0–2): only the drums of the current position are offered. */
  wheel?: number;
  /** Spirit element, shown with its animated emoji. */
  element?: Element;
  /** Inventory item spent when the action is confirmed. */
  item?: string;
  /** Permanent token spent when the action is confirmed (Fiole, Flûte, Saké). */
  token?: string;
  /** Empties the token instead of spending one. */
  tokenAll?: boolean;
}

export type Element = "air" | "terre" | "feu" | "eau" | "foudre" | "ancestral";
export const ELEMENT_EMOJI: Record<Element, string> = { air: "🌪️", terre: "🪨", feu: "🔥", eau: "🌊", foudre: "⚡", ancestral: "🪶" };
/** Akane's wheel: one pair of spirits per position. */
export const WHEEL: [Element, Element][] = [["air", "terre"], ["feu", "eau"], ["foudre", "ancestral"]];

export type ItemKind = "objet" | "conso" | "recharge";

/** Inventory entry. objet = kept; conso = disappears at 0; recharge = stays at 0, can be refilled. */
export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  qty: number;
  max: number;
  /** Starting equipment from the sheet: cannot be deleted. */
  fixed?: boolean;
}

export type TokenIcon = "nectar" | "sake" | "flute";

/** Permanent counter shown with its own icons, like rage (Fiole de nectar, Flûte, Saké). */
export interface Token {
  id: string;
  name: string;
  icon: TokenIcon;
  max: number;
}

export interface Character {
  id: string;
  name: string;
  emoji: string;
  hp: number;
  psy: number;
  /** Max rage level, only for characters that have rage. */
  rage?: number;
  tokens?: Token[];
  attrs: { physique: number; mental: number; social: number };
  advantages: string[];
  difficulties: string[];
  /** Starting inventory, used until the room has its own. */
  inventory: Item[];
  /** Always plays first in the ally phase, whatever the roll. */
  alwaysFirst?: boolean;
  skills: Ability[];
  bonus: Ability[];
  reactions: Ability[];
  damage: { base: string; bonus: string; bonusNote?: string; tiers?: [string, string][] };
}

const fixed = (id: string, name: string): Item => ({ id, name, kind: "objet", qty: 1, max: 1, fixed: true });
const objet = (id: string, name: string): Item => ({ id, name, kind: "objet", qty: 1, max: 1 });
const conso = (id: string, name: string, n: number): Item => ({ id, name, kind: "conso", qty: n, max: n });

export const CHARACTERS: Character[] = [
  {
    id: "crocus",
    name: "Crocus B. M.",
    emoji: "🐹",
    hp: 14,
    psy: 20,
    tokens: [{ id: "nectar", name: "Fiole de nectar", icon: "nectar", max: 3 }],
    attrs: { physique: 70, mental: 40, social: 60 },
    advantages: ["Discrétion", "Précision", "Débrouillard", "Rapiéçage", "Esquive"],
    difficulties: ["Peur des félins"],
    inventory: [
      conso("crocus-sarbacane", "Sarbacane de verre", 5),
      fixed("crocus-aiguille", "Aiguille et fil de qualité"),
      fixed("crocus-clairon", "Petit clairon en cuivre"),
    ],
    skills: [
      { id: "crocus-aiguille", name: "Aiguille", base: true },
      { id: "crocus-regard-preste", name: "Regard Preste", cost: "PSY 5", note: "+d6" },
    ],
    bonus: [
      { id: "crocus-fiole-nectar", name: "Fiole de Nectar", note: "+10 % DMG", cost: "PSY 2", token: "nectar" },
      { id: "crocus-sarbacane", name: "Sarbacane de Verre", item: "crocus-sarbacane" },
      { id: "crocus-clairon", name: "Clairon de Victoire" },
      { id: "crocus-rapiecage", name: "Rapiéçage" },
    ],
    reactions: [
      { id: "crocus-deplacement-inertie", name: "Déplacement inertie" },
      { id: "crocus-coup-tete", name: "Coup sur la tête", note: "Casque de Tharok" },
    ],
    damage: { base: "6", bonus: "1d6", bonusNote: "Critique sur point faible = ×4" },
  },
  {
    id: "akane",
    name: "Akane",
    emoji: "🥁",
    hp: 12,
    psy: 26,
    attrs: { physique: 65, mental: 65, social: 40 },
    advantages: ["Chamanisme", "Herboristerie", "Connexion spirituelle", "Empathie"],
    difficulties: ["Écho empathique"],
    inventory: [
      fixed("akane-tambours", "Tambours sacrés"),
      fixed("akane-sacoche", "Sacoche d'herboriste"),
      fixed("akane-serpe", "Serpe familiale"),
    ],
    skills: [
      { id: "akane-serpe", name: "Serpe", base: true },
      { id: "akane-tambour-air", group: "Tambour des Esprits", wheel: 0, element: "air", name: "Tambour d'Air", cost: "0 / 4 / 8 / 10" },
      { id: "akane-tambour-terre", group: "Tambour des Esprits", wheel: 0, element: "terre", name: "Tambour de Terre", cost: "0 / 4 / 8 / 10" },
      { id: "akane-tambour-feu", group: "Tambour des Esprits", wheel: 1, element: "feu", name: "Tambour de Feu", cost: "0 / 4 / 8 / 10" },
      { id: "akane-tambour-eau", group: "Tambour des Esprits", wheel: 1, element: "eau", name: "Tambour d'Eau", cost: "0 / 4 / 8 / 10" },
      { id: "akane-tambour-foudre", group: "Tambour des Esprits", wheel: 2, element: "foudre", name: "Tambour de Foudre", cost: "0 / 4 / 8 / 10" },
      { id: "akane-tambour-ancestral", group: "Tambour des Esprits", wheel: 2, element: "ancestral", name: "Tambour Ancestral", cost: "0 / 4 / 8 / 10" },
      { id: "akane-larmes-vie", name: "Larmes de Vie", cost: "PSY FULL" },
      { id: "akane-priere", name: "Prière Spirituelle", note: "Si PSY sous 50 %" },
    ],
    bonus: [
      { id: "akane-envolee-fee", name: "Envolade de fée" },
      { id: "akane-connexion-spirituelle", name: "Connexion Spirituelle" },
    ],
    reactions: [{ id: "akane-emotion-positive", name: "Réaction émotion positive", note: "Soin 2 PV à un allié proche" }],
    damage: {
      base: "2",
      bonus: "2 × palier + 1d4",
      tiers: [
        ["P1 · 0", "2 + 1d4"],
        ["P2 · 4", "4 + 1d4"],
        ["P3 · 8", "6 + 1d4"],
        ["P4 · 10", "8 + 1d4"],
      ],
    },
  },
  {
    id: "tilun",
    name: "Tilun'",
    emoji: "✨",
    hp: 16,
    psy: 26,
    tokens: [{ id: "flute", name: "Flûte", icon: "flute", max: 3 }],
    attrs: { physique: 60, mental: 70, social: 40 },
    advantages: ["Discrétion", "Endurance", "Crochetage", "Cuisine de survie", "Initiative (1er)"],
    difficulties: ["Phobie sociale", "Peur de la bête (Gokan Rage 2)"],
    inventory: [
      conso("tilun-explosifs", "Explosifs", 4),
      conso("tilun-parchemin", "Parchemin de boule de...", 1),
      fixed("tilun-cuisine", "Cuisine de poche"),
      fixed("tilun-kit", "Kit de crochetage"),
      fixed("tilun-chaussant", "Chaussant de lutin"),
    ],
    alwaysFirst: true,
    skills: [
      { id: "tilun-cuisine", name: "Cuisine", base: true },
      { id: "tilun-teleportation", name: "Téléportation d'objet", cost: "PSY 3" },
      { id: "tilun-hallucination", name: "Hallucination Gnadéneïkoul", cost: "PSY 6" },
      { id: "tilun-animation", name: "Animation d'objet (petits)", cost: "PSY 4" },
    ],
    bonus: [
      { id: "tilun-triolet", group: "Flûte", name: "Triolet Arcanique", note: "4d4 dégâts magiques · toute la flûte", token: "flute", tokenAll: true },
      { id: "tilun-arpiege", group: "Flûte", name: "Arpiège Détonant", note: "Piège · 2d10 (dégâts alliés) · 3 m", token: "flute" },
      { id: "tilun-analyser", name: "Analyser" },
      { id: "tilun-canaliser", name: "Canaliser" },
    ],
    reactions: [
      { id: "tilun-controle-lames", name: "Contrôle des lames", note: "Perturbe un coup armé + 1 niv. de combat allié" },
      { id: "tilun-permutation", name: "Permutation objet – personne", once: true },
    ],
    damage: { base: "2", bonus: "1d6" },
  },
  {
    id: "gokan",
    name: "Gokan",
    emoji: "👺",
    hp: 24,
    psy: 20,
    rage: 5,
    tokens: [{ id: "sake", name: "Saké", icon: "sake", max: 3 }],
    attrs: { physique: 75, mental: 55, social: 40 },
    advantages: ["Intimidation +5 % (araignée)", "Peau de pierre", "Méditation", "Survie"],
    difficulties: ["Corruption démoniaque"],
    inventory: [
      fixed("gokan-chapelets", "Chapelets de méditation (+2 PSY)"),
      fixed("gokan-clochettes", "Clochettes Kagura Suzu"),
      objet("gokan-collier", "Collier de Harpos (1 Valeur richesse)"),
    ],
    skills: [
      { id: "gokan-pugilat", name: "Pugilat", base: true },
      { id: "gokan-meteor-kick", name: "Météor Kick", note: "15 + 2d10", once: true },
      { id: "gokan-kick-haine", name: "Kick de Haine", cost: "PSY 5", note: "Projection en l'air 2d6" },
    ],
    bonus: [
      { id: "gokan-sake", name: "Saké", cost: "PSY 2", note: "+1 Rage", token: "sake" },
      { id: "gokan-oeil-shuen", name: "Œil de Shūen", cost: "PSY 1d4", note: "Ignore la DEF" },
      { id: "gokan-apaisement", name: "Apaisement", cost: "PSY 4", note: "−1 Rage = Anticipation" },
    ],
    reactions: [
      { id: "gokan-poursuite", name: "Poursuite Démoniaque", note: "Tour allié : fonce sur un ennemi en difficulté" },
    ],
    damage: { base: "4 × rage", bonus: "1d4 × rage" },
  },
  {
    id: "grim",
    name: "Grim",
    emoji: "🛡️",
    hp: 30,
    psy: 22,
    attrs: { physique: 80, mental: 50, social: 40 },
    advantages: ["Intimidation", "Résistance", "Criminalité de rue", "Bagarreur"],
    difficulties: ["Rédemption forcée"],
    inventory: [
      fixed("grim-bouclier", "Bouclier du Pèlerin"),
      fixed("grim-marteau", "Lourd marteau de guerre béni"),
      fixed("grim-armure", "Armure lourde usée"),
      fixed("grim-kit", "Kit de crochetage foutu & pied de biche"),
      objet("grim-collier", "Collier de chef de tribu Gnoll"),
    ],
    skills: [
      { id: "grim-marteau", name: "Marteau", base: true },
      { id: "grim-protection-juste", name: "Protection du Juste", cost: "PSY 4", note: "1 tour : HIT = DEF" },
      { id: "grim-jugement-divin", name: "Jugement Divin", cost: "PSY 4", note: "d6 + 50 % Stun" },
    ],
    bonus: [
      { id: "grim-dash-bouclier", group: "Bouclier du Pèlerin", name: "Pas de l'Aube", note: "Dash dans la direction visée · 1d10", once: true },
      { id: "grim-devotion", group: "Bouclier du Pèlerin", name: "Dévotion", note: "Transmet 50 % PSY à un allié" },
    ],
    reactions: [
      { id: "grim-coup-bouclier", name: "Coup de bouclier", note: "Si dégât reçu en DEF : −1 niv. de combat ennemi" },
      { id: "grim-juste-retour", name: "Juste Retour des Choses", note: "Moitié des dégâts reçus sur un ennemi", once: true },
    ],
    damage: { base: "6", bonus: "1d8" },
  },
];

/**
 * PSY an action needs and spends. Fixed costs ("PSY 5") are spent when the GM validates the turn;
 * "FULL" spends everything; dice costs ("PSY 1d4", "PSY dX") need at least 1 and are adjusted by hand.
 */
export function psyCost(a: Ability | undefined): { need: number; spend: number | "all" } {
  const m = a?.cost?.match(/^PSY\s+(.+)$/);
  if (!m) return { need: 0, spend: 0 };
  if (/^\d+$/.test(m[1])) return { need: Number(m[1]), spend: Number(m[1]) };
  if (m[1] === "FULL") return { need: 1, spend: "all" };
  return { need: 1, spend: 0 };
}

/** Highest values in the group, so bars compare characters with each other. */
export const GROUP_MAX = {
  hp: Math.max(...CHARACTERS.map((c) => c.hp)),
  psy: Math.max(...CHARACTERS.map((c) => c.psy)),
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Finds the character an Owlbear player name belongs to ("Tilun", "tilun'", "Crocus"...). */
export function characterForPlayer(playerName: string): Character | undefined {
  const p = norm(playerName);
  if (p.length < 3) return undefined;
  return CHARACTERS.find((c) => {
    const full = norm(c.name);
    return p === c.id || p.startsWith(c.id) || full.startsWith(p);
  });
}
