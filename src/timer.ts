import "./timer.css";
import OBR from "@owlbear-rodeo/sdk";
import { TIMER_CHANNEL, TIMER_ID, type TimerMsg } from "./popovers";
import { playChime } from "./ui";

// Countdown shown at the top of everyone's screen; closes itself a few seconds after 0.
let total = Math.max(1, Number(new URLSearchParams(location.search).get("d")) || 60);
let end = Date.now() + total * 1000;
const app = document.getElementById("app")!;
app.innerHTML = `<div class="timer"><svg class="t-ico" viewBox="0 0 24 32" aria-hidden="true"><path d="M3 2h18M3 30h18" stroke="#ffe39a" stroke-width="2.4" stroke-linecap="round"/><path d="M5 3c0 8 6 10 6 13s-6 5-6 13h14c0-8-6-10-6-13s6-5 6-13z" fill="none" stroke="#e9c46a" stroke-width="1.8"/><path d="M8 27c1-4 4-5 4-8 0 3 3 4 4 8z" fill="#ffd36b"/></svg><strong></strong><span class="bar"><span></span></span></div>`;
const box = app.querySelector<HTMLDivElement>(".timer")!;
const txt = app.querySelector("strong")!;
const fill = app.querySelector<HTMLSpanElement>(".bar span")!;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
let done = false;
let closing: number | undefined;
function tick() {
  const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  txt.textContent = fmt(left);
  fill.style.width = `${(left / total) * 100}%`;
  box.classList.toggle("warn", left <= 10 && left > 0);
  if (left === 0 && !done) {
    done = true;
    box.classList.add("over");
    playChime();
    closing = window.setTimeout(() => (OBR.isAvailable ? OBR.popover.close(TIMER_ID) : undefined), 4000);
  }
}
tick();
setInterval(tick, 250);
if (OBR.isAvailable)
  OBR.onReady(() =>
    OBR.broadcast.onMessage(TIMER_CHANNEL, (ev) => {
      const m = ev.data as TimerMsg;
      if (!m?.add || !(m.seconds > 0)) return;
      clearTimeout(closing);
      done = false;
      box.classList.remove("over");
      end = Math.max(end, Date.now()) + m.seconds * 1000;
      total = Math.max(total, Math.ceil((end - Date.now()) / 1000));
      tick();
    }),
  );
