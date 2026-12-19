// Design-Schalter (2026-12): Das Knete-Redesign ist opt-in.
// Gespeichert als Cookie pro Geraet, damit Server-Komponenten (Layout,
// Startseite) schon beim ersten Paint das richtige Design rendern.
// Standard bleibt das alte Design, bis alle Seiten umgestellt sind.

export type Design = "classic" | "clay";

export const DESIGN_COOKIE = "via1-design";

export function parseDesign(value: string | undefined | null): Design {
  return value === "clay" ? "clay" : "classic";
}

// Nur im Browser aufrufen. Setzt das Cookie fuer ein Jahr und laedt neu,
// damit Layout und Navigation sauber wechseln.
export function switchDesign(next: Design) {
  document.cookie = `${DESIGN_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
