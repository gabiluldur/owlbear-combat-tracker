import OBR from "@owlbear-rodeo/sdk";
import { openTracker } from "./popovers";

// Runs for everyone in the room: puts the tracker on screen as soon as the room is ready.
OBR.onReady(() => {
  openTracker();
});
