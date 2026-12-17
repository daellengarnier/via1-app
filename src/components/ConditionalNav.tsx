"use client";

import { usePathname } from "next/navigation";
import { BottomNavV2 } from "@/components/v2/BottomNavV2";
import { AllesSheet } from "@/components/v2/AllesSheet";

const publicPaths = ["/login", "/setup", "/registrieren"];
const hiddenPaths = ["/tetris"];

// Seit dem Redesign (2026-12): neue Navigation + "Alles"-Sheet statt
// BottomNav + HamburgerMenu (die alten Komponenten bleiben vorerst im
// Repo, bis alle Seiten umgestellt sind).
export function ConditionalNav() {
  const pathname = usePathname();
  const isPublicPage = publicPaths.some((p) => pathname.startsWith(p));
  const isHidden = hiddenPaths.some((p) => pathname.startsWith(p));

  if (isPublicPage || isHidden) return null;

  return (
    <>
      <AllesSheet />
      <BottomNavV2 />
    </>
  );
}
