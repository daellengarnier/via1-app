import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET /api/sitzungsprotokolle/[id] — gibt das PDF als Download zurueck.
// Mit ?original=1 das zuerst abgelegte PDF (vor dem Neu-Erzeugen).
export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const original = new URL(req.url).searchParams.get("original") === "1";
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const p = await prisma.sitzungsprotokoll.findUnique({
    where: { id: params.id },
    select: {
      title: true,
      date: true,
      pdfData: !original,
      pdfDataOriginal: original,
    },
  });
  const data = original ? p?.pdfDataOriginal : p?.pdfData;
  if (!p || !data) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  // pdfData ist "data:application/pdf;base64,XYZ..."
  const idx = data.indexOf(",");
  const base64 = idx >= 0 ? data.slice(idx + 1) : data;
  const buffer = Buffer.from(base64, "base64");

  const dateStr = p.date.toISOString().split("T")[0];
  const filename = `${dateStr}_${p.title}${original ? "_Original" : ""}.pdf`
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_");

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
    },
  });
}

// DELETE /api/sitzungsprotokolle/[id] — Admin oder Ersteller.
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const p = await prisma.sitzungsprotokoll.findUnique({
    where: { id: params.id },
    select: { createdById: true },
  });
  if (!p) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }
  const isAdmin = (session.user.roles ?? []).includes("ADMIN");
  if (p.createdById !== session.user.id && !isAdmin) {
    return NextResponse.json({ error: "Nicht erlaubt" }, { status: 403 });
  }

  await prisma.sitzungsprotokoll.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}

// PATCH /api/sitzungsprotokolle/[id] — Admin ersetzt das PDF durch eine
// neu erzeugte Fassung. Das bisherige PDF bleibt als Original erhalten
// (nur beim ersten Mal, spaetere Laeufe ueberschreiben das Original nicht).
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(session.user.roles ?? []).includes("ADMIN")) {
    return NextResponse.json({ error: "Nicht erlaubt" }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as { pdfData?: unknown } | null;
  const pdfData = typeof body?.pdfData === "string" ? body.pdfData : "";
  if (!pdfData.startsWith("data:application/pdf")) {
    return NextResponse.json(
      { error: "pdfData muss eine data:application/pdf-URL sein" },
      { status: 400 }
    );
  }
  const p = await prisma.sitzungsprotokoll.findUnique({
    where: { id: params.id },
    select: { pdfData: true, pdfDataOriginal: true },
  });
  if (!p) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }
  await prisma.sitzungsprotokoll.update({
    where: { id: params.id },
    data: { pdfData, pdfDataOriginal: p.pdfDataOriginal ?? p.pdfData },
  });
  return NextResponse.json({ ok: true });
}
