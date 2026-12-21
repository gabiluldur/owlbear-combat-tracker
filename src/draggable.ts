import OBR from "@owlbear-rodeo/sdk";
import { DRAG_CHANNEL, DRAG_ID, openDrag, type ScreenBox } from "./popovers";

/** Lets the player move this window with the mouse; a press without moving is a tap. */
export function makeDraggable(o: {
  grab: (t: EventTarget | null) => boolean;
  box: () => Promise<ScreenBox>;
  drop: (b: ScreenBox) => Promise<void>;
  tap?: () => void;
}) {
  const root = document.documentElement;
  root.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !o.grab(e.target)) return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    const from = { x: e.screenX, y: e.screenY };
    let to = from;
    let moved = false;
    let ended = false;
    let sentAt = 0;
    let layer: Promise<void> | undefined;
    const box = o.box();
    const at = async () => {
      const b = await box;
      return { ...b, left: b.left + to.x - from.x, top: b.top + to.y - from.y };
    };
    const move = async (m: PointerEvent) => {
      to = { x: m.screenX, y: m.screenY };
      if (!moved && Math.hypot(to.x - from.x, to.y - from.y) < 5) return;
      if (!moved) {
        moved = true;
        document.body.classList.add("dragging");
        const b = await at();
        if (!ended) layer = openDrag(b);
        return;
      }
      if (Date.now() - sentAt < 40) return;
      sentAt = Date.now();
      OBR.broadcast.sendMessage(DRAG_CHANNEL, await at(), { destination: "LOCAL" }).catch(() => {});
    };
    const end = async (ev: Event) => {
      if (ended) return;
      ended = true;
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", end);
      root.removeEventListener("lostpointercapture", end);
      if (!moved) {
        if (ev.type === "pointerup") o.tap?.();
        return;
      }
      document.body.classList.remove("dragging");
      const b = await at();
      await layer?.catch(() => {});
      await OBR.popover.close(DRAG_ID).catch(() => {});
      await o.drop(b);
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", end);
    root.addEventListener("lostpointercapture", end);
  });
}
