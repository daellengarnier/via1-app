"use client";

import { normalizeHomeLayout, DEFAULT_HOME_LAYOUT_V2, isDivider, type HomeBlockId, type HomeLayout } from "@/lib/home-layout";

// Layout des neuen Starts im Browser: localStorage als schneller Spiegel,
// /api/home/layout als Quelle. Geteilt zwischen Start und "Alles".

export const LS_LAYOUT = "via1-home-layout";
export const HOME_LAYOUT_EVENT = "via1:home-layout-changed";

export function readLayout(): HomeLayout {
  if (typeof window === "undefined") return normalizeHomeLayout(null, DEFAULT_HOME_LAYOUT_V2);
  try {
    const raw = window.localStorage.getItem(LS_LAYOUT);
    return normalizeHomeLayout(raw ? JSON.parse(raw) : null, DEFAULT_HOME_LAYOUT_V2);
  } catch {
    return normalizeHomeLayout(null, DEFAULT_HOME_LAYOUT_V2);
  }
}

export function persistLayout(next: HomeLayout) {
  window.localStorage.setItem(LS_LAYOUT, JSON.stringify(next));
  fetch("/api/home/layout", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(next),
  }).catch(() => {});
}

// Widget sichtbar machen und ans Ende der sichtbaren Widgets stellen.
// Gibt false zurueck, wenn es schon auf dem Start ist.
export function showWidget(layout: HomeLayout, id: HomeBlockId): HomeLayout | null {
  if (!layout.hidden.includes(id) && layout.order.includes(id)) return null;
  const visible = layout.order.filter((x) => !isDivider(x) && !layout.hidden.includes(x));
  const order = layout.order.filter((x) => x !== id);
  const lastVisible = visible.filter((x) => x !== id).pop();
  const at = lastVisible ? order.indexOf(lastVisible) + 1 : 0;
  order.splice(at, 0, id);
  return { ...layout, order, hidden: layout.hidden.filter((x) => x !== id) };
}

async function loadLayout(): Promise<HomeLayout> {
  try {
    const r = await fetch("/api/home/layout");
    if (r.ok) {
      const d = (await r.json()) as { isDefault?: boolean };
      return normalizeHomeLayout(d.isDefault ? null : d, DEFAULT_HOME_LAYOUT_V2);
    }
  } catch {
    // localStorage reicht
  }
  return readLayout();
}

export function isOnHome(id: HomeBlockId): boolean {
  const l = readLayout();
  return l.order.includes(id) && !l.hidden.includes(id);
}

export async function addWidgetToHome(id: HomeBlockId): Promise<"added" | "exists"> {
  const next = showWidget(await loadLayout(), id);
  if (!next) return "exists";
  persistLayout(next);
  window.dispatchEvent(new CustomEvent(HOME_LAYOUT_EVENT));
  return "added";
}

export async function removeWidgetFromHome(id: HomeBlockId): Promise<void> {
  const layout = await loadLayout();
  if (layout.hidden.includes(id)) return;
  persistLayout({ ...layout, hidden: [...layout.hidden, id] });
  window.dispatchEvent(new CustomEvent(HOME_LAYOUT_EVENT));
}
