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

export type IconName = "heart" | "psy" | "rage" | "bag" | "potion" | "nectar" | "sake" | "flute";
export function icon(name: IconName, className = "ico") {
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

/** Short three-note chime, synthesized (no audio file). Browsers may mute it until the page was clicked once. */
let audio: AudioContext | undefined;
export function playChime() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
    const t0 = audio.currentTime + 0.02;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t = t0 + i * 0.13;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(g).connect(audio!.destination);
      o.start(t);
      o.stop(t + 0.55);
    });
  } catch {
    /* no sound available */
  }
}

/** Fair d20: rejection sampling on a crypto random byte, so every face has exactly 1/20. */
export function rollD20() {
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= 240);
  return (b[0] % 20) + 1;
}

/** Quick rising "whoosh" for a reaction. */
export function playReact() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
    const t = audio.currentTime + 0.02;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(1320, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.4);
  } catch {
    /* no sound available */
  }
}
