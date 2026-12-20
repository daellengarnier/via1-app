import { getServerSession } from "next-auth";
import HomeScreen from "@/components/HomeScreen";
import HomeV2 from "@/components/v2/HomeV2";
import { getDesign } from "@/lib/design-server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeHomeLayout, DEFAULT_HOME_LAYOUT_V2 } from "@/lib/home-layout";

export default async function Home() {
  if (getDesign() !== "clay") return <HomeScreen />;

  // Anordnung, Name und Profil-Hinweis gleich mitliefern: der Start steht
  // dann beim ersten Bild richtig, ohne Umspringen nach dem Laden.
  const session = await getServerSession(authOptions);
  const me = session?.user?.id
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, name: true, fullName: true, birthday: true, roomId: true, homeLayout: true },
      })
    : null;
  if (!me) return <HomeV2 />;
  return (
    <HomeV2
      initial={{
        userId: me.id,
        name: me.name,
        profileMissing: !me.fullName || !me.birthday || !me.roomId,
        layout: normalizeHomeLayout(me.homeLayout ?? null, DEFAULT_HOME_LAYOUT_V2),
      }}
    />
  );
}
