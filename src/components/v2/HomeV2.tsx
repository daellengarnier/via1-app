"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { LaundryWidget } from "./LaundryWidget";
import { Widget, WIDGET_LABELS, WIDGET_ICONS, setWidgetCacheUser } from "./widgets";
import { openAlles } from "./alles-events";
import { readLayout, persistLayout, showWidget, HOME_LAYOUT_EVENT, LS_LAYOUT } from "./home-layout-client";
import { BellButton, NotificationsSheet, type Notification } from "./NotificationsSheet";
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

interface DragState {
  id: HomeBlockId;
  x: number;
  y: number;
  overId: HomeBlockId | null;
  after: boolean;
}

function todayLabel(): string {
  return new Date().toLocaleDateString("de-CH", {
    weekday: "short",
    day: "numeric",
    month: "long",
  });
}

export interface HomeInitial {
  userId: string;
  name: string;
  profileMissing: boolean;
  layout: HomeLayout;
}

export default function HomeV2({ initial: init }: { initial?: HomeInitial }) {
  const { data: session } = useSession();
  // Zwischenspeicher der Widgets an die Person binden (vor deren Effekten).
  if (init) setWidgetCacheUser(init.userId);
  const [layout, setLayout] = useState<HomeLayout>(
    () => init?.layout ?? normalizeHomeLayout(null, DEFAULT_HOME_LAYOUT_V2)
  );
  const [today, setToday] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState<string>(init?.name ?? "");
  const [profileMissing, setProfileMissing] = useState(init?.profileMissing ?? false);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [drone, setDrone] = useState<DroneFlightInfo | null>(null);

  useEffect(() => {
    setToday(todayLabel());
    if (init) {
      // Der Server hat Anordnung und Profil schon geliefert.
      window.localStorage.setItem(LS_LAYOUT, JSON.stringify(init.layout));
      return;
    }
    setLayout(readLayout());
    fetch("/api/home/layout")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: unknown) => {
        if (!d) return;
        // Nichts gespeichert: Knete-Standard statt klassischer Reihenfolge.
        const isDefault = (d as { isDefault?: boolean }).isDefault === true;
        const l = normalizeHomeLayout(isDefault ? null : d, DEFAULT_HOME_LAYOUT_V2);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadNotifs = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (r.ok) setNotifs((await r.json()) as Notification[]);
    } catch {
      // ignore
    }
  }, []);
  useEffect(() => {
    loadNotifs();
    const id = window.setInterval(() => {
      if (!document.hidden) loadNotifs();
    }, 120_000);
    return () => window.clearInterval(id);
  }, [loadNotifs]);
  const unread = notifs.filter((n) => !n.read).length;

  function readAll() {
    setNotifs((l) => l.map((n) => ({ ...n, read: true })));
    fetch("/api/notifications", { method: "PATCH" }).catch(() => {});
  }

  function dismissNotif(n: Notification) {
    setNotifs((l) => l.filter((x) => x.id !== n.id));
    fetch(`/api/notifications/${n.id}`, { method: "DELETE" }).catch(() => {});
  }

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
    persistLayout(next);
  }

  // "Als Widget auf Start" aus dem Alles-Blatt
  useEffect(() => {
    const onChange = () => setLayout(readLayout());
    window.addEventListener(HOME_LAYOUT_EVENT, onChange);
    return () => window.removeEventListener(HOME_LAYOUT_EVENT, onChange);
  }, []);

  const visible = layout.order.filter((id) => !isDivider(id) && !layout.hidden.includes(id) && WIDGET_LABELS[id]);
  // Bilder und 3D-Modell sind noch nicht so weit: vorerst nicht anbieten.
  const hidden = layout.order.filter(
    (id) => !isDivider(id) && layout.hidden.includes(id) && WIDGET_LABELS[id] && id !== "bilder" && id !== "modell"
  );

  function placeRelative(id: HomeBlockId, target: HomeBlockId, after: boolean) {
    if (id === target) return;
    const order = layout.order.filter((x) => x !== id);
    const at = order.indexOf(target);
    if (at < 0) return;
    order.splice(after ? at + 1 : at, 0, id);
    save({ ...layout, order });
  }

  // Drag & Drop ueber Pointer-Events (HTML5-DnD ist auf iOS unzuverlaessig).
  // Das Widget bleibt stehen, unter dem Finger schwebt ein Label; so trifft
  // elementFromPoint immer das Widget unter dem Finger.
  function onDragStart(id: HomeBlockId, e: React.PointerEvent) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const d: DragState = { id, x: e.clientX, y: e.clientY, overId: null, after: false };
    dragRef.current = d;
    setDrag(d);
  }
  function onDragMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const target = el?.closest<HTMLElement>("[data-block-id]") ?? null;
    let overId: HomeBlockId | null = null;
    let after = false;
    if (target?.dataset.blockId && target.dataset.blockId !== d.id) {
      overId = target.dataset.blockId as HomeBlockId;
      const r = target.getBoundingClientRect();
      after = layout.sizes[overId] === "s" ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    }
    const next: DragState = { id: d.id, x: e.clientX, y: e.clientY, overId, after };
    dragRef.current = next;
    setDrag(next);
    const margin = 90;
    if (e.clientY < margin) window.scrollBy(0, -12);
    else if (e.clientY > window.innerHeight - margin) window.scrollBy(0, 12);
  }
  function onDragEnd() {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (d?.overId) placeRelative(d.id, d.overId, d.after);
  }

  function toggleSize(id: HomeBlockId) {
    save({ ...layout, sizes: { ...layout.sizes, [id]: layout.sizes[id] === "l" ? "s" : "l" } });
  }

  function hide(id: HomeBlockId) {
    save({ ...layout, hidden: [...layout.hidden, id] });
  }

  function show(id: HomeBlockId) {
    const next = showWidget(layout, id);
    if (next) save(next);
  }

  const displayName = name || session?.user?.name || "";
  const initial = displayName.charAt(0).toUpperCase() || "?";

  return (
    <div className="min-h-screen bg-clay-bg px-3.5 pb-32 pt-4 font-nunito text-clay-ink">
      <header className="mb-2 flex flex-col gap-0.5 px-1">
        <div className="flex items-center justify-between gap-3">
          <span className="min-h-[16px] text-[11px] font-extrabold uppercase tracking-[0.1em] text-clay-label">{today}</span>
        {editing ? (
          <span className="h-10" />
        ) : (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => openAlles()}
              className="clay-pill flex h-10 items-center gap-1.5 rounded-full bg-clay-ink px-3.5 text-sm font-extrabold text-clay-raised"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
              </svg>
              Alles
            </button>
            <BellButton unread={unread} onClick={() => setBellOpen(true)} />
            <Link
              href="/profil"
              aria-label="Profil"
              className="clay-pill relative flex h-10 w-10 items-center justify-center rounded-full bg-clay-peach text-[15px] font-extrabold text-clay-ink"
            >
              {initial}
            </Link>
          </div>
        )}
        </div>
        <h1 className="font-fraunces text-[29px] font-bold leading-tight tracking-tight">
          {editing ? "Start anpassen" : `Hoi ${displayName}`}
          <span className="text-clay-coral">.</span>
        </h1>
      </header>

      <NotificationsSheet
        open={bellOpen}
        onClose={() => setBellOpen(false)}
        items={notifs}
        onReadAll={readAll}
        onOpenItem={(n) => {
          setBellOpen(false);
          dismissNotif(n);
        }}
        onDismiss={dismissNotif}
      />

      <div className="flex flex-col gap-2.5">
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

        {toRows(visible, layout).map((row) => (
          <div key={row.join("+")} className={layout.sizes[row[0]!] === "s" ? "grid grid-cols-2 gap-2.5" : ""}>
            {row.map((id) => {
              if (!editing) return <Widget key={id} id={id} size={layout.sizes[id]} />;
              const isOver = drag?.overId === id;
              const small = layout.sizes[id] === "s";
              const mark = isOver
                ? small
                  ? drag.after
                    ? "shadow-[6px_0_0_0_#e2735a]"
                    : "shadow-[-6px_0_0_0_#e2735a]"
                  : drag.after
                    ? "shadow-[0_6px_0_0_#e2735a]"
                    : "shadow-[0_-6px_0_0_#e2735a]"
                : "";
              return (
                <div
                  key={id}
                  data-block-id={id}
                  className={`flex select-none flex-col gap-1.5 rounded-[24px] transition-opacity ${drag?.id === id ? "opacity-40" : ""} ${mark}`}
                >
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <button
                      type="button"
                      aria-label={`${WIDGET_LABELS[id]} entfernen`}
                      onClick={() => hide(id)}
                      className="clay-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-clay-brick text-[18px] font-extrabold leading-none text-clay-white"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSize(id)}
                      className="clay-pill flex h-8 items-center rounded-full bg-clay-raised px-3 text-[11.5px] font-extrabold text-clay-ink"
                    >
                      {small ? "Breit machen" : "Schmal machen"}
                    </button>
                  </div>
                  <div
                    role="button"
                    tabIndex={-1}
                    aria-label={`${WIDGET_LABELS[id]} verschieben`}
                    onPointerDown={(e) => onDragStart(id, e)}
                    onPointerMove={onDragMove}
                    onPointerUp={onDragEnd}
                    onPointerCancel={onDragEnd}
                    className="cursor-grab touch-none rounded-[24px] outline-dashed outline-2 outline-offset-2 outline-clay-coral/60"
                  >
                    <div className="pointer-events-none" aria-hidden="true">
                      <Widget id={id} size={layout.sizes[id]} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {editing && (
          <>
            <p className="px-1 text-center text-[12.5px] font-semibold text-clay-muted">
              Widget halten und ziehen, um es zu verschieben.
            </p>
            <section className="mt-1 flex flex-col gap-2 px-1">
              <h2 className="font-fraunces text-xl font-bold">Widgets hinzufügen</h2>
              {hidden.length === 0 && <p className="text-sm font-semibold text-clay-muted">Alle Widgets sind auf dem Start.</p>}
              <div className="grid grid-cols-3 gap-2">
                {hidden.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => show(id)}
                    className="clay-pill relative flex min-h-[86px] flex-col items-center justify-end gap-1 rounded-[20px] bg-[#eee1cf] px-1.5 pb-2 pt-1 text-center"
                  >
                    {WIDGET_ICONS[id] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/clay/${WIDGET_ICONS[id]}.webp`} alt="" aria-hidden="true" className="clay-obj h-[52px] w-[52px] object-contain" />
                    ) : (
                      <span aria-hidden="true" className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-clay-raised font-fraunces text-[20px] font-bold text-clay-coral">
                        {(WIDGET_LABELS[id] ?? "?").charAt(0)}
                      </span>
                    )}
                    <span className="line-clamp-2 w-full text-[12px] font-extrabold leading-tight">{WIDGET_LABELS[id]}</span>
                    <span aria-hidden="true" className="absolute right-2 top-1 text-base font-extrabold text-clay-coral">+</span>
                  </button>
                ))}
              </div>
            </section>
            <div className="h-16" />
          </>
        )}

        {!editing && (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              window.scrollTo({ top: 0 });
            }}
            className="mt-1 flex h-11 items-center gap-2 self-center rounded-full px-4 text-[13px] font-bold text-clay-muted"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
            Start anpassen
          </button>
        )}
      </div>

      {editing && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[86px] z-40 flex justify-center px-4" style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="clay-pill pointer-events-auto h-12 w-full max-w-[280px] rounded-full bg-clay-coral text-[15px] font-extrabold text-clay-white"
          >
            Fertig
          </button>
        </div>
      )}

      {drag && (
        <div
          className="clay-pill pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-[130%] rounded-full bg-clay-ink px-3 py-1.5 text-[12.5px] font-extrabold text-clay-raised"
          style={{ left: drag.x, top: drag.y }}
        >
          {WIDGET_LABELS[drag.id]}
        </div>
      )}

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
