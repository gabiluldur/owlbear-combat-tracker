import OBR from "@owlbear-rodeo/sdk";

/**
 * Browsers keep the entry pages for 10 minutes, so a refresh right after an update still runs the old version.
 * Re-downloading the page replaces that copy: the next refresh is up to date. Resolves to true when this one is old.
 */
export async function refreshCache(): Promise<boolean> {
  try {
    const html = await (await fetch(location.href, { cache: "reload" })).text();
    const live = html.match(/assets\/(\d+)\//)?.[1];
    return !!live && live !== __BUILD__;
  } catch {
    return false;
  }
}

export async function noticeUpdate() {
  if (await refreshCache()) OBR.notification.show("All In One mis à jour : rafraîchis la page", "INFO");
}
