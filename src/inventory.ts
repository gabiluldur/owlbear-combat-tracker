import type { Item, ItemKind } from "./data";
import type { Session } from "./session";

const list = (s: Session, charId: string) => s.snap.inv[charId] ?? [];

/** Uses one unit: a consumable disappears at 0, a refillable one stays empty. */
export function useItem(s: Session, charId: string, itemId: string) {
  if (!s.canEdit(charId)) return;
  const next = list(s, charId)
    .map((i) => (i.id === itemId ? { ...i, qty: Math.max(0, i.qty - 1) } : i))
    .filter((i) => !(i.id === itemId && i.kind === "conso" && i.qty <= 0));
  s.commit({ inv: { [charId]: next } });
}

export function refillItem(s: Session, charId: string, itemId: string) {
  if (!s.canEdit(charId)) return;
  s.commit({ inv: { [charId]: list(s, charId).map((i) => (i.id === itemId ? { ...i, qty: i.max } : i)) } });
}

export function removeItem(s: Session, charId: string, itemId: string) {
  if (!s.canEdit(charId)) return;
  s.commit({ inv: { [charId]: list(s, charId).filter((i) => i.id !== itemId) } });
}

export function addItem(s: Session, charId: string, name: string, kind: ItemKind, qty: number) {
  if (!s.canEdit(charId) || !name.trim()) return;
  const n = kind === "objet" ? 1 : Math.max(1, Math.min(99, qty || 1));
  const item: Item = { id: `${charId}-${Date.now().toString(36)}`, name: name.trim(), kind, qty: n, max: n };
  s.commit({ inv: { [charId]: [...list(s, charId), item] } });
}

export const usable = (i: Item) => i.kind !== "objet" && i.qty > 0;
