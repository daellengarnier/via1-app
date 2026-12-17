"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { LaundryWidget } from "./LaundryWidget";
import { Widget, WIDGET_LABELS } from "./widgets";
import { openAlles } from "./alles-events";
import { DroneOverlay, type DroneFlightInfo } from "@/components/DroneOverlay";
import {
  normalizeHomeLayout,
  isDivider,
  type HomeBlockId,
  type HomeLayout,
} from "@/lib/home-layout";

// Neuer Start (Redesign 2026-12): Waschkueche fix oben, darunter die
// Widgets, die jede Person selbst waehlt und anordnet. Gespeichert wie
// bisher in users.homeLayout (siehe src/lib/home-layout.ts).

const LS_LAYOUT = "via1-home-layout";

function readLayout(): HomeLayout {
  if (typeof window === "undefined") return normalizeHomeLayout(null);
  try {
    const raw = window.localStorage.getItem(LS_LAYOUT);
    return normalizeHomeLayout(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeHomeLayout(null);
  }
}

// Widgets nebeneinander gruppieren: zwei kleine bilden eine Zeile,
// ein grosses steht allein.
function toRows(ids: HomeBlockId[], layout: HomeLayout): HomeBlockId[][] {
  const rows: HomeBlockId[][] = [];
  let pending: HomeBlockId | null = null;
  for (const id of ids) {
    if (layout.sizes[id] === "l") {
      if (pending) {
        rows.push([pending]);
        pending = null;
      }
      rows.push([id]);
    } else if (pending) {
      rows.push([pending, id]);
      pending = null;
    } else {
      pending = id;
    }
  }
  if (pending) rows.push([pending]);
  return rows;
}

function todayLabel(): string {
  return new Date().toLocaleDateString("de-CH", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export default function HomeV2() {
  const { data: session } = useSession();
  const [layout, setLayout] = useState<HomeLayout>(() => normalizeHomeLayout(null));
  const [today, setToday] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState<string>("");
  const [profileMissing, setProfileMissing] = useState(false);
  const [notifCount, setNotifCount] = useState(0);
  const [drone, setDrone] = useState<DroneFlightInfo | null>(null);

  useEffect(() => {
    setLayout(readLayout());
    setToday(todayLabel());
    fetch("/api/home/layout")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: unknown) => {
        if (!d) return;
        const l = normalizeHomeLayout(d);
        setLayout(l);
        window.localStorage.setItem(LS_LAYOUT, JSON.stringify(l));
      })
      .catch(() => {});
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((p: { displayName?: string; fullName?: string; birthday?: string; room?: string } | null) => {
        if (!p) return;
        if (p.displayName) setName(p.displayName);
        setProfileMissing(!p.fullName || !p.birthday || !p.room);
      })
      .catch(() => {});
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((n: unknown) => {
        if (Array.isArray(n)) setNotifCount(n.length);
      })
      .catch(() => {});
  }, []);

  // Drohne: globaler Spass-State, Start/Stop in "Alles" > Extras.
  const loadDrone = useCallback(async () => {
    try {
      const res = await fetch("/api/drohne", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { flight: DroneFlightInfo | null };
      setDrone(data.flight);
    } catch {
      // ignore
    }
  }, []);
  const droneActive = drone !== null;
  useEffect(() => {
    loadDrone();
    const id = window.setInterval(() => {
      if (!document.hidden) loadDrone();
    }, droneActive ? 10_000 : 60_000);
    window.addEventListener("via1:drone-changed", loadDrone);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("via1:drone-changed", loadDrone);
    };
  }, [droneActive, loadDrone]);

  function save(next: HomeLayout) {
    setLayout(next);
    window.localStorage.setItem(LS_LAYOUT, JSON.stringify(next));
    fetch("/api/home/layout", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
  }

  const visible = layout.order.filter((id) => !isDivider(id) && !layout.hidden.includes(id) && WIDGET_LABELS[id]);
  const hidden = layout.order.filter((id) => !isDivider(id) && layout.hidden.includes(id) && WIDGET_LABELS[id]);

  function move(id: HomeBlockId, dir: -1 | 1) {
    const idx = visible.indexOf(id);
    const swap = visible[idx + dir];
    if (!swap) return;
    const order = [...layout.order];
    const a = order.indexOf(id);
    const b = order.indexOf(swap);
    [order[a], order[b]] = [order[b]!, order[a]!];
    save({ ...layout, order });
  }

  function toggleSize(id: HomeBlockId) {
    save({ ...layout, sizes: { ...layout.sizes, [id]: layout.sizes[id] === "l" ? "s" : "l" } });
  }

  function hide(id: HomeBlockId) {
    save({ ...layout, hidden: [...layout.hidden, id] });
  }

  function show(id: HomeBlockId) {
    // ans Ende der sichtbaren Widgets stellen
    const order = layout.order.filter((x) => x !== id);
    const lastVisible = visible[visible.length - 1];
    const at = lastVisible ? order.indexOf(lastVisible) + 1 : 0;
    order.splice(at, 0, id);
    save({ ...layout, order, hidden: layout.hidden.filter((x) => x !== id) });
  }

  const displayName = name || session?.user?.name || "";
  const initial = displayName.charAt(0).toUpperCase() || "?";

  return (
    <div className="min-h-screen bg-night-bg px-4 pb-36 pt-5 font-sans text-night-text">
      <header className="mb-3 flex items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="min-h-[18px] text-[13px] text-night-muted">{today}</span>
          <h1 className="truncate font-grotesk text-[26px] font-semibold tracking-tight">
            {editing ? "Start anpassen" : `Hoi ${displayName}`}
          </h1>
        </div>
        {editing ? (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="h-11 shrink-0 rounded-full bg-night-aqua px-5 text-sm font-semibold text-[#07202b]"
          >
            Fertig
          </button>
        ) : (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => openAlles()}
              className="flex h-11 items-center gap-2 rounded-full bg-night-raised px-3.5 text-sm font-medium"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
              </svg>
              Alles
            </button>
            <Link
              href="/profil"
              aria-label={notifCount > 0 ? `Profil, ${notifCount} Benachrichtigungen` : "Profil"}
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-night-aqua text-[15px] font-semibold text-night-bg"
            >
              {initial}
              {notifCount > 0 && (
                <span className="absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-night-bg bg-night-amber" />
              )}
            </Link>
          </div>
        )}
      </header>

      <div className="flex flex-col gap-2.5">
        <LaundryWidget />

        {profileMissing && !editing && (
          <Link
            href="/profil"
            className="flex items-center justify-between gap-3 rounded-[20px] border border-night-amber/30 bg-night-amber/10 px-4 py-3 text-sm text-[#ffcf85]"
          >
            Dein Profil ist noch nicht vollständig
            <span aria-hidden="true">›</span>
          </Link>
        )}

        {!editing &&
          toRows(visible, layout).map((row) => (
            <div key={row.join("+")} className={row.length === 2 ? "grid grid-cols-2 gap-2.5" : ""}>
              {row.map((id) => (
                <Widget key={id} id={id} size={layout.sizes[id]} />
              ))}
            </div>
          ))}

        {editing && (
          <>
            <ul className="flex flex-col gap-2">
              {visible.map((id, i) => (
                <li
                  key={id}
                  className="flex items-center gap-2 rounded-[20px] border border-dashed border-[#3a4456] bg-night-card py-2 pl-4 pr-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{WIDGET_LABELS[id]}</span>
                    <span className="text-xs text-night-muted">{layout.sizes[id] === "l" ? "gross" : "klein"}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleSize(id)}
                    className="h-10 rounded-full bg-night-raised px-3 text-xs font-medium"
                  >
                    {layout.sizes[id] === "l" ? "Klein" : "Gross"}
                  </button>
                  <button
                    type="button"
                    aria-label={`${WIDGET_LABELS[id]} nach oben`}
                    disabled={i === 0}
                    onClick={() => move(id, -1)}
                    className="h-10 w-10 rounded-full bg-night-raised disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`${WIDGET_LABELS[id]} nach unten`}
                    disabled={i === visible.length - 1}
                    onClick={() => move(id, 1)}
                    className="h-10 w-10 rounded-full bg-night-raised disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`${WIDGET_LABELS[id]} entfernen`}
                    onClick={() => hide(id)}
                    className="h-10 w-10 rounded-full bg-night-raised text-night-amber"
                  >
                    −
                  </button>
                </li>
              ))}
            </ul>
            {hidden.length > 0 && (
              <section className="mt-3 flex flex-col gap-2 px-1">
                <h2 className="font-grotesk text-lg font-semibold">Widgets hinzufügen</h2>
                <div className="flex flex-wrap gap-2">
                  {hidden.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => show(id)}
                      className="flex h-10 items-center gap-1.5 rounded-full border border-night-edge bg-night-raised px-3.5 text-[13px]"
                    >
                      <span className="text-base text-night-aqua">+</span>
                      {WIDGET_LABELS[id]}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-1 flex h-11 items-center gap-2 self-center rounded-full border border-night-edge px-4 text-[13px] text-night-muted"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
            Start anpassen
          </button>
        )}
      </div>

      {drone && (
        <DroneOverlay
          flight={drone}
          onStopped={() => {
            setDrone(null);
            loadDrone();
          }}
          onComplaintAdded={loadDrone}
        />
      )}
    </div>
  );
}
