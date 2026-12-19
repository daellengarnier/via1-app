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
  DEFAULT_HOME_LAYOUT_V2,
  isDivider,
  type HomeBlockId,
  type HomeLayout,
} from "@/lib/home-layout";

// Neuer Start (Redesign 2026-12): Waschkueche fix oben, darunter die
// Widgets, die jede Person selbst waehlt und anordnet. Gespeichert wie
// bisher in users.homeLayout (siehe src/lib/home-layout.ts).

const LS_LAYOUT = "via1-home-layout";

function readLayout(): HomeLayout {
  if (typeof window === "undefined") return normalizeHomeLayout(null, DEFAULT_HOME_LAYOUT_V2);
  try {
    const raw = window.localStorage.getItem(LS_LAYOUT);
    return normalizeHomeLayout(raw ? JSON.parse(raw) : null, DEFAULT_HOME_LAYOUT_V2);
  } catch {
    return normalizeHomeLayout(null, DEFAULT_HOME_LAYOUT_V2);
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
  const [layout, setLayout] = useState<HomeLayout>(() => normalizeHomeLayout(null, DEFAULT_HOME_LAYOUT_V2));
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
        const l = normalizeHomeLayout(d, DEFAULT_HOME_LAYOUT_V2);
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
    <div className="min-h-screen bg-clay-bg px-4 pb-36 pt-5 font-nunito text-clay-ink">
      <header className="mb-3 flex items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="min-h-[16px] text-[11px] font-extrabold uppercase tracking-[0.1em] text-clay-label">{today}</span>
          <h1 className="truncate font-fraunces text-[34px] font-bold leading-tight tracking-tight">
            {editing ? "Start anpassen" : `Hoi ${displayName}`}
            <span className="text-clay-coral">.</span>
          </h1>
        </div>
        {editing ? (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="clay-pill h-11 shrink-0 rounded-full bg-clay-coral px-5 text-sm font-extrabold text-clay-white"
          >
            Fertig
          </button>
        ) : (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => openAlles()}
              className="clay-pill flex h-11 items-center gap-2 rounded-full bg-clay-ink px-4 text-sm font-extrabold text-clay-raised"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
              </svg>
              Alles
            </button>
            <Link
              href="/profil"
              aria-label={notifCount > 0 ? `Profil, ${notifCount} Benachrichtigungen` : "Profil"}
              className="clay-pill relative flex h-11 w-11 items-center justify-center rounded-full bg-clay-peach text-[15px] font-extrabold text-clay-ink"
            >
              {initial}
              {notifCount > 0 && (
                <span className="absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-clay-bg bg-clay-coral" />
              )}
            </Link>
          </div>
        )}
      </header>

      <div className="flex flex-col gap-3">
        <LaundryWidget />

        {profileMissing && !editing && (
          <Link
            href="/profil"
            className="flex items-center justify-between gap-3 clay-card rounded-[22px] bg-clay-peach/60 px-4 py-3 text-sm font-bold text-[#5a2416]"
          >
            Dein Profil ist noch nicht vollständig
            <span aria-hidden="true">›</span>
          </Link>
        )}

        {!editing &&
          toRows(visible, layout).map((row) => (
            <div key={row.join("+")} className={row.length === 2 ? "grid grid-cols-2 gap-3" : ""}>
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
                  className="flex items-center gap-2 clay-card rounded-[22px] border-2 border-dashed border-clay-edge bg-clay-card py-2 pl-4 pr-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{WIDGET_LABELS[id]}</span>
                    <span className="text-xs text-clay-muted">{layout.sizes[id] === "l" ? "gross" : "klein"}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleSize(id)}
                    className="clay-pill h-10 rounded-full bg-clay-raised px-3 text-xs font-extrabold"
                  >
                    {layout.sizes[id] === "l" ? "Klein" : "Gross"}
                  </button>
                  <button
                    type="button"
                    aria-label={`${WIDGET_LABELS[id]} nach oben`}
                    disabled={i === 0}
                    onClick={() => move(id, -1)}
                    className="clay-pill h-10 w-10 rounded-full bg-clay-raised disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`${WIDGET_LABELS[id]} nach unten`}
                    disabled={i === visible.length - 1}
                    onClick={() => move(id, 1)}
                    className="clay-pill h-10 w-10 rounded-full bg-clay-raised disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`${WIDGET_LABELS[id]} entfernen`}
                    onClick={() => hide(id)}
                    className="clay-pill h-10 w-10 rounded-full bg-clay-raised text-clay-brick"
                  >
                    −
                  </button>
                </li>
              ))}
            </ul>
            {hidden.length > 0 && (
              <section className="mt-3 flex flex-col gap-2 px-1">
                <h2 className="font-fraunces text-xl font-bold">Widgets hinzufügen</h2>
                <div className="flex flex-wrap gap-2">
                  {hidden.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => show(id)}
                      className="clay-pill flex h-10 items-center gap-1.5 rounded-full bg-clay-raised px-3.5 text-[13px] font-bold"
                    >
                      <span className="text-base text-clay-coral">+</span>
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
            className="mt-1 flex h-11 items-center gap-2 self-center rounded-full px-4 text-[13px] font-bold text-clay-muted"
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
