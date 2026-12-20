"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { switchDesign } from "@/lib/design";
import { Sheet } from "./Sheet";
import { OPEN_ALLES_EVENT } from "./alles-events";
import { addWidgetToHome, removeWidgetFromHome, isOnHome } from "./home-layout-client";
import { WIDGET_LABELS } from "./widgets";
import type { HomeBlockId } from "@/lib/home-layout";

// "Alles": ersetzt seit dem Redesign (2026-12) das Hamburger-Menu und
// die Icon-Kacheln. Benachrichtigungen liegen hinter der Glocke im Start.
// Bereiche als Knete-Kacheln nach Gruppen. Lange druecken (oder
// Rechtsklick) oeffnet das Menu: Anpinnen, Als Widget auf Start, Oeffnen.
// Angepinnte Kacheln stehen oben, gespeichert pro Geraet.

interface Item {
  label: string;
  href: string;
  icon?: string;
  external?: boolean;
  widget?: HomeBlockId;
}

const GROUPS: { title: string; color: string; items: Item[] }[] = [
  {
    title: "ALLTAG",
    color: "text-clay-coral",
    items: [
      { label: "Termine", href: "/termine", icon: "calendar", widget: "termin" },
      { label: "Aufgaben", href: "/aufgaben", icon: "tasks", widget: "aufgaben" },
      { label: "Aktivitäten", href: "/aktivitaeten", icon: "activity", widget: "aktivitaet" },
      { label: "Pinnwand", href: "/pinnwand", icon: "board", widget: "pinnwand" },
      { label: "Putzplan", href: "/putzplan", icon: "clean", widget: "putzen" },
      { label: "Kaffee", href: "/kaffee", icon: "coffee", widget: "kaffee" },
    ],
  },
  {
    title: "IM HAUS",
    color: "text-clay-brick",
    items: [
      { label: "Sauna", href: "/sauna", icon: "sauna", widget: "sauna" },
      { label: "Gäste", href: "/gaesti", icon: "gaesti", widget: "gaesti" },
      { label: "Schäden", href: "/schaeden", icon: "schaeden", widget: "schaeden" },
      { label: "Hausbuch", href: "/hausbuch", icon: "hausbuch", widget: "hausbuch" },
      { label: "Protokolle", href: "/hausbuch/sitzungsprotokolle", icon: "protokolle", widget: "protokolle" },
      { label: "Bewohnende", href: "/bewohnende", icon: "bewohnende", widget: "bewohnende" },
      { label: "Flohmi", href: "/flohmi", icon: "flohmi", widget: "flohmi" },
    ],
  },
  {
    title: "MEINE WG",
    color: "text-clay-lilac",
    items: [
      { label: "Übersicht", href: "/meine-wg", icon: "wg" },
      { label: "Kochplan", href: "/meine-wg?zu=kochplan", icon: "pot", widget: "kochen" },
      { label: "Einkaufsliste", href: "/meine-wg?zu=einkauf", icon: "einkauf", widget: "einkauf" },
      { label: "Ämtli", href: "/meine-wg?zu=aemtli", icon: "aemtli" },
      { label: "Hafermilch", href: "/meine-wg?zu=hafermilch", icon: "milch" },
      { label: "Doodle", href: "/meine-wg?zu=doodle", icon: "doodle" },
    ],
  },
  {
    title: "BEZAHLEN (TWINT)",
    color: "text-clay-label",
    items: [
      { label: "Spinnerei", href: "https://pay.raisenow.io/mpmxz", icon: "spinnerei", external: true, widget: "twint" },
      { label: "Verein Uuh", href: "https://pay.raisenow.io/hzqxq", icon: "verein", external: true, widget: "twint" },
    ],
  },
  {
    title: "ICH",
    color: "text-clay-label",
    items: [
      { label: "Profil", href: "/profil", icon: "alien" },
      { label: "Feedback", href: "/feedback", icon: "feedback" },
    ],
  },
  {
    title: "EXTRAS",
    color: "text-clay-muted",
    items: [
      { label: "Snake", href: "/snake", icon: "snake" },
      { label: "Tetris", href: "/tetris", icon: "tetris" },
    ],
  },
];

const ALL_ITEMS = GROUPS.flatMap((g) => g.items);
const LS_PINS = "via1-alles-pins";

function readPins(): string[] {
  try {
    const raw = window.localStorage.getItem(LS_PINS);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function Tile({ it, onMenu }: { it: Item; onMenu: (it: Item) => void }) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start = () => {
    fired.current = false;
    timer.current = window.setTimeout(() => {
      fired.current = true;
      onMenu(it);
    }, 450);
  };
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const props = {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      cancel();
      if (!fired.current) onMenu(it);
      fired.current = true;
    },
    onClick: (e: React.MouseEvent) => {
      if (fired.current) {
        e.preventDefault();
        fired.current = false;
      }
    },
    className:
      "alles-tile clay-pill relative flex min-h-[86px] select-none flex-col items-center justify-end gap-1 rounded-[20px] bg-[#eee1cf] px-1.5 pb-2 pt-1 text-center",
  };
  const inner = (
    <>
      {it.icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/clay/${it.icon}.webp`} alt="" aria-hidden="true" width={52} height={52} className="clay-obj pointer-events-none h-[56px] w-[56px] object-contain" draggable={false} />
      ) : (
        <span aria-hidden="true" className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-clay-raised font-fraunces text-[20px] font-bold text-clay-coral">
          {it.label.charAt(0)}
        </span>
      )}
      <span lang="de" className="line-clamp-2 w-full break-words text-[12px] font-extrabold leading-tight [hyphens:auto]">{it.label}</span>
      {it.external && <span aria-hidden="true" className="absolute right-2 top-1.5 text-[11px] text-clay-muted">↗</span>}
    </>
  );
  return it.external ? (
    <a href={it.href} target="_blank" rel="noopener noreferrer" {...props}>
      {inner}
    </a>
  ) : (
    <Link href={it.href} {...props}>
      {inner}
    </Link>
  );
}

export function AllesSheet() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const isAdmin = (session?.user?.roles || []).includes("ADMIN");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [droneActive, setDroneActive] = useState<boolean | null>(null);
  const [pins, setPins] = useState<string[]>([]);
  const [menu, setMenu] = useState<Item | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [droneMsg, setDroneMsg] = useState<string | null>(null);

  const loadDrone = useCallback(async () => {
    try {
      const res = await fetch("/api/drohne", { cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as { flight: unknown };
      setDroneActive(d.flight !== null);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_ALLES_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ALLES_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setDroneMsg(null);
    setPins(readPins());
    setToast(null);
    loadDrone();
  }, [open, loadDrone]);

  // Beim Navigieren schliessen.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  async function toggleDrone() {
    setDroneMsg(null);
    const res = await fetch(droneActive ? "/api/drohne/stop" : "/api/drohne", { method: "POST" }).catch(() => null);
    if (!res || !res.ok) {
      const d = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
      setDroneMsg(d.error ?? "Hat nicht geklappt");
      return;
    }
    window.dispatchEvent(new CustomEvent("via1:drone-changed"));
    loadDrone();
  }

  function togglePin(it: Item) {
    const next = pins.includes(it.href) ? pins.filter((h) => h !== it.href) : [...pins, it.href];
    setPins(next);
    window.localStorage.setItem(LS_PINS, JSON.stringify(next));
    setMenu(null);
  }

  async function asWidget(it: Item) {
    if (!it.widget) return;
    setMenu(null);
    const name = WIDGET_LABELS[it.widget] ?? it.label;
    if (isOnHome(it.widget)) {
      await removeWidgetFromHome(it.widget);
      setToast(`${name} ist vom Start entfernt`);
      return;
    }
    const r = await addWidgetToHome(it.widget);
    setToast(r === "added" ? `${name} ist jetzt auf dem Start` : `${name} ist schon auf dem Start`);
  }

  const pinned = pins.map((h) => ALL_ITEMS.find((i) => i.href === h)).filter((i): i is Item => !!i);
  const q = query.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({
    ...g,
    items: q ? g.items.filter((i) => i.label.toLowerCase().includes(q)) : g.items,
  })).filter((g) => g.items.length > 0);

  return (
    <>
    <Sheet open={open} onClose={() => setOpen(false)} title="Alles" full>
      <label className="mb-4 flex h-12 items-center gap-2.5 rounded-full border border-clay-edge bg-clay-bg px-4 text-clay-muted">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5" />
        </svg>
        <span className="sr-only">Suchen</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Suchen, z.B. Gäste oder Sauna"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-clay-ink placeholder:text-clay-muted focus:outline-none"
        />
      </label>

      {toast && (
        <p role="status" className="mb-3 rounded-2xl bg-clay-mint/60 px-3 py-2 text-sm font-bold text-[#1f4a3a]">
          {toast}
        </p>
      )}

      {!q && (
        <section className="mb-5 flex flex-col gap-2">
          <h3 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-clay-coral">ANGEPINNT</h3>
          {pinned.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {pinned.map((it) => (
                <Tile key={it.href} it={it} onMenu={setMenu} />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border-2 border-dashed border-clay-edge px-3 py-3 text-[13px] font-semibold text-clay-muted">
              Lange auf eine Kachel drücken, um sie hier anzupinnen oder als Widget auf den Start zu legen.
            </p>
          )}
        </section>
      )}

      <div className="flex flex-col gap-5">
        {groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h3 className={`px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] ${g.color}`}>{g.title}</h3>
            <div className="grid grid-cols-3 gap-2">
              {g.items.map((it) => (
                <Tile key={it.href} it={it} onMenu={setMenu} />
              ))}
              {g.title === "EXTRAS" && droneActive !== null && (
                <button
                  type="button"
                  onClick={toggleDrone}
                  className="clay-pill flex min-h-[86px] flex-col items-center justify-center gap-1 rounded-[20px] bg-[#eee1cf] px-1.5 text-[12px] font-extrabold"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/clay/drone.webp" alt="" aria-hidden="true" className="clay-obj h-[58px] w-[58px] object-contain" />
                  {droneActive ? "Drohne landen" : "Drohne starten"}
                </button>
              )}
            </div>
            {g.title === "EXTRAS" && droneMsg && <p className="px-1 text-xs text-clay-brick">{droneMsg}</p>}
          </section>
        ))}

        {!q && (
          <section className="flex flex-col gap-2 border-t border-clay-line pt-4">
            {isAdmin && (
              <Link href="/admin/users" className="flex min-h-12 items-center rounded-2xl px-1 text-sm text-clay-soft">
                Admin: Benutzer &amp; WGs
              </Link>
            )}
            <button
              type="button"
              onClick={() => switchDesign("classic")}
              className="flex min-h-12 items-center rounded-2xl px-1 text-left text-sm text-clay-soft"
            >
              Zurück zum alten Design
            </button>
            <button
              type="button"
              onClick={() => {
                // Zwischengespeicherte Widget-Daten nicht auf dem Geraet lassen.
                try {
                  Object.keys(window.localStorage)
                    .filter((k) => k.startsWith("via1-w:"))
                    .forEach((k) => window.localStorage.removeItem(k));
                } catch {
                  // ignore
                }
                void signOut({ callbackUrl: "/login" });
              }}
              className="flex min-h-12 items-center rounded-2xl px-1 text-left text-sm text-clay-soft"
            >
              Abmelden
            </button>
          </section>
        )}
      </div>
    </Sheet>
      <Sheet open={menu !== null} onClose={() => setMenu(null)} title={menu?.label ?? ""}>
        {menu && (
          <div className="flex flex-col gap-2">
            <button type="button" onClick={() => togglePin(menu)} className="clay-pill flex h-12 items-center gap-3 rounded-2xl bg-clay-raised px-4 text-left text-[15px] font-bold">
              <span aria-hidden="true">📌</span>
              {pins.includes(menu.href) ? "Nicht mehr anpinnen" : "Anpinnen"}
            </button>
            {menu.widget && (
              <button type="button" onClick={() => asWidget(menu)} className="clay-pill flex h-12 items-center gap-3 rounded-2xl bg-clay-raised px-4 text-left text-[15px] font-bold">
                <span aria-hidden="true">{isOnHome(menu.widget) ? "➖" : "➕"}</span>
                {isOnHome(menu.widget) ? "Vom Start entfernen" : "Als Widget auf Start"}
              </button>
            )}
            {menu.external ? (
              <a href={menu.href} target="_blank" rel="noopener noreferrer" onClick={() => setMenu(null)} className="flex h-12 items-center gap-3 rounded-2xl px-4 text-[15px] font-bold text-clay-soft">
                <span aria-hidden="true">↗</span>
                Öffnen
              </a>
            ) : (
              <Link href={menu.href} onClick={() => setMenu(null)} className="flex h-12 items-center gap-3 rounded-2xl px-4 text-[15px] font-bold text-clay-soft">
                <span aria-hidden="true">→</span>
                Öffnen
              </Link>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
