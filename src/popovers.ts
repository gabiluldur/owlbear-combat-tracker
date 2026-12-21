import OBR from "@owlbear-rodeo/sdk";
import { NS } from "./store";

export const TRACKER_ID = `${NS}/tracker`;
export const SHEET_ID = `${NS}/sheet`;
export const GM_ID = `${NS}/gm`;
export const LETTER_ID = `${NS}/letter`;
export const BANNER_ID = `${NS}/banner`;
export const NOTES_ID = `${NS}/notes`;
export const TIMER_ID = `${NS}/timer`;
export const TIMER_CHANNEL = `${NS}/timer`;
/** seconds > 0 starts a countdown (or extends the running one with `add`); 0 stops it. */
export interface TimerMsg {
  seconds: number;
  add?: boolean;
}
export const VOTE_BTN_ID = `${NS}/vote-btn`;
export const VOTE_ASK_ID = `${NS}/vote-ask`;
export const VOTE_BAR_ID = `${NS}/vote-bar`;
/** Local only: the question window closed itself. */
export const VOTE_ASK_CHANNEL = `${NS}/vote-ask`;
export const LETTER_CHANNEL = `${NS}/letter`;
/** The GM ticked an enemy reaction: everyone gets a red alert and a short sting. */
export const ENEMY_REACT_CHANNEL = `${NS}/enemy-react`;
export interface EnemyReact {
  key: string;
  enemy: string;
  text: string;
}
export const TRACKER_WIDTH = 300;

/** Page URL tagged with the build, so Owlbear never shows a cached old page after an update. */
const page = (name: string) => {
  const u = new URL(name, location.href);
  u.searchParams.set("v", __BUILD__);
  return u.href;
};

export type Corner = "br" | "bl" | "tr";
const CORNERS: Corner[] = ["br", "bl", "tr"];

export function getCorner(): Corner {
  const c = localStorage.getItem("tpt-ui/corner") as Corner | null;
  return c && CORNERS.includes(c) ? c : "br";
}

export const DRAG_ID = `${NS}/drag`;
export const DRAG_CHANNEL = `${NS}/drag`;
export interface DragBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type ScreenBox = DragBox & { w: number; h: number };

/** Where a window was dropped, measured from the nearest screen edges so it survives a resize. */
interface FreePos {
  right: boolean;
  bottom: boolean;
  dx: number;
  dy: number;
}
const POS = "tpt-ui/pos";

const VOTE_POS = "tpt-ui/vote-pos";

function freePos(key: string): FreePos | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? "null") as FreePos | null;
    return p && Number.isFinite(p.dx) && Number.isFinite(p.dy) ? p : null;
  } catch {
    return null;
  }
}

function trackerPos(): FreePos {
  const corner = getCorner();
  return freePos(POS) ?? { right: corner !== "bl", bottom: corner !== "tr", dx: corner === "bl" ? 64 : 12, dy: corner === "tr" ? 64 : 12 };
}

const clamp = (v: number, max: number) => Math.max(0, Math.min(Math.max(0, max), v));

/** Rectangle on screen of a window of this size at this place. */
async function boxAt(p: FreePos, width: number, height: number): Promise<ScreenBox> {
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  const dx = clamp(p.dx, w - width);
  const dy = clamp(p.dy, h - height);
  return { left: p.right ? w - dx - width : dx, top: p.bottom ? h - dy - height : dy, width, height, w, h };
}

function savePos(key: string, b: ScreenBox) {
  const left = clamp(b.left, b.w - b.width);
  const top = clamp(b.top, b.h - b.height);
  const right = left + b.width / 2 > b.w / 2;
  const bottom = top + b.height / 2 > b.h / 2;
  const pos: FreePos = { right, bottom, dx: right ? b.w - left - b.width : left, dy: bottom ? b.h - top - b.height : top };
  localStorage.setItem(key, JSON.stringify(pos));
}

/** The tracker's current rectangle on screen. */
export const trackerBox = (height: number) => boxAt(trackerPos(), TRACKER_WIDTH, height);

/** Drops the tracker at this place and remembers it. */
export async function dropTracker(b: ScreenBox) {
  savePos(POS, b);
  await openTracker(undefined, b.height);
}

export async function openDrag(b: DragBox) {
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  await OBR.popover.open({
    id: DRAG_ID,
    url: page(`drag.html?x=${b.left}&y=${b.top}&w=${b.width}&h=${b.height}`),
    width: w,
    height: h,
    anchorReference: "POSITION",
    anchorPosition: { left: 0, top: 0 },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    hidePaper: true,
    disableClickAway: true,
    marginThreshold: 0,
  });
}

/** Opens the tracker where it was left; giving a corner snaps it there. It stays open while playing. */
export async function openTracker(corner?: Corner, height = 420) {
  if (corner) {
    localStorage.setItem("tpt-ui/corner", corner);
    localStorage.removeItem(POS);
  }
  if (!OBR.isAvailable) {
    window.open(page("tracker.html" + location.search), "tracker");
    return;
  }
  const { w, h } = await trackerBox(height);
  const p = trackerPos();
  const origin = {
    horizontal: p.right ? ("RIGHT" as const) : ("LEFT" as const),
    vertical: p.bottom ? ("BOTTOM" as const) : ("TOP" as const),
  };
  const dx = clamp(p.dx, w - TRACKER_WIDTH);
  const dy = clamp(p.dy, h - height);
  await OBR.popover.open({
    id: TRACKER_ID,
    url: page("tracker.html"),
    width: TRACKER_WIDTH,
    height,
    anchorReference: "POSITION",
    anchorPosition: { left: p.right ? w - dx : dx, top: p.bottom ? h - dy : dy },
    anchorOrigin: origin,
    transformOrigin: origin,
    disableClickAway: true,
    hidePaper: true,
    marginThreshold: 0,
  });
}

export function nextCorner(c: Corner): Corner {
  return CORNERS[(CORNERS.indexOf(c) + 1) % CORNERS.length];
}

export async function openSheet(charId: string) {
  const url = page(`sheet.html?c=${charId}`);
  if (!OBR.isAvailable) {
    window.open(url + "&" + location.search.slice(1), "sheet");
    return;
  }
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  await OBR.popover.open({
    id: SHEET_ID,
    url,
    width: 440,
    height: Math.min(720, h - 40),
    anchorReference: "POSITION",
    anchorPosition: { left: w / 2, top: h / 2 },
    anchorOrigin: { horizontal: "CENTER", vertical: "CENTER" },
    transformOrigin: { horizontal: "CENTER", vertical: "CENTER" },
  });
}

export function closeSheet() {
  if (OBR.isAvailable) OBR.popover.close(SHEET_ID);
  else window.close();
}

/** GM-only window: enemies, their hidden HP and reactions. Top-right of the screen. */
export async function openGm() {
  if (!OBR.isAvailable) {
    window.open(page("gm.html" + location.search), "gm");
    return;
  }
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  await OBR.popover.open({
    id: GM_ID,
    url: page("gm.html"),
    width: 430,
    height: Math.min(560, h - 140),
    anchorReference: "POSITION",
    anchorPosition: { left: w - 12, top: 70 },
    anchorOrigin: { horizontal: "RIGHT", vertical: "TOP" },
    transformOrigin: { horizontal: "RIGHT", vertical: "TOP" },
    disableClickAway: true,
  });
}

/** Countdown at the top-middle of the screen. */
export async function openTimer(seconds: number) {
  const url = page(`timer.html?d=${seconds}&k=${Date.now()}`);
  if (!OBR.isAvailable) {
    window.open(url, "timer");
    return;
  }
  const w = await OBR.viewport.getWidth();
  await OBR.popover.open({
    id: TIMER_ID,
    url,
    width: 240,
    height: 90,
    anchorReference: "POSITION",
    anchorPosition: { left: w / 2, top: 8 },
    anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
    transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
    hidePaper: true,
    disableClickAway: true,
    marginThreshold: 0,
  });
}

export function closeTimer() {
  if (OBR.isAvailable) OBR.popover.close(TIMER_ID);
}

/** The vote button's place: where it was dropped, else top-left, just right of the combat window (420 px). */
export const voteBox = () => boxAt(freePos(VOTE_POS) ?? { right: false, bottom: false, dx: 444, dy: 8 }, 48, 48);

export async function dropVoteButton(b: ScreenBox) {
  savePos(VOTE_POS, b);
  await openVoteButton();
}

/** Small vote button, movable. */
export async function openVoteButton() {
  const { left, top } = await voteBox();
  await OBR.popover.open({
    id: VOTE_BTN_ID,
    url: page("vote.html?m=btn"),
    width: 48,
    height: 48,
    anchorReference: "POSITION",
    anchorPosition: { left, top },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    hidePaper: true,
    disableClickAway: true,
    marginThreshold: 0,
  });
}

/** One-line question field, next to the button: below it, or above when it sits in the lower half. */
async function openVoteAsk() {
  const b = await voteBox();
  const width = Math.min(420, b.w - 20);
  await OBR.popover.open({
    id: VOTE_ASK_ID,
    url: page("vote.html?m=ask"),
    width,
    height: 60,
    anchorReference: "POSITION",
    anchorPosition: { left: clamp(b.left, b.w - width - 8), top: b.top > b.h / 2 ? b.top - 62 : b.top + 50 },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    hidePaper: true,
    disableClickAway: true,
    marginThreshold: 0,
  });
}

/** Opens or closes the question field and tells this player's vote buttons. */
export async function toggleVoteAsk(open: boolean) {
  await OBR.broadcast.sendMessage(VOTE_ASK_CHANNEL, { open }, { destination: "LOCAL" });
  if (open) await openVoteAsk();
  else await OBR.popover.close(VOTE_ASK_ID);
}

/** The running question, top-middle; `top` leaves room for the countdown. */
export async function openVoteBar(since: number, top: number) {
  const w = await OBR.viewport.getWidth();
  await OBR.popover.open({
    id: VOTE_BAR_ID,
    url: page(`vote.html?m=bar&t=${since}`),
    width: Math.min(480, w - 20),
    height: 150,
    anchorReference: "POSITION",
    anchorPosition: { left: w / 2, top },
    anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
    transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
    hidePaper: true,
    disableClickAway: true,
    marginThreshold: 0,
  });
}

export const closeVoteBar = () => OBR.popover.close(VOTE_BAR_ID);

/** Shared notes, top-left of the screen. */
export async function openNotes() {
  if (!OBR.isAvailable) {
    window.open(page("notes.html"), "notes");
    return;
  }
  const h = await OBR.viewport.getHeight();
  await OBR.popover.open({
    id: NOTES_ID,
    url: page("notes.html"),
    width: 600,
    height: Math.min(900, h - 100),
    anchorReference: "POSITION",
    anchorPosition: { left: 70, top: 70 },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    disableClickAway: true,
  });
}

export function closeGm() {
  if (OBR.isAvailable) OBR.popover.close(GM_ID);
  else window.close();
}

export interface Letter {
  to: string[];
  title: string;
  text: string;
}

/** Shows a GM message in the middle of the screen. */
export async function openLetter(title: string, text: string) {
  const url = page(`letter.html?t=${encodeURIComponent(title)}&m=${encodeURIComponent(text)}`);
  if (!OBR.isAvailable) {
    window.open(url, "letter");
    return;
  }
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  await OBR.popover.open({
    id: LETTER_ID,
    url,
    width: Math.min(560, w - 40),
    height: Math.min(380, h - 40),
    anchorReference: "POSITION",
    anchorPosition: { left: w / 2, top: h / 2 },
    anchorOrigin: { horizontal: "CENTER", vertical: "CENTER" },
    transformOrigin: { horizontal: "CENTER", vertical: "CENTER" },
    hidePaper: true,
  });
}

export function closeLetter() {
  if (OBR.isAvailable) OBR.popover.close(LETTER_ID);
  else window.close();
}

/** Big "Tour de X" banner across the middle of the screen; it closes itself. */
export function openBanner(name: string, enemy = false, react?: EnemyReact) {
  return showBanner(
    react ? `banner.html?react=1&n=${encodeURIComponent(react.enemy)}` : enemy ? "banner.html?enemy=1" : `banner.html?n=${encodeURIComponent(name)}`,
  );
}

export type VoteResult = "yes" | "no" | "tie";
/** Result of a vote: green yes, red no, gold tie; `answer` is the winning choice (blue or orange) when the question had two. */
export const openVoteBanner = (result: VoteResult, question: string, answer?: string) =>
  showBanner(`banner.html?vote=${result}&n=${encodeURIComponent(question)}${answer ? `&a=${encodeURIComponent(answer)}` : ""}`, 280);

async function showBanner(path: string, height = 200) {
  const url = page(path);
  if (!OBR.isAvailable) {
    window.open(url, "banner");
    return;
  }
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  await OBR.popover.open({
    id: BANNER_ID,
    url,
    width: w,
    height,
    anchorReference: "POSITION",
    anchorPosition: { left: w / 2, top: h / 2 },
    anchorOrigin: { horizontal: "CENTER", vertical: "CENTER" },
    transformOrigin: { horizontal: "CENTER", vertical: "CENTER" },
    hidePaper: true,
    marginThreshold: 0,
  });
}
