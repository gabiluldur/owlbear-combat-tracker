import type { Ability, Item, ItemKind } from "./data";
import type { Session } from "./session";

const list = (s: Session, charId: string) => s.snap.inv[charId] ?? [];

/** Inventory after spending an item: one unit (or all of it); a consumable disappears at 0. */
export function spent(items: Item[], itemId: string, all = false): Item[] {
  return items
    .map((i) => (i.id === itemId ? { ...i, qty: all ? 0 : Math.max(0, i.qty - 1) } : i))
    .filter((i) => !(i.id === itemId && i.kind === "conso" && i.qty <= 0));
}

export function useItem(s: Session, charId: string, itemId: string) {
  if (!s.canEdit(charId)) return;
  s.commit({ inv: { [charId]: spent(list(s, charId), itemId) } });
}

export function refillItem(s: Session, charId: string, itemId: string) {
  if (!s.canEdit(charId)) return;
  s.commit({ inv: { [charId]: list(s, charId).map((i) => (i.id === itemId ? { ...i, qty: i.max } : i)) } });
}

export function removeItem(s: Session, charId: string, itemId: string) {
  if (!s.canEdit(charId) || list(s, charId).find((i) => i.id === itemId)?.fixed) return;
  s.commit({ inv: { [charId]: list(s, charId).filter((i) => i.id !== itemId) } });
}

export const NAME_MAX = 28;

export function addItem(s: Session, charId: string, name: string, kind: ItemKind, qty: number) {
  const clean = name.trim().slice(0, NAME_MAX);
  if (!s.canEdit(charId) || !clean) return;
  const n = kind === "objet" ? 1 : Math.max(1, Math.min(20, qty || 1));
  const item: Item = { id: `${charId}-${Date.now().toString(36)}`, name: clean, kind, qty: n, max: n };
  s.commit({ inv: { [charId]: [...list(s, charId), item] } });
}

export const usable = (i: Item) => i.kind !== "objet" && i.qty > 0;

/** Tokens left after an action spends one (or all). */
export function spentToken(tok: Record<string, number>, id: string, all = false) {
  return { ...tok, [id]: all ? 0 : Math.max(0, (tok[id] ?? 0) - 1) };
}

/** The item an action spends, if it is linked to one. */
export const linkedItem = (s: Session, charId: string, a: Ability) =>
  a.item ? list(s, charId).find((i) => i.id === a.item) : undefined;
