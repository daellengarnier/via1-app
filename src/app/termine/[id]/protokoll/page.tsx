"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderMarkdown } from "@/lib/markdown-light";
import { buildProtokollPdf, formatProtokollDate } from "@/lib/protokoll-pdf";

// Protokoll-Modus (2026-12): Sitzung protokollieren, vor allem am Laptop.
//
// Links die Traktanden, in der Mitte das aktuelle Traktandum mit Notizen
// und Todos, rechts alle Todos der Sitzung nach Person. Notizen werden
// automatisch gespeichert (kurz nach dem Tippen und beim Verlassen des
// Feldes) und zusaetzlich lokal gesichert, falls das WLAN wegbricht.
// Todos sind Pendenz-Drafts (Aufgabe mit sourceTerminId, publishedAt
// null) und werden beim Abschliessen publiziert, die Personen bekommen
// eine Nachricht. Das PDF landet im Hausbuch unter Sitzungsprotokolle.
// Gleiche APIs wie die Termin-Seite, keine neuen Endpunkte.

interface Person {
  id: string;
  name: string;
  fullName?: string | null;
  wgName?: string | null;
}

interface Traktandum {
  id: string;
  title: string;
  notes: string;
  createdBy: string;
  createdById: string;
  order: number;
}

interface Termin {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  type: "sitzung" | "essen" | "sonstige";
  organizer: string | null;
  sitzungsleitung: string;
  protokollfuehrung: string;
  anwesend: Person[];
  abgemeldet: Person[];
  externalAttendees: string[];
  isArchived: boolean;
  traktanden: Traktandum[];
  isHaussitzung: boolean;
  responsibleWg: { id: string; name: string } | null;
}

interface Draft {
  id: string;
  title: string;
  assignees: { id: string; name: string }[];
  sourceTraktandumId: string | null;
  // true, sobald beim Ablegen verschickt (bleibt fuers PDF in der Liste)
  published?: boolean;
}

interface OpenPendenz {
  id: string;
  title: string;
  assignees: { id: string; name: string }[];
  sourceTermin: { id: string; title: string; date: string | null } | null;
}

interface CompletedPendenz extends OpenPendenz {
  completedBy: { id: string; name: string } | null;
  completedAt: string | null;
  completionNote: string | null;
}

interface Pendenzen {
  open: OpenPendenz[];
  completed: CompletedPendenz[];
  drafts: Draft[];
}

type SaveState = "saved" | "dirty" | "saving" | "error";
type View = "rueckblick" | "abschluss" | string;

const BACKUP_PREFIX = "via1-protokoll-";

function shortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-CH", { day: "numeric", month: "numeric" });
}

export default function ProtokollPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [termin, setTermin] = useState<Termin | null>(null);
  const [users, setUsers] = useState<Person[]>([]);
  const [pend, setPend] = useState<Pendenzen>({ open: [], completed: [], drafts: [] });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>("rueckblick");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const [restored, setRestored] = useState<string[]>([]);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const timers = useRef<Record<string, number>>({});
  const notesRef = useRef<Record<string, string>>({});
  const stateRef = useRef<Record<string, SaveState>>({});
  const editingRef = useRef<string | null>(null);
  notesRef.current = notes;
  stateRef.current = saveState;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  // ---------------------------------------------------------------- Laden

  const loadPendenzen = useCallback(async () => {
    try {
      const res = await fetch(`/api/termine/${id}/pendenzen`, { cache: "no-store" });
      if (res.ok) setPend((await res.json()) as Pendenzen);
    } catch {
      // naechster Versuch beim Polling
    }
  }, [id]);

  const loadTermin = useCallback(
    async (initial: boolean) => {
      try {
        const res = await fetch(`/api/termine/${id}`, { cache: "no-store" });
        if (!res.ok) {
          if (initial) setLoadError(res.status === 404 ? "Sitzung nicht gefunden." : "Konnte die Sitzung nicht laden.");
          return;
        }
        const t = (await res.json()) as Termin;
        setTermin(t);
        // Notizen uebernehmen, ausser dort, wo lokal gerade getippt wird
        // oder noch nicht gespeichert ist.
        setNotes((prev) => {
          const next = { ...prev };
          for (const tr of t.traktanden) {
            const st = stateRef.current[tr.id];
            const busy = editingRef.current === tr.id || st === "dirty" || st === "saving" || st === "error";
            if (!busy || next[tr.id] === undefined) next[tr.id] = tr.notes;
          }
          return next;
        });
        if (initial) {
          // Lokale Sicherung pruefen: Notizen, die nie beim Server ankamen.
          try {
            const raw = window.localStorage.getItem(BACKUP_PREFIX + id);
            const backup = raw ? (JSON.parse(raw) as Record<string, string>) : {};
            const back: string[] = [];
            const restoredNotes: Record<string, string> = {};
            for (const tr of t.traktanden) {
              const b = backup[tr.id];
              if (typeof b === "string" && b !== tr.notes) {
                restoredNotes[tr.id] = b;
                back.push(tr.id);
              }
            }
            if (back.length > 0) {
              setNotes((prev) => ({ ...prev, ...restoredNotes }));
              setSaveState((prev) => {
                const n = { ...prev };
                for (const k of back) n[k] = "dirty";
                return n;
              });
              setRestored(back);
            }
          } catch {
            // ignore
          }
        }
      } catch {
        if (initial) setLoadError("Keine Verbindung.");
      }
    },
    [id]
  );

  useEffect(() => {
    loadTermin(true);
    loadPendenzen();
    fetch("/api/users")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Person[]) =>
        setUsers(
          [...list].sort((a, b) => a.name.localeCompare(b.name, "de"))
        )
      )
      .catch(() => {});
  }, [loadTermin, loadPendenzen]);

  // Andere Geraete (z.B. Traktanden vom Handy): alle 60 s nachladen,
  // nur wenn der Tab sichtbar ist.
  useEffect(() => {
    const poll = window.setInterval(() => {
      if (!document.hidden) {
        loadTermin(false);
        loadPendenzen();
      }
    }, 60_000);
    return () => window.clearInterval(poll);
  }, [loadTermin, loadPendenzen]);

  // Gespeicherte Restore-Eintraege nach dem Speichern wieder speichern
  useEffect(() => {
    if (restored.length === 0) return;
    for (const tid of restored) scheduleSave(tid, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored]);

  // ------------------------------------------------------------- Speichern

  function writeBackup() {
    try {
      const pending: Record<string, string> = {};
      for (const [k, st] of Object.entries(stateRef.current)) {
        if (st !== "saved") pending[k] = notesRef.current[k] ?? "";
      }
      if (Object.keys(pending).length === 0) window.localStorage.removeItem(BACKUP_PREFIX + id);
      else window.localStorage.setItem(BACKUP_PREFIX + id, JSON.stringify(pending));
    } catch {
      // ignore
    }
  }

  function setState(tid: string, st: SaveState) {
    stateRef.current = { ...stateRef.current, [tid]: st };
    setSaveState(stateRef.current);
    writeBackup();
  }

  async function saveNotes(tid: string) {
    window.clearTimeout(timers.current[tid]);
    if (stateRef.current[tid] === "saved" || stateRef.current[tid] === undefined) return;
    const text = notesRef.current[tid] ?? "";
    setState(tid, "saving");
    try {
      const res = await fetch(`/api/termine/${id}/traktanden/${tid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: text }),
      });
      if (!res.ok) throw new Error(String(res.status));
      // In der Zwischenzeit weitergetippt? Dann bleibt es "dirty".
      if ((notesRef.current[tid] ?? "") === text) setState(tid, "saved");
      else {
        setState(tid, "dirty");
        scheduleSave(tid);
      }
    } catch {
      setState(tid, "error");
      // Automatisch nochmals versuchen
      timers.current[tid] = window.setTimeout(() => saveNotes(tid), 8_000);
    }
  }

  function scheduleSave(tid: string, delay = 1_200) {
    window.clearTimeout(timers.current[tid]);
    timers.current[tid] = window.setTimeout(() => saveNotes(tid), delay);
  }

  function changeNotes(tid: string, text: string) {
    notesRef.current = { ...notesRef.current, [tid]: text };
    setNotes(notesRef.current);
    setState(tid, "dirty");
    scheduleSave(tid);
  }

  // Beim Schliessen warnen, solange etwas nicht gespeichert ist.
  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (Object.values(stateRef.current).some((s) => s !== "saved")) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, []);

  // ------------------------------------------------------------ Traktanden

  async function addTraktandum(title: string) {
    const res = await fetch(`/api/termine/${id}/traktanden`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }).catch(() => null);
    if (!res || !res.ok) {
      flash("Traktandum konnte nicht angelegt werden");
      return;
    }
    const tr = (await res.json()) as Traktandum;
    setTermin((t) => (t ? { ...t, traktanden: [...t.traktanden, { ...tr, notes: tr.notes ?? "" }] } : t));
    setNotes((n) => ({ ...n, [tr.id]: tr.notes ?? "" }));
    setView(tr.id);
  }

  async function renameTraktandum(tid: string, title: string) {
    setTermin((t) => (t ? { ...t, traktanden: t.traktanden.map((x) => (x.id === tid ? { ...x, title } : x)) } : t));
    const res = await fetch(`/api/termine/${id}/traktanden/${tid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }).catch(() => null);
    if (!res || !res.ok) flash("Titel nicht gespeichert");
  }

  async function moveTraktandum(tid: string, dir: -1 | 1) {
    if (!termin) return;
    const list = [...termin.traktanden];
    const i = list.findIndex((x) => x.id === tid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    setTermin({ ...termin, traktanden: list });
    await fetch(`/api/termine/${id}/traktanden/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: list.map((x) => x.id) }),
    }).catch(() => flash("Reihenfolge nicht gespeichert"));
  }

  async function deleteTraktandum(tid: string) {
    const res = await fetch(`/api/termine/${id}/traktanden/${tid}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) {
      flash("Konnte nicht löschen");
      return;
    }
    setTermin((t) => (t ? { ...t, traktanden: t.traktanden.filter((x) => x.id !== tid) } : t));
    setView("rueckblick");
    loadPendenzen();
  }

  // ----------------------------------------------------------------- Todos

  async function addTodo(traktandumId: string, title: string, assignedToIds: string[]): Promise<boolean> {
    const res = await fetch("/api/aufgaben", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, assignedToIds, sourceTerminId: id, sourceTraktandumId: traktandumId }),
    }).catch(() => null);
    if (!res || !res.ok) {
      flash("Todo konnte nicht gespeichert werden");
      return false;
    }
    await loadPendenzen();
    return true;
  }

  async function updateTodo(todoId: string, data: { title?: string; assignedToIds?: string[] }) {
    // optimistisch
    setPend((p) => ({
      ...p,
      drafts: p.drafts.map((d) =>
        d.id === todoId
          ? {
              ...d,
              title: data.title ?? d.title,
              assignees: data.assignedToIds
                ? users.filter((u) => data.assignedToIds!.includes(u.id)).map((u) => ({ id: u.id, name: u.name }))
                : d.assignees,
            }
          : d
      ),
    }));
    const res = await fetch(`/api/aufgaben/${todoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => null);
    if (!res || !res.ok) flash("Änderung nicht gespeichert");
    loadPendenzen();
  }

  async function deleteTodo(todoId: string) {
    setPend((p) => ({ ...p, drafts: p.drafts.filter((d) => d.id !== todoId) }));
    await fetch(`/api/aufgaben/${todoId}`, { method: "DELETE" }).catch(() => flash("Nicht gelöscht"));
    loadPendenzen();
  }

  async function completeOld(todoId: string, note: string) {
    const res = await fetch(`/api/aufgaben/${todoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: true, completionNote: note }),
    }).catch(() => null);
    if (!res || !res.ok) flash("Konnte nicht abhaken");
    loadPendenzen();
  }

  // ------------------------------------------------------------ Sitzung

  async function patchTermin(data: Record<string, unknown>) {
    await fetch(`/api/termine/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => flash("Nicht gespeichert"));
  }

  async function setAttendance(user: Person, status: "going" | "not-going" | null) {
    setTermin((t) => {
      if (!t) return t;
      const anwesend = t.anwesend.filter((p) => p.id !== user.id);
      const abgemeldet = t.abgemeldet.filter((p) => p.id !== user.id);
      if (status === "going") anwesend.push({ id: user.id, name: user.name });
      if (status === "not-going") abgemeldet.push({ id: user.id, name: user.name });
      return { ...t, anwesend, abgemeldet };
    });
    const res = await fetch(`/api/termine/${id}/attendance/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.id, status }),
    }).catch(() => null);
    if (!res || !res.ok) {
      flash("Anwesenheit nicht gespeichert");
      loadTermin(false);
    }
  }

  // ------------------------------------------------------------ Tastatur

  const order: View[] = useMemo(
    () => ["rueckblick", ...(termin?.traktanden.map((t) => t.id) ?? []), "abschluss"],
    [termin]
  );

  const go = useCallback(
    (dir: -1 | 1) => {
      const i = order.indexOf(view);
      const next = order[Math.min(order.length - 1, Math.max(0, i + dir))];
      if (next) setView(next);
    },
    [order, view]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        if (editingRef.current) saveNotes(editingRef.current);
        go(e.key === "ArrowDown" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);

  // -------------------------------------------------------------- Render

  if (loadError) {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black p-6 text-gray-300">
        <p>{loadError}</p>
        <Link href={`/termine/${id}`} className="text-accent underline">
          Zurück zur Sitzung
        </Link>
      </div>
    );
  }
  if (!termin) {
    return <div className="fixed inset-0 z-30 flex items-center justify-center bg-black text-gray-500">Lade Sitzung …</div>;
  }

  const traktanden = termin.traktanden;
  const active = traktanden.find((t) => t.id === view) ?? null;
  const activeIndex = active ? traktanden.indexOf(active) : -1;
  const unsaved = Object.values(saveState).filter((s) => s !== "saved").length;
  const anyError = Object.values(saveState).includes("error");
  const presentIds = new Set(termin.anwesend.map((p) => p.id));
  const absentIds = new Set(termin.abgemeldet.map((p) => p.id));

  return (
    // Root-Layout begrenzt auf max-w-lg (Handy). Der Protokoll-Modus
    // braucht die volle Breite, darum als fixe Vollbild-Ebene.
    <div className="fixed inset-0 z-30 overflow-y-auto bg-black text-gray-200 lg:overflow-hidden">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:h-screen lg:grid-cols-[290px_minmax(0,1fr)_330px]">
        {/* ============ Links: Sitzung + Traktanden ============ */}
        <aside className="flex flex-col border-gray-800 lg:h-screen lg:overflow-y-auto lg:border-r">
          <div className="border-b border-gray-800 p-4">
            <Link href={`/termine/${id}`} className="text-xs text-gray-500 hover:text-accent">
              ← Zur Sitzung
            </Link>
            <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-secondary">
              Protokoll · {formatProtokollDate(termin.date)}
            </p>
            <h1 className="mt-1 font-display text-lg font-bold uppercase leading-tight tracking-wide text-white">
              {termin.title}
            </h1>
            <p className="mt-1 text-xs text-gray-500">
              {termin.time}
              {termin.location ? ` · ${termin.location}` : ""}
            </p>
            {termin.isArchived && (
              <p className="mt-3 rounded border border-amber-700/50 bg-amber-900/20 p-2 text-xs text-amber-300">
                Diese Sitzung ist abgeschlossen. Änderungen landen nicht mehr im abgelegten PDF, ausser du schliesst
                nochmals ab.
              </p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <MetaField
                label="Leitung"
                value={termin.sitzungsleitung}
                onSave={(v) => {
                  setTermin({ ...termin, sitzungsleitung: v });
                  patchTermin({ sitzungsleitung: v });
                }}
              />
              <MetaField
                label="Protokoll"
                value={termin.protokollfuehrung}
                onSave={(v) => {
                  setTermin({ ...termin, protokollfuehrung: v });
                  patchTermin({ protokollfuehrung: v });
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => setAttendanceOpen(true)}
              className="mt-2 flex w-full items-center justify-between rounded border border-gray-800 bg-gray-950 px-3 py-2 text-left text-xs hover:border-accent"
            >
              <span>
                <span className="text-accent">Anwesend {termin.anwesend.length + termin.externalAttendees.length}</span>
                <span className="text-gray-600"> · </span>
                <span className="text-secondary">abgemeldet {termin.abgemeldet.length}</span>
              </span>
              <span className="text-gray-500">erfassen ›</span>
            </button>
          </div>

          <nav aria-label="Traktanden" className="flex-1 p-2">
            <NavItem
              active={view === "rueckblick"}
              onClick={() => setView("rueckblick")}
              num="↻"
              title="Pendenzen vom letzten Mal"
              meta={`${pend.open.length} offen · ${pend.completed.length} erledigt`}
            />
            {traktanden.map((t, i) => {
              const todos = pend.drafts.filter((d) => d.sourceTraktandumId === t.id).length;
              const st = saveState[t.id];
              const hasNotes = (notes[t.id] ?? t.notes).trim().length > 0;
              return (
                <NavItem
                  key={t.id}
                  active={view === t.id}
                  onClick={() => setView(t.id)}
                  num={String(i + 1)}
                  title={t.title}
                  meta={[hasNotes ? "Notizen" : "noch leer", todos > 0 ? `${todos} Todo${todos > 1 ? "s" : ""}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                  warn={st === "error"}
                  done={hasNotes}
                  onUp={i > 0 ? () => moveTraktandum(t.id, -1) : undefined}
                  onDown={i < traktanden.length - 1 ? () => moveTraktandum(t.id, 1) : undefined}
                />
              );
            })}
            <AddTraktandum onAdd={addTraktandum} />
            <NavItem
              active={view === "abschluss"}
              onClick={() => setView("abschluss")}
              num="✓"
              title="Abschliessen & ablegen"
              meta="PDF ins Hausbuch, Todos verschicken"
            />
          </nav>

          <div className="hidden border-t border-gray-800 p-3 font-mono text-[10px] leading-relaxed text-gray-600 lg:block">
            Alt + ↑/↓ Traktandum wechseln
            <br />
            Ctrl/⌘ + Enter in den Notizen: Todo erfassen
          </div>
        </aside>

        {/* ============ Mitte ============ */}
        <main className="min-w-0 border-gray-800 lg:h-screen lg:overflow-y-auto">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-800 bg-black/95 px-5 py-2.5 text-xs">
            <SaveBadge unsaved={unsaved} error={anyError} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => go(-1)}
                disabled={order.indexOf(view) <= 0}
                className="rounded border border-gray-800 px-3 py-1.5 text-gray-400 hover:border-gray-600 disabled:opacity-30"
              >
                ↑ Zurück
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                disabled={order.indexOf(view) >= order.length - 1}
                className="rounded border border-accent/50 bg-accent/10 px-3 py-1.5 font-medium text-accent hover:bg-accent/20 disabled:opacity-30"
              >
                Weiter ↓
              </button>
            </div>
          </div>

          {restored.length > 0 && (
            <div className="mx-5 mt-4 rounded border border-sky-700/50 bg-sky-900/20 p-3 text-xs text-sky-200">
              Auf diesem Gerät waren noch ungespeicherte Notizen ({restored.length}). Sie wurden wiederhergestellt und
              werden jetzt gespeichert.
              <button type="button" onClick={() => setRestored([])} className="ml-2 underline">
                OK
              </button>
            </div>
          )}

          <div className="px-5 py-5 lg:px-10 lg:py-8">
            {view === "rueckblick" && (
              <Rueckblick pend={pend} onComplete={completeOld} />
            )}

            {active && (
              <TraktandumEditor
                key={active.id}
                index={activeIndex}
                traktandum={active}
                notes={notes[active.id] ?? active.notes}
                users={users}
                presentIds={presentIds}
                todos={pend.drafts.filter((d) => d.sourceTraktandumId === active.id)}
                onNotes={(v) => changeNotes(active.id, v)}
                onFocusNotes={() => {
                  editingRef.current = active.id;
                }}
                onBlurNotes={() => {
                  editingRef.current = null;
                  saveNotes(active.id);
                }}
                onRename={(v) => renameTraktandum(active.id, v)}
                onDelete={() => deleteTraktandum(active.id)}
                onAddTodo={(title, ids) => addTodo(active.id, title, ids)}
                onUpdateTodo={updateTodo}
                onDeleteTodo={deleteTodo}
              />
            )}

            {view === "abschluss" && (
              <Abschluss
                termin={termin}
                notes={notes}
                pend={pend}
                unsaved={unsaved}
                flushAll={async () => {
                  for (const tid of Object.keys(stateRef.current)) {
                    if (stateRef.current[tid] !== "saved") await saveNotes(tid);
                  }
                  return Object.values(stateRef.current).every((s) => s === "saved");
                }}
                onDone={() => {
                  loadTermin(false);
                  loadPendenzen();
                }}
                goTo={setView}
                openAttendance={() => setAttendanceOpen(true)}
              />
            )}
          </div>
        </main>

        {/* ============ Rechts: Todos nach Person ============ */}
        <aside className="border-t border-gray-800 p-4 lg:h-screen lg:overflow-y-auto lg:border-l lg:border-t-0">
          <TodoOverview drafts={pend.drafts} traktanden={traktanden} goTo={setView} />
        </aside>
      </div>

      {attendanceOpen && (
        <AttendancePanel
          users={users}
          presentIds={presentIds}
          absentIds={absentIds}
          onSet={setAttendance}
          onClose={() => setAttendanceOpen(false)}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-red-700/60 bg-red-950 px-4 py-2 text-sm text-red-200 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

// ======================================================================
// Bausteine
// ======================================================================

function SaveBadge({ unsaved, error }: { unsaved: number; error: boolean }) {
  if (error)
    return <span className="text-red-400">● Nicht gespeichert, neuer Versuch läuft (lokal gesichert)</span>;
  if (unsaved > 0) return <span className="text-amber-300">● Speichert …</span>;
  return <span className="text-gray-500">✓ Alles gespeichert</span>;
}

function MetaField({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <label className="block">
      <span className="font-mono text-[9px] uppercase tracking-widest text-gray-600">{label}</span>
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== value && onSave(v.trim())}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-xs text-white focus:border-accent focus:outline-none"
      />
    </label>
  );
}

function NavItem({
  active,
  onClick,
  num,
  title,
  meta,
  warn,
  done,
  onUp,
  onDown,
}: {
  active: boolean;
  onClick: () => void;
  num: string;
  title: string;
  meta: string;
  warn?: boolean;
  done?: boolean;
  onUp?: () => void;
  onDown?: () => void;
}) {
  return (
    <div
      className={`group mb-1 flex items-stretch rounded-lg border ${
        active ? "border-accent/60 bg-accent/10" : "border-transparent hover:bg-gray-900"
      }`}
    >
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-start gap-2.5 px-2.5 py-2 text-left">
        <span
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] ${
            active ? "bg-accent text-black" : done ? "bg-gray-700 text-white" : "border border-gray-700 text-gray-500"
          }`}
        >
          {num}
        </span>
        <span className="min-w-0">
          <span className={`block truncate text-sm ${active ? "text-white" : "text-gray-300"}`}>{title}</span>
          <span className={`block truncate text-[11px] ${warn ? "text-red-400" : "text-gray-600"}`}>
            {warn ? "nicht gespeichert" : meta}
          </span>
        </span>
      </button>
      {(onUp || onDown) && (
        <span className="flex flex-col justify-center pr-1 opacity-0 group-hover:opacity-100">
          <button
            type="button"
            onClick={onUp}
            disabled={!onUp}
            aria-label="Nach oben"
            className="px-1 text-[10px] text-gray-500 hover:text-accent disabled:opacity-20"
          >
            ▲
          </button>
          <button
            type="button"
            onClick={onDown}
            disabled={!onDown}
            aria-label="Nach unten"
            className="px-1 text-[10px] text-gray-500 hover:text-accent disabled:opacity-20"
          >
            ▼
          </button>
        </span>
      )}
    </div>
  );
}

function AddTraktandum({ onAdd }: { onAdd: (title: string) => Promise<void> }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const t = v.trim();
        if (!t || busy) return;
        setBusy(true);
        await onAdd(t);
        setV("");
        setBusy(false);
      }}
      className="mb-2 mt-1 px-1"
    >
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="+ Traktandum hinzufügen (Enter)"
        className="w-full rounded-lg border border-dashed border-gray-800 bg-transparent px-3 py-2 text-sm text-white placeholder-gray-600 focus:border-accent focus:outline-none"
      />
    </form>
  );
}

// ----------------------------------------------------------------------
// Personenauswahl mit Tippen: Name tippen, Enter waehlt den ersten
// Treffer, Backspace entfernt die letzte Person.

function PersonPicker({
  users,
  selected,
  onChange,
  presentIds,
  inputRef,
  onSubmit,
  placeholder = "Wer? Name tippen",
}: {
  users: Person[];
  selected: string[];
  onChange: (ids: string[]) => void;
  presentIds: Set<string>;
  inputRef?: React.RefObject<HTMLInputElement>;
  onSubmit?: () => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = users.filter(
      (u) =>
        !selected.includes(u.id) &&
        (!s || u.name.toLowerCase().includes(s) || (u.fullName ?? "").toLowerCase().includes(s))
    );
    // Anwesende zuerst
    return [...list].sort((a, b) => Number(presentIds.has(b.id)) - Number(presentIds.has(a.id))).slice(0, 8);
  }, [q, users, selected, presentIds]);

  function pick(u: Person) {
    onChange([...selected, u.id]);
    setQ("");
    setHi(0);
  }

  return (
    <div className="relative">
      <div className="flex min-h-[40px] flex-wrap items-center gap-1.5 rounded border border-gray-700 bg-gray-950 px-2 py-1.5 focus-within:border-accent">
        {selected.map((sid) => {
          const u = users.find((x) => x.id === sid);
          return (
            <span key={sid} className="flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-xs text-accent">
              {u?.name ?? "?"}
              <button
                type="button"
                aria-label={`${u?.name ?? ""} entfernen`}
                onClick={() => onChange(selected.filter((x) => x !== sid))}
                className="text-accent/70 hover:text-white"
              >
                ×
              </button>
            </span>
          );
        })}
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setHi(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => Math.min(matches.length - 1, h + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(0, h - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (q.trim()) {
                // Tippfehler ohne Treffer: nicht speichern, Name stehen lassen
                if (matches[hi]) pick(matches[hi]!);
              } else onSubmit?.();
            } else if (e.key === "Backspace" && !q && selected.length > 0) {
              onChange(selected.slice(0, -1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder={selected.length ? "" : placeholder}
          className="min-w-[90px] flex-1 bg-transparent text-sm text-white placeholder-gray-600 focus:outline-none"
        />
      </div>
      {open && matches.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded border border-gray-700 bg-gray-950 py-1 shadow-xl">
          {matches.map((u, i) => (
            <li key={u.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(u);
                }}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm ${
                  i === hi ? "bg-accent/15 text-white" : "text-gray-300 hover:bg-gray-900"
                }`}
              >
                <span>
                  {u.name}
                  {u.fullName && u.fullName !== u.name ? <span className="text-gray-600"> · {u.fullName}</span> : null}
                </span>
                <span className="text-[10px] text-gray-600">
                  {presentIds.has(u.id) ? "anwesend" : u.wgName ?? ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------

function TraktandumEditor({
  index,
  traktandum,
  notes,
  users,
  presentIds,
  todos,
  onNotes,
  onFocusNotes,
  onBlurNotes,
  onRename,
  onDelete,
  onAddTodo,
  onUpdateTodo,
  onDeleteTodo,
}: {
  index: number;
  traktandum: Traktandum;
  notes: string;
  users: Person[];
  presentIds: Set<string>;
  todos: Draft[];
  onNotes: (v: string) => void;
  onFocusNotes: () => void;
  onBlurNotes: () => void;
  onRename: (v: string) => void;
  onDelete: () => void;
  onAddTodo: (title: string, ids: string[]) => Promise<boolean>;
  onUpdateTodo: (id: string, data: { title?: string; assignedToIds?: string[] }) => void;
  onDeleteTodo: (id: string) => void;
}) {
  const [title, setTitle] = useState(traktandum.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [todoTitle, setTodoTitle] = useState("");
  const [todoPeople, setTodoPeople] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const todoRef = useRef<HTMLInputElement>(null);
  const peopleRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setTitle(traktandum.title), [traktandum.title]);

  // Textfeld waechst mit dem Inhalt
  useEffect(() => {
    const ta = notesRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.max(260, ta.scrollHeight + 4)}px`;
  }, [notes]);

  // --- Formatierung der Notizen (gleiches Markdown wie auf der Sitzungsseite) ---
  const [preview, setPreview] = useState(false);

  function setNotesAndSelect(next: string, selStart: number, selEnd: number) {
    // Text und Cursor sofort im Feld setzen, nicht erst nach dem naechsten
    // Rendern: sonst landet schnelles Weitertippen an der alten Stelle.
    const t = notesRef.current;
    if (t) {
      t.value = next;
      t.focus();
      t.setSelectionRange(selStart, selEnd);
    }
    onNotes(next);
    requestAnimationFrame(() => {
      const el = notesRef.current;
      if (el && el.value === next) el.setSelectionRange(selStart, selEnd);
    });
  }

  // Markierung umschliessen (fett, kursiv, unterstrichen). Ist sie schon
  // umschlossen, wird die Formatierung wieder entfernt.
  function wrap(mark: string) {
    const ta = notesRef.current;
    if (!ta) return;
    const { selectionStart: a, selectionEnd: b, value: v } = ta;
    const sel = v.slice(a, b);
    const m = mark.length;
    if (v.slice(a - m, a) === mark && v.slice(b, b + m) === mark) {
      setNotesAndSelect(v.slice(0, a - m) + sel + v.slice(b + m), a - m, b - m);
      return;
    }
    setNotesAndSelect(v.slice(0, a) + mark + sel + mark + v.slice(b), a + m, b + m);
  }

  // Zeilen der Markierung mit einem Zeichen beginnen lassen (Liste,
  // Nummern, Beschluss). Vorhandene Listenzeichen werden ersetzt.
  function prefix(make: (i: number) => string) {
    const ta = notesRef.current;
    if (!ta) return;
    const { selectionStart: a, selectionEnd: b, value: v } = ta;
    const from = v.lastIndexOf("\n", a - 1) + 1;
    const nl = v.indexOf("\n", b);
    const to = nl === -1 ? v.length : nl;
    const lines = v.slice(from, to).split("\n");
    const strip = (ln: string) => ln.replace(/^\s*(?:\*\*Beschluss:\*\*|[-*•]|\d+\.)\s+/, "");
    const allHave = lines.every((ln, i) => ln.startsWith(make(i)));
    const out = lines.map((ln, i) => (allHave ? strip(ln) : make(i) + strip(ln))).join("\n");
    setNotesAndSelect(v.slice(0, from) + out + v.slice(to), from + out.length, from + out.length);
  }

  function onNotesKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === "Enter") {
      e.preventDefault();
      todoRef.current?.focus();
      return;
    }
    if (mod && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "b" || k === "i" || k === "u") {
        e.preventDefault();
        wrap(k === "b" ? "**" : k === "i" ? "*" : "__");
        return;
      }
    }
    // Enter in einer Liste: naechster Punkt. Auf leerem Punkt: Liste beenden.
    if (e.key === "Enter" && !mod && !e.shiftKey && !e.altKey && !e.nativeEvent.isComposing) {
      const ta = e.currentTarget;
      const { selectionStart: a, selectionEnd: b, value: v } = ta;
      if (a !== b) return;
      const from = v.lastIndexOf("\n", a - 1) + 1;
      const m = v.slice(from, a).match(/^(\s*)([-*•]|(\d+)\.)\s+(.*)$/);
      if (!m) return;
      e.preventDefault();
      if ((m[4] ?? "").trim() === "") {
        setNotesAndSelect(v.slice(0, from) + v.slice(a), from, from);
        return;
      }
      const next = m[3] ? `${Number(m[3]) + 1}. ` : `${m[2]} `;
      const ins = `\n${m[1] ?? ""}${next}`;
      setNotesAndSelect(v.slice(0, a) + ins + v.slice(a), a + ins.length, a + ins.length);
    }
  }

  const tools: { label: string; title: string; cls?: string; run: () => void }[] = [
    { label: "F", title: "Fett (Ctrl/⌘ + B)", cls: "font-bold", run: () => wrap("**") },
    { label: "K", title: "Kursiv (Ctrl/⌘ + I)", cls: "italic", run: () => wrap("*") },
    { label: "U", title: "Unterstrichen (Ctrl/⌘ + U)", cls: "underline", run: () => wrap("__") },
    { label: "• Liste", title: "Aufzählung", run: () => prefix(() => "- ") },
    { label: "1. Liste", title: "Nummerierte Liste", run: () => prefix((i) => `${i + 1}. `) },
    { label: "Beschluss", title: "Zeile als Beschluss markieren", run: () => prefix(() => "**Beschluss:** ") },
  ];

  async function submitTodo() {
    const t = todoTitle.trim();
    if (!t || busy) return;
    setBusy(true);
    const ok = await onAddTodo(t, todoPeople);
    setBusy(false);
    if (ok) {
      setTodoTitle("");
      setTodoPeople([]);
      todoRef.current?.focus();
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-start gap-3">
        <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-sm font-bold text-black">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title.trim() !== traktandum.title && onRename(title.trim())}
            onKeyDown={(e) => e.key === "Enter" && notesRef.current?.focus()}
            aria-label="Titel des Traktandums"
            className="w-full bg-transparent text-2xl font-semibold text-white focus:outline-none"
          />
          <p className="mt-0.5 text-xs text-gray-600">eingebracht von {traktandum.createdBy}</p>
        </div>
        {confirmDelete ? (
          <span className="flex shrink-0 items-center gap-2 text-xs">
            <span className="text-red-300">Traktandum löschen?</span>
            <button type="button" onClick={onDelete} className="rounded bg-red-700 px-2 py-1 text-white">
              Löschen
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="px-2 py-1 text-gray-400">
              Nein
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="shrink-0 text-xs text-gray-600 hover:text-red-400"
          >
            Löschen
          </button>
        )}
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-auto font-mono text-[10px] uppercase tracking-widest text-gray-500">Notizen / Diskussion</span>
          {!preview &&
            tools.map((t) => (
              <button
                key={t.label}
                type="button"
                title={t.title}
                aria-label={t.title}
                // Fokus und Markierung im Textfeld behalten
                onMouseDown={(e) => e.preventDefault()}
                onClick={t.run}
                className={`rounded border border-gray-700 px-2.5 py-1 text-xs text-gray-300 hover:border-accent/70 hover:text-white ${t.cls ?? ""}`}
              >
                {t.label}
              </button>
            ))}
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            aria-pressed={preview}
            className={`rounded border px-2.5 py-1 text-xs ${
              preview ? "border-accent bg-accent/15 text-accent" : "border-gray-700 text-gray-300 hover:text-white"
            }`}
          >
            {preview ? "Bearbeiten" : "Vorschau"}
          </button>
        </div>
        {preview && (
          <div
            className="markdown-body mt-1.5 rounded-lg border border-gray-800 bg-gray-950 p-4 text-[15px] leading-relaxed text-white"
            style={{ minHeight: 260 }}
            // renderMarkdown escaped allen Text und erlaubt nur fett, kursiv,
            // unterstrichen und Listen.
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{
              __html: notes.trim() ? renderMarkdown(notes) : "<p>Noch keine Notizen.</p>",
            }}
          />
        )}
        <textarea
          ref={notesRef}
          value={notes}
          onChange={(e) => onNotes(e.target.value)}
          onFocus={onFocusNotes}
          onBlur={onBlurNotes}
          onKeyDown={onNotesKey}
          aria-label="Notizen / Diskussion"
          placeholder={"Was wurde besprochen? Was wurde entschieden?\n\nMarkieren und oben formatieren, oder Ctrl/⌘ + B für fett.\nEine Zeile mit - beginnt eine Liste, Enter führt sie weiter."}
          className={`mt-1.5 w-full resize-none rounded-lg border border-gray-800 bg-gray-950 p-4 text-[15px] leading-relaxed text-white placeholder-gray-700 focus:border-accent/70 focus:outline-none ${
            preview ? "hidden" : "block"
          }`}
          style={{ minHeight: 260 }}
        />
      </div>

      <section className="mt-6 rounded-lg border border-accent/30 bg-accent/[0.04] p-4">
        <h2 className="font-mono text-[10px] uppercase tracking-widest text-accent">
          Todos aus diesem Traktandum {todos.length > 0 ? `(${todos.length})` : ""}
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitTodo();
          }}
          className="mt-3 grid gap-2 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]"
        >
          <input
            ref={todoRef}
            value={todoTitle}
            onChange={(e) => setTodoTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Tab" && !e.shiftKey && todoTitle.trim()) {
                e.preventDefault();
                peopleRef.current?.focus();
              }
            }}
            placeholder="Was ist zu tun?"
            className="h-10 rounded border border-gray-700 bg-gray-950 px-3 text-sm text-white placeholder-gray-600 focus:border-accent focus:outline-none"
          />
          <PersonPicker
            users={users}
            selected={todoPeople}
            onChange={setTodoPeople}
            presentIds={presentIds}
            inputRef={peopleRef}
            onSubmit={submitTodo}
          />
          <button
            type="submit"
            disabled={!todoTitle.trim() || busy}
            className="h-10 rounded bg-accent px-4 text-sm font-semibold text-black disabled:opacity-40"
          >
            {busy ? "…" : "+ Todo"}
          </button>
        </form>
        <p className="mt-1.5 text-[11px] text-gray-600">
          Tab springt zu «Wer?», Enter wählt die Person, nochmals Enter speichert. Die Personen werden beim Abschliessen
          benachrichtigt.
        </p>

        {todos.length > 0 && (
          <ul className="mt-3 divide-y divide-gray-800/80">
            {todos.map((d) => (
              <TodoRow
                key={d.id}
                todo={d}
                users={users}
                presentIds={presentIds}
                onUpdate={(data) => onUpdateTodo(d.id, data)}
                onDelete={() => {
                  if (d.published && !window.confirm("Dieses Todo ist schon als Aufgabe verschickt. Wirklich löschen?")) return;
                  onDeleteTodo(d.id);
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TodoRow({
  todo,
  users,
  presentIds,
  onUpdate,
  onDelete,
}: {
  todo: Draft;
  users: Person[];
  presentIds: Set<string>;
  onUpdate: (data: { title?: string; assignedToIds?: string[] }) => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(todo.title);
  const [editPeople, setEditPeople] = useState(false);
  useEffect(() => setTitle(todo.title), [todo.title]);
  const ids = todo.assignees.map((a) => a.id);
  return (
    <li className="flex flex-col gap-2 py-2.5 md:flex-row md:items-center">
      <span className="hidden h-4 w-4 shrink-0 rounded border border-accent/50 md:block" aria-hidden="true" />
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => title.trim() && title.trim() !== todo.title && onUpdate({ title: title.trim() })}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        aria-label="Todo"
        className="min-w-0 flex-1 bg-transparent text-sm text-white focus:outline-none"
      />
      {editPeople ? (
        <div className="md:w-72">
          <PersonPicker
            users={users}
            selected={ids}
            onChange={(next) => onUpdate({ assignedToIds: next })}
            presentIds={presentIds}
            onSubmit={() => setEditPeople(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setEditPeople(true)}
          className={`rounded-full px-2.5 py-0.5 text-left text-xs ${
            ids.length ? "bg-gray-800 text-gray-200 hover:bg-gray-700" : "bg-amber-900/40 text-amber-300"
          }`}
        >
          {ids.length ? todo.assignees.map((a) => a.name).join(", ") : "Wer? zuweisen"}
        </button>
      )}
      {editPeople && (
        <button type="button" onClick={() => setEditPeople(false)} className="text-xs text-accent">
          fertig
        </button>
      )}
      {todo.published && (
        <span className="text-[10px] uppercase tracking-wider text-gray-600" title="Schon als Aufgabe verschickt">
          verschickt
        </span>
      )}
      <button type="button" onClick={onDelete} aria-label="Todo löschen" className="text-gray-600 hover:text-red-400">
        ×
      </button>
    </li>
  );
}

// ----------------------------------------------------------------------

function Rueckblick({
  pend,
  onComplete,
}: {
  pend: Pendenzen;
  onComplete: (id: string, note: string) => Promise<void>;
}) {
  return (
    <div className="mx-auto max-w-3xl">
      <h2 className="text-2xl font-semibold text-white">Pendenzen vom letzten Mal</h2>
      <p className="mt-1 text-sm text-gray-500">
        Kurz durchgehen: Was erledigt ist, abhaken (mit kurzer Notiz, wenn nötig). Offene bleiben offen und erscheinen
        im Protokoll.
      </p>

      <h3 className="mt-6 font-mono text-[10px] uppercase tracking-widest text-amber-400">
        Offen ({pend.open.length})
      </h3>
      {pend.open.length === 0 && <p className="mt-2 text-sm text-gray-600">Keine offenen Pendenzen.</p>}
      <ul className="mt-2 space-y-2">
        {pend.open.map((p) => (
          <OpenRow key={p.id} p={p} onComplete={onComplete} />
        ))}
      </ul>

      <h3 className="mt-8 font-mono text-[10px] uppercase tracking-widest text-emerald-400">
        Erledigt seit der letzten Sitzung ({pend.completed.length})
      </h3>
      {pend.completed.length === 0 && <p className="mt-2 text-sm text-gray-600">Noch nichts.</p>}
      <ul className="mt-2 space-y-1.5">
        {pend.completed.map((p) => (
          <li key={p.id} className="rounded border border-emerald-800/30 bg-emerald-950/20 px-3 py-2 text-sm">
            <span className="text-emerald-300">✓ </span>
            <span className="text-gray-200">{p.title}</span>
            <span className="text-xs text-gray-500">
              {" "}
              · {p.completedBy?.name ?? "jemand"}
              {p.completionNote ? `: ${p.completionNote}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OpenRow({ p, onComplete }: { p: OpenPendenz; onComplete: (id: string, note: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <li className="rounded border border-amber-800/30 bg-amber-950/10 px-3 py-2.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-gray-100">{p.title}</p>
          <p className="text-xs text-gray-500">
            {p.assignees.map((a) => a.name).join(", ") || "niemand zugewiesen"}
            {p.sourceTermin ? ` · aus ${p.sourceTermin.title} ${shortDate(p.sourceTermin.date)}` : ""}
          </p>
        </div>
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="shrink-0 rounded border border-emerald-700/60 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-900/30"
          >
            Erledigt
          </button>
        )}
      </div>
      {open && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await onComplete(p.id, note);
            setBusy(false);
          }}
          className="mt-2 flex gap-2"
        >
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Was wurde gemacht? (optional)"
            className="h-9 min-w-0 flex-1 rounded border border-gray-700 bg-gray-950 px-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
          />
          <button type="submit" disabled={busy} className="rounded bg-emerald-600 px-3 text-sm font-medium text-white">
            Abhaken
          </button>
          <button type="button" onClick={() => setOpen(false)} className="px-2 text-sm text-gray-500">
            Abbrechen
          </button>
        </form>
      )}
    </li>
  );
}

// ----------------------------------------------------------------------

function TodoOverview({
  drafts,
  traktanden,
  goTo,
}: {
  drafts: Draft[];
  traktanden: Traktandum[];
  goTo: (v: View) => void;
}) {
  const num = new Map(traktanden.map((t, i) => [t.id, i + 1]));
  const groups = new Map<string, Draft[]>();
  for (const d of drafts) {
    const keys = d.assignees.length ? d.assignees.map((a) => a.name) : ["Noch niemand"];
    for (const k of keys) groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  const names = [...groups.keys()].sort((a, b) =>
    a === "Noch niemand" ? -1 : b === "Noch niemand" ? 1 : a.localeCompare(b, "de")
  );
  return (
    <div>
      <h2 className="font-mono text-[10px] uppercase tracking-widest text-accent">
        Todos dieser Sitzung ({drafts.length})
      </h2>
      {drafts.length === 0 && (
        <p className="mt-3 text-sm text-gray-600">
          Noch keine. Todos entstehen im jeweiligen Traktandum und erscheinen hier nach Person.
        </p>
      )}
      <div className="mt-3 space-y-4">
        {names.map((n) => (
          <div key={n}>
            <p className={`text-sm font-semibold ${n === "Noch niemand" ? "text-amber-300" : "text-white"}`}>
              {n} <span className="font-normal text-gray-600">({groups.get(n)!.length})</span>
            </p>
            <ul className="mt-1 space-y-1">
              {groups.get(n)!.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => d.sourceTraktandumId && goTo(d.sourceTraktandumId)}
                    className="w-full rounded px-2 py-1 text-left text-[13px] text-gray-300 hover:bg-gray-900"
                  >
                    <span className="text-gray-600">{d.sourceTraktandumId ? `${num.get(d.sourceTraktandumId) ?? "?"}. ` : ""}</span>
                    {d.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------

function AttendancePanel({
  users,
  presentIds,
  absentIds,
  onSet,
  onClose,
}: {
  users: Person[];
  presentIds: Set<string>;
  absentIds: Set<string>;
  onSet: (u: Person, s: "going" | "not-going" | null) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const byWg = new Map<string, Person[]>();
  for (const u of users) {
    if (q && !u.name.toLowerCase().includes(q.toLowerCase()) && !(u.fullName ?? "").toLowerCase().includes(q.toLowerCase()))
      continue;
    const k = u.wgName ?? "Ohne WG";
    byWg.set(k, [...(byWg.get(k) ?? []), u]);
  }
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/70 p-4 pt-[6vh]" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Anwesenheit"
        className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-xl border border-gray-800 bg-gray-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-gray-800 p-4">
          <h2 className="flex-1 text-lg font-semibold text-white">
            Anwesenheit <span className="text-sm font-normal text-accent">{presentIds.size} anwesend</span>
            <span className="text-sm font-normal text-secondary"> · {absentIds.size} abgemeldet</span>
          </h2>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Suchen"
            className="h-9 w-40 rounded border border-gray-700 bg-black px-3 text-sm text-white focus:border-accent focus:outline-none"
          />
          <button type="button" onClick={onClose} className="rounded bg-accent px-4 py-2 text-sm font-semibold text-black">
            Fertig
          </button>
        </div>
        <div className="overflow-y-auto p-4">
          <p className="mb-3 text-xs text-gray-500">Ein Klick auf den Namen: anwesend. Nochmals: zurücksetzen.</p>
          {[...byWg.entries()].map(([wg, list]) => (
            <div key={wg} className="mb-4">
              <p className="mb-1.5 font-mono text-[10px] uppercase tracking-widest text-gray-600">{wg}</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {list.map((u) => {
                  const here = presentIds.has(u.id);
                  const away = absentIds.has(u.id);
                  return (
                    <div
                      key={u.id}
                      className={`flex items-center rounded border text-sm ${
                        here
                          ? "border-accent/60 bg-accent/15 text-white"
                          : away
                            ? "border-secondary/50 bg-secondary/10 text-gray-400"
                            : "border-gray-800 text-gray-300"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSet(u, here ? null : "going")}
                        className="min-w-0 flex-1 truncate px-2.5 py-2 text-left"
                      >
                        {here ? "✓ " : ""}
                        {u.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSet(u, away ? null : "not-going")}
                        title="abgemeldet"
                        className={`px-2 py-2 text-xs ${away ? "text-secondary" : "text-gray-600 hover:text-secondary"}`}
                      >
                        {away ? "abgem." : "×"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------

function Abschluss({
  termin,
  notes,
  pend,
  unsaved,
  flushAll,
  onDone,
  goTo,
  openAttendance,
}: {
  termin: Termin;
  notes: Record<string, string>;
  pend: Pendenzen;
  unsaved: number;
  flushAll: () => Promise<boolean>;
  onDone: () => void;
  goTo: (v: View) => void;
  openAttendance: () => void;
}) {
  const [step, setStep] = useState<"check" | "confirm" | "busy" | "done" | "error">("check");
  const [error, setError] = useState("");
  const [sent, setSent] = useState({ todos: 0, people: 0 });
  const tr = termin.traktanden;
  const empty = tr.filter((t) => !(notes[t.id] ?? t.notes).trim());
  const unassigned = pend.drafts.filter((d) => d.assignees.length === 0);
  const fresh = pend.drafts.filter((d) => !d.published);

  function pdfInput() {
    return {
      title: termin.title,
      date: termin.date,
      time: termin.time,
      location: termin.location,
      organizer: termin.organizer,
      sitzungsleitung: termin.sitzungsleitung,
      protokollfuehrung: termin.protokollfuehrung,
      anwesend: termin.anwesend,
      abgemeldet: termin.abgemeldet,
      externalAttendees: termin.externalAttendees,
      traktanden: tr.map((t) => ({ ...t, notes: notes[t.id] ?? t.notes })),
      pendenzen: pend.drafts,
      erledigt: pend.completed,
      offen: pend.open,
    };
  }

  async function preview() {
    const win = window.open("", "_blank");
    await flushAll();
    const doc = await buildProtokollPdf(pdfInput());
    const url = URL.createObjectURL(doc.output("blob"));
    if (win) win.location.href = url;
    else window.location.href = url;
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function finish() {
    setStep("busy");
    const ok = await flushAll();
    if (!ok) {
      setError("Nicht alle Notizen konnten gespeichert werden. Bitte Verbindung prüfen und nochmals versuchen.");
      setStep("error");
      return;
    }
    try {
      const doc = await buildProtokollPdf(pdfInput());
      const res = await fetch("/api/sitzungsprotokolle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          terminId: termin.id,
          title: termin.isHaussitzung ? `Haussitzung ${termin.responsibleWg?.name ?? ""}`.trim() : termin.title,
          date: termin.date || new Date().toISOString(),
          wgName: termin.responsibleWg?.name ?? null,
          pdfData: doc.output("datauristring"),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSent({
        todos: fresh.length,
        people: new Set(fresh.flatMap((d) => d.assignees.map((a) => a.id))).size,
      });
      setStep("done");
      onDone();
    } catch {
      setError("Ablegen hat nicht geklappt. Es ist nichts verloren, bitte nochmals versuchen.");
      setStep("error");
    }
  }

  if (step === "done") {
    return (
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-5xl">✓</p>
        <h2 className="mt-3 text-2xl font-semibold text-white">Protokoll abgelegt</h2>
        <p className="mt-2 text-sm text-gray-400">
          Das PDF liegt im Hausbuch unter Sitzungsprotokolle.
          {sent.todos > 0
            ? ` ${sent.todos} neue Todos sind jetzt bei den Aufgaben, ${sent.people} Person${sent.people === 1 ? "" : "en"} benachrichtigt.`
            : ""}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/hausbuch/sitzungsprotokolle" className="rounded bg-accent px-4 py-2 text-sm font-semibold text-black">
            Zu den Protokollen
          </Link>
          <Link href="/aufgaben" className="rounded border border-gray-700 px-4 py-2 text-sm text-gray-200">
            Zu den Aufgaben
          </Link>
        </div>
      </div>
    );
  }

  const checks: { ok: boolean; label: string; action?: () => void; actionLabel?: string }[] = [
    {
      ok: termin.anwesend.length + termin.externalAttendees.length > 0,
      label: `Anwesenheit: ${termin.anwesend.length + termin.externalAttendees.length} anwesend, ${termin.abgemeldet.length} abgemeldet`,
      action: openAttendance,
      actionLabel: "erfassen",
    },
    {
      ok: !!termin.sitzungsleitung && !!termin.protokollfuehrung,
      label: `Leitung: ${termin.sitzungsleitung || "fehlt"} · Protokoll: ${termin.protokollfuehrung || "fehlt"}`,
    },
    {
      ok: empty.length === 0,
      label:
        empty.length === 0
          ? `Alle ${tr.length} Traktanden haben Notizen`
          : `Ohne Notizen: ${empty.map((t) => `${tr.indexOf(t) + 1}. ${t.title}`).join(", ")}`,
      action: empty[0] ? () => goTo(empty[0]!.id) : undefined,
      actionLabel: "ansehen",
    },
    {
      ok: unassigned.length === 0,
      label:
        unassigned.length === 0
          ? `${pend.drafts.length} Todos, alle mit Person`
          : `${unassigned.length} von ${pend.drafts.length} Todos ohne Person`,
      action: unassigned[0]?.sourceTraktandumId ? () => goTo(unassigned[0]!.sourceTraktandumId!) : undefined,
      actionLabel: "zuweisen",
    },
    { ok: unsaved === 0, label: unsaved === 0 ? "Alles gespeichert" : `${unsaved} Notiz(en) werden noch gespeichert` },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <h2 className="text-2xl font-semibold text-white">Abschliessen & ablegen</h2>
      <p className="mt-1 text-sm text-gray-500">
        Beim Abschliessen wird das PDF im Hausbuch abgelegt, die Todos werden zu Aufgaben und die zugewiesenen Personen
        bekommen eine Nachricht. Die Sitzung wandert ins Archiv. Korrekturen sind später möglich: Sitzung wieder
        eröffnen und nochmals abschliessen.
      </p>
      <ul className="mt-5 space-y-2">
        {checks.map((c) => (
          <li
            key={c.label}
            className={`flex items-center gap-3 rounded border px-3 py-2.5 text-sm ${
              c.ok ? "border-gray-800 text-gray-300" : "border-amber-700/50 bg-amber-950/20 text-amber-200"
            }`}
          >
            <span className={c.ok ? "text-accent" : "text-amber-400"}>{c.ok ? "✓" : "!"}</span>
            <span className="flex-1">{c.label}</span>
            {!c.ok && c.action && (
              <button type="button" onClick={c.action} className="text-xs underline">
                {c.actionLabel}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-gray-600">Gelbe Punkte sind Hinweise, abschliessen geht trotzdem.</p>

      {step === "error" && <p className="mt-4 rounded border border-red-800 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={preview}
          className="rounded border border-gray-700 px-4 py-2.5 text-sm text-gray-200 hover:border-gray-500"
        >
          PDF-Vorschau
        </button>
        {step === "confirm" ? (
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={finish}
              className="rounded bg-accent px-5 py-2.5 text-sm font-bold text-black"
            >
              Ja, abschliessen und ablegen
            </button>
            <button type="button" onClick={() => setStep("check")} className="px-3 py-2.5 text-sm text-gray-400">
              Abbrechen
            </button>
          </span>
        ) : (
          <button
            type="button"
            disabled={step === "busy"}
            onClick={() => setStep("confirm")}
            className="rounded bg-accent px-5 py-2.5 text-sm font-bold text-black disabled:opacity-50"
          >
            {step === "busy" ? "Lege ab …" : termin.isArchived ? "Nochmals ablegen" : "Protokoll abschliessen"}
          </button>
        )}
      </div>
    </div>
  );
}
