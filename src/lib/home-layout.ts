// Individuelle Anordnung des Home-Screens pro Person.
//
// Der Waesche-Timer und der Header sind fix; alle anderen Kacheln sind
// Bloecke, die verschoben oder ausgeblendet werden koennen. Trennlinien
// sind normale Bloecke (bis zu drei). Gespeichert in users.homeLayout
// (JSON), damit die Anordnung auf allen Geraeten gleich ist.

export const HOME_BLOCK_IDS = [
  "termin",
  "aktivitaet",
  "sauna",
  "aufgaben",
  "putzen",
  "kochen",
  "kaffee",
  "spinnerei",
  "pinnwand",
  "divider-1",
  "divider-2",
  "divider-3",
  // Nur im Knete-Start (Redesign 2026-12): jedes Thema aus "Alles" kann
  // als Widget auf den Start. Standardmaessig ausgeblendet, im
  // klassischen Start gibt es dafuer keinen Block.
  "gaesti",
  "schaeden",
  "flohmi",
  "hausbuch",
  "protokolle",
  "einkauf",
  "bewohnende",
  "bilder",
  "modell",
  "twint",
] as const;

export const V2_ONLY_BLOCK_IDS = [
  "gaesti",
  "schaeden",
  "flohmi",
  "hausbuch",
  "protokolle",
  "einkauf",
  "bewohnende",
  "bilder",
  "modell",
  "twint",
] as const satisfies readonly (typeof HOME_BLOCK_IDS)[number][];

export type HomeBlockId = (typeof HOME_BLOCK_IDS)[number];

export const LIST_COUNTS = [1, 3, 5] as const;
export type ListCount = (typeof LIST_COUNTS)[number];

export const KOCHPLAN_DAYS = [1, 2, 3] as const;
export type KochplanDays = (typeof KOCHPLAN_DAYS)[number];

// Redesign 2026-12: Widgets sind klein (halbe Breite) oder gross
// (ganze Breite). Trennlinien gibt es im neuen Start nicht mehr.
export type WidgetSize = "s" | "l";

export const DEFAULT_WIDGET_SIZES: Record<HomeBlockId, WidgetSize> = {
  termin: "l",
  aktivitaet: "s",
  sauna: "s",
  aufgaben: "s",
  putzen: "s",
  kochen: "s",
  kaffee: "s",
  spinnerei: "l",
  pinnwand: "l",
  "divider-1": "l",
  "divider-2": "l",
  "divider-3": "l",
  gaesti: "s",
  schaeden: "s",
  flohmi: "s",
  hausbuch: "s",
  protokolle: "s",
  einkauf: "s",
  bewohnende: "s",
  bilder: "s",
  modell: "s",
  twint: "s",
};

export function isDivider(id: HomeBlockId): boolean {
  return id.startsWith("divider-");
}

export interface HomeLayout {
  order: HomeBlockId[];
  hidden: HomeBlockId[];
  // Wie viele kommende Termine / Aktivitaeten die Kachel zeigt.
  termineCount: ListCount;
  aktivitaetenCount: ListCount;
  // Wie viele Tage die Kochplan-Kachel zeigt (heute, morgen, ...).
  kochplanDays: KochplanDays;
  // Groesse pro Widget im neuen Start.
  sizes: Record<HomeBlockId, WidgetSize>;
}

// Standard fuer das klassische Design = die bisherige Reihenfolge.
export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  order: [
    "termin",
    "aktivitaet",
    "sauna",
    "aufgaben",
    "putzen",
    "divider-1",
    "kochen",
    "kaffee",
    "spinnerei",
    "pinnwand",
    "divider-2",
    "divider-3",
    ...V2_ONLY_BLOCK_IDS,
  ],
  hidden: ["divider-2", "divider-3", ...V2_ONLY_BLOCK_IDS],
  termineCount: 1,
  aktivitaetenCount: 1,
  kochplanDays: 1,
  sizes: DEFAULT_WIDGET_SIZES,
};

// Standard fuer das Knete-Design (Redesign 2026-12). Gespeicherte
// Layouts behalten ihre eigene Reihenfolge.
export const DEFAULT_HOME_LAYOUT_V2: HomeLayout = {
  ...DEFAULT_HOME_LAYOUT,
  order: [
    "spinnerei",
    "kaffee",
    "sauna",
    "termin",
    "kochen",
    "aufgaben",
    "pinnwand",
    "putzen",
    "aktivitaet",
    "divider-1",
    "divider-2",
    "divider-3",
    ...V2_ONLY_BLOCK_IDS,
  ],
};

export const HOME_BLOCK_LABELS: Record<HomeBlockId, string> = {
  termin: "Termine",
  aktivitaet: "Aktivitäten",
  sauna: "Sauna",
  aufgaben: "Aufgaben",
  putzen: "Putzen",
  kochen: "Kochplan",
  kaffee: "Kaffeemühle",
  spinnerei: "Spinnerei",
  pinnwand: "Pinnwand",
  "divider-1": "Trennlinie",
  "divider-2": "Trennlinie",
  "divider-3": "Trennlinie",
  gaesti: "Gästewohnwagen",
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

function isBlockId(v: unknown): v is HomeBlockId {
  return typeof v === "string" && (HOME_BLOCK_IDS as readonly string[]).includes(v);
}

function toCount(v: unknown, fallback: ListCount): ListCount {
  return v === 1 || v === 3 || v === 5 ? v : fallback;
}

function toDays(v: unknown, fallback: KochplanDays): KochplanDays {
  return v === 1 || v === 2 || v === 3 ? v : fallback;
}

function toSizes(v: unknown): Record<HomeBlockId, WidgetSize> {
  const out = { ...DEFAULT_WIDGET_SIZES };
  if (v && typeof v === "object") {
    for (const [k, size] of Object.entries(v as Record<string, unknown>)) {
      if (isBlockId(k) && (size === "s" || size === "l")) out[k] = size;
    }
  }
  return out;
}

// Macht aus beliebigem (gespeichertem oder geschicktem) JSON ein
// vollstaendiges Layout: unbekannte IDs raus, fehlende Bloecke hinten
// in Default-Reihenfolge anhaengen, Duplikate entfernen.
export function normalizeHomeLayout(
  raw: unknown,
  d: HomeLayout = DEFAULT_HOME_LAYOUT
): HomeLayout {
  if (!raw || typeof raw !== "object")
    return { ...d, order: [...d.order], hidden: [...d.hidden], sizes: { ...d.sizes } };
  const o = raw as Partial<Record<keyof HomeLayout, unknown>>;

  const seen = new Set<HomeBlockId>();
  const order: HomeBlockId[] = [];
  for (const id of Array.isArray(o.order) ? o.order : []) {
    if (isBlockId(id) && !seen.has(id)) {
      seen.add(id);
      order.push(id);
    }
  }
  // Bloecke, die das gespeicherte Layout noch nicht kennt (spaeter dazu
  // gekommen): hinten anhaengen und so sichtbar/ausgeblendet wie im
  // Standard. Sonst wuerden neue Widgets bei allen ungefragt erscheinen.
  const added: HomeBlockId[] = [];
  for (const id of d.order) {
    if (!seen.has(id)) {
      seen.add(id);
      order.push(id);
      added.push(id);
    }
  }

  const hidden = (Array.isArray(o.hidden) ? o.hidden : d.hidden).filter(isBlockId);
  for (const id of added) if (d.hidden.includes(id)) hidden.push(id);

  return {
    order,
    hidden: Array.from(new Set(hidden)),
    termineCount: toCount(o.termineCount, d.termineCount),
    aktivitaetenCount: toCount(o.aktivitaetenCount, d.aktivitaetenCount),
    kochplanDays: toDays(o.kochplanDays, d.kochplanDays),
    sizes: toSizes(o.sizes),
  };
}
