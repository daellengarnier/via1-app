"use client";

import { useEffect, type ReactNode } from "react";

// Scroll-Sperre mit Zaehler: Mehrere Blaetter koennen gleichzeitig offen
// sein (z.B. Alles + Kachel-Menu). Ohne Zaehler blieb die Sperre am Body
// haengen, und iOS liess dann die fixierte Menuleiste mitscrollen.
let locks = 0;
function lockScroll() {
  locks += 1;
  if (locks === 1) document.body.style.overflow = "hidden";
}
function unlockScroll() {
  locks = Math.max(0, locks - 1);
  if (locks === 0) document.body.style.overflow = "";
}

// Bottom-Sheet im neuen Look. Schliesst mit Escape oder Tipp auf den
// abgedunkelten Hintergrund.
export function Sheet({
  open,
  onClose,
  title,
  children,
  full = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  full?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    lockScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      unlockScroll();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#3b2a1e]/45"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`via1-sheet-in flex w-full max-w-lg flex-col rounded-t-[32px] bg-clay-card font-nunito text-clay-ink shadow-[0_-10px_30px_rgba(80,50,20,0.25)] ${
          full ? "h-[92vh]" : "max-h-[92vh]"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-clay-edge" />
        <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
          <h2 className="font-fraunces text-[26px] font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schliessen"
            className="flex h-11 w-11 items-center justify-center clay-pill rounded-full bg-clay-raised text-clay-soft"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-2">{children}</div>
      </div>
    </div>
  );
}
