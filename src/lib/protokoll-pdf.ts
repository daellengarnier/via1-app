import type { jsPDF } from "jspdf";

// Sitzungsprotokoll als PDF (Speisekarten-Look, Mesa-Redonda-Style).
// Ausgelagert aus src/app/termine/[id]/page.tsx, damit Termin-Seite und
// Protokoll-Modus (src/app/termine/[id]/protokoll) dasselbe PDF bauen.
// Reine Funktion ohne Side-Effects: der Caller entscheidet, ob er
// herunterlaedt, anzeigt oder ablegt.

export interface ProtokollPerson {
  id: string;
  name: string;
}

export interface ProtokollTraktandum {
  id: string;
  title: string;
  notes: string;
  createdBy: string;
}

export interface ProtokollPendenz {
  id: string;
  title: string;
  assignees: ProtokollPerson[];
  sourceTraktandumId: string | null;
}

export interface ProtokollRueckblickItem {
  id: string;
  title: string;
  assignees: ProtokollPerson[];
  completedBy?: ProtokollPerson | null;
  completionNote?: string | null;
}

export interface ProtokollPdfInput {
  title: string;
  date: string; // ISO oder ""
  time: string;
  location: string;
  organizer: string | null;
  sitzungsleitung: string;
  protokollfuehrung: string;
  anwesend: ProtokollPerson[];
  abgemeldet?: ProtokollPerson[];
  externalAttendees: string[];
  traktanden: ProtokollTraktandum[];
  // Pendenzen, die in dieser Sitzung beschlossen wurden.
  pendenzen: ProtokollPendenz[];
  // Rueckblick auf fruehere Pendenzen (optional).
  erledigt?: ProtokollRueckblickItem[];
  offen?: ProtokollRueckblickItem[];
}

export function formatProtokollDate(iso: string): string {
  if (!iso) return "Datum offen";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Datum offen";
  return d.toLocaleDateString("de-CH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Markdown-light (siehe RichNotes) fuer das PDF in Klartext umwandeln.
export function notesToPlain(notes: string): string {
  return (notes ?? "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .trim();
}

type RGB = readonly [number, number, number];

export async function buildProtokollPdf(input: ProtokollPdfInput): Promise<jsPDF> {
  // jsPDF (~140 kB) erst laden, wenn wirklich ein PDF gebaut wird.
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 22;

  const C = {
    cream: [244, 232, 197] as RGB,
    teal: [13, 58, 62] as RGB,
    burnt: [216, 90, 31] as RGB,
    mustard: [214, 168, 50] as RGB,
    olive: [122, 136, 66] as RGB,
    lightTeal: [58, 142, 139] as RGB,
    rust: [194, 74, 69] as RGB,
    softBlue: [90, 143, 176] as RGB,
    muted: [120, 100, 78] as RGB,
  };
  const dotColors: readonly RGB[] = [C.burnt, C.mustard, C.olive, C.teal, C.lightTeal, C.softBlue, C.rust];

  const paintBackground = () => {
    doc.setFillColor(...C.cream);
    doc.rect(0, 0, pageWidth, pageHeight, "F");
  };
  paintBackground();

  const drawBox = (xPos: number, yPos: number, w: number, h: number) => {
    doc.setFillColor(...C.cream);
    doc.setDrawColor(...C.teal);
    doc.setLineWidth(1.0);
    doc.roundedRect(xPos, yPos, w, h, 3, 3, "FD");
  };

  const addPageIfNeeded = (need: number) => {
    if (y + need > pageHeight - 22) {
      doc.addPage();
      paintBackground();
      y = 22;
    }
  };

  const sectionHeader = (label: string) => {
    addPageIfNeeded(14);
    doc.setFont("times", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...C.burnt);
    doc.text(label, marginX, y + 2);
    const textW = doc.getTextWidth(label);
    doc.setDrawColor(...C.teal);
    doc.setLineWidth(0.3);
    doc.line(marginX + textW + 4, y + 1, pageWidth - marginX, y + 1);
    y += 9;
  };

  const names = (list: ProtokollPerson[]) => list.map((a) => a.name).join(", ");

  // === Kopf ===
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...C.teal);
  doc.text("Sitzungsprotokoll", pageWidth / 2, y, { align: "center" });
  y += 8;

  doc.setFont("times", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...C.burnt);
  const titleLines: string[] = doc.splitTextToSize(input.title, contentWidth - 10);
  titleLines.forEach((line, i) => doc.text(line, pageWidth / 2, y + i * 9, { align: "center" }));
  y += titleLines.length * 9 + 1;

  doc.setFont("times", "italic");
  doc.setFontSize(11);
  doc.setTextColor(...C.teal);
  doc.text(
    `${formatProtokollDate(input.date)}${input.time ? `, ${input.time}` : ""}`,
    pageWidth / 2,
    y,
    { align: "center" }
  );
  y += 4;
  doc.setDrawColor(...C.teal);
  doc.setLineWidth(0.4);
  doc.line(marginX + 30, y + 4, pageWidth - marginX - 30, y + 4);
  y += 10;

  // === Sitzungsdetails ===
  const metaRows: [string, string][] = [];
  if (input.location) metaRows.push(["Ort", input.location]);
  if (input.organizer) metaRows.push(["Organisiert von", input.organizer]);
  if (input.sitzungsleitung) metaRows.push(["Sitzungsleitung", input.sitzungsleitung]);
  if (input.protokollfuehrung) metaRows.push(["Protokollführung", input.protokollfuehrung]);
  metaRows.push([
    `Anwesend (${input.anwesend.length + input.externalAttendees.length})`,
    [...input.anwesend.map((p) => p.name), ...input.externalAttendees].join(", ") || "–",
  ]);
  if (input.abgemeldet && input.abgemeldet.length > 0) {
    metaRows.push([`Abgemeldet (${input.abgemeldet.length})`, names(input.abgemeldet)]);
  }

  const metaPad = 6;
  doc.setFontSize(10);
  let metaHeight = metaPad + 7;
  for (const [, value] of metaRows) {
    const valueLines: string[] = doc.splitTextToSize(value, contentWidth - 65);
    metaHeight += Math.max(6, valueLines.length * 5);
  }
  metaHeight += metaPad;

  addPageIfNeeded(metaHeight + 4);
  drawBox(marginX, y, contentWidth, metaHeight);
  const metaTop = y + metaPad;
  doc.setFont("times", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...C.burnt);
  doc.text("Sitzungsdetails", marginX + 5, metaTop + 2.5);
  let metaY = metaTop + 9;
  doc.setFontSize(10);
  for (const [label, value] of metaRows) {
    doc.setFont("times", "italic");
    doc.setTextColor(...C.olive);
    doc.text(label, marginX + 5, metaY + 4);
    doc.setFont("times", "bold");
    doc.setTextColor(...C.teal);
    const valueLines: string[] = doc.splitTextToSize(value, contentWidth - 65);
    doc.text(valueLines, marginX + 60, metaY + 4);
    metaY += Math.max(6, valueLines.length * 5);
  }
  y += metaHeight + 6;

  // === Rueckblick auf fruehere Pendenzen ===
  const erledigt = input.erledigt ?? [];
  const offen = input.offen ?? [];
  if (erledigt.length + offen.length > 0) {
    sectionHeader("Pendenzen aus früheren Sitzungen");
    const block = (label: string, items: ProtokollRueckblickItem[], done: boolean) => {
      if (items.length === 0) return;
      addPageIfNeeded(10);
      doc.setFont("times", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...C.olive);
      doc.text(label.toUpperCase(), marginX + 2, y + 1);
      y += 6;
      for (const it of items) {
        doc.setFont("times", "bold");
        doc.setFontSize(10.5);
        const tLines: string[] = doc.splitTextToSize(it.title, contentWidth - 12);
        const who = done
          ? `erledigt${it.completedBy ? ` von ${it.completedBy.name}` : ""}${it.completionNote ? `: ${it.completionNote}` : ""}`
          : `verantwortlich: ${names(it.assignees) || "noch nicht zugewiesen"}`;
        doc.setFont("times", "italic");
        doc.setFontSize(9);
        const wLines: string[] = doc.splitTextToSize(who, contentWidth - 12);
        addPageIfNeeded(tLines.length * 4.5 + wLines.length * 4 + 3);
        // Kaestchen
        doc.setDrawColor(...C.olive);
        doc.setLineWidth(0.4);
        doc.rect(marginX + 3, y - 2.7, 2.6, 2.6, "S");
        if (done) {
          doc.setDrawColor(...C.teal);
          doc.line(marginX + 3.4, y - 1.4, marginX + 4.2, y - 0.5);
          doc.line(marginX + 4.2, y - 0.5, marginX + 5.4, y - 2.4);
        }
        doc.setFont("times", "bold");
        doc.setFontSize(10.5);
        doc.setTextColor(...C.teal);
        doc.text(tLines, marginX + 8, y);
        y += tLines.length * 4.5;
        doc.setFont("times", "italic");
        doc.setFontSize(9);
        doc.setTextColor(...C.olive);
        doc.text(wLines, marginX + 8, y);
        y += wLines.length * 4 + 2;
      }
      y += 2;
    };
    block("Erledigt seit der letzten Sitzung", erledigt, true);
    block("Noch offen", offen, false);
    y += 2;
  }

  // === Traktanden ===
  sectionHeader("Traktanden");

  if (input.traktanden.length === 0) {
    doc.setFont("times", "italic");
    doc.setFontSize(11);
    doc.setTextColor(...C.muted);
    doc.text("Keine Traktanden.", pageWidth / 2, y, { align: "center" });
    y += 8;
  }

  input.traktanden.forEach((t, i) => {
    const tp = input.pendenzen.filter((d) => d.sourceTraktandumId === t.id);

    doc.setFont("times", "bold");
    doc.setFontSize(13);
    const tLines: string[] = doc.splitTextToSize(t.title, contentWidth - 22);
    const cleaned = notesToPlain(t.notes);
    doc.setFont("times", "normal");
    doc.setFontSize(11);
    const noteLines: string[] = cleaned ? doc.splitTextToSize(cleaned, contentWidth - 16) : ["keine Notizen"];

    // Pendenzen vorbereiten (volle Titel, umgebrochen)
    const blockW = contentWidth - 16;
    const pRows = tp.map((p) => {
      doc.setFont("times", "bold");
      doc.setFontSize(10.5);
      const pt: string[] = doc.splitTextToSize(p.title, blockW - 14);
      doc.setFont("times", "italic");
      doc.setFontSize(9);
      const pw: string[] = doc.splitTextToSize(
        `verantwortlich: ${names(p.assignees) || "noch nicht zugewiesen"}`,
        blockW - 14
      );
      return { pt, pw, h: pt.length * 4.5 + pw.length * 4 + 2 };
    });
    const pendHeight = pRows.length > 0 ? 11 + pRows.reduce((s, r) => s + r.h, 0) + 2 : 0;

    const headHeight = 8 + tLines.length * 6 + (t.createdBy ? 5 : 0) + 2;
    const boxHeight = headHeight + noteLines.length * 5 + (pendHeight ? pendHeight + 3 : 0) + 6;

    // Sehr lange Traktanden: Box nicht ueber Seiten ziehen, sondern
    // ohne Rahmen fortlaufend schreiben.
    const fitsOnPage = boxHeight < pageHeight - 44;
    addPageIfNeeded(fitsOnPage ? boxHeight + 6 : headHeight + 20);
    const boxTop = y;
    if (fitsOnPage) drawBox(marginX, y, contentWidth, boxHeight);

    const numColor = dotColors[i % dotColors.length]!;
    doc.setFillColor(...numColor);
    doc.circle(marginX + 7, boxTop + 8, 3.5, "F");
    doc.setFont("times", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...C.cream);
    doc.text(String(i + 1), marginX + 7, boxTop + 9.5, { align: "center" });

    doc.setFont("times", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...C.burnt);
    doc.text(tLines, marginX + 14, boxTop + 9);
    let cursor = boxTop + 8 + tLines.length * 6;
    if (t.createdBy) {
      doc.setFont("times", "italic");
      doc.setFontSize(9);
      doc.setTextColor(...C.olive);
      doc.text(`eingebracht von ${t.createdBy}`, marginX + 14, cursor);
      cursor += 4;
    }
    cursor += 2;

    doc.setFontSize(11);
    doc.setFont("times", cleaned ? "normal" : "italic");
    doc.setTextColor(...(cleaned ? C.teal : C.muted));
    if (fitsOnPage) {
      doc.text(noteLines, marginX + 8, cursor);
      cursor += noteLines.length * 5;
    } else {
      y = cursor;
      for (const line of noteLines) {
        addPageIfNeeded(6);
        doc.setFont("times", "normal");
        doc.setFontSize(11);
        doc.setTextColor(...C.teal);
        doc.text(line, marginX + 8, y);
        y += 5;
      }
      cursor = y;
    }

    if (pRows.length > 0) {
      cursor += 3;
      if (!fitsOnPage) {
        y = cursor;
        addPageIfNeeded(pendHeight + 2);
        cursor = y;
      }
      const blockX = marginX + 8;
      doc.setFillColor(230, 222, 178);
      doc.setDrawColor(...C.teal);
      doc.setLineWidth(0.5);
      doc.roundedRect(blockX, cursor, blockW, pendHeight, 2, 2, "FD");
      doc.setFillColor(...C.olive);
      doc.rect(blockX + 0.5, cursor + 0.5, 2.5, pendHeight - 1, "F");
      doc.setFont("times", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...C.burnt);
      doc.text(`PENDENZEN${pRows.length > 1 ? ` (${pRows.length})` : ""}`, blockX + 6, cursor + 5);
      let py = cursor + 11;
      for (const r of pRows) {
        doc.setDrawColor(...C.olive);
        doc.setLineWidth(0.4);
        doc.rect(blockX + 6, py - 2.7, 2.6, 2.6, "S");
        doc.setFont("times", "bold");
        doc.setFontSize(10.5);
        doc.setTextColor(...C.teal);
        doc.text(r.pt, blockX + 11, py);
        py += r.pt.length * 4.5;
        doc.setFont("times", "italic");
        doc.setFontSize(9);
        doc.setTextColor(...C.olive);
        doc.text(r.pw, blockX + 11, py);
        py += r.pw.length * 4 + 2;
      }
      cursor += pendHeight;
    }

    y = fitsOnPage ? boxTop + boxHeight + 5 : cursor + 6;
  });

  // === Pendenzen auf einen Blick, nach Person ===
  if (input.pendenzen.length > 0) {
    const byPerson = new Map<string, string[]>();
    const tTitle = new Map(input.traktanden.map((t, i) => [t.id, `${i + 1}`]));
    for (const p of input.pendenzen) {
      const who = p.assignees.length > 0 ? p.assignees.map((a) => a.name) : ["Noch nicht zugewiesen"];
      const label = `${p.title}${p.sourceTraktandumId && tTitle.has(p.sourceTraktandumId) ? `  (Trakt. ${tTitle.get(p.sourceTraktandumId)})` : ""}`;
      for (const w of who) byPerson.set(w, [...(byPerson.get(w) ?? []), label]);
    }
    y += 2;
    sectionHeader("Pendenzen auf einen Blick");
    const people = [...byPerson.keys()].sort((a, b) =>
      a === "Noch nicht zugewiesen" ? 1 : b === "Noch nicht zugewiesen" ? -1 : a.localeCompare(b, "de")
    );
    for (const person of people) {
      const items = byPerson.get(person) ?? [];
      addPageIfNeeded(12);
      doc.setFont("times", "bold");
      doc.setFontSize(11);
      doc.setTextColor(...C.burnt);
      doc.text(person, marginX + 2, y);
      y += 5;
      for (const it of items) {
        doc.setFont("times", "normal");
        doc.setFontSize(10.5);
        const lines: string[] = doc.splitTextToSize(it, contentWidth - 14);
        addPageIfNeeded(lines.length * 4.5 + 2);
        doc.setDrawColor(...C.olive);
        doc.setLineWidth(0.4);
        doc.rect(marginX + 4, y - 2.7, 2.6, 2.6, "S");
        doc.setTextColor(...C.teal);
        doc.text(lines, marginX + 9, y);
        y += lines.length * 4.5 + 1.5;
      }
      y += 2;
    }
  }

  // === Footer ===
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...C.teal);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont("times", "italic");
    doc.setFontSize(8);
    doc.setTextColor(...C.muted);
    doc.text(
      `Via 1 · Spinnereiweg 17, 3004 Bern · Erstellt am ${new Date().toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" })} · Seite ${p} von ${pages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: "center" }
    );
  }
  doc.setPage(pages);
  return doc;
}
