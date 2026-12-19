"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useCurrentKaffee } from "@/lib/kaffee-store";
import { getCurrentWg, usePutzplan } from "@/lib/putzplan-store";
import type { HomeBlockId, WidgetSize } from "@/lib/home-layout";

// Widgets des neuen Starts. Jedes Widget laedt seine Daten selbst,
// damit ausgeblendete Widgets gar keine Requests machen. Kein Polling
// ausser Sauna (60 s, nur sichtbar), siehe Learnings in CLAUDE.md.

const ZH = "Europe/Zurich";

function useJson<T>(url: string | null, fallback: T): T {
  const [data, setData] = useState<T>(fallback);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
      .then((d) => {
        if (!cancelled && d !== null) setData(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);
  return data;
}

// Knete-Figur zu einem Widget (public/clay, mit Seedream generiert).
export function ClayArt({ src, size, className = "" }: { src: string; size: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      loading="lazy"
      className={`clay-obj pointer-events-none absolute ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function Card({
  href,
  children,
  className = "",
  art,
  artSize = 96,
  artClass = "-bottom-3 -right-3",
}: {
  href?: string;
  children: ReactNode;
  className?: string;
  art?: string;
  artSize?: number;
  artClass?: string;
}) {
  const cls = `clay-card relative block overflow-hidden rounded-[28px] bg-clay-card px-4 py-3.5 text-clay-ink ${className}`;
  const inner = (
    <>
      {art && <ClayArt src={art} size={artSize} className={artClass} />}
      {children}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={`${cls} active:scale-[0.98] transition-transform`}>
        {inner}
      </Link>
    );
  }
  return <div className={cls}>{inner}</div>;
}

function Label({ children, color = "text-clay-label" }: { children: ReactNode; color?: string }) {
  return (
    <span className={`relative text-[11px] font-extrabold uppercase tracking-[0.1em] ${color}`}>{children}</span>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <span className="relative text-sm font-semibold text-clay-muted">{children}</span>;
}

const Big = "relative font-fraunces font-bold leading-tight";

function daysUntil(iso: string): number {
  const d = new Date(iso);
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n = new Date();
  const b = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  return Math.round((a - b) / 86_400_000);
}

function inDays(n: number): string {
  if (n <= 0) return "heute";
  if (n === 1) return "morgen";
  return `in ${n} Tagen`;
}

// --- Spinnerei ------------------------------------------------------------

function SpinnereiWidget({ size }: { size: WidgetSize }) {
  const data = useJson<{ event: { title: string; startAt: string } | null } | null>(
    "/api/spinnerei/next-event",
    null
  );
  const ev = data?.event ?? null;
  const date = ev
    ? `${new Date(ev.startAt).toLocaleDateString("de-CH", {
        weekday: "short",
        day: "numeric",
        month: "numeric",
        timeZone: ZH,
      })} · ${inDays(daysUntil(ev.startAt))}`
    : "";
  if (size === "s") {
    return (
      <Card className="flex min-h-[150px] flex-col gap-1" art="/clay/spinnerei.webp" artSize={92}>
        <Label color="text-clay-brick">Spinnerei</Label>
        <span className={`${Big} line-clamp-2 text-[19px]`}>{ev ? ev.title : "Kein Anlass"}</span>
        {ev && <span className="relative text-[12.5px] font-bold text-clay-muted">{date}</span>}
      </Card>
    );
  }
  return (
    <Card className="flex min-h-[118px] flex-col justify-center gap-0.5 pl-[124px]" art="/clay/spinnerei.webp" artSize={128} artClass="-left-2 -top-1">
      <Label color="text-clay-brick">Nächster Anlass · Spinnerei</Label>
      <span className={`${Big} line-clamp-2 text-[26px]`}>{ev ? ev.title : "Kein Anlass geplant"}</span>
      {ev && <span className="relative text-[13px] font-bold text-clay-muted">{date}</span>}
    </Card>
  );
}

// --- Kaffee ---------------------------------------------------------------

function KaffeeWidget({ size }: { size: WidgetSize }) {
  const [state] = useCurrentKaffee();
  const k = state.kaffee;
  const sub = [k.herkunft, k.fairtrade ? "Fairtrade" : ""].filter(Boolean).join(" · ");
  return (
    <Card
      href="/kaffee"
      className={`flex flex-col gap-1 ${size === "l" ? "min-h-[118px] pr-[120px]" : "min-h-[168px]"}`}
      art="/clay/coffee.webp"
      artSize={size === "l" ? 120 : 112}
      artClass={size === "l" ? "-right-2 -top-1" : "-bottom-4 -right-2"}
    >
      <Label>In der Mühle</Label>
      <span className={`${Big} line-clamp-2 text-[19px]`}>{k.name}</span>
      <span className={`relative line-clamp-2 text-[12.5px] font-bold text-clay-muted ${size === "s" ? "max-w-[90px]" : ""}`}>
        {sub || (state.changedBy ? `von ${state.changedBy}` : "Sorte eintragen")}
      </span>
    </Card>
  );
}

// --- Termine --------------------------------------------------------------

interface Termin {
  id: string;
  title: string;
  date: string;
  time: string;
  location?: string | null;
}

function TerminWidget({ size }: { size: WidgetSize }) {
  const list = useJson<Termin[]>("/api/termine", []);
  const now = Date.now();
  const upcoming = list
    .filter((t) => new Date(`${t.date}T${t.time}:00`).getTime() >= now)
    .sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)));
  const next = upcoming[0];
  const art = "/clay/calendar.webp";
  if (!next) {
    return (
      <Card href="/termine" className="flex min-h-[110px] flex-col gap-1" art={art} artSize={84}>
        <Label>Termine</Label>
        <Empty>Nichts geplant</Empty>
      </Card>
    );
  }
  const d = new Date(`${next.date}T12:00:00`);
  const wd = d.toLocaleDateString("de-CH", { weekday: "short" }).replace(".", "");
  if (size === "s") {
    return (
      <Card href="/termine" className="flex min-h-[150px] flex-col gap-1" art={art} artSize={84}>
        <Label>
          {wd} {d.getDate()}. · {next.time}
        </Label>
        <span className={`${Big} line-clamp-2 text-[17px]`}>{next.title}</span>
      </Card>
    );
  }
  return (
    <Card href="/termine" className="flex min-h-[96px] items-center gap-3.5 pr-[96px]" art={art} artSize={96} artClass="-right-2 -top-1">
      <span className="clay-pill relative flex h-[56px] w-[52px] shrink-0 flex-col items-center justify-center rounded-[16px] bg-clay-raised">
        <span className="text-[11px] font-extrabold uppercase text-clay-coral">{wd}</span>
        <span className="font-fraunces text-[22px] font-bold leading-none">{d.getDate()}</span>
      </span>
      <span className="relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`${Big} truncate text-[18px]`}>{next.title}</span>
        <span className="truncate text-[12.5px] font-bold text-clay-muted">
          {next.time}
          {next.location ? ` · ${next.location}` : ""}
          {upcoming.length > 1 ? ` · +${upcoming.length - 1}` : ""}
        </span>
      </span>
    </Card>
  );
}

// --- Aktivitaeten ---------------------------------------------------------

interface Activity {
  id: string;
  title: string;
  startAt: string;
  location: string;
  participants: { going: boolean }[];
}

function AktivitaetWidget({ size }: { size: WidgetSize }) {
  const list = useJson<Activity[]>("/api/activities", []);
  const next = [...list]
    .filter((a) => new Date(a.startAt).getTime() >= Date.now() - 3 * 3_600_000)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  return (
    <Card
      href="/aktivitaeten"
      className={`flex flex-col gap-1 ${size === "s" ? "min-h-[150px]" : "min-h-[110px] pr-[100px]"}`}
      art="/clay/activity.webp"
      artSize={size === "s" ? 88 : 100}
      artClass={size === "s" ? "-bottom-3 -right-3" : "-right-2 top-1"}
    >
      <Label>Aktivität</Label>
      {next ? (
        <>
          <span className={`${Big} line-clamp-2 text-[17px]`}>{next.title}</span>
          <span className="relative truncate text-[12.5px] font-bold text-clay-muted">
            {new Date(next.startAt).toLocaleString("de-CH", {
              weekday: "short",
              day: "numeric",
              month: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: ZH,
            })}
            {size === "l" ? ` · ${next.participants.filter((p) => p.going).length} dabei` : ""}
          </span>
        </>
      ) : (
        <Empty>Nichts geplant</Empty>
      )}
    </Card>
  );
}

// --- Sauna ----------------------------------------------------------------

function SaunaWidget({ size }: { size: WidgetSize }) {
  const [temp, setTemp] = useState<number | null>(null);
  const [heating, setHeating] = useState<{ startedByName: string; minutesAgo: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [cur, heat] = await Promise.all([
          fetch("/api/sauna/current", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
          fetch("/api/sauna/heating", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        ]);
        if (cancelled) return;
        const c = cur as { tempTopC: number | null; ageSeconds: number | null } | null;
        setTemp(c && c.tempTopC !== null && c.ageSeconds !== null && c.ageSeconds < 120 ? Math.round(c.tempTopC) : null);
        setHeating(heat as { startedByName: string; minutesAgo: number } | null);
      } catch {
        // ignore
      }
    }
    load();
    const id = window.setInterval(() => {
      if (!document.hidden) load();
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);
  return (
    <Card
      href="/sauna"
      className={`flex flex-col gap-1 ${size === "s" ? "min-h-[168px]" : "min-h-[110px] pr-[110px]"}`}
      art="/clay/sauna.webp"
      artSize={size === "s" ? 112 : 112}
      artClass={size === "s" ? "-bottom-4 -right-3" : "-right-2 -top-1"}
    >
      <Label>Sauna</Label>
      <span className={`relative font-fraunces text-[34px] font-extrabold leading-none ${heating ? "text-clay-brick" : "text-clay-ink"}`}>
        {temp === null ? "–" : `${temp}°`}
      </span>
      <span className="relative text-[12.5px] font-bold text-clay-muted">
        {heating ? `heizt seit ${heating.minutesAgo} min` : temp === null ? "Sensor offline" : "aus"}
      </span>
    </Card>
  );
}

// --- Kochplan -------------------------------------------------------------

interface KochEntry {
  slot: "lunch" | "dinner";
  time: string | null;
  menu: string | null;
  cook: { id: string; name: string } | null;
  total: number;
  myStatus: "going" | "declined" | null;
  meIsCook: boolean;
}

interface KochData {
  wg: { name: string; slug: string } | null;
  unlocked?: boolean;
  days?: { date: string; lunch: KochEntry | null; dinner: KochEntry | null }[];
}

function KochenWidget({ size }: { size: WidgetSize }) {
  const data = useJson<KochData | null>("/api/home/wg-kochen?days=1", null);
  const wg = data?.wg ?? null;
  const day = data?.days?.[0];
  const entry = day?.dinner ?? day?.lunch ?? null;
  const href = wg ? `/meine-wg/${wg.slug}/kochplan` : "/meine-wg";
  let main = "Noch niemand kocht";
  let sub = "Eintragen";
  if (!wg) {
    main = "Keine WG";
    sub = "";
  } else if (data?.unlocked === false) {
    main = "WG entsperren";
    sub = wg.name;
  } else if (entry) {
    main = entry.meIsCook ? "Du kochst" : entry.cook ? `${entry.cook.name} kocht` : "Koch gesucht";
    sub = [entry.time, `${entry.total} dabei`].filter(Boolean).join(" · ");
    if (size === "l" && entry.menu) sub = `${entry.menu} · ${sub}`;
  }
  return (
    <Card
      href={href}
      className={`flex flex-col gap-1 ${size === "s" ? "min-h-[150px]" : "min-h-[96px] justify-center pr-[104px]"}`}
      art="/clay/pot.webp"
      artSize={size === "s" ? 92 : 104}
      artClass={size === "s" ? "-bottom-3 -right-3" : "-right-1 -top-1"}
    >
      <Label>Kochplan heute</Label>
      <span className={`${Big} line-clamp-2 text-[19px]`}>{main}</span>
      {sub && <span className="relative truncate text-[12.5px] font-bold text-clay-muted">{sub}</span>}
    </Card>
  );
}

// --- Aufgaben -------------------------------------------------------------

function AufgabenWidget({ size }: { size: WidgetSize }) {
  const list = useJson<{ done: boolean }[]>("/api/aufgaben", []);
  const open = list.filter((a) => !a.done).length;
  return (
    <Card
      href="/aufgaben"
      className={`flex flex-col gap-1 ${size === "s" ? "min-h-[150px]" : "min-h-[96px] pr-[100px]"}`}
      art="/clay/tasks.webp"
      artSize={size === "s" ? 88 : 96}
      artClass={size === "s" ? "-bottom-3 -right-3" : "-right-1 -top-1"}
    >
      <Label>Aufgaben</Label>
      <span className="relative font-fraunces text-[34px] font-extrabold leading-none">{open}</span>
      <span className="relative text-[12.5px] font-bold text-clay-muted">offen</span>
    </Card>
  );
}

// --- Putzen ---------------------------------------------------------------

function PutzenWidget({ size }: { size: WidgetSize }) {
  const [rotation] = usePutzplan();
  const current = getCurrentWg(rotation);
  return (
    <Card
      href="/putzplan"
      className={`flex flex-col gap-1 ${size === "s" ? "min-h-[150px]" : "min-h-[96px] pr-[100px]"}`}
      art="/clay/clean.webp"
      artSize={size === "s" ? 88 : 96}
      artClass={size === "s" ? "-bottom-3 -right-3" : "-right-1 -top-1"}
    >
      <Label>Putzen ist dran</Label>
      <span className={`${Big} line-clamp-2 text-[19px]`}>{current ?? "–"}</span>
    </Card>
  );
}

// --- Pinnwand -------------------------------------------------------------

interface Note {
  id: string;
  text: string;
  author: string;
  date: string;
  commentCount: number;
}

function PinnwandWidget({ size }: { size: WidgetSize }) {
  const notes = useJson<Note[]>("/api/pinnwand", []);
  const shown = notes.slice(0, size === "l" ? 2 : 1);
  return (
    <Card
      href="/pinnwand"
      className={`flex flex-col gap-2 ${size === "s" ? "min-h-[150px]" : "min-h-[110px] pr-[100px]"}`}
      art="/clay/board.webp"
      artSize={size === "s" ? 84 : 96}
      artClass={size === "s" ? "-bottom-3 -right-3" : "-right-1 -top-1"}
    >
      <span className="relative flex items-center justify-between">
        <Label>Pinnwand</Label>
        {size === "l" && notes.length > shown.length && (
          <span className="text-xs font-bold text-clay-muted">{notes.length} Einträge</span>
        )}
      </span>
      {shown.length === 0 && <Empty>Noch nichts angepinnt</Empty>}
      {shown.map((n) => (
        <span key={n.id} className="relative flex flex-col gap-0.5">
          <span className={`line-clamp-2 text-[14px] font-bold leading-snug ${size === "s" ? "max-w-[110px]" : ""}`}>{n.text}</span>
          <span className="text-xs font-bold text-clay-muted">
            {n.author}
            {n.commentCount > 0 ? ` · ${n.commentCount} Kommentare` : ""}
          </span>
        </span>
      ))}
    </Card>
  );
}

// --- Registry -------------------------------------------------------------

export function Widget({ id, size }: { id: HomeBlockId; size: WidgetSize }) {
  switch (id) {
    case "spinnerei":
      return <SpinnereiWidget size={size} />;
    case "kaffee":
      return <KaffeeWidget size={size} />;
    case "termin":
      return <TerminWidget size={size} />;
    case "aktivitaet":
      return <AktivitaetWidget size={size} />;
    case "sauna":
      return <SaunaWidget size={size} />;
    case "kochen":
      return <KochenWidget size={size} />;
    case "aufgaben":
      return <AufgabenWidget size={size} />;
    case "putzen":
      return <PutzenWidget size={size} />;
    case "pinnwand":
      return <PinnwandWidget size={size} />;
    default:
      return null;
  }
}

export const WIDGET_LABELS: Partial<Record<HomeBlockId, string>> = {
  spinnerei: "Spinnerei",
  kaffee: "Kaffeemühle",
  termin: "Termine",
  aktivitaet: "Aktivitäten",
  sauna: "Sauna",
  kochen: "Kochplan",
  aufgaben: "Aufgaben",
  putzen: "Putzen",
  pinnwand: "Pinnwand",
};
