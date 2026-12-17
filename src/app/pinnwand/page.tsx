"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ReactionBar } from "@/components/ReactionBar";

// Pinnwand fuer alle Bewohnenden. Lebte bis zum Redesign (2026-12)
// direkt auf dem Home-Screen, ist jetzt eine eigene Seite; der Start
// zeigt nur noch ein Widget mit den neusten Eintraegen.

interface ReactionSummary {
  emoji: string;
  count: number;
  mine: boolean;
}

interface Note {
  id: string;
  text: string;
  author: string;
  authorId: string;
  date: string;
  commentCount: number;
  reactions?: ReactionSummary[];
}

interface Comment {
  id: string;
  text: string;
  author: string;
  authorId: string;
  date: string;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("de-CH", { day: "numeric", month: "short" });
}

export default function PinnwandPage() {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const isAdmin = (session?.user?.roles || []).includes("ADMIN");
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentDraft, setCommentDraft] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/pinnwand");
      if (!res.ok) throw new Error(String(res.status));
      setNotes((await res.json()) as Note[]);
      setError(null);
    } catch {
      setError("Pinnwand konnte nicht geladen werden");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const res = await fetch("/api/pinnwand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      setDraft("");
      load();
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const text = editing.text.trim();
    if (!text) return;
    const res = await fetch(`/api/pinnwand/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      setEditing(null);
      load();
    }
  }

  async function remove(id: string) {
    if (!confirm("Eintrag löschen?")) return;
    const res = await fetch(`/api/pinnwand/${id}`, { method: "DELETE" });
    if (res.ok) load();
  }

  async function toggleComments(id: string) {
    if (openComments === id) {
      setOpenComments(null);
      return;
    }
    setOpenComments(id);
    setComments([]);
    const res = await fetch(`/api/pinnwand/${id}/comments`);
    if (res.ok) setComments((await res.json()) as Comment[]);
  }

  async function addComment(e: React.FormEvent, id: string) {
    e.preventDefault();
    const text = commentDraft.trim();
    if (!text) return;
    const res = await fetch(`/api/pinnwand/${id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      setCommentDraft("");
      const r2 = await fetch(`/api/pinnwand/${id}/comments`);
      if (r2.ok) setComments((await r2.json()) as Comment[]);
      load();
    }
  }

  async function removeComment(cid: string, noteId: string) {
    const res = await fetch(`/api/pinnwand/comments/${cid}`, { method: "DELETE" });
    if (res.ok) {
      setComments((c) => c.filter((x) => x.id !== cid));
      setNotes((n) => n.map((x) => (x.id === noteId ? { ...x, commentCount: Math.max(0, x.commentCount - 1) } : x)));
    }
  }

  return (
    <div className="min-h-screen bg-night-bg px-4 pb-32 pt-5 font-sans text-night-text">
      <header className="mb-4 flex items-center gap-3 px-1">
        <Link
          href="/"
          aria-label="Zurück zum Start"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-night-raised text-night-soft"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="font-grotesk text-[26px] font-semibold">Pinnwand</h1>
      </header>

      <form onSubmit={add} className="mb-5 flex gap-2">
        <label className="sr-only" htmlFor="pinnwand-neu">
          Neuer Eintrag
        </label>
        <input
          id="pinnwand-neu"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Nachricht an alle …"
          className="h-12 min-w-0 flex-1 rounded-full border border-night-edge bg-night-card px-4 text-[15px] placeholder:text-night-muted focus:border-night-aqua focus:outline-none"
        />
        <button type="submit" className="h-12 rounded-full bg-night-aqua px-5 text-sm font-semibold text-[#07202b]">
          Pinnen
        </button>
      </form>

      {loading && <p className="px-1 text-sm text-night-muted">Lädt …</p>}
      {error && <p className="px-1 text-sm text-night-amber">{error}</p>}
      {!loading && notes.length === 0 && !error && (
        <p className="px-1 text-sm text-night-muted">Noch nichts angepinnt.</p>
      )}

      <ul className="flex flex-col gap-2.5">
        {notes.map((n) => {
          const own = n.authorId === userId;
          const isEditing = editing?.id === n.id;
          return (
            <li key={n.id} className="rounded-[22px] border border-night-line bg-night-card p-4">
              {isEditing ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    value={editing.text}
                    onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                    rows={3}
                    aria-label="Eintrag bearbeiten"
                    className="rounded-2xl border border-night-edge bg-night-deep p-3 text-[15px] focus:border-night-aqua focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditing(null)} className="h-10 rounded-full px-4 text-sm text-night-soft">
                      Abbrechen
                    </button>
                    <button type="button" onClick={saveEdit} className="h-10 rounded-full bg-night-aqua px-4 text-sm font-semibold text-[#07202b]">
                      Speichern
                    </button>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{n.text}</p>
              )}
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-night-muted">
                <span>
                  {n.author} · {fmtDate(n.date)}
                </span>
                <span className="flex items-center gap-1">
                  {own && !isEditing && (
                    <button type="button" onClick={() => setEditing({ id: n.id, text: n.text })} className="h-9 rounded-full px-3 hover:text-night-text">
                      Bearbeiten
                    </button>
                  )}
                  {(own || isAdmin) && !isEditing && (
                    <button type="button" onClick={() => remove(n.id)} className="h-9 rounded-full px-3 hover:text-night-amber">
                      Löschen
                    </button>
                  )}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <ReactionBar reactions={n.reactions ?? []} toggleUrl={`/api/pinnwand/${n.id}/reactions`} onChanged={load} variant="white" />
                <button type="button" onClick={() => toggleComments(n.id)} className="h-9 rounded-full px-3 text-xs text-night-aqua">
                  {n.commentCount > 0 ? `${n.commentCount} Kommentare` : "Kommentieren"}
                </button>
              </div>
              {openComments === n.id && (
                <div className="mt-2 flex flex-col gap-2 border-t border-night-line pt-3">
                  {comments.map((c) => (
                    <div key={c.id} className="flex items-start justify-between gap-2 text-sm">
                      <span>
                        <span className="font-medium">{c.author}</span>{" "}
                        <span className="text-night-soft">{c.text}</span>
                      </span>
                      {(c.authorId === userId || isAdmin) && (
                        <button type="button" onClick={() => removeComment(c.id, n.id)} aria-label="Kommentar löschen" className="h-8 w-8 shrink-0 rounded-full text-night-muted hover:text-night-amber">
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  <form onSubmit={(e) => addComment(e, n.id)} className="flex gap-2">
                    <input
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Kommentar …"
                      aria-label="Kommentar"
                      className="h-10 min-w-0 flex-1 rounded-full border border-night-edge bg-night-deep px-4 text-sm focus:border-night-aqua focus:outline-none"
                    />
                    <button type="submit" className="h-10 rounded-full bg-night-raised px-4 text-sm">
                      Senden
                    </button>
                  </form>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
