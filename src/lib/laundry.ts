// Waschkueche: zwei Waschmaschinen und ein Tumbler. Jede Maschine hat
// einen eigenen Timer (laundry_timers.machineKey). Der Tumbler hat keine
// festen Programme, nur Schnellwahlen nach Minuten.

export type LaundryKind = "washer" | "dryer";

export interface LaundryMachine {
  key: string;
  name: string;
  short: string;
  kind: LaundryKind;
}

export const LAUNDRY_MACHINES: readonly LaundryMachine[] = [
  { key: "left", name: "Maschine links", short: "Links", kind: "washer" },
  { key: "right", name: "Maschine rechts", short: "Rechts", kind: "washer" },
  { key: "tumbler", name: "Tumbler", short: "Tumbler", kind: "dryer" },
];

export interface LaundryProgram {
  name: string;
  minutes: number;
  note: string;
}

export const LAUNDRY_PROGRAMS: readonly LaundryProgram[] = [
  {
    name: "ECO",
    minutes: 209,
    note: "3:29 laut Programmtabelle",
  },
  {
    name: "Koch & Buntwaesche",
    minutes: 59,
    note: "0:59 laut Programmtabelle",
  },
  {
    name: "Pflegeleicht",
    minutes: 45,
    note: "0:45 laut Programmtabelle",
  },
  {
    name: "Express",
    minutes: 20,
    note: "0:20 laut Programmtabelle",
  },
];

// Tumbler: echte Programmdauern sind (noch) nicht bekannt, darum nur
// Schnellwahlen. Wer genauer weiss, wie lange es dauert, stellt +/- ein.
export const DRYER_PROGRAMS: readonly LaundryProgram[] = [
  { name: "30 Min.", minutes: 30, note: "" },
  { name: "60 Min.", minutes: 60, note: "" },
  { name: "90 Min.", minutes: 90, note: "" },
  { name: "120 Min.", minutes: 120, note: "" },
];

export function programsFor(kind: LaundryKind): readonly LaundryProgram[] {
  return kind === "dryer" ? DRYER_PROGRAMS : LAUNDRY_PROGRAMS;
}

// Wie lange eine fertige, nicht ausgeraeumte Maschine als "fertig" gilt.
export const LAUNDRY_FINISHED_WINDOW_MIN = 120;

export function getLaundryMachine(key: string) {
  return LAUNDRY_MACHINES.find((m) => m.key === key) ?? null;
}

export function clampLaundryDuration(minutes: number) {
  if (!Number.isFinite(minutes)) return 59;
  return Math.max(1, Math.min(360, Math.round(minutes)));
}
