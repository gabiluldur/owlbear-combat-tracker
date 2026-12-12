// Combat sheets, transcribed from the "JDR 5 Joueurs STATS" Google Sheet (Fiche Personnage).
// Only what matters in combat. Counters in parentheses ((0), (5/6), (4)) are left out on purpose.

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
}

export interface Character {
  id: string;
  name: string;
  emoji: string;
  /** Always plays first in the ally phase, whatever the roll. */
  alwaysFirst?: boolean;
  skills: Ability[];
  bonus: Ability[];
  reactions: Ability[];
  damage: { base: string; bonus: string; bonusNote?: string };
}

export const CHARACTERS: Character[] = [
  {
    id: "crocus",
    name: "Crocus B. M.",
    emoji: "🐹",
    skills: [{ id: "crocus-regard-preste", name: "Regard Preste", cost: "PSY 5", note: "+d6" }],
    bonus: [
      { id: "crocus-fiole-nectar", name: "Fiole de Nectar", cost: "PSY 2" },
      { id: "crocus-sarbacane", name: "Sarbacane de Verre" },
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
      bonusNote: "+2 PSY par palier · 1-2 : 1d4 · 3-4 : 1d8 · 5-6 : 1d12 · 7-8 : 1d20",
    },
  },
  {
    id: "tilun",
    name: "Tilun'",
    emoji: "✨",
    alwaysFirst: true,
    skills: [
      { id: "tilun-teleportation", name: "Téléportation d'objet", cost: "PSY 3" },
      { id: "tilun-hallucination", name: "Hallucination Gnadéneïkoul", cost: "PSY 6" },
      { id: "tilun-animation", name: "Animation d'objet (petits)", cost: "PSY 4" },
    ],
    bonus: [
      { id: "tilun-flute", name: "Flûte", note: "1 compétence · Triolet = 3d6" },
      { id: "tilun-explosifs", name: "Explosifs" },
      { id: "tilun-analyser", name: "Analyser" },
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
    emoji: "✝",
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
