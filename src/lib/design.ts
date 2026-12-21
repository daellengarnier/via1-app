// Design-Schalter: Seit 2026-12-21 ist das Knete-Design der Standard
// fuer alle. Wer das alte Design will, schaltet in "Alles" zurueck.
// Gespeichert als Cookie pro Geraet, damit Server-Komponenten (Layout,
// Startseite) schon beim ersten Paint das richtige Design rendern.
// Der Cookie-Name wurde bei der Umstellung gewechselt: eine fruehere
// Wahl "classic" aus der Testphase gilt nicht mehr, alle starten in Knete.

export type Design = "classic" | "clay";

export const DESIGN_COOKIE = "via1-design-2";

export function parseDesign(value: string | undefined | null): Design {
  return value === "classic" ? "classic" : "clay";
}

// Nur im Browser aufrufen. Setzt das Cookie fuer ein Jahr und laedt neu,
// damit Layout und Navigation sauber wechseln.
export function switchDesign(next: Design) {
  document.cookie = `${DESIGN_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
