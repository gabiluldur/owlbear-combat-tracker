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
      <span class="emoji"></span>
      <div class="words"><small>Tour de</small><strong></strong></div>
      <span class="emoji"></span>
    </div>
  </div>`;
app.querySelectorAll(".emoji").forEach((e) => (e.textContent = params.get("e") ?? ""));
app.querySelector("strong")!.textContent = params.get("n") ?? "";

const close = () => (OBR.isAvailable ? OBR.popover.close(BANNER_ID) : undefined);
setTimeout(() => app.classList.add("out"), 2900);
setTimeout(close, 3500);
app.addEventListener("click", close);
if (OBR.isAvailable) OBR.onReady(() => {});
