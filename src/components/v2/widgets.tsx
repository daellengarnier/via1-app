"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { useCurrentKaffee } from "@/lib/kaffee-store";
import { getCurrentWg, usePutzplan } from "@/lib/putzplan-store";
import type { HomeBlockId, WidgetSize } from "@/lib/home-layout";
import { SpinnereiSheet, type SpinnereiEvent } from "./SpinnereiSheet";

// Widgets des neuen Starts. Jedes Widget laedt seine Daten selbst,
// damit ausgeblendete Widgets gar keine Requests machen. Kein Polling
// ausser Sauna (60 s, nur sichtbar), siehe Learnings in CLAUDE.md.

const ZH = "Europe/Zurich";

// Letzte Antwort je Adresse im Browser merken: beim Oeffnen stehen die
// Widgets sofort mit dem letzten Stand da, die frischen Daten folgen.
// An die Person gebunden, damit auf einem geteilten Geraet nichts
// Fremdes aufblitzt.
let cacheUser = "";
export function setWidgetCacheUser(id: string) {
  cacheUser = id;
}
const cacheKey = (url: string) => `via1-w:${cacheUser}:${url.replace(/[?&]r=\d+$/, "")}`;

function useJson<T>(url: string | null, fallback: T): T {
  const [data, setData] = useState<T>(fallback);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let fresh = false;
    if (cacheUser) {
      try {
        const raw = window.localStorage.getItem(cacheKey(url));
        if (raw && !fresh) setData(JSON.parse(raw) as T);
      } catch {
        // kaputter Eintrag: ignorieren
      }
    }
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
      .then((d) => {
        if (cancelled || d === null) return;
        fresh = true;
        setData(d);
        if (cacheUser) {
          try {
            window.localStorage.setItem(cacheKey(url), JSON.stringify(d));
          } catch {
            // Speicher voll: ohne Zwischenspeicher weiter
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);
  return data;
}

// Knete-Figur zu einem Widget (public/clay, mit Seedream generiert).
// loop: animiertes WebP (Seedance-Loop, public/clay/<name>-anim.webp).
// Per <picture>, damit "Bewegung reduzieren" ohne JS das Standbild zeigt.
export function ClayArt({
  src,
  size,
  className = "",
  loop = false,
}: {
  src: string;
  size: number;
  className?: string;
  loop?: boolean;
}) {
  const img = (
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
  if (!loop) return img;
  return (
    <picture>
      <source srcSet={src.replace(/\.webp$/, "-anim.webp")} media="(prefers-reduced-motion: no-preference)" type="image/webp" />
      {img}
    </picture>
  );
}

export function Card({
  href,
  children,
  className = "",
  art,
  artSize = 72,
  artClass = "bottom-0.5 right-0.5",
  loop = false,
}: {
  href?: string;
  children: ReactNode;
  className?: string;
  art?: string;
  artSize?: number;
  artClass?: string;
  // Figur als Loop animieren (nur wenn es ein -anim.webp gibt)
  loop?: boolean;
}) {
  const cls = `clay-card relative block overflow-hidden rounded-[24px] bg-clay-card px-3.5 py-3 text-clay-ink ${className}`;
  const inner = (
    <>
      {art && <ClayArt src={art} size={artSize} className={artClass} loop={loop} />}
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

// Einheitliche Widget-Hoehen: alle kleinen gleich, alle grossen gleich.
const H_S = "h-[132px]";
const H_L = "h-[104px]";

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
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(false);
  const data = useJson<{
    event: SpinnereiEvent | null;
    after?: SpinnereiEvent | null;
    events?: SpinnereiEvent[];
    sourceUrl?: string;
  } | null>(`/api/spinnerei/next-event${reload ? `?r=${reload}` : ""}`, null);
  const ev = data?.event ?? null;
  const after = data?.after ?? null;
  const date = ev
    ? `${new Date(ev.startAt).toLocaleDateString("de-CH", {
        weekday: "short",
        day: "numeric",
        month: "numeric",
        timeZone: ZH,
      })} · ${inDays(daysUntil(ev.startAt))}`
    : "";
  const afterLine = after
    ? `danach: ${after.title}, ${new Date(after.startAt).toLocaleDateString("de-CH", { day: "numeric", month: "numeric", timeZone: ZH })}`
    : "";
  const sheet = (
    <SpinnereiSheet
      open={open}
      onClose={() => setOpen(false)}
      events={data?.events ?? (ev ? [ev] : [])}
      sourceUrl={data?.sourceUrl ?? "https://kulturspinnerei.ch/"}
      onChanged={() => setReload(Date.now())}
    />
  );
  const btn = "block w-full text-left active:scale-[0.98] transition-transform";
  if (size === "s") {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className={btn}>
          <Card className="flex h-[132px] flex-col gap-1" art="/clay/spinnerei.webp" artSize={68}>
            <Label color="text-clay-brick">Spinnerei</Label>
            <span className={`${Big} line-clamp-2 text-[18px]`}>{ev ? ev.title : "Kein Anlass"}</span>
            {ev && <span className="relative max-w-[62%] text-[12px] font-bold leading-snug text-clay-muted">{date}</span>}
          </Card>
        </button>
        {sheet}
      </>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn}>
        <Card className="flex h-[104px] flex-col justify-center gap-0.5 pl-[104px]" art="/clay/spinnerei.webp" artSize={108} artClass="left-0 top-0.5">
          <Label color="text-clay-brick">Nächster Anlass · Spinnerei</Label>
          <span className={`${Big} line-clamp-1 text-[23px]`}>{ev ? ev.title : "Kein Anlass geplant"}</span>
          {ev && (
            <span className="relative truncate text-[12.5px] font-bold text-clay-muted">
              {date}
              {ev.subtitle ? ` · ${ev.subtitle}` : ""}
            </span>
          )}
          {afterLine && <span className="relative truncate text-[11.5px] font-bold text-clay-label">{afterLine}</span>}
        </Card>
      </button>
      {sheet}
    </>
  );
}

// --- Kaffee ---------------------------------------------------------------

function KaffeeWidget({ size }: { size: WidgetSize }) {
  const [state] = useCurrentKaffee();
  const k = state.kaffee;
  const notes = (k.duftnotizen ?? "")
    .split(/[,/;·]|\bund\b/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, size === "l" ? 4 : 3);
  const sub = [k.herkunft, k.fairtrade ? "Fairtrade" : ""].filter(Boolean).join(" · ");
  return (
    <Card
      href="/kaffee"
      className={`flex flex-col gap-1 ${size === "l" ? "h-[104px] pr-[100px]" : "h-[132px]"}`}
      art="/clay/coffee.webp"
      artSize={size === "l" ? 96 : 76}
      artClass={size === "l" ? "right-0.5 top-0.5" : "bottom-0.5 right-0.5"}
      loop
    >
      <Label>In der Mühle</Label>
      <span className={`${Big} line-clamp-1 text-[18px]`}>{k.name}</span>
      <span className={`relative line-clamp-1 text-[12.5px] font-bold leading-snug text-clay-muted ${size === "s" ? "max-w-[62%]" : ""}`}>
        {sub || (state.changedBy ? `von ${state.changedBy}` : "Sorte eintragen")}
      </span>
      {notes.length > 0 && (
        <span
          lang="de"
          className={`relative break-words text-[12.5px] font-semibold italic leading-snug text-clay-ink [hyphens:auto] ${
            size === "s" ? "line-clamp-2 max-w-[62%]" : "line-clamp-1"
          }`}
        >
          {notes.join(", ")}
        </span>
      )}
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
      <Card href="/termine" className={`flex flex-col gap-1 ${size === "s" ? H_S : H_L}`} art={art} artSize={64} loop>
        <Label>Termine</Label>
        <Empty>Nichts geplant</Empty>
      </Card>
    );
  }
  const d = new Date(`${next.date}T12:00:00`);
  const wd = d.toLocaleDateString("de-CH", { weekday: "short" }).replace(".", "");
  if (size === "s") {
    return (
      <Card href="/termine" className="flex h-[132px] flex-col gap-1" art={art} artSize={64} loop>
        <Label>
          {wd} {d.getDate()}. · {next.time}
        </Label>
        <span className={`${Big} line-clamp-2 text-[17px]`}>{next.title}</span>
      </Card>
    );
  }
  return (
    <Card href="/termine" className="flex h-[104px] items-center gap-3.5 pr-[84px]" art={art} artSize={84} artClass="right-0.5 top-0.5" loop>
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
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px]" : "h-[104px] pr-[88px]"}`}
      art="/clay/activity.webp"
      artSize={size === "s" ? 66 : 88}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-1"}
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
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px]" : "h-[104px] pr-[96px]"}`}
      art="/clay/sauna.webp"
      artSize={size === "s" ? 76 : 92}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-0.5"}
      loop={heating !== null || (temp !== null && temp >= 40)}
    >
      <Label>Sauna</Label>
      <span className={`relative font-fraunces text-[30px] font-extrabold leading-none ${heating ? "text-clay-brick" : "text-clay-ink"}`}>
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
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px]" : "h-[104px] justify-center pr-[88px]"}`}
      art="/clay/pot.webp"
      artSize={size === "s" ? 68 : 88}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-0.5"}
      loop
    >
      <Label>Kochplan heute</Label>
      <span className={`${Big} line-clamp-2 text-[19px]`}>{main}</span>
      {sub && (
        <span className={`relative text-[12.5px] font-bold leading-snug text-clay-muted ${size === "s" ? "line-clamp-2 max-w-[62%]" : "truncate"}`}>
          {sub}
        </span>
      )}
    </Card>
  );
}

// --- Einkaufsliste der WG -------------------------------------------------

interface EinkaufData {
  wg: { name: string; slug: string } | null;
  unlocked?: boolean;
  open?: number;
  items?: { id: string; text: string }[];
}

function EinkaufWidget({ size }: { size: WidgetSize }) {
  const [reload, setReload] = useState(0);
  const data = useJson<EinkaufData | null>(`/api/home/wg-einkauf${reload ? `?r=${reload}` : ""}`, null);
  if (size === "l" && data?.wg && data.unlocked) {
    return <EinkaufListe data={data} onChange={() => setReload((n) => n + 1)} />;
  }
  const wg = data?.wg ?? null;
  const href = wg ? `/meine-wg/${wg.slug}/einkauf` : "/meine-wg";
  const items = data?.items ?? [];
  const open = data?.open ?? 0;
  let main = "…";
  let sub = "";
  if (data && !wg) {
    main = "Keine WG";
  } else if (data?.unlocked === false) {
    main = "WG entsperren";
    sub = wg?.name ?? "";
  } else if (data) {
    main = open === 0 ? "Alles da" : items.slice(0, size === "s" ? 2 : 3).map((i) => i.text).join(", ");
    sub = open === 0 ? "Nichts auf der Liste" : `${open} ${open === 1 ? "Sache" : "Sachen"} offen`;
  }
  return (
    <Card
      href={href}
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px] pr-3" : "h-[104px] justify-center pr-[88px]"}`}
      art="/clay/einkauf.webp"
      artSize={size === "s" ? 64 : 84}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-0.5"}
    >
      <Label>Einkaufsliste</Label>
      <span className={`${Big} line-clamp-2 text-[17px]`}>{main}</span>
      {sub && (
        <span className={`relative text-[12.5px] font-bold leading-snug text-clay-muted ${size === "s" ? "line-clamp-2 max-w-[62%]" : "truncate"}`}>
          {sub}
        </span>
      )}
    </Card>
  );
}

// Grosse Variante: direkt auf dem Start abhaken und hinzufuegen.
// Hoehe richtet sich nach der Liste (hoechstens 6 Eintraege sichtbar).
function EinkaufListe({ data, onChange }: { data: EinkaufData; onChange: () => void }) {
  const wg = data.wg!;
  const api = `/api/meine-wg/${wg.slug}/einkauf`;
  const [gone, setGone] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const items = (data.items ?? []).filter((i) => !gone.includes(i.id));
  const open = Math.max(0, (data.open ?? 0) - gone.filter((id) => (data.items ?? []).some((i) => i.id === id)).length);
  const shown = items.slice(0, 6);
  const rest = open - shown.length;

  async function check(id: string) {
    setGone((g) => [...g, id]);
    const res = await fetch(`${api}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: true }),
    }).catch(() => null);
    if (!res?.ok) setGone((g) => g.filter((x) => x !== id));
    onChange();
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: t }),
      });
      if (res.ok) {
        setText("");
        onChange();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-2" art="/clay/einkauf.webp" artSize={64} artClass="right-0.5 top-0.5">
      <Link href={`/meine-wg/${wg.slug}/einkauf`} className="relative flex flex-col pr-[64px]">
        <Label>Einkaufsliste</Label>
        <span className="text-[12.5px] font-bold text-clay-muted">
          {open === 0 ? "Alles da" : `${open} ${open === 1 ? "Sache" : "Sachen"} offen`}
        </span>
      </Link>
      {shown.length > 0 && (
        <ul className="relative flex flex-col">
          {shown.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => check(i.id)}
                aria-label={`${i.text} abhaken`}
                className="flex min-h-[38px] w-full items-center gap-2.5 text-left active:opacity-60"
              >
                <span className="h-[22px] w-[22px] shrink-0 rounded-full border-2 border-clay-muted/60" />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{i.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && (
        <Link href={`/meine-wg/${wg.slug}/einkauf`} className="relative text-[12.5px] font-bold text-clay-muted">
          {`und ${rest} weitere`}
        </Link>
      )}
      <form onSubmit={add} className="relative flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Hinzufügen"
          aria-label="Zur Einkaufsliste hinzufügen"
          maxLength={200}
          enterKeyHint="done"
          className="min-w-0 flex-1 rounded-full border border-clay-muted/30 bg-transparent px-3.5 py-2 text-[15px] font-semibold text-clay-ink placeholder:text-clay-muted"
        />
        <button
          type="submit"
          disabled={!text.trim() || busy}
          aria-label="Hinzufügen"
          className="h-[40px] w-[40px] shrink-0 rounded-full bg-clay-coral text-xl font-bold text-clay-white disabled:opacity-40"
        >
          +
        </button>
      </form>
    </Card>
  );
}

// --- Aufgaben -------------------------------------------------------------

interface AufgabeKurz {
  id: string;
  title: string;
  done: boolean;
  assignees?: { id: string }[];
  activeWorkers?: string[];
  sourceTermin?: { title: string } | null;
}

// Zeigt zuerst, was einem selbst zugeteilt ist (oder wo man mit anpackt),
// die Zahl fuers ganze Haus steht klein daneben. Gross: eigene Aufgaben
// direkt abhaken.
function AufgabenWidget({ size }: { size: WidgetSize }) {
  const { data: session } = useSession();
  const meId = session?.user?.id ?? "";
  const meName = session?.user?.name ?? "";
  const [reload, setReload] = useState(0);
  const [gone, setGone] = useState<string[]>([]);
  const list = useJson<AufgabeKurz[]>(`/api/aufgaben${reload ? `?r=${reload}` : ""}`, []);
  const offen = list.filter((a) => !a.done && !gone.includes(a.id));
  const meine = offen.filter(
    (a) =>
      (a.assignees ?? []).some((u) => u.id === meId) ||
      (meName !== "" && (a.activeWorkers ?? []).includes(meName))
  );

  async function check(id: string) {
    setGone((g) => [...g, id]);
    const res = await fetch(`/api/aufgaben/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: true }),
    }).catch(() => null);
    if (!res?.ok) setGone((g) => g.filter((x) => x !== id));
    setReload((n) => n + 1);
  }

  if (size === "l" && meine.length > 0) {
    const shown = meine.slice(0, 5);
    return (
      <Card className="flex flex-col gap-2" art="/clay/tasks.webp" artSize={64} artClass="right-0.5 top-0.5">
        <Link href="/aufgaben" className="relative flex flex-col pr-[64px]">
          <Label>Deine Aufgaben</Label>
          <span className="text-[12.5px] font-bold text-clay-muted">
            {`${meine.length} für dich · ${offen.length} im Haus`}
          </span>
        </Link>
        <ul className="relative flex flex-col">
          {shown.map((a) => (
            <li key={a.id} className="flex min-h-[38px] items-center gap-2.5">
              <button
                type="button"
                onClick={() => check(a.id)}
                aria-label={`${a.title} abhaken`}
                className="h-[22px] w-[22px] shrink-0 rounded-full border-2 border-clay-muted/60 active:opacity-60"
              />
              <Link href={`/aufgaben/${a.id}`} className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                {a.title}
              </Link>
            </li>
          ))}
        </ul>
        {meine.length > shown.length && (
          <Link href="/aufgaben" className="relative text-[12.5px] font-bold text-clay-muted">
            {`und ${meine.length - shown.length} weitere`}
          </Link>
        )}
      </Card>
    );
  }

  return (
    <Card
      href="/aufgaben"
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px]" : "h-[104px] pr-[88px]"}`}
      art="/clay/tasks.webp"
      artSize={size === "s" ? 66 : 84}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-0.5"}
    >
      <Label>Aufgaben</Label>
      <span className="relative font-fraunces text-[30px] font-extrabold leading-none">
        {meine.length > 0 ? meine.length : offen.length}
      </span>
      <span className="relative text-[12.5px] font-bold text-clay-muted">
        {meine.length > 0 ? "für dich" : "offen im Haus"}
        {meine.length > 0 && <span className="block font-semibold">{`${offen.length} im Haus`}</span>}
      </span>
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
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px]" : "h-[104px] pr-[88px]"}`}
      art="/clay/clean.webp"
      loop
      artSize={size === "s" ? 66 : 84}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-0.5"}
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
  const shown = notes.slice(0, 1);
  return (
    <Card
      href="/pinnwand"
      className={`flex flex-col gap-1 ${size === "s" ? "h-[132px]" : "h-[104px] pr-[88px]"}`}
      art="/clay/board.webp"
      artSize={size === "s" ? 64 : 84}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-0.5"}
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

// --- Weitere Themen (Gaeste, Schaeden, Flohmi, Kurzwahl) ------------------

interface HomeSummary {
  damagesOpen: number;
  flohmi: number;
  booking: { guest: string; from: string; to: string } | null;
  protokolle?: { count: number; latest: { title: string; date: string } | null };
}

// Ein Request fuer alle drei Widgets, auch wenn mehrere sichtbar sind.
let summaryPromise: Promise<HomeSummary | null> | null = null;
function useSummary(): HomeSummary | null {
  const [data, setData] = useState<HomeSummary | null>(null);
  useEffect(() => {
    let cancelled = false;
    const key = cacheKey("/api/home/summary");
    if (cacheUser) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw) setData(JSON.parse(raw) as HomeSummary);
      } catch {
        // ignore
      }
    }
    if (!summaryPromise) {
      summaryPromise = fetch("/api/home/summary")
        .then((r) => (r.ok ? (r.json() as Promise<HomeSummary>) : null))
        .then((d) => {
          if (d && cacheUser) {
            try {
              window.localStorage.setItem(key, JSON.stringify(d));
            } catch {
              // ignore
            }
          }
          return d;
        })
        .catch(() => null);
      // nach kurzer Zeit verwerfen, damit ein spaeterer Besuch neu laedt
      window.setTimeout(() => {
        summaryPromise = null;
      }, 30_000);
    }
    summaryPromise.then((d) => {
      if (!cancelled && d) setData(d);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return data;
}

function dayMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("de-CH", { day: "numeric", month: "numeric", timeZone: ZH });
}

function ProtokolleWidget({ size }: { size: WidgetSize }) {
  const sum = useSummary();
  const p = sum?.protokolle;
  const latest = p?.latest;
  const when = latest
    ? new Date(latest.date).toLocaleDateString("de-CH", { day: "numeric", month: "short", year: "numeric" })
    : null;
  return (
    <InfoWidget
      size={size}
      href="/hausbuch/sitzungsprotokolle"
      label="Sitzungsprotokolle"
      main={latest ? latest.title : p ? "Noch keine" : "…"}
      sub={latest && when ? when : "Alle Sitzungen an einem Ort"}
      art="/clay/protokolle.webp"
    />
  );
}

function InfoWidget({
  size,
  href,
  label,
  main,
  sub,
  art,
  big = false,
}: {
  size: WidgetSize;
  href: string;
  label: string;
  main: string;
  sub?: string;
  art: string;
  big?: boolean;
}) {
  return (
    <Card
      href={href}
      className={`flex flex-col gap-1 ${size === "s" ? H_S : `${H_L} justify-center pr-[88px]`}`}
      art={art}
      artSize={size === "s" ? 66 : 84}
      artClass={size === "s" ? "bottom-0.5 right-0.5" : "right-0.5 top-1"}
    >
      <Label>{label}</Label>
      {big ? (
        <span className="relative font-fraunces text-[30px] font-extrabold leading-none">{main}</span>
      ) : (
        <span className={`${Big} line-clamp-2 text-[18px] ${size === "s" ? "max-w-[78%]" : ""}`}>{main}</span>
      )}
      {sub && (
        <span className={`relative text-[12.5px] font-bold leading-snug text-clay-muted ${size === "s" ? "line-clamp-2 max-w-[62%]" : "truncate"}`}>
          {sub}
        </span>
      )}
    </Card>
  );
}

function GaestiWidget({ size }: { size: WidgetSize }) {
  const s = useSummary();
  const b = s?.booking ?? null;
  const now = Date.now();
  const running = b ? new Date(b.from).getTime() <= now : false;
  return (
    <InfoWidget
      size={size}
      href="/gaesti"
      label="Gästewohnwagen"
      main={b ? (running ? `Belegt: ${b.guest}` : b.guest) : "Frei"}
      sub={b ? `${dayMonth(b.from)} bis ${dayMonth(b.to)}` : s ? "keine Buchung" : ""}
      art="/clay/gaesti.webp"
    />
  );
}

function SchaedenWidget({ size }: { size: WidgetSize }) {
  const s = useSummary();
  return (
    <InfoWidget size={size} href="/schaeden" label="Schäden" main={s ? String(s.damagesOpen) : "–"} sub="offen" art="/clay/schaeden.webp" big />
  );
}

function FlohmiWidget({ size }: { size: WidgetSize }) {
  const s = useSummary();
  return (
    <InfoWidget
      size={size}
      href="/flohmi"
      label="Flohmi"
      main={s ? String(s.flohmi) : "–"}
      sub={s?.flohmi === 1 ? "Inserat" : "Inserate"}
      art="/clay/flohmi.webp"
      big
    />
  );
}

function TwintWidget({ size }: { size: WidgetSize }) {
  const pill = "clay-pill relative flex h-9 items-center rounded-full bg-clay-raised px-3 text-[12.5px] font-extrabold";
  return (
    <Card className={`flex flex-col gap-1.5 ${size === "s" ? H_S : `${H_L} justify-center`}`}>
      <Label>Bezahlen (TWINT)</Label>
      <span className={`relative flex gap-2 ${size === "s" ? "flex-col items-start" : "items-center"}`}>
        <a href="https://pay.raisenow.io/mpmxz" target="_blank" rel="noopener noreferrer" className={pill}>
          Spinnerei ↗
        </a>
        <a href="https://pay.raisenow.io/hzqxq" target="_blank" rel="noopener noreferrer" className={pill}>
          Verein Uuh ↗
        </a>
      </span>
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
    case "gaesti":
      return <GaestiWidget size={size} />;
    case "schaeden":
      return <SchaedenWidget size={size} />;
    case "flohmi":
      return <FlohmiWidget size={size} />;
    case "hausbuch":
      return <InfoWidget size={size} href="/hausbuch" label="Hausbuch" main="Nachschlagen" sub="Regeln, Anleitungen" art="/clay/hausbuch.webp" />;
    case "einkauf":
      return <EinkaufWidget size={size} />;
    case "protokolle":
      return <ProtokolleWidget size={size} />;
    case "bewohnende":
      return <InfoWidget size={size} href="/bewohnende" label="Bewohnende" main="Wer wohnt wo" sub="WGs und Zimmer" art="/clay/bewohnende.webp" />;
    case "bilder":
      return <InfoWidget size={size} href="/bilder" label="Bilder" main="Fotos vom Haus" art="/clay/bilder.webp" />;
    case "modell":
      return <InfoWidget size={size} href="/modell" label="3D-Modell" main="Haus in 3D" art="/clay/bewohnende.webp" />;
    case "twint":
      return <TwintWidget size={size} />;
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
  gaesti: "Gäste",
  schaeden: "Schäden",
  flohmi: "Flohmi",
  hausbuch: "Hausbuch",
  protokolle: "Sitzungsprotokolle",
  einkauf: "Einkaufsliste",
  bewohnende: "Bewohnende",
  bilder: "Bilder",
  modell: "3D-Modell",
  twint: "Bezahlen (TWINT)",
};

// Knetfigur je Widget, fuer die Auswahl beim Anpassen.
export const WIDGET_ICONS: Partial<Record<HomeBlockId, string>> = {
  spinnerei: "spinnerei",
  kaffee: "coffee",
  termin: "calendar",
  aktivitaet: "activity",
  sauna: "sauna",
  kochen: "pot",
  aufgaben: "tasks",
  putzen: "clean",
  pinnwand: "board",
  gaesti: "gaesti",
  schaeden: "schaeden",
  flohmi: "flohmi",
  hausbuch: "hausbuch",
  protokolle: "protokolle",
  einkauf: "einkauf",
  bewohnende: "bewohnende",
  bilder: "bilder",
  modell: "bewohnende",
};
