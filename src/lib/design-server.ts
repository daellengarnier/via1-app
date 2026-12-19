import { cookies } from "next/headers";
import { DESIGN_COOKIE, parseDesign, type Design } from "@/lib/design";

export function getDesign(): Design {
  return parseDesign(cookies().get(DESIGN_COOKIE)?.value);
}
