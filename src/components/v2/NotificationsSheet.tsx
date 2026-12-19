"use client";

import Link from "next/link";
import { Sheet } from "./Sheet";

// Neuigkeiten hinter der Glocke im neuen Start (Redesign 2026-12).
// Ersetzt den Benachrichtigungs-Block, der vorher oben in "Alles" stand.

export interface Notification {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

function age(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "jetzt";
  if (mins < 60) return `vor ${mins} Min.`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `vor ${hrs} Std.`;
  const days = Math.floor(hrs / 24);
  return `vor ${days} ${days === 1 ? "Tag" : "Tagen"}`;
}

function isToday(iso: string): boolean {
  return new Date(iso).toDateString() === new Date().toDateString();
}

export function BellButton({ unread, onClick }: { unread: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={unread > 0 ? `Neuigkeiten, ${unread} ungelesen` : "Neuigkeiten"}
      className="clay-pill relative flex h-10 w-10 items-center justify-center rounded-full bg-clay-raised text-clay-ink"
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
      </svg>
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-clay-bg bg-clay-coral px-1 text-[10px] font-extrabold text-clay-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </button>
  );
}

export function NotificationsSheet({
  open,
  onClose,
  items,
  onReadAll,
  onOpenItem,
  onDismiss,
}: {
  open: boolean;
  onClose: () => void;
  items: Notification[];
  onReadAll: () => void;
  onOpenItem: (n: Notification) => void;
  onDismiss: (n: Notification) => void;
}) {
  const today = items.filter((n) => isToday(n.createdAt));
  const earlier = items.filter((n) => !isToday(n.createdAt));
  const unread = items.filter((n) => !n.read).length;

  function Row({ n }: { n: Notification }) {
    return (
      <div className={`flex items-start gap-2 rounded-2xl p-3 ${n.read ? "bg-transparent" : "clay-card bg-clay-raised"}`}>
        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-clay-coral"}`} />
        <Link href={n.link || "/"} onClick={() => onOpenItem(n)} className="min-w-0 flex-1">
          <span className={`block text-sm ${n.read ? "font-semibold text-clay-soft" : "font-extrabold"}`}>{n.title}</span>
          {n.body && <span className="block line-clamp-2 text-xs text-clay-muted">{n.body}</span>}
          <span className="text-[11px] font-bold text-clay-muted">{age(n.createdAt)}</span>
        </Link>
        <button
          type="button"
          onClick={() => onDismiss(n)}
          aria-label="Entfernen"
          className="h-8 w-8 shrink-0 rounded-full text-clay-muted"
        >
          ×
        </button>
      </div>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="Neuigkeiten">
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm font-semibold text-clay-muted">Alles ruhig. Nichts Neues.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {unread > 0 && (
            <button type="button" onClick={onReadAll} className="self-end px-1 text-xs font-extrabold text-clay-coral">
              Alle gelesen
            </button>
          )}
          {today.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <h3 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-clay-label">Heute</h3>
              {today.map((n) => (
                <Row key={n.id} n={n} />
              ))}
            </section>
          )}
          {earlier.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <h3 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-clay-label">Früher</h3>
              {earlier.map((n) => (
                <Row key={n.id} n={n} />
              ))}
            </section>
          )}
        </div>
      )}
      <Link
        href="/profil"
        onClick={onClose}
        className="mt-5 flex min-h-11 items-center justify-center rounded-full text-[13px] font-bold text-clay-muted"
      >
        Was mich benachrichtigt ›
      </Link>
    </Sheet>
  );
}
