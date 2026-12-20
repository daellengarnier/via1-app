import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/notify";

// GET /api/sitzungsprotokolle — alle Protokolle, neueste zuerst.
// Liefert OHNE pdfData (sonst riesige Antwort) — Download separat.
// Mit ?sitzungen=1 zusaetzlich alle vergangenen Sitzungen, zu denen noch
// kein PDF abgelegt ist: { protokolle, ohneProtokoll }.
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const mitSitzungen = new URL(req.url).searchParams.get("sitzungen") === "1";

  const list = await prisma.sitzungsprotokoll.findMany({
    orderBy: { date: "desc" },
    select: {
      id: true,
      title: true,
      date: true,
      wgName: true,
      terminId: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true } },
    },
  });
  // Welche Protokolle haben noch ein aufbewahrtes Original? Eigene Abfrage,
  // damit die grossen PDF-Spalten nicht geladen werden.
  const mitOriginal = new Set(
    (
      await prisma.sitzungsprotokoll.findMany({
        where: { pdfDataOriginal: { not: null } },
        select: { id: true },
      })
    ).map((p) => p.id)
  );

  const protokolle = list.map((p) => ({
    id: p.id,
    title: p.title,
    date: p.date.toISOString(),
    wgName: p.wgName,
    terminId: p.terminId,
    createdAt: p.createdAt.toISOString(),
    createdBy: p.createdBy,
    hasOriginal: mitOriginal.has(p.id),
  }));
  if (!mitSitzungen) return NextResponse.json(protokolle);

  // Vergangene oder archivierte Sitzungen ohne abgelegtes PDF. Nur
  // Sitzungen, die alle sehen duerfen.
  const sitzungen = await prisma.termin.findMany({
    where: {
      type: "SITZUNG",
      audienceType: "ALL",
      protokolle: { none: {} },
      OR: [{ archivedAt: { not: null } }, { date: { lt: new Date() } }],
    },
    orderBy: { date: "desc" },
    select: {
      id: true,
      title: true,
      date: true,
      archivedAt: true,
      responsibleWg: { select: { name: true } },
      _count: { select: { traktanden: true } },
    },
  });
  return NextResponse.json({
    protokolle,
    ohneProtokoll: sitzungen.map((t) => ({
      terminId: t.id,
      title: t.title,
      date: (t.date ?? t.archivedAt ?? new Date()).toISOString(),
      wgName: t.responsibleWg?.name ?? null,
      traktanden: t._count.traktanden,
    })),
  });
}

interface CreateBody {
  terminId?: unknown;
  title?: unknown;
  date?: unknown;
  wgName?: unknown;
  pdfData?: unknown;
}

// POST /api/sitzungsprotokolle — neues Protokoll anlegen.
// Wird vom Termin-Detail aufgerufen sobald exportPdf laeuft.
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as CreateBody | null;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const pdfData = typeof body?.pdfData === "string" ? body.pdfData : "";
  const dateStr = typeof body?.date === "string" ? body.date : "";
  const terminId = typeof body?.terminId === "string" ? body.terminId : null;
  const wgName = typeof body?.wgName === "string" ? body.wgName : null;

  if (!title || !pdfData) {
    return NextResponse.json(
      { error: "title und pdfData sind erforderlich" },
      { status: 400 }
    );
  }
  if (!pdfData.startsWith("data:application/pdf")) {
    return NextResponse.json(
      { error: "pdfData muss eine data:application/pdf-URL sein" },
      { status: 400 }
    );
  }
  const date = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(date.getTime())) {
    return NextResponse.json({ error: "Ungueltiges Datum" }, { status: 400 });
  }

  // Wenn ein Protokoll fuer denselben terminId schon existiert → ersetzen
  // (User hat das PDF neu generiert).
  if (terminId) {
    await prisma.sitzungsprotokoll.deleteMany({ where: { terminId } });
  }

  const created = await prisma.sitzungsprotokoll.create({
    data: {
      title,
      date,
      wgName,
      terminId,
      pdfData,
      createdById: session.user.id,
    },
    select: { id: true },
  });

  // Termin atomar archivieren + Pendenz-Drafts publizieren — beide
  // gehoeren zum "Protokoll abschliessen"-Workflow. Vorher lief das
  // ueber einen separaten PATCH-Call vom Frontend, der bei
  // unzureichenden Permissions still scheiterte und den Termin in
  // der aktiven Liste liess. Hier: wer ein Protokoll ablegen darf,
  // darf auch archivieren.
  if (terminId) {
    const termin = await prisma.termin.findUnique({
      where: { id: terminId },
      select: { archivedAt: true },
    });
    if (termin && !termin.archivedAt) {
      await prisma.termin.update({
        where: { id: terminId },
        data: { archivedAt: new Date() },
      });
    }
    // Drafts (noch nicht publizierte Pendenzen) jetzt publizieren
    // + Push-Notifications an die Assignees. Auch beim erneuten
    // Ablegen einer schon archivierten Sitzung, sonst blieben
    // nachtraeglich erfasste Todos unsichtbar.
    if (termin) {
      const drafts = await prisma.aufgabe.findMany({
        where: { sourceTerminId: terminId, publishedAt: null },
        include: { assignees: { select: { id: true } } },
      });
      if (drafts.length > 0) {
        await prisma.aufgabe.updateMany({
          where: { id: { in: drafts.map((d) => d.id) } },
          data: { publishedAt: new Date() },
        });
        for (const a of drafts) {
          const targets = a.assignees
            .map((u) => u.id)
            .filter((id) => id !== session.user.id);
          if (targets.length > 0) {
            notify({
              kind: "AUFGABE_NEW",
              title: `Dir wurde eine Aufgabe zugewiesen: ${a.title}`,
              body: a.description || undefined,
              link: "/aufgaben",
              audience: targets,
            }).catch((e) => console.error("notify-draft-publish", e));
          }
        }
      }
    }
  }

  return NextResponse.json({ id: created.id });
}
