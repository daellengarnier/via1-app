import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { WG_UNLOCK_COOKIE_NAME, decodeWgUnlock, wgSlug } from "@/lib/wg-unlock";

export const dynamic = "force-dynamic";

// GET /api/home/wg-einkauf — Kurzfassung der Einkaufsliste der eigenen WG
// fuer das Start-Widget. WG und Unlock wie bei /api/home/wg-kochen: ohne
// Unlock kommen keine Eintraege, nur der Hinweis zum Entsperren.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const meId = session.user.id;
  const me = await prisma.user.findUnique({
    where: { id: meId },
    select: {
      room: { select: { wg: { select: { id: true, name: true } } } },
      lastVisitedWg: { select: { id: true, name: true } },
    },
  });
  const wg = me?.room?.wg ?? me?.lastVisitedWg ?? null;
  if (!wg) return NextResponse.json({ wg: null });

  const wgDto = { id: wg.id, name: wg.name, slug: wgSlug(wg.name) };
  const payload = decodeWgUnlock(cookies().get(WG_UNLOCK_COOKIE_NAME)?.value);
  const unlocked = !!payload && payload.uid === meId && payload.wgs.includes(wg.id);
  if (!unlocked) return NextResponse.json({ wg: wgDto, unlocked: false });

  const [open, items] = await Promise.all([
    prisma.wgEinkauf.count({ where: { wgId: wg.id, done: false } }),
    prisma.wgEinkauf.findMany({
      where: { wgId: wg.id, done: false },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, text: true },
    }),
  ]);
  return NextResponse.json({ wg: wgDto, unlocked: true, open, items });
}
