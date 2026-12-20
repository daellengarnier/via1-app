"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ClayPageHead } from "@/components/AnimatedBackground";
import { buildProtokollPdf, type ProtokollPdfInput } from "@/lib/protokoll-pdf";

interface Protokoll {
  id: string;
  title: string;
  date: string;
  wgName: string | null;
  terminId: string | null;
  createdAt: string;
  createdBy: { id: string; name: string };
  hasOriginal: boolean;
}

// Seit diesem Zeitpunkt erzeugt die App das schlichte Schwarz-Weiss-PDF.
// Aeltere Protokolle koennen Admins neu erzeugen.
const NEUES_PDF_SEIT = "2026-12-20T10:20:00Z";

// Vergangene Sitzung, zu der noch kein PDF abgelegt wurde.
interface OhneProtokoll {
  terminId: string;
  title: string;
  date: string;
  wgName: string | null;
  traktanden: number;
}

type Eintrag = { kind: "pdf"; p: Protokoll } | { kind: "offen"; s: OhneProtokoll };
const dateOf = (e: Eintrag) => (e.kind === "pdf" ? e.p.date : e.s.date);

export default function SitzungsprotokollePage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [list, setList] = useState<Protokoll[]>([]);
  const [offen, setOffen] = useState<OhneProtokoll[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/sitzungsprotokolle?sitzungen=1");
      if (res.ok) {
        const d = (await res.json()) as { protokolle: Protokoll[]; ohneProtokoll: OhneProtokoll[] };
        setList(d.protokolle);
        setOffen(d.ohneProtokoll);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/login");
      return;
    }
    load();
  }, [status, session, router, load]);

  const myUserId = session?.user?.id ?? "";
  const isAdmin = (session?.user?.roles ?? []).includes("ADMIN");

  async function del(id: string, title: string) {
    if (!confirm(`Protokoll "${title}" löschen?`)) return;
    const res = await fetch(`/api/sitzungsprotokolle/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      alert("Löschen fehlgeschlagen.");
      return;
    }
    load();
  }

  // Alte Protokolle (altes Farbdesign) aus den Daten der Sitzung neu
  // erzeugen. Das bisherige PDF bleibt serverseitig als Original liegen.
  const alt = list.filter(
    (p) => p.terminId && !p.hasOriginal && p.createdAt < NEUES_PDF_SEIT
  );
  const [regen, setRegen] = useState<string | null>(null);
  async function neuErzeugen() {
    if (regen) return;
    if (
      !confirm(
        `${alt.length} ältere Protokolle im neuen Design neu erzeugen?\n\n` +
          "Inhalt kommt aus dem heutigen Stand der Sitzung (Traktanden, Notizen, Todos). " +
          "Der Rückblick auf frühere Pendenzen entfällt. Das bisherige PDF bleibt als Original abrufbar."
      )
    )
      return;
    let ok = 0;
    const fehler: string[] = [];
    for (const p of alt) {
      setRegen(`${ok + fehler.length + 1} / ${alt.length}`);
      try {
        const [tRes, pRes] = await Promise.all([
          fetch(`/api/termine/${p.terminId}`),
          fetch(`/api/termine/${p.terminId}/pendenzen`),
        ]);
        if (!tRes.ok || !pRes.ok) throw new Error("Sitzung nicht lesbar");
        const t = (await tRes.json()) as Omit<ProtokollPdfInput, "pendenzen">;
        const pend = (await pRes.json()) as { drafts: ProtokollPdfInput["pendenzen"] };
        const doc = await buildProtokollPdf({
          title: t.title,
          date: t.date,
          time: t.time,
          location: t.location,
          organizer: t.organizer,
          sitzungsleitung: t.sitzungsleitung,
          protokollfuehrung: t.protokollfuehrung,
          anwesend: t.anwesend,
          abgemeldet: t.abgemeldet,
          externalAttendees: t.externalAttendees,
          traktanden: t.traktanden,
          pendenzen: pend.drafts ?? [],
        });
        const res = await fetch(`/api/sitzungsprotokolle/${p.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pdfData: doc.output("datauristring") }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        ok++;
      } catch {
        fehler.push(p.title);
      }
    }
    setRegen(null);
    await load();
    alert(
      `${ok} Protokolle neu erzeugt.` +
        (fehler.length ? `\nNicht gelungen: ${fehler.join(", ")}` : "")
    );
  }

  // Abgelegte PDFs und vergangene Sitzungen ohne PDF in einer Liste,
  // neueste zuerst, nach Jahr gruppiert.
  const alle: Eintrag[] = [
    ...list.map((p): Eintrag => ({ kind: "pdf", p })),
    ...offen.map((s): Eintrag => ({ kind: "offen", s })),
  ].sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  const byYear = new Map<number, Eintrag[]>();
  for (const e of alle) {
    const y = new Date(dateOf(e)).getFullYear();
    byYear.set(y, [...(byYear.get(y) ?? []), e]);
  }
  const years = Array.from(byYear.keys()).sort((a, b) => b - a);
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "long" });

  return (
    <div className="mx-auto min-h-screen max-w-md px-4 pb-24 pt-6">
      <Link
        href="/hausbuch"
        className="mb-3 inline-block text-sm text-gray-500 hover:text-white"
      >
        ← Zurück zum Hausbuch
      </Link>

      <ClayPageHead title="Sitzungsprotokolle" icon="/clay/hausbuch.webp" />
      <h1 className="design-classic-only mb-1 font-display text-3xl font-bold uppercase tracking-wider text-violet-300">
        📜 Sitzungsprotokolle
      </h1>
      <p className="mb-6 text-xs text-gray-500">
        Alle Sitzungen an einem Ort, auch die vergangenen. Abgelegte
        Protokolle öffnen sich als PDF. Fehlt das PDF noch, führt der
        Eintrag zur Sitzung.
      </p>

      {isAdmin && alt.length > 0 && (
        <button
          onClick={neuErzeugen}
          disabled={!!regen}
          className="mb-5 w-full rounded-lg border border-gray-700 px-3 py-2 text-xs font-medium text-gray-300 disabled:opacity-60"
        >
          {regen
            ? `Erzeuge ${regen} ...`
            : `${alt.length} ältere Protokolle im neuen Design neu erzeugen`}
        </button>
      )}

      {loading && <p className="text-sm text-gray-500">Lade...</p>}
      {!loading && alle.length === 0 && (
        <p className="rounded-lg border border-dashed border-gray-800 p-6 text-center text-sm text-gray-600">
          Noch keine Protokolle. Beim nächsten "Protokoll als PDF" auf
          einer Termin-Seite landet's hier.
        </p>
      )}

      <div className="space-y-6">
        {years.map((y) => (
          <section key={y}>
            <h2 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-widest text-violet-400">
              {y}
            </h2>
            <div className="space-y-2">
              {byYear.get(y)!.map((e) => {
                if (e.kind === "offen") {
                  const t = e.s;
                  return (
                    <div key={`t-${t.terminId}`} className="rounded-lg border border-dashed border-gray-700 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-gray-400">
                            {fmt(t.date)}
                            {t.wgName && <span className="text-gray-500"> · {t.wgName}</span>}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-medium text-white">{t.title}</p>
                          <p className="mt-0.5 text-[10px] text-gray-500">
                            Noch kein PDF abgelegt
                            {t.traktanden > 0 ? ` · ${t.traktanden} Traktanden` : ""}
                          </p>
                        </div>
                        <Link
                          href={`/termine/${t.terminId}`}
                          className="shrink-0 rounded-lg border border-gray-700 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-gray-300"
                        >
                          Zur Sitzung
                        </Link>
                      </div>
                    </div>
                  );
                }
                const p = e.p;
                const dateLabel = fmt(p.date);
                const canDelete = isAdmin || p.createdBy.id === myUserId;
                return (
                  <div
                    key={p.id}
                    className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-violet-300">
                          {dateLabel}
                          {p.wgName && (
                            <span className="text-gray-500"> · {p.wgName}</span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-medium text-white">
                          {p.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-gray-500">
                          von {p.createdBy.name}
                          {p.hasOriginal && (
                            <>
                              {" · "}
                              <a
                                href={`/api/sitzungsprotokolle/${p.id}?original=1`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline"
                              >
                                Original
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <a
                          href={`/api/sitzungsprotokolle/${p.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-200 hover:bg-violet-500/20"
                          title="PDF oeffnen"
                        >
                          📥 PDF
                        </a>
                        {canDelete && (
                          <button
                            onClick={() => del(p.id, p.title)}
                            className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-red-300 hover:bg-red-500/20"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
