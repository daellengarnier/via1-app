"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { switchDesign } from "@/lib/design";
import { Sheet } from "./Sheet";
import { OPEN_ALLES_EVENT } from "./alles-events";

// "Alles": ersetzt seit dem Redesign (2026-12) das Hamburger-Menu und
// die Icon-Kacheln. Benachrichtigungen oben, dann alle Bereiche nach
// Gruppen, Extras (Spiele, Drohne) ganz unten.

interface Notification {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
}

interface Item {
  label: string;
  href: string;
  external?: boolean;
}

const GROUPS: { title: string; color: string; items: Item[] }[] = [
  {
    title: "HAUS",
    color: "text-clay-coral",
    items: [
      { label: "Termine", href: "/termine" },
      { label: "Aufgaben", href: "/aufgaben" },
      { label: "Aktivitäten", href: "/aktivitaeten" },
      { label: "Pinnwand", href: "/pinnwand" },
      { label: "Schäden", href: "/schaeden" },
      { label: "Hausbuch", href: "/hausbuch" },
      { label: "Sauna", href: "/sauna" },
      { label: "Putzplan", href: "/putzplan" },
      { label: "Gästewohnwagen", href: "/gaesti" },
      { label: "Bewohnende", href: "/bewohnende" },
      { label: "Flohmi", href: "/flohmi" },
      { label: "Kaffee", href: "/kaffee" },
    ],
  },
  {
    title: "MEINE WG",
    color: "text-clay-lilac",
    items: [{ label: "Meine WG", href: "/meine-wg" }],
  },
  {
    title: "BEZAHLEN (TWINT)",
    color: "text-clay-label",
    items: [
      { label: "Spinnerei", href: "https://pay.raisenow.io/mpmxz", external: true },
      { label: "Verein Uuh", href: "https://pay.raisenow.io/hzqxq", external: true },
    ],
  },
  {
    title: "ICH",
    color: "text-clay-label",
    items: [
      { label: "Profil", href: "/profil" },
      { label: "Feedback", href: "/feedback" },
    ],
  },
  {
    title: "EXTRAS",
    color: "text-clay-muted",
    items: [
      { label: "3D-Modell", href: "/modell" },
      { label: "Bilder", href: "/bilder" },
      { label: "Snake", href: "/snake" },
      { label: "Tetris", href: "/tetris" },
    ],
  },
];

function age(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "jetzt";
  if (mins < 60) return `vor ${mins} Min.`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `vor ${hrs} Std.`;
  const days = Math.floor(hrs / 24);
  return `vor ${days} ${days === 1 ? "Tag" : "Tagen"}`;
}

export function AllesSheet() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const isAdmin = (session?.user?.roles || []).includes("ADMIN");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [droneActive, setDroneActive] = useState<boolean | null>(null);
  const [droneMsg, setDroneMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) setNotifications((await res.json()) as Notification[]);
    } catch {
      // ignore
    }
  }, []);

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
    loadNotifications();
    loadDrone();
  }, [open, loadNotifications, loadDrone]);

  // Beim Navigieren schliessen.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  async function dismiss(id: string) {
    setNotifications((n) => n.filter((x) => x.id !== id));
    await fetch(`/api/notifications/${id}`, { method: "DELETE" }).catch(() => {});
  }

  async function clearAll() {
    setNotifications([]);
    await fetch("/api/notifications", { method: "DELETE" }).catch(() => {});
  }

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

  const q = query.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({
    ...g,
    items: q ? g.items.filter((i) => i.label.toLowerCase().includes(q)) : g.items,
  })).filter((g) => g.items.length > 0);

  return (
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

      {!q && notifications.length > 0 && (
        <section className="mb-5 flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-clay-brick">
              BENACHRICHTIGUNGEN · {notifications.length}
            </h3>
            <button type="button" onClick={clearAll} className="h-9 px-2 text-xs text-clay-muted">
              Alle löschen
            </button>
          </div>
          {notifications.slice(0, 6).map((n) => (
            <div key={n.id} className="flex items-start gap-2 clay-card rounded-2xl bg-clay-raised p-3">
              <Link href={n.link || "/"} onClick={() => dismiss(n.id)} className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{n.title}</span>
                {n.body && <span className="block truncate text-xs text-clay-muted">{n.body}</span>}
                <span className="text-[11px] text-clay-muted">{age(n.createdAt)}</span>
              </Link>
              <button
                type="button"
                onClick={() => dismiss(n.id)}
                aria-label="Benachrichtigung entfernen"
                className="h-8 w-8 shrink-0 rounded-full text-clay-muted"
              >
                ×
              </button>
            </div>
          ))}
        </section>
      )}

      <div className="flex flex-col gap-5">
        {groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h3 className={`px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] ${g.color}`}>{g.title}</h3>
            <div className="grid grid-cols-2 gap-2">
              {g.items.map((it) =>
                it.external ? (
                  <a
                    key={it.href}
                    href={it.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-12 items-center justify-between clay-pill rounded-2xl bg-clay-raised px-3.5 font-bold text-sm"
                  >
                    {it.label}
                    <span aria-hidden="true" className="text-clay-muted">↗</span>
                  </a>
                ) : (
                  <Link
                    key={it.href}
                    href={it.href}
                    className="flex min-h-12 items-center clay-pill rounded-2xl bg-clay-raised px-3.5 font-bold text-sm"
                  >
                    {it.label}
                  </Link>
                )
              )}
              {g.title === "EXTRAS" && droneActive !== null && (
                <button
                  type="button"
                  onClick={toggleDrone}
                  className="flex min-h-12 items-center clay-pill rounded-2xl bg-clay-raised px-3.5 font-bold text-left text-sm disabled:opacity-50"
                >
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
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex min-h-12 items-center rounded-2xl px-1 text-left text-sm text-clay-soft"
            >
              Abmelden
            </button>
          </section>
        )}
      </div>
    </Sheet>
  );
}
