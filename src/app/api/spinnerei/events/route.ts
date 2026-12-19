import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// POST /api/spinnerei/events — Anlass anlegen (nur Admins).
// Lesen laeuft ueber /api/spinnerei/next-event (DB + Website).
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(session.user.roles || []).includes("ADMIN")) {
    return NextResponse.json({ error: "Nur für Admins" }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as {
    title?: unknown;
    subtitle?: unknown;
    startAt?: unknown;
    endAt?: unknown;
    url?: unknown;
  } | null;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const startAt = typeof body?.startAt === "string" ? new Date(body.startAt) : null;
  if (!title || title.length > 120 || !startAt || Number.isNaN(startAt.getTime())) {
    return NextResponse.json({ error: "Titel und Beginn sind nötig" }, { status: 400 });
  }
  const endAt = typeof body?.endAt === "string" && body.endAt ? new Date(body.endAt) : null;
  if (endAt && (Number.isNaN(endAt.getTime()) || endAt < startAt)) {
    return NextResponse.json({ error: "Ende liegt vor dem Beginn" }, { status: 400 });
  }
  const subtitle = typeof body?.subtitle === "string" && body.subtitle.trim() ? body.subtitle.trim().slice(0, 120) : null;
  const url = typeof body?.url === "string" && /^https:\/\//.test(body.url.trim()) ? body.url.trim() : null;
  const ev = await prisma.spinnereiEvent.create({ data: { title, subtitle, startAt, endAt, url } });
  return NextResponse.json({ id: ev.id }, { status: 201 });
}
