"use client";

import { useEffect, useState } from "react";
import type { HomeBlockId } from "@/lib/home-layout";
import { addWidgetToHome, removeWidgetFromHome, isOnHome } from "./home-layout-client";

// Kleiner Knopf auf einer Unterseite: das Thema als Widget auf den Start
// legen oder wieder entfernen. Nur im Knete-Design sichtbar.
export function HomeWidgetToggle({ id }: { id: HomeBlockId }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => setOn(isOnHome(id)), [id]);
  if (on === null) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        if (on) await removeWidgetFromHome(id);
        else await addWidgetToHome(id);
        setOn(!on);
      }}
      className="design-clay-only clay-pill mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-clay-raised px-3.5 text-[12.5px] font-extrabold text-clay-ink"
    >
      <span aria-hidden="true">{on ? "✓" : "+"}</span>
      {on ? "Auf dem Start" : "Auf den Start legen"}
    </button>
  );
}
