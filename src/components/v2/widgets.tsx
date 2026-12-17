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

export function Card({
  href,
  children,
  className = "",
  tone = "plain",
}: {
  href?: string;
  children: ReactNode;
  className?: string;
  tone?: "plain" | "lilac";
}) {
  const base =
    tone === "lilac"
      ? "bg-night-lilac text-[#16112a]"
      : "border border-night-line bg-night-card text-night-text";
  const cls = `block rounded-[24px] px-4 py-3.5 ${base} ${className}`;
  if (href) {
    return (
      <Link href={href} className={`${cls} active:opacity-80`}>
        {children}
      </Link>
    );
  }
  return <div className={cls}>{children}</div>;
}

function Label({ children, color = "text-night-muted" }: { children: ReactNode; color?: string }) {
  return <span className={`text-xs font-semibold tracking-[0.04em] ${color}`}>{children}</span>;
}

function Empty({ children }: { children: ReactNode }) {
  return <span className="text-sm text-night-muted">{children}</span>;
}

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

function SpinnereiWidget() {
  const data = useJson<{ event: { title: string; startAt: string } | null } | null>(
    "/api/spinnerei/next-event",
    null
  );
  const ev = data?.event ?? null;
  return (
    <Card tone="lilac" className="flex min-h-[132px] flex-col gap-1">
      <Label color="text-[#2b2150]">SPINNEREI</Label>
      {ev ? (
        <>
          <span className="mt-auto font-grotesk text-[22px] font-bold leading-tight">{ev.title}</span>
          <span className="text-[13px]">
            {new Date(ev.startAt).toLocaleDateString("de-CH", {
              weekday: "short",
              day: "numeric",
              month: "numeric",
              timeZone: ZH,
            })}{" "}
            · {inDays(daysUntil(ev.startAt))}
          </span>
        </>
      ) : (
        <span className="mt-auto text-sm">Kein Anlass geplant</span>
      )}
    </Card>
  );
}

// --- Kaffee ---------------------------------------------------------------

function KaffeeWidget() {
  const [state] = useCurrentKaffee();
  const k = state.kaffee;
  const sub = [k.herkunft, k.fairtrade ? "Fairtrade" : ""].filter(Boolean).join(" · ");
  return (
    <Card href="/kaffee" className="flex min-h-[132px] flex-col gap-1">
      <Label color="text-night-bean">IN DER MÜHLE</Label>
      <span className="mt-auto font-grotesk text-xl font-bold leading-tight">{k.name}</span>
      <span className="line-clamp-2 text-[13px] text-night-muted">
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
  if (!next) {
    return (
      <Card href="/termine" className="flex flex-col gap-1">
        <Label>TERMINE</Label>
        <Empty>Keine anstehenden Termine</Empty>
      </Card>
    );
  }
  const d = new Date(`${next.date}T12:00:00`);
  const wd = d.toLocaleDateString("de-CH", { weekday: "short" }).replace(".", "").toUpperCase();
  if (size === "s") {
    return (
      <Card href="/termine" className="flex min-h-[96px] flex-col gap-1">
        <Label color="text-night-aqua">
          {wd} {d.getDate()}. · {next.time}
        </Label>
        <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{next.title}</span>
      </Card>
    );
  }
  return (
    <Card href="/termine" className="flex items-center gap-3.5 py-3">
      <span className="flex h-[52px] w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-[#222836]">
        <span className="text-[11px] font-semibold text-night-aqua">{wd}</span>
        <span className="font-grotesk text-[19px] font-bold leading-none">{d.getDate()}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold">{next.title}</span>
        <span className="truncate text-[13px] text-night-muted">
          {next.time}
          {next.location ? ` · ${next.location}` : ""}
        </span>
      </span>
      {upcoming.length > 1 && (
        <span className="shrink-0 text-xs text-night-muted">+{upcoming.length - 1} weitere</span>
      )}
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
    <Card href="/aktivitaeten" className={`flex flex-col gap-1 ${size === "s" ? "min-h-[96px]" : ""}`}>
      <Label color="text-night-amber">AKTIVITÄT</Label>
      {next ? (
        <>
          <span className={`${size === "s" ? "line-clamp-2" : "truncate"} text-[15px] font-semibold`}>{next.title}</span>
          <span className="truncate text-[13px] text-night-muted">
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

function SaunaWidget() {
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
    <Card href="/sauna" className="flex min-h-[72px] items-center justify-between gap-2">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xs text-night-muted">Sauna</span>
        <span className="truncate text-xs text-night-muted">
          {heating ? `heizt seit ${heating.minutesAgo} min` : temp === null ? "Sensor offline" : "aus"}
        </span>
      </span>
      <span className={`font-grotesk text-[28px] font-bold ${heating ? "text-night-amber" : "text-night-text"}`}>
        {temp === null ? "–" : `${temp}°`}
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
    <Card href={href} className="flex min-h-[72px] flex-col gap-0.5">
      <span className="text-xs text-night-muted">Kochplan heute</span>
      <span className="truncate text-[15px] font-semibold">{main}</span>
      {sub && <span className="truncate text-xs text-night-muted">{sub}</span>}
    </Card>
  );
}

// --- Aufgaben -------------------------------------------------------------

function AufgabenWidget() {
  const list = useJson<{ done: boolean }[]>("/api/aufgaben", []);
  const open = list.filter((a) => !a.done).length;
  return (
    <Card href="/aufgaben" className="flex min-h-[72px] items-center justify-between gap-2">
      <span className="flex flex-col gap-0.5">
        <span className="text-xs text-night-muted">Aufgaben</span>
        <span className="text-xs text-night-muted">offen</span>
      </span>
      <span className="font-grotesk text-[28px] font-bold">{open}</span>
    </Card>
  );
}

// --- Putzen ---------------------------------------------------------------

function PutzenWidget() {
  const [rotation] = usePutzplan();
  const current = getCurrentWg(rotation);
  return (
    <Card href="/putzplan" className="flex min-h-[72px] flex-col gap-0.5">
      <span className="text-xs text-night-muted">Putzen ist dran</span>
      <span className="truncate text-[15px] font-semibold">{current ?? "–"}</span>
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
    <Card href="/pinnwand" className="flex flex-col gap-2">
      <span className="flex items-center justify-between">
        <Label color="text-night-amber">PINNWAND</Label>
        {notes.length > shown.length && (
          <span className="text-xs text-night-muted">{notes.length} Einträge</span>
        )}
      </span>
      {shown.length === 0 && <Empty>Noch nichts angepinnt</Empty>}
      {shown.map((n) => (
        <span key={n.id} className="flex flex-col gap-0.5">
          <span className="line-clamp-2 text-sm leading-snug">{n.text}</span>
          <span className="text-xs text-night-muted">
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
      return <SpinnereiWidget />;
    case "kaffee":
      return <KaffeeWidget />;
    case "termin":
      return <TerminWidget size={size} />;
    case "aktivitaet":
      return <AktivitaetWidget size={size} />;
    case "sauna":
      return <SaunaWidget />;
    case "kochen":
      return <KochenWidget size={size} />;
    case "aufgaben":
      return <AufgabenWidget />;
    case "putzen":
      return <PutzenWidget />;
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
