"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Sheet } from "./Sheet";

// Liste der naechsten Spinnerei-Anlaesse (Redesign 2026-12). Admins
// koennen hier Anlaesse eintragen und entfernen, die Website liefert
// seit 2026 kein maschinenlesbares Programm mehr.

export interface SpinnereiEvent {
  id?: string;
  title: string;
  subtitle?: string | null;
  startAt: string;
  endAt: string | null;
  url: string | null;
}

const ZH = "Europe/Zurich";

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit", timeZone: ZH });
}

function line(e: SpinnereiEvent): string {
  const wd = new Date(e.startAt).toLocaleDateString("de-CH", { weekday: "short", timeZone: ZH }).replace(".", "");
  const t = e.endAt ? `${time(e.startAt)} bis ${time(e.endAt)}` : time(e.startAt);
  return [wd, t, e.subtitle].filter(Boolean).join(" · ");
}

export function SpinnereiSheet({
  open,
  onClose,
  events,
  sourceUrl,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  events: SpinnereiEvent[];
  sourceUrl: string;
  onChanged: () => void;
}) {
  const { data: session } = useSession();
  const isAdmin = (session?.user?.roles || []).includes("ADMIN");
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [date, setDate] = useState("");
  const [from, setFrom] = useState("20:00");
  const [to, setTo] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function add() {
    setMsg(null);
    if (!title.trim() || !date) {
      setMsg("Titel und Datum fehlen");
      return;
    }
    const start = new Date(`${date}T${from || "00:00"}:00`);
    let end: Date | null = null;
    if (to) {
      end = new Date(`${date}T${to}:00`);
      if (end <= start) end = new Date(end.getTime() + 86_400_000); // ueber Mitternacht
    }
    const res = await fetch("/api/spinnerei/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, subtitle, startAt: start.toISOString(), endAt: end ? end.toISOString() : null }),
    }).catch(() => null);
    if (!res || !res.ok) {
      const d = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
      setMsg(d.error ?? "Hat nicht geklappt");
      return;
    }
    setTitle("");
    setSubtitle("");
    setDate("");
    setTo("");
    setAdding(false);
    onChanged();
  }

  async function remove(e: SpinnereiEvent) {
    if (!e.id || !window.confirm(`"${e.title}" aus der Liste entfernen?`)) return;
    await fetch(`/api/spinnerei/events/${e.id}`, { method: "DELETE" }).catch(() => {});
    onChanged();
  }

  const input = "h-11 w-full rounded-2xl border border-clay-edge bg-clay-bg px-3 text-sm text-clay-ink";

  return (
    <Sheet open={open} onClose={onClose} title="Spinnerei">
      <div className="flex flex-col gap-2">
        {events.length === 0 && <p className="py-4 text-sm font-semibold text-clay-muted">Noch keine Anlässe eingetragen.</p>}
        {events.map((e, i) => {
          const d = new Date(e.startAt);
          return (
            <div key={`${e.title}-${e.startAt}`} className={`flex items-center gap-3 rounded-2xl p-2.5 ${i === 0 ? "clay-card bg-clay-raised" : ""}`}>
              <span className="clay-pill flex h-[52px] w-[48px] shrink-0 flex-col items-center justify-center rounded-[14px] bg-clay-bg">
                <span className="text-[10px] font-extrabold uppercase text-clay-coral">
                  {d.toLocaleDateString("de-CH", { month: "short", timeZone: ZH }).replace(".", "")}
                </span>
                <span className="font-fraunces text-[20px] font-bold leading-none">
                  {d.toLocaleDateString("de-CH", { day: "numeric", timeZone: ZH }).replace(".", "")}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-fraunces text-[17px] font-bold">{e.title}</span>
                <span className="truncate text-[12.5px] font-bold text-clay-muted">{line(e)}</span>
              </span>
              {e.url && (
                <a href={e.url} target="_blank" rel="noopener noreferrer" aria-label="Details" className="px-2 text-clay-muted">
                  ↗
                </a>
              )}
              {isAdmin && e.id && (
                <button type="button" onClick={() => remove(e)} aria-label="Entfernen" className="h-8 w-8 rounded-full text-clay-muted">
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>

      {isAdmin &&
        (adding ? (
          <div className="mt-4 flex flex-col gap-2 rounded-2xl bg-clay-raised p-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titel, z.B. Nemoralis" className={input} />
            <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Zusatz, z.B. Fasnachtsnacht" className={input} />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} aria-label="Datum" />
            <div className="flex gap-2">
              <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={input} aria-label="Beginn" />
              <input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={input} aria-label="Ende" />
            </div>
            {msg && <p className="text-xs font-bold text-clay-brick">{msg}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={add} className="clay-pill h-11 flex-1 rounded-full bg-clay-coral text-sm font-extrabold text-clay-white">
                Eintragen
              </button>
              <button type="button" onClick={() => setAdding(false)} className="h-11 px-4 text-sm font-bold text-clay-muted">
                Abbrechen
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="mt-3 h-11 w-full rounded-full text-sm font-extrabold text-clay-coral">
            + Anlass eintragen
          </button>
        ))}

      <a
        href={sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex min-h-11 items-center justify-center text-[13px] font-bold text-clay-muted"
      >
        Ganzes Programm auf kulturspinnerei.ch ↗
      </a>
    </Sheet>
  );
}
