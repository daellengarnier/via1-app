"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { openAlles } from "./alles-events";

// Navigation seit dem Redesign (2026-12): vier Knoepfe, der vierte
// oeffnet "Alles" (ersetzt Hamburger-Menu und Aufgaben/Aktivitaet-Tabs).

const ITEMS = [
  { href: "/", label: "Start", d: "M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" },
  {
    href: "/termine",
    label: "Termine",
    d: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  },
  {
    href: "/meine-wg",
    label: "Meine WG",
    d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  },
] as const;

function Icon({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function BottomNavV2() {
  const pathname = usePathname();
  // Sicherheitsnetz: nach jedem Seitenwechsel ohne offenes Blatt darf der
  // Body nicht gesperrt bleiben (sonst scrollt die Leiste auf iOS mit).
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!document.querySelector('[role="dialog"][aria-modal="true"]')) document.body.style.overflow = "";
    }, 400);
    return () => window.clearTimeout(t);
  }, [pathname]);
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-50 px-3"
      style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))", transform: "translateZ(0)" }}
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-4 items-center rounded-full bg-clay-raised/95 px-1.5 font-nunito shadow-[0_10px_26px_-8px_rgba(90,60,30,0.45),inset_0_2px_0_rgba(255,255,255,0.8)]">
        {ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-extrabold ${
                active ? "clay-pill bg-clay-coral text-clay-white" : "text-clay-soft"
              }`}
            >
              <Icon d={item.d} />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => openAlles()}
          className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-extrabold text-clay-soft"
        >
          <Icon d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
          Alles
        </button>
      </div>
    </nav>
  );
}
