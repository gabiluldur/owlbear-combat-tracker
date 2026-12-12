import "./letter.css";
import { closeLetter } from "./popovers";

// Old-RPG dialog box: title, then the text typed out letter by letter. Click to skip / close.
const params = new URLSearchParams(location.search);
const title = params.get("t") ?? "";
const text = params.get("m") ?? "";

const app = document.getElementById("app")!;
app.innerHTML = `
  <div class="box">
    <div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
    <h1></h1>
    <p class="text"></p>
    <span class="more">▼</span>
  </div>`;
app.querySelector("h1")!.textContent = title;
const p = app.querySelector<HTMLParagraphElement>(".text")!;
const box = app.querySelector<HTMLDivElement>(".box")!;

let i = 0;
let done = false;
const timer = setInterval(() => {
  i++;
  p.textContent = text.slice(0, i);
  if (i >= text.length) finish();
}, 28);

function finish() {
  clearInterval(timer);
  p.textContent = text;
  done = true;
  box.classList.add("done");
}

box.addEventListener("click", () => (done ? closeLetter() : finish()));
