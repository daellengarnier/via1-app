import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// DELETE /api/spinnerei/events/[id] — Anlass entfernen (nur Admins)
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(session.user.roles || []).includes("ADMIN")) {
    return NextResponse.json({ error: "Nur für Admins" }, { status: 403 });
  }
  await prisma.spinnereiEvent.deleteMany({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
