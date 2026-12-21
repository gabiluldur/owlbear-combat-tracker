import "./banner.css";
import OBR from "@owlbear-rodeo/sdk";
import { BANNER_ID } from "./popovers";

// "Tour de X" banner: slides in, shines, slides out, then closes itself.
const params = new URLSearchParams(location.search);
const app = document.getElementById("app")!;
app.innerHTML = `
  <div class="band">
    <div class="shine"></div>
    <div class="content">
      <svg class="orn" viewBox="0 0 160 40" aria-hidden="true">
        <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#b8862b" stop-opacity="0"/><stop offset=".6" stop-color="#e9c46a"/><stop offset="1" stop-color="#fff1b8"/></linearGradient></defs>
        <path d="M0 20 H112" stroke="url(#g)" stroke-width="2"/>
        <path d="M40 20 Q70 6 104 16 M40 20 Q70 34 104 24" fill="none" stroke="#c9963a" stroke-width="1.4" opacity=".8"/>
        <circle cx="30" cy="20" r="2" fill="#e9c46a"/><circle cx="20" cy="20" r="1.3" fill="#c9963a"/>
        <path d="M118 20 L134 8 L150 20 L134 32 Z" fill="#2a1d08" stroke="#ffe39a" stroke-width="2"/>
        <path d="M126 20 L134 14 L142 20 L134 26 Z" fill="#ffd36b"/>
        <circle cx="156" cy="20" r="2.4" fill="#ffe39a"/>
      </svg>
      <div class="words"><small>Tour de</small><strong></strong></div>
      <svg class="orn flip" viewBox="0 0 160 40" aria-hidden="true">
        <defs><linearGradient id="g2" x1="0" x2="1"><stop offset="0" stop-color="#b8862b" stop-opacity="0"/><stop offset=".6" stop-color="#e9c46a"/><stop offset="1" stop-color="#fff1b8"/></linearGradient></defs>
        <path d="M0 20 H112" stroke="url(#g2)" stroke-width="2"/>
        <path d="M40 20 Q70 6 104 16 M40 20 Q70 34 104 24" fill="none" stroke="#c9963a" stroke-width="1.4" opacity=".8"/>
        <circle cx="30" cy="20" r="2" fill="#e9c46a"/><circle cx="20" cy="20" r="1.3" fill="#c9963a"/>
        <path d="M118 20 L134 8 L150 20 L134 32 Z" fill="#2a1d08" stroke="#ffe39a" stroke-width="2"/>
        <path d="M126 20 L134 14 L142 20 L134 26 Z" fill="#ffd36b"/>
        <circle cx="156" cy="20" r="2.4" fill="#ffe39a"/>
      </svg>
    </div>
  </div>`;
const react = params.get("react") === "1";
const enemy = react || params.get("enemy") === "1";
app.classList.toggle("enemy", enemy);
app.classList.toggle("react", react);
const strong = app.querySelector("strong")!;
app.querySelector("small")!.textContent = react ? (params.get("n") ?? "") : enemy ? "Tour" : "Tour de";
strong.textContent = react ? "Réaction Ennemi Déclenchée" : enemy ? "Ennemi" : (params.get("n") ?? "");
if (react) strong.classList.add("long");

const vote = params.get("vote");
if (vote) {
  const answer = params.get("a");
  app.classList.add("vote", answer ? (vote === "yes" ? "vote-first" : "vote-second") : `vote-${vote}`);
  if (answer && answer.length > 12) strong.classList.add("long");
  strong.textContent = answer ? answer : vote === "yes" ? "Oui" : vote === "no" ? "Non" : "Égalité";
  const q = document.createElement("p");
  q.textContent = params.get("n") ?? "";
  app.querySelector("small")!.replaceWith(q);
}

const stay = vote ? 4200 : 2900;
const close = () => (OBR.isAvailable ? OBR.popover.close(BANNER_ID) : undefined);
setTimeout(() => app.classList.add("out"), stay);
setTimeout(close, stay + 600);
app.addEventListener("click", close);
if (OBR.isAvailable) OBR.onReady(() => {});
