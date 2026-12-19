import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface SpinnereiEvent {
  id?: string;
  title: string;
  subtitle?: string | null;
  startAt: string;
  endAt: string | null;
  url: string | null;
}

// Dynamisch, weil Admins Anlaesse in der App pflegen (spinnerei_events).
// Der Scrape der Drittseite bleibt per fetch-revalidate 12 h gecacht.
export const dynamic = "force-dynamic";

// Mehrere URLs probieren, da der Events-Calendar-Plugin-Pfad
// nicht garantiert /events/ ist und JSON-LD oft auch auf der
// Startseite eingebettet wird.
const SOURCE_URLS = [
  "https://kulturspinnerei.ch/events/",
  "https://kulturspinnerei.ch/",
];
const FALLBACK_URL = "https://kulturspinnerei.ch/";

// Hardgecodete Fallback-Events fuer den Fall dass der Scrape nichts
// liefert (z.B. Plugin-Aenderung auf kulturspinnerei.ch, kein
// JSON-LD mehr ausgeliefert, etc.). Wird nur genutzt wenn die
// Live-Scrape keine kommenden Events liefert.
const FALLBACK_EVENTS: SpinnereiEvent[] = [
  {
    title: "Hausfest 2026",
    // Sa 5. Sept 2026 16:00 bis So 6. Sept 06:00 (CEST = UTC+2)
    startAt: "2026-09-05T16:00:00+02:00",
    endAt: "2026-09-06T06:00:00+02:00",
    url: "https://kulturspinnerei.ch/",
  },
];

interface JsonLdEvent {
  "@type"?: string | string[];
  name?: string;
  startDate?: string;
  endDate?: string;
  url?: string;
}

// WordPress liefert Titel im JSON-LD HTML-kodiert (&#039; fuer ',
// &amp; fuer &). Ohne Dekodierung landen die Entities 1:1 in der Kachel.
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    )
    .replace(
      /&([a-z]+);/gi,
      (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match
    );
}

function isEventType(t: unknown): boolean {
  if (typeof t === "string") return t === "Event" || t.endsWith("Event");
  if (Array.isArray(t)) return t.some(isEventType);
  return false;
}

function collectEventsFromJsonLd(html: string): SpinnereiEvent[] {
  const events: SpinnereiEvent[] = [];
  const scriptRe =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = scriptRe.exec(html)) !== null) {
    const raw = m[1]?.trim();
    if (!raw) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    let items: unknown[];
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (
      parsed &&
      typeof parsed === "object" &&
      "@graph" in parsed &&
      Array.isArray((parsed as { "@graph": unknown }) ["@graph"])
    ) {
      items = (parsed as { "@graph": unknown[] })["@graph"];
    } else {
      items = [parsed];
    }
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const e = item as JsonLdEvent;
      if (!isEventType(e["@type"])) continue;
      if (!e.name || !e.startDate) continue;
      events.push({
        title: decodeHtmlEntities(e.name).trim(),
        startAt: e.startDate,
        endAt: e.endDate ?? null,
        url: e.url ?? null,
      });
    }
  }
  return events;
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; via1-app/1.0; +https://app.felsenau.org)",
        Accept: "text/html,application/xhtml+xml",
      },
      next: { revalidate: 60 * 60 * 12 },
    });
    if (!res.ok) {
      console.warn("[spinnerei] fetch failed", url, res.status);
      return null;
    }
    return await res.text();
  } catch (err) {
    console.warn("[spinnerei] fetch error", url, err);
    return null;
  }
}

async function fetchUpcoming(): Promise<SpinnereiEvent[]> {
  const allEvents: SpinnereiEvent[] = [];
  for (const url of SOURCE_URLS) {
    const html = await fetchHtml(url);
    if (!html) continue;
    allEvents.push(...collectEventsFromJsonLd(html));
    if (allEvents.length > 0) break;
  }

  const now = Date.now();
  const isUpcoming = (e: SpinnereiEvent): boolean => {
    const t = Date.parse(e.startAt);
    return Number.isFinite(t) && t >= now - 6 * 60 * 60 * 1000;
  };

  // Scrape + Manual-Fallbacks beide in den Kandidaten-Pool.
  // Dedupe nach (Titel + Startdatum) damit manuell gepflegte Events
  // nicht doppelt erscheinen wenn die Spinnerei sie nachtraeglich auf
  // der Website eintraegt.
  let manual: SpinnereiEvent[] = [];
  try {
    const rows = await prisma.spinnereiEvent.findMany({
      where: { startAt: { gte: new Date(now - 6 * 60 * 60 * 1000) } },
      orderBy: { startAt: "asc" },
      take: 20,
    });
    manual = rows.map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle,
      startAt: r.startAt.toISOString(),
      endAt: r.endAt ? r.endAt.toISOString() : null,
      url: r.url,
    }));
  } catch (err) {
    console.warn("[spinnerei] db error", err);
  }
  // In der App gepflegte zuerst, damit sie beim Dedupe gewinnen.
  const combined = [...manual, ...allEvents, ...FALLBACK_EVENTS];
  const seen = new Set<string>();
  const upcoming = combined
    .filter(isUpcoming)
    .filter((e) => {
      const key = `${e.title.toLowerCase()}|${new Date(e.startAt).toISOString().slice(0, 10)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));

  return upcoming;
}

export async function GET() {
  const events = await fetchUpcoming();
  return NextResponse.json(
    { event: events[0] ?? null, after: events[1] ?? null, events: events.slice(0, 12), sourceUrl: FALLBACK_URL },
    { headers: { "Cache-Control": "private, max-age=300" } }
  );
}
