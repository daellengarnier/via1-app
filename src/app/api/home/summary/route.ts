import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// GET /api/home/summary — kleine Zahlen fuer die Widgets im Knete-Start
// (Gaestewohnwagen, Schaeden, Flohmi). Eine Abfrage statt drei grosser
// Listen (die Flohmi-Liste enthaelt z.B. alle Bilder).
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [damagesOpen, flohmi, booking, protokollCount, protokollLatest] = await Promise.all([
    prisma.roomDamage.count({ where: { status: { not: "erledigt" } } }),
    prisma.flohmiInserat.count({ where: { takenAt: null } }),
    prisma.booking.findFirst({
      where: { toDate: { gte: today } },
      orderBy: { fromDate: "asc" },
      select: { guest: true, fromDate: true, toDate: true },
    }),
    prisma.sitzungsprotokoll.count(),
    prisma.sitzungsprotokoll.findFirst({ orderBy: { date: "desc" }, select: { title: true, date: true } }),
  ]);
  return NextResponse.json({
    damagesOpen,
    flohmi,
    protokolle: {
      count: protokollCount,
      latest: protokollLatest ? { title: protokollLatest.title, date: protokollLatest.date.toISOString() } : null,
    },
    booking: booking
      ? { guest: booking.guest, from: booking.fromDate.toISOString(), to: booking.toDate.toISOString() }
      : null,
  });
}
