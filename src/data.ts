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
  /** Inventory item spent when the action is confirmed. */
  item?: string;
  /** Empties the item instead of spending one unit. */
  itemAll?: boolean;
}

export type ItemKind = "objet" | "conso" | "recharge";

/** Inventory entry. objet = permanent; conso = disappears at 0; recharge = stays at 0, can be refilled to max. */
export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  qty: number;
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

export const CHARACTERS: Character[] = [
  {
    id: "crocus",
    name: "Crocus B. M.",
    emoji: "🐹",
    hp: 14,
    psy: 20,
    attrs: { physique: 70, mental: 40, social: 60 },
    advantages: ["Discrétion", "Précision", "Débrouillard", "Rapiéçage", "Esquive"],
    difficulties: ["Peur des félins"],
    inventory: [
      { id: "crocus-fiole", name: "Fiole de nectar", kind: "recharge", qty: 1, max: 1 },
      { id: "crocus-sarbacane", name: "Sarbacane de verre", kind: "conso", qty: 1, max: 1 },
      { id: "crocus-aiguille", name: "Aiguille et fil de qualité", kind: "objet", qty: 1, max: 1 },
      { id: "crocus-clairon", name: "Petit clairon en cuivre", kind: "objet", qty: 1, max: 1 },
    ],
    skills: [{ id: "crocus-regard-preste", name: "Regard Preste", cost: "PSY 5", note: "+d6" }],
    bonus: [
      { id: "crocus-fiole-nectar", name: "Fiole de Nectar", cost: "PSY 2", item: "crocus-fiole" },
      { id: "crocus-sarbacane", name: "Sarbacane de Verre", item: "crocus-sarbacane" },
      { id: "crocus-clairon", name: "Clairon de Victoire" },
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
      { id: "akane-tambours", name: "Tambours sacrés", kind: "objet", qty: 1, max: 1 },
      { id: "akane-sacoche", name: "Sacoche d'herboriste", kind: "objet", qty: 1, max: 1 },
      { id: "akane-serpe", name: "Serpe familiale", kind: "objet", qty: 1, max: 1 },
    ],
    skills: [
      { id: "akane-tambour-esprits", name: "Tambour des Esprits", cost: "PSY dX" },
      { id: "akane-larmes-vie", name: "Larmes de Vie", cost: "PSY FULL" },
      { id: "akane-priere", name: "Prière Spirituelle", note: "Si PSY sous 50 %" },
    ],
    bonus: [{ id: "akane-envolee-fee", name: "Envolade de fée" }],
    reactions: [{ id: "akane-emotion-positive", name: "Réaction émotion positive", note: "Soin 2 PV à un allié proche" }],
    damage: {
      base: "2",
      bonus: "d8 PSY",
      bonusNote: "2 PSY = +1 palier",
      tiers: [
        ["1-2", "1d4"],
        ["3-4", "1d8"],
        ["5-6", "1d12"],
        ["7-8", "1d20"],
      ],
    },
  },
  {
    id: "tilun",
    name: "Tilun'",
    emoji: "✨",
    hp: 16,
    psy: 26,
    attrs: { physique: 60, mental: 70, social: 40 },
    advantages: ["Discrétion", "Endurance", "Crochetage", "Cuisine de survie", "Initiative (1er)"],
    difficulties: ["Phobie sociale", "Peur de la bête (Gokan Rage 2)"],
    inventory: [
      { id: "tilun-flute", name: "Flûte", kind: "recharge", qty: 3, max: 3 },
      { id: "tilun-explosifs", name: "Explosifs", kind: "conso", qty: 4, max: 4 },
      { id: "tilun-cuisine", name: "Cuisine de poche", kind: "objet", qty: 1, max: 1 },
      { id: "tilun-kit", name: "Kit de crochetage", kind: "objet", qty: 1, max: 1 },
      { id: "tilun-chaussant", name: "Chaussant de lutin", kind: "objet", qty: 1, max: 1 },
    ],
    alwaysFirst: true,
    skills: [
      { id: "tilun-teleportation", name: "Téléportation d'objet", cost: "PSY 3" },
      { id: "tilun-hallucination", name: "Hallucination Gnadéneïkoul", cost: "PSY 6" },
      { id: "tilun-animation", name: "Animation d'objet (petits)", cost: "PSY 4" },
      { id: "tilun-triolet", name: "Triolet Arcanique", note: "4d4 dégâts magiques", cost: "Flûte : tout", item: "tilun-flute", itemAll: true },
      { id: "tilun-arpiege", name: "Arpiège Détonant", note: "Piège · 2d10 magiques (dégâts alliés) · 3 m", cost: "Flûte : 1", item: "tilun-flute" },
    ],
    bonus: [{ id: "tilun-analyser", name: "Analyser" }],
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
    attrs: { physique: 75, mental: 55, social: 40 },
    advantages: ["Intimidation +5 % (araignée)", "Peau de pierre", "Méditation", "Survie"],
    difficulties: ["Corruption démoniaque"],
    inventory: [
      { id: "gokan-sake", name: "Saké", kind: "objet", qty: 1, max: 1 },
      { id: "gokan-chapelets", name: "Chapelets de méditation (+2 PSY)", kind: "objet", qty: 1, max: 1 },
      { id: "gokan-clochettes", name: "Clochettes Kagura Suzu", kind: "objet", qty: 1, max: 1 },
    ],
    skills: [
      { id: "gokan-pugilat", name: "Pugilat", base: true },
      { id: "gokan-meteor-kick", name: "Météor Kick", note: "15 + 2d10", once: true },
      { id: "gokan-kick-haine", name: "Kick de Haine", cost: "PSY 5", note: "Projection en l'air 2d6" },
    ],
    bonus: [
      { id: "gokan-sake", name: "Saké", cost: "PSY 2", note: "+1 Rage" },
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
      { id: "grim-marteau", name: "Lourd marteau de guerre béni", kind: "objet", qty: 1, max: 1 },
      { id: "grim-armure", name: "Armure lourde usée", kind: "objet", qty: 1, max: 1 },
      { id: "grim-kit", name: "Kit de crochetage foutu & pied de biche", kind: "objet", qty: 1, max: 1 },
    ],
    skills: [
      { id: "grim-protection-juste", name: "Protection du Juste", cost: "PSY 4", note: "1 tour : HIT = DEF" },
      { id: "grim-jugement-divin", name: "Jugement Divin", cost: "PSY 4", note: "d6 + 50 % Stun" },
    ],
    bonus: [
      { id: "grim-dash-bouclier", name: "Dash Bouclier", note: "d10", once: true },
      { id: "grim-devotion", name: "Dévotion", note: "50 % PSY" },
    ],
    reactions: [
      { id: "grim-coup-bouclier", name: "Coup de bouclier", note: "Si dégât reçu en DEF : −1 niv. de combat ennemi" },
      { id: "grim-juste-retour", name: "Juste Retour des Choses", note: "Moitié des dégâts reçus sur un ennemi", once: true },
    ],
    damage: { base: "6", bonus: "1d8" },
  },
];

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
