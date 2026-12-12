export type Child = Node | string | null | false | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of children) if (c) node.append(c);
  return node;
}

export function icon(name: "heart" | "psy" | "rage" | "bag" | "potion", className = "ico") {
  return el("img", { className, src: new URL(`icons/${name}.svg`, location.href).href, alt: "", draggable: false });
}

/**
 * Two-step button: first click arms it ("Confirmer ?"), second click within 3 s runs the action.
 * Survives re-renders by remembering which key is armed.
 */
const armed = new Set<string>();
export function confirmButton(
  keyId: string,
  label: string,
  action: () => void,
  rerender: () => void,
  className = "btn",
) {
  const on = armed.has(keyId);
  const b = el("button", { className: `${className} ${on ? "armed" : ""}`, textContent: on ? "Confirmer ?" : label });
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    if (armed.has(keyId)) {
      armed.delete(keyId);
      action();
      return;
    }
    armed.add(keyId);
    rerender();
    setTimeout(() => {
      if (armed.delete(keyId)) rerender();
    }, 3000);
  });
  return b;
}
