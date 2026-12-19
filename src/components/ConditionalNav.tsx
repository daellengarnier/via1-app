"use client";

import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { HamburgerMenu } from "@/components/HamburgerMenu";
import { BottomNavV2 } from "@/components/v2/BottomNavV2";
import { AllesSheet } from "@/components/v2/AllesSheet";
import type { Design } from "@/lib/design";

const publicPaths = ["/login", "/setup", "/registrieren"];
const hiddenPaths = ["/tetris"];
// Vollbild-Seiten mit dynamischem Segment (Protokoll-Modus am Laptop)
const hiddenPatterns = [/^\/termine\/[^/]+\/protokoll/];

// Navigation je nach Design-Schalter: klassisch BottomNav + Hamburger,
// im Knete-Design die neue Navigation + "Alles"-Sheet.
export function ConditionalNav({ design }: { design: Design }) {
  const pathname = usePathname();
  const isPublicPage = publicPaths.some((p) => pathname.startsWith(p));
  const isHidden =
    hiddenPaths.some((p) => pathname.startsWith(p)) ||
    hiddenPatterns.some((r) => r.test(pathname));

  if (isPublicPage || isHidden) return null;

  if (design === "clay") {
    return (
      <>
        <AllesSheet />
        <BottomNavV2 />
      </>
    );
  }
  return (
    <>
      <HamburgerMenu />
      <BottomNav />
    </>
  );
}
