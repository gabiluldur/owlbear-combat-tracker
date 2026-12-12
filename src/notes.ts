import "./style.css";
import OBR from "@owlbear-rodeo/sdk";
import { NS } from "./store";
import { NOTES_ID } from "./popovers";

// Shared free-text notes: bold + a few colors, saved in the room for everyone.
const KEY = `${NS}/notes`;
const MAX = 6000;

const app = document.getElementById("app")!;
const text = app.querySelector<HTMLDivElement>(".notes-text")!;

/** Keep only text, line breaks, bold and colors. */
function clean(html: string) {
  const src = document.createElement("div");
  src.innerHTML = html;
  const walk = (from: Node, to: Node) => {
    for (const n of Array.from(from.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(n.textContent ?? ""));
        continue;
      }
      if (!(n instanceof HTMLElement)) continue;
      const tag = n.tagName;
      let out: Node;
      if (tag === "BR") out = document.createElement("br");
      else if (tag === "B" || tag === "STRONG") out = document.createElement("b");
      else if (tag === "DIV" || tag === "P") out = document.createElement("div");
      else {
        const color = n.getAttribute("color") || n.style.color;
        const span = document.createElement("span");
        if (color && /^(#[0-9a-f]{3,8}|rgb\([\d,\s]+\))$/i.test(color)) span.style.color = color;
        if (n.style.fontWeight === "bold" || Number(n.style.fontWeight) >= 600) span.style.fontWeight = "700";
        out = span;
      }
      walk(n, out);
      to.appendChild(out);
    }
  };
  const dst = document.createElement("div");
  walk(src, dst);
  return dst.innerHTML;
}

let lastSaved = "";
function show(html: unknown) {
  const v = typeof html === "string" ? html : "";
  if (v === lastSaved || document.activeElement === text) return;
  lastSaved = v;
  text.innerHTML = clean(v);
}

let timer: number | undefined;
function save() {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const html = clean(text.innerHTML).slice(0, MAX);
    if (html === lastSaved) return;
    lastSaved = html;
    if (OBR.isAvailable)
      OBR.room.setMetadata({ [KEY]: html }).catch((e) => (document.getElementById("notes-err")!.textContent = `Non enregistré : ${e?.message ?? e}`));
    else localStorage.setItem(KEY, JSON.stringify(html));
  }, 500);
}

text.addEventListener("input", save);
text.addEventListener("blur", save);
text.addEventListener("paste", (e) => {
  e.preventDefault();
  document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? "");
});
app.querySelector("[data-bold]")!.addEventListener("mousedown", (e) => {
  e.preventDefault();
  document.execCommand("bold");
  save();
});
app.querySelectorAll<HTMLButtonElement>("[data-color]").forEach((b) =>
  b.addEventListener("mousedown", (e) => {
    e.preventDefault();
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand("foreColor", false, b.dataset.color);
    save();
  }),
);
app.querySelector("[data-close]")!.addEventListener("click", () => {
  if (OBR.isAvailable) OBR.popover.close(NOTES_ID);
  else window.close();
});

if (OBR.isAvailable) {
  const err = (m: string) => (document.getElementById("notes-err")!.textContent = m);
  OBR.onReady(() => {
    OBR.room.onMetadataChange((m) => show(m[KEY]));
    OBR.room
      .getMetadata()
      .then((m) => show(m[KEY]))
      .catch((e) => err(`Erreur : ${e?.message ?? e}`));
  });
} else {
  show(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  window.addEventListener("storage", (e) => e.key === KEY && show(JSON.parse(e.newValue ?? "null")));
}
