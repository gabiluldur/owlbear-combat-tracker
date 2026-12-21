import OBR from "@owlbear-rodeo/sdk";
import { DRAG_CHANNEL, DRAG_ID, type DragBox } from "./popovers";

// Full-screen layer shown only while the tracker is dragged: a shape follows the mouse.
const ghost = document.getElementById("ghost")!;
const close = () => OBR.popover.close(DRAG_ID);
let idle: number | undefined;
/** Never stay over the map if the drag ended without us knowing. */
const watch = () => {
  clearTimeout(idle);
  idle = window.setTimeout(close, 8000);
};

function place(b: DragBox) {
  Object.assign(ghost.style, { display: "block", left: `${b.left + 8}px`, top: `${b.top + 8}px`, width: `${b.width - 16}px`, height: `${b.height - 16}px` });
  watch();
}

OBR.onReady(() => {
  const p = new URLSearchParams(location.search);
  place({ left: Number(p.get("x")), top: Number(p.get("y")), width: Number(p.get("w")), height: Number(p.get("h")) });
  OBR.broadcast.onMessage(DRAG_CHANNEL, (ev) => place(ev.data as DragBox));
  // The mouse is held by the tracker; seeing it here with no button down means the drag is over.
  addEventListener("pointermove", (e) => e.buttons === 0 && close());
  addEventListener("pointerup", close);
});
