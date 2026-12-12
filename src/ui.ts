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

/**
 * Short epic fanfare (synthesized brass + timpani): "ta-ta-taaa" rising to a held major chord.
 * Browsers may keep it silent until the page has been clicked once.
 */
/*
 * Turn sound (war drums). Browsers keep sound off in an extension window until it was clicked:
 * the first click in the window unlocks one shared AudioContext, which then stays allowed.
 */
let drums: Promise<AudioBuffer> | undefined;
const ctx = () => (audio ??= new AudioContext());
const loadDrums = () =>
  (drums ??= fetch(new URL("sounds/turn.mp3", location.href).href)
    .then((r) => r.arrayBuffer())
    .then((b) => ctx().decodeAudioData(b)));

export function unlockAudio() {
  const unlock = () => {
    const c = ctx();
    if (c.state !== "running") c.resume();
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start();
    loadDrums().catch(() => (drums = undefined));
  };
  for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, unlock, { capture: true });
}

export async function playTurnSound() {
  try {
    const c = ctx();
    if (c.state !== "running") await c.resume();
    const s = c.createBufferSource();
    s.buffer = await loadDrums();
    const g = c.createGain();
    g.gain.value = 0.9;
    s.connect(g).connect(c.destination);
    s.start();
  } catch {
    drums = undefined;
  }
}

/** Plays the drums once per turn start (ally turn or enemy phase), even if several windows are open. */
let lastTurn: string | null | undefined;
export function turnSoundFor(t: { round: number; phase: string; activeId: string | null }) {
  const key = t.round > 0 ? `${t.round}-${t.phase}-${t.phase === "allies" ? t.activeId : ""}` : null;
  const first = lastTurn === undefined;
  if (key !== lastTurn) {
    lastTurn = key;
    // Another window of this browser may have just played it.
    const [k, at] = (localStorage.getItem("tpt-ui/drums") ?? "|0").split("|");
    if (!first && key && !(k === key && Date.now() - Number(at) < 3000)) {
      localStorage.setItem("tpt-ui/drums", `${key}|${Date.now()}`);
      playTurnSound();
    }
  }
}

export function playFanfare() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
    const ctx = audio;
    const out = ctx.createGain();
    out.gain.value = 0.22;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.05;

    const brass = (freq: number, start: number, dur: number, vol = 1) => {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(700, start);
      f.frequency.linearRampToValueAtTime(2600, start + 0.08);
      f.frequency.exponentialRampToValueAtTime(1200, start + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.5 * vol, start + 0.04);
      g.gain.setValueAtTime(0.42 * vol, start + dur - 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.25);
      f.connect(g).connect(out);
      for (const detune of [-7, 0, 7]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = freq;
        o.detune.value = detune;
        o.connect(f);
        o.start(start);
        o.stop(start + dur + 0.3);
      }
    };
    const timpani = (freq: number, start: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(freq * 1.6, start);
      o.frequency.exponentialRampToValueAtTime(freq, start + 0.12);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(1.2, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      o.connect(g).connect(out);
      o.start(start);
      o.stop(start + 1);
    };

    // G3 G3 G3 → C4 E4 G4 C5 (held)
    const G3 = 196, C4 = 261.63, E4 = 329.63, G4 = 392, C5 = 523.25;
    brass(G3, t0, 0.12);
    brass(G3, t0 + 0.16, 0.12);
    brass(G3, t0 + 0.32, 0.12);
    timpani(98, t0);
    timpani(98, t0 + 0.32);
    const hit = t0 + 0.5;
    timpani(65.4, hit);
    for (const n of [C4, E4, G4]) brass(n, hit, 1.1, 0.7);
    brass(C5, hit + 0.12, 1.0, 0.8);
    timpani(65.4, hit + 0.75);
  } catch {
    /* no sound available */
  }
}
