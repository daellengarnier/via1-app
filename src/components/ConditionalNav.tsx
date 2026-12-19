"use client";

import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { HamburgerMenu } from "@/components/HamburgerMenu";

const publicPaths = ["/login", "/setup", "/registrieren"];
const hiddenPaths = ["/tetris"];
// Vollbild-Seiten mit dynamischem Segment (Protokoll-Modus am Laptop)
const hiddenPatterns = [/^\/termine\/[^/]+\/protokoll/];

export function ConditionalNav() {
  const pathname = usePathname();
  const isPublicPage = publicPaths.some((p) => pathname.startsWith(p));
  const isHidden =
    hiddenPaths.some((p) => pathname.startsWith(p)) ||
    hiddenPatterns.some((r) => r.test(pathname));

  if (isPublicPage || isHidden) return null;

  return (
    <>
      <HamburgerMenu />
      <BottomNav />
    </>
  );
}
