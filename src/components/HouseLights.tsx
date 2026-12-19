"use client";

// Via 1 als Knete, bei Nacht. Die gewaehlte WG hat Licht an, so sieht man,
// wo sie im Haus liegt (Redesign 2026-12). Nord = linker Fluegel, Ost =
// rechter Fluegel, EG unten bis 2. OG oben. Bilder in public/clay/haus-*.

const KEYS = ["nord-2og", "nord-1og", "nord-eg", "ost-2og", "ost-1og", "ost-eg"] as const;
type HouseKey = (typeof KEYS)[number];

// "2. OG Ost" -> "ost-2og", "EG Nord" -> "nord-eg"
export function houseKeyFor(floor: string): HouseKey | null {
  const f = floor.toLowerCase();
  const wing = f.includes("ost") ? "ost" : f.includes("nord") ? "nord" : null;
  const level = f.includes("2.") ? "2og" : f.includes("1.") ? "1og" : f.includes("eg") ? "eg" : null;
  if (!wing || !level) return null;
  const key = `${wing}-${level}` as HouseKey;
  return KEYS.includes(key) ? key : null;
}

export function HouseLights({ floor, size = 230 }: { floor: string; size?: number }) {
  const active = houseKeyFor(floor);
  return (
    <div className="relative" style={{ width: size, height: size }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/clay/haus-nacht.webp" alt="" width={size} height={size} className="clay-obj absolute inset-0 h-full w-full" />
      {KEYS.map((k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={k}
          src={`/clay/haus-licht-${k}.webp`}
          alt=""
          width={size}
          height={size}
          className={`house-light absolute inset-0 h-full w-full ${k === active ? "house-light-on" : ""}`}
        />
      ))}
    </div>
  );
}
