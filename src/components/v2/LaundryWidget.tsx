"use client";

import { useCallback, useEffect, useState } from "react";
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

// Ein Kleidungsstueck in der Trommel.
function Sock({ className, color }: { className: string; color: string }) {
  return <span className={`absolute rounded-full ${className}`} style={{ background: color }} />;
}

function Drum({
  machine,
  now,
  size = 82,
}: {
  machine: Machine;
  now: number;
  size?: number;
}) {
  const inner = size - 10;
  if (machine.timer) {
    const start = new Date(machine.timer.startedAt).getTime();
    const end = new Date(machine.timer.endsAt).getTime();
    const pct = now ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 0;
    return (
      <div
        className="flex items-center justify-center rounded-full"
        style={{
          width: size,
          height: size,
          background: `conic-gradient(#62d0ff 0 ${pct}%, #263040 ${pct}% 100%)`,
        }}
      >
        <div
          className="relative flex items-center justify-center overflow-hidden rounded-full bg-night-deep"
          style={{ width: inner, height: inner }}
        >
          <div className="absolute inset-x-0 bottom-0 h-[40%] bg-night-aqua/15" />
          <div
            className="absolute left-1/2 top-1/2 h-14 w-14"
            style={{ transform: `translate(-50%, -50%) scale(${inner / 72})` }}
          >
            <div className="via1-drum-spin absolute inset-0 opacity-50">
              <Sock className="left-1.5 top-2.5 h-3 w-[18px]" color="#3d6f8a" />
              <Sock className="right-1 top-5 h-3.5 w-3.5" color="#8a5a7a" />
              <Sock className="bottom-1 left-4 h-2.5 w-5" color="#5e7a46" />
            </div>
          </div>
          <span
            className="relative font-grotesk text-[19px] font-bold text-night-text"
            style={{ textShadow: "0 1px 6px #0b0e13" }}
          >
            {now ? fmtLeft(end - now) : "…"}
          </span>
        </div>
      </div>
    );
  }
  if (machine.finished) {
    return (
      <div
        className="via1-drum-done flex items-center justify-center rounded-full bg-night-amber"
        style={{ width: size, height: size }}
      >
        <div
          className="relative flex items-center justify-center overflow-hidden rounded-full bg-[#1a140a]"
          style={{ width: inner, height: inner }}
        >
          <Sock className="bottom-2.5 left-3.5 h-3 w-[22px]" color="#6b5330" />
          <Sock className="bottom-3 right-3 h-3 w-4" color="#7a4a3a" />
          <span className="relative font-grotesk text-[15px] font-bold text-night-amber">fertig</span>
        </div>
      </div>
    );
  }
  return (
    <div
      className="flex items-center justify-center rounded-full bg-[#263040]"
      style={{ width: size, height: size }}
    >
      <div
        className="flex flex-col items-center justify-center rounded-full border border-dashed border-[#3a4456] bg-night-deep"
        style={{ width: inner, height: inner }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#62d0ff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className="text-[11px] font-semibold text-night-aqua">Start</span>
      </div>
    </div>
  );
}

function subline(m: Machine, now: number): string {
  if (m.timer) {
    const prog = m.kind === "dryer" ? "" : ` · ${m.timer.programName.split(" ")[0]}`;
    return `${m.timer.isStartedByCurrentUser ? "Du" : m.timer.starterName}${prog}`;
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
  const shown: Machine[] =
    machines.length > 0
      ? machines
      : [
          { key: "left", name: "Maschine links", short: "Links", kind: "washer", timer: null, finished: null },
          { key: "right", name: "Maschine rechts", short: "Rechts", kind: "washer", timer: null, finished: null },
          { key: "tumbler", name: "Tumbler", short: "Tumbler", kind: "dryer", timer: null, finished: null },
        ];

  return (
    <section
      aria-label="Waschküche"
      className="grid grid-cols-3 gap-1.5 rounded-[24px] border border-night-line bg-night-card px-3 pb-3 pt-3.5"
    >
      {shown.map((m) => (
        <button
          key={m.key}
          type="button"
          onClick={() => setOpenKey(m.key)}
          className="flex flex-col items-center gap-2 rounded-2xl py-1 active:bg-night-raised"
          aria-label={`${m.name}: ${subline(m, now)}`}
        >
          <Drum machine={m} now={now} />
          <span className="flex flex-col items-center gap-px">
            <span className="text-[13px] font-medium text-night-text">{m.short}</span>
            <span className={`text-[11px] ${m.finished ? "text-[#ffcf85]" : "text-night-muted"}`}>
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
        <Drum machine={machine} now={now} size={168} />
        <p className="text-center text-sm text-night-soft">
          {t.isStartedByCurrentUser ? "Deine Wäsche" : `Wäsche von ${t.starterName}`}
          {machine.kind === "dryer" ? "" : ` · ${t.programName}`}
          <br />
          fertig um <strong className="text-night-text">{fmtClock(new Date(t.endsAt))}</strong>
        </p>
        {!t.isStartedByCurrentUser && (
          <label className="flex min-h-11 w-full items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={t.watchingDone}
              disabled={busy}
              onChange={(e) => onWatch(e.target.checked)}
              className="h-5 w-5 accent-[#62d0ff]"
            />
            Mir auch Bescheid geben, wenn sie fertig ist
          </label>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onStop}
          className="h-12 w-full rounded-full border border-night-edge bg-night-raised text-sm font-medium text-night-text disabled:opacity-50"
        >
          Timer stoppen
        </button>
        {error && <p className="text-sm text-night-amber">{error}</p>}
      </div>
    );
  }

  const end = new Date(now + clampLaundryDuration(minutes) * 60_000);

  return (
    <div className="flex flex-col gap-5">
      {machine.finished && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-night-amber/40 bg-night-amber/10 p-3">
          <span className="text-sm text-[#ffcf85]">
            Fertig seit {fmtClock(new Date(machine.finished.endsAt))}
            {machine.finished.isStartedByCurrentUser ? "" : ` (${machine.finished.starterName})`}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onStop}
            className="h-10 shrink-0 rounded-full bg-night-amber px-4 text-sm font-semibold text-[#1a1205] disabled:opacity-50"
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
              picked === i ? "border-night-aqua bg-[#13303d]" : "border-night-edge bg-night-raised"
            }`}
          >
            <span>{machine.kind === "dryer" ? p.name : p.name.replace("waesche", "wäsche")}</span>
            {machine.kind === "washer" && <span className="text-xs font-normal text-night-soft">{fmtLeft(p.minutes * 60_000)}</span>}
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
          className="h-[52px] w-[52px] rounded-2xl border border-night-edge bg-night-raised text-2xl"
        >
          −
        </button>
        <div className={`flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-night-deep text-sm text-night-soft ${custom ? "ring-1 ring-night-aqua" : ""}`}>
          <span className="font-grotesk text-2xl font-bold text-night-text">{minutes}</span> Minuten
        </div>
        <button
          type="button"
          aria-label="5 Minuten mehr"
          onClick={() => {
            setPicked(-1);
            setMinutes((m) => Math.min(360, m + 5));
          }}
          className="h-[52px] w-[52px] rounded-2xl border border-night-edge bg-night-raised text-2xl"
        >
          +
        </button>
      </div>

      <p className="text-center text-sm text-night-soft">
        Fertig um <strong className="text-night-text">{fmtClock(end)}</strong>. Du bekommst eine Nachricht.
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => onStart(custom ? "Eigene Zeit" : programs[picked]!.name, minutes)}
        className="h-14 rounded-full bg-night-aqua text-base font-semibold text-[#07202b] disabled:opacity-50"
      >
        {machine.kind === "dryer" ? "Tumbler starten" : "Wäsche starten"}
      </button>
      {error && <p className="text-center text-sm text-night-amber">{error}</p>}
    </div>
  );
}
