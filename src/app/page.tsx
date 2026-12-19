import HomeScreen from "@/components/HomeScreen";
import HomeV2 from "@/components/v2/HomeV2";
import { getDesign } from "@/lib/design-server";

export default function Home() {
  return getDesign() === "clay" ? <HomeV2 /> : <HomeScreen />;
}
