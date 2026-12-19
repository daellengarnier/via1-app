"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import {
  clampLaundryDuration,
  programsFor,
  type LaundryKind,
} from "@/lib/laundry";

interface Timer {
  id: string;
  programName: string;
  durationMinutes: number;
  startedAt: string;
  endsAt: string;
  starterName: string;
  isStartedByCurrentUser: boolean;
  watchingDone: boolean;
}

interface Machine {
  key: string;
  name: string;
  short: string;
  kind: LaundryKind;
  timer: Timer | null;
  finished: {
    endsAt: string;
    starterName: string;
    isStartedByCurrentUser: boolean;
  } | null;
}

const LS_KEY = "via1-v2-laundry";

function readCache(): Machine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Machine[]) : [];
  } catch {
    return [];
  }
}

function fmtLeft(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}

function fmtClock(d: Date): string {
  return d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
}

// Knete-Maschinen (public/clay, mit Seedream/Seedance generiert):
// pro Maschine ein Bild je Zustand, die laufende als Stop-Motion-Loop.
type MachineState = "free" | "run" | "done";

const TONE: Record<string, { pill: string; text: string }> = {
  left: { pill: "bg-clay-mint", text: "text-[#1f4a3a]" },
  right: { pill: "bg-clay-peach", text: "text-[#5a2416]" },
  tumbler: { pill: "bg-clay-lilac", text: "text-[#3d3170]" },
};

function stateOf(m: Machine): MachineState {
  if (m.timer) return "run";
  if (m.finished) return "done";
  return "free";
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(q.matches);
    const on = () => setReduced(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
}

function MachineFigure({ machine, size }: { machine: Machine; size: number }) {
  const state = stateOf(machine);
  const reduced = useReducedMotion();
  // iOS im Stromsparmodus blockiert Autoplay: dann ruettelt das Standbild per CSS.
  const [noVideo, setNoVideo] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const base = `/clay/${machine.key}-${state}`;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const p = v.play();
    if (p) p.catch(() => setNoVideo(true));
  }, [base]);
  if (state === "run" && !reduced && !noVideo) {
    return (
      <video
        ref={videoRef}
        onError={() => setNoVideo(true)}
        key={base}
        className="clay-obj block"
        style={{ width: size, height: size }}
        width={size}
        height={size}
        autoPlay
        muted
        loop
        playsInline
        poster={`${base}.webp`}
        aria-hidden="true"
      >
        <source src={`${base}.webm`} type="video/webm" />
        <source src={`${base}.mp4`} type="video/mp4" />
      </video>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${base}.webp`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`clay-obj block ${state === "done" ? "via1-wobble" : state === "run" ? "clay-rumble" : ""}`}
      style={{ width: size, height: size }}
    />
  );
}

function Pill({ machine, now }: { machine: Machine; now: number }) {
  const tone = TONE[machine.key] ?? TONE.left!;
  if (machine.timer) {
    const end = new Date(machine.timer.endsAt).getTime();
    return (
      <span className={`clay-pill rounded-full px-3 py-1 font-fraunces text-[15px] font-bold ${tone.pill} ${tone.text}`}>
        {now ? fmtLeft(end - now) : "…"}
      </span>
    );
  }
  if (machine.finished) {
    return (
      <span className="clay-pill rounded-full bg-clay-coral px-3 py-1 text-[13px] font-extrabold text-clay-white">fertig!</span>
    );
  }
  return (
    <span className="clay-pill rounded-full bg-clay-raised px-3 py-1 text-[13px] font-extrabold text-clay-soft">+ Start</span>
  );
}

function subline(m: Machine, now: number): string {
  if (m.timer) {
    return m.timer.isStartedByCurrentUser ? "Du" : m.timer.starterName;
  }
  if (m.finished) {
    const ago = Math.max(0, Math.round((now - new Date(m.finished.endsAt).getTime()) / 60_000));
    const who = m.finished.isStartedByCurrentUser ? "Du" : m.finished.starterName;
    return `${who} · seit ${ago} min`;
  }
  return "frei";
}

export function LaundryWidget() {
  // Erst nach dem Mount aus dem Cache lesen (sonst Hydration-Fehler).
  const [machines, setMachines] = useState<Machine[]>([]);
  const [now, setNow] = useState(0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((list: Machine[]) => {
    setMachines(list);
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/laundry", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { machines: Machine[] };
      apply(data.machines);
    } catch {
      // ignore, naechster Versuch beim Polling
    }
  }, [apply]);

  useEffect(() => {
    setMachines((m) => (m.length ? m : readCache()));
    setNow(Date.now());
    load();
    const poll = window.setInterval(() => {
      if (!document.hidden) load();
    }, 60_000);
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    const onVis = () => {
      if (!document.hidden) {
        setNow(Date.now());
        load();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  // Ein Timer laeuft lokal ab: neu laden, damit "fertig" erscheint.
  useEffect(() => {
    if (!now) return;
    const due = machines.some((m) => m.timer && new Date(m.timer.endsAt).getTime() <= now);
    if (due) load();
  }, [now, machines, load]);

  async function send(method: "POST" | "PATCH" | "DELETE", body: object) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/laundry", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { machines?: Machine[]; error?: string };
      if (!res.ok || !data.machines) {
        setError(data.error ?? "Hat nicht geklappt");
        return false;
      }
      apply(data.machines);
      setNow(Date.now());
      return true;
    } catch {
      setError("Keine Verbindung");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const open = machines.find((m) => m.key === openKey) ?? null;
  const ORDER = ["left", "tumbler", "right"];
  const shown: Machine[] = (
    machines.length > 0
      ? machines
      : [
          { key: "left", name: "Maschine links", short: "Links", kind: "washer", timer: null, finished: null },
          { key: "right", name: "Maschine rechts", short: "Rechts", kind: "washer", timer: null, finished: null },
          { key: "tumbler", name: "Tumbler", short: "Tumbler", kind: "dryer", timer: null, finished: null },
        ] as Machine[]
  ).slice().sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));

  return (
    <section
      aria-label="Waschküche"
      className="-mx-1.5 grid grid-cols-3"
    >
      {shown.map((m) => (
        <button
          key={m.key}
          type="button"
          onClick={() => setOpenKey(m.key)}
          className="flex flex-col items-center gap-1 rounded-3xl pb-1 transition-transform active:scale-95"
          aria-label={`${m.name}: ${subline(m, now)}`}
        >
          <MachineFigure machine={m} size={100} />
          <span className="-mt-2">
            <Pill machine={m} now={now} />
          </span>
          <span className="mt-0.5 flex max-w-full flex-col items-center px-1 leading-tight">
            <span className="text-[13px] font-extrabold text-clay-ink">{m.short}</span>
            <span className={`max-w-full truncate text-[11.5px] font-bold ${m.finished ? "text-clay-brick" : "text-clay-muted"}`}>
              {subline(m, now)}
            </span>
          </span>
        </button>
      ))}

      <Sheet open={open !== null} onClose={() => setOpenKey(null)} title={open?.name ?? ""}>
        {open && (
          <MachineSheet
            machine={open}
            now={now}
            busy={busy}
            error={error}
            onStart={async (programName, minutes) => {
              if (await send("POST", { machineKey: open.key, programName, durationMinutes: minutes })) {
                setOpenKey(null);
              }
            }}
            onStop={async () => {
              if (await send("DELETE", { machineKey: open.key })) setOpenKey(null);
            }}
            onWatch={(v) => send("PATCH", { machineKey: open.key, watchingDone: v })}
          />
        )}
      </Sheet>
    </section>
  );
}

function MachineSheet({
  machine,
  now,
  busy,
  error,
  onStart,
  onStop,
  onWatch,
}: {
  machine: Machine;
  now: number;
  busy: boolean;
  error: string | null;
  onStart: (programName: string, minutes: number) => void;
  onStop: () => void;
  onWatch: (v: boolean) => void;
}) {
  const programs = programsFor(machine.kind);
  const fallback = 1;
  const [picked, setPicked] = useState<number>(fallback);
  const [minutes, setMinutes] = useState<number>(programs[fallback]?.minutes ?? 60);
  const custom = picked === -1;

  if (machine.timer) {
    const t = machine.timer;
    return (
      <div className="flex flex-col items-center gap-5">
        <MachineFigure machine={machine} size={200} />
        <span className="-mt-4 font-fraunces text-[44px] font-extrabold leading-none text-clay-ink">
          {now ? fmtLeft(new Date(t.endsAt).getTime() - now) : "…"}
        </span>
        <p className="text-center text-sm text-clay-soft">
          {t.isStartedByCurrentUser ? "Deine Wäsche" : `Wäsche von ${t.starterName}`}
          {machine.kind === "dryer" ? "" : ` · ${t.programName}`}
          <br />
          fertig um <strong className="text-clay-ink">{fmtClock(new Date(t.endsAt))}</strong>
        </p>
        {!t.isStartedByCurrentUser && (
          <label className="flex min-h-11 w-full items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={t.watchingDone}
              disabled={busy}
              onChange={(e) => onWatch(e.target.checked)}
              className="h-5 w-5 accent-[#e2735a]"
            />
            Mir auch Bescheid geben, wenn sie fertig ist
          </label>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onStop}
          className="h-12 w-full rounded-full border border-clay-edge bg-clay-raised text-sm font-medium text-clay-ink disabled:opacity-50"
        >
          Timer stoppen
        </button>
        {error && <p className="text-sm text-clay-brick">{error}</p>}
      </div>
    );
  }

  const end = new Date(now + clampLaundryDuration(minutes) * 60_000);

  return (
    <div className="flex flex-col gap-5">
      <div className="-mt-2 flex justify-center">
        <MachineFigure machine={machine} size={150} />
      </div>
      {machine.finished && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-clay-brick/40 bg-clay-brick/10 p-3">
          <span className="text-sm text-clay-brick">
            Fertig seit {fmtClock(new Date(machine.finished.endsAt))}
            {machine.finished.isStartedByCurrentUser ? "" : ` (${machine.finished.starterName})`}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onStop}
            className="h-10 shrink-0 rounded-full bg-clay-brick px-4 text-sm font-semibold text-clay-white disabled:opacity-50"
          >
            Ausgeräumt
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {programs.map((p, i) => (
          <button
            key={p.name}
            type="button"
            onClick={() => {
              setPicked(i);
              setMinutes(p.minutes);
            }}
            className={`flex min-h-[52px] items-center justify-between rounded-2xl border px-3 text-left text-sm font-medium ${
              picked === i ? "border-clay-coral bg-clay-coral/15" : "border-clay-edge bg-clay-raised"
            }`}
          >
            <span>{machine.kind === "dryer" ? p.name : p.name.replace("waesche", "wäsche")}</span>
            {machine.kind === "washer" && <span className="text-xs font-normal text-clay-soft">{fmtLeft(p.minutes * 60_000)}</span>}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="5 Minuten weniger"
          onClick={() => {
            setPicked(-1);
            setMinutes((m) => Math.max(5, m - 5));
          }}
          className="h-[52px] w-[52px] rounded-2xl border border-clay-edge bg-clay-raised text-2xl"
        >
          −
        </button>
        <div className={`flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-clay-deep text-sm text-clay-soft ${custom ? "ring-1 ring-clay-coral" : ""}`}>
          <span className="font-fraunces text-2xl font-bold text-clay-ink">{minutes}</span> Minuten
        </div>
        <button
          type="button"
          aria-label="5 Minuten mehr"
          onClick={() => {
            setPicked(-1);
            setMinutes((m) => Math.min(360, m + 5));
          }}
          className="h-[52px] w-[52px] rounded-2xl border border-clay-edge bg-clay-raised text-2xl"
        >
          +
        </button>
      </div>

      <p className="text-center text-sm text-clay-soft">
        Fertig um <strong className="text-clay-ink">{fmtClock(end)}</strong>. Du bekommst eine Nachricht.
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => onStart(custom ? "Eigene Zeit" : programs[picked]!.name, minutes)}
        className="h-14 rounded-full bg-clay-coral text-base font-semibold text-clay-white disabled:opacity-50"
      >
        {machine.kind === "dryer" ? "Tumbler starten" : "Wäsche starten"}
      </button>
      {error && <p className="text-center text-sm text-clay-brick">{error}</p>}
    </div>
  );
}
