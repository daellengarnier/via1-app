// "Alles" ist ein globales Sheet (in ConditionalNav gemountet). Geoeffnet
// wird es per Event, damit Start und Navigation es ohne Context-Provider
// aufmachen koennen.
export const OPEN_ALLES_EVENT = "via1:open-alles";

export function openAlles() {
  window.dispatchEvent(new CustomEvent(OPEN_ALLES_EVENT));
}
