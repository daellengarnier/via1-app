"use client";

import type { CSSProperties } from "react";

interface AnimatedBackgroundProps {
  icon?: string;
  glowClass?: string;
  showIcon?: boolean;
  scrollable?: boolean;
}

// Vorgenerierte Partikel-Positionen (fix, damit Server/Client matchen).
// Bewusst wenige und ohne die schweren Blur-Varianten: jedes geblurrte,
// animierte Element kostet auf Mobile-GPUs spuerbar Scroll-Performance.
const PARTICLES = [
  { left: "10%", top: "85%", anim: "a", duration: 16, delay: -2, blur: "blur-soft" },
  { left: "45%", top: "80%", anim: "c", duration: 18, delay: -8, blur: "" },
  { left: "80%", top: "85%", anim: "a", duration: 17, delay: -10, blur: "blur-sharp" },
  { left: "38%", top: "55%", anim: "d", duration: 18, delay: -4, blur: "" },
  { left: "78%", top: "50%", anim: "b", duration: 16, delay: -7, blur: "blur-sharp" },
  { left: "20%", top: "40%", anim: "c", duration: 25, delay: -1, blur: "blur-soft" },
  { left: "70%", top: "15%", anim: "c", duration: 20, delay: -2, blur: "blur-soft" },
];

// Knete-Design: passende Knetfigur zum klassischen Tab-Icon. Beide
// Bilder werden gerendert, CSS zeigt je nach html[data-design] eines
// (kein Hydration-Mismatch, kein Flackern).
const CLAY_ICONS: Record<string, string> = {
  "/icon-termine.webp": "/clay/calendar.webp",
  "/icon-aufgaben.webp": "/clay/tasks.webp",
  "/icon-sauna.webp": "/clay/sauna.webp",
  "/icon-gaesti.webp": "/clay/gaesti.webp",
  "/pic-aktivitaeten.webp": "/clay/activity.webp",
  "/pic-bewohnende.webp": "/clay/bewohnende.webp",
  "/pic-bilder.webp": "/clay/bilder.webp",
  "/pic-flohmi.webp": "/clay/flohmi.webp",
  "/pic-hausbuch.webp": "/clay/hausbuch.webp",
  "/pic-kaffee.webp": "/clay/coffee.webp",
  "🍳": "/clay/pot.webp",
  "📅": "/clay/calendar.webp",
  "🛒": "/clay/einkauf.webp",
  "🛠️": "/clay/schaeden.webp",
  "🥛": "/clay/milch.webp",
  "🧹": "/clay/clean.webp",
  "📌": "/clay/board.webp",
  "🗓": "/clay/calendar.webp",
  "🗓️": "/clay/calendar.webp",
};

export function clayIconFor(icon: string): string | undefined {
  return CLAY_ICONS[icon];
}

export function AnimatedBackground({
  icon = "/pyramid.webp",
  glowClass = "",
  showIcon = true,
  scrollable = false,
}: AnimatedBackgroundProps) {
  const colorMap: Record<string, string> = {
    "glow-orange": "255, 140, 30",
    "glow-blue": "50, 150, 255",
    "glow-red": "255, 70, 50",
    "glow-yellow": "255, 220, 50",
    "glow-amber": "180, 120, 60",
    "glow-violet": "150, 100, 255",
    "glow-pink": "255, 100, 180",
    "glow-silver": "200, 210, 220",
    "glow-green": "80, 240, 140",
    "glow-white": "255, 255, 255",
  };
  const rgb = glowClass ? colorMap[glowClass] : "0, 255, 100";
  const c = rgb || "0, 255, 100";

  // CSS custom property for glow color
  const bgStyle = {
    "--glow-rgb": c,
  } as CSSProperties;

  return (
    <>
      <div
        className={scrollable ? "via-bg via-bg-scroll" : "via-bg"}
        aria-hidden="true"
        style={bgStyle}
      >
        {showIcon && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={icon}
            alt=""
            className={`via-tab-icon design-classic-only ${glowClass}`}
            loading="eager"
          />
        )}
        {showIcon && clayIconFor(icon) && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={clayIconFor(icon)}
            alt=""
            className="clay-tab-icon clay-obj design-clay-only"
            loading="eager"
          />
        )}
        <div className="via-glow via-glow-1" />
        <div className="via-glow via-glow-2" />
        <div className="via-glow via-glow-3" />
        <div className="via-glow via-glow-4" />
        {/* Floating glow particles */}
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className={`via-particle ${p.blur}`}
            style={{
              left: p.left,
              top: p.top,
              animation: `particle-float-${p.anim} ${p.duration}s ease-in-out ${p.delay}s infinite`,
            }}
          />
        ))}
      </div>
    </>
  );
}

// Icon oben auf den Unterseiten: klassisch Neon, im Knete-Design die
// passende Knetfigur (CSS waehlt je nach html[data-design]).
const CLAY_TITLES: Record<string, string> = {
  "/icon-termine.webp": "Termine",
  "/icon-aufgaben.webp": "Aufgaben",
  "/icon-sauna.webp": "Sauna",
  "/icon-gaesti.webp": "Gästewohnwagen",
  "/pic-aktivitaeten.webp": "Aktivitäten",
  "/pic-bewohnende.webp": "Bewohnende",
  "/pic-kaffee.webp": "Kaffee",
  "/pic-bilder.webp": "Bilder",
  "/pic-flohmi.webp": "Flohmi",
  "/pic-hausbuch.webp": "Hausbuch",
};

// Seitenkopf im Knete-Design: Titel links, Figur rechts. Mit always auch
// auf Seiten, die nur im Knete-Look existieren.
export function ClayPageHead({ title, icon, always = false }: { title: string; icon?: string; always?: boolean }) {
  return (
    <header className={`clay-page-head mb-4 ${always ? "clay-page-head-on" : "design-clay-only"}`}>
      <div className="min-w-0">
        <p className="clay-page-eyebrow">Via 1</p>
        <h1 className="clay-page-title">
          {title}
          <span>.</span>
        </h1>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {icon && <img src={icon} alt="" className="clay-obj" loading="eager" />}
    </header>
  );
}

export function TabIcon({ src, glow = "", title }: { src: string; glow?: string; title?: string }) {
  const clay = clayIconFor(src);
  const heading = title ?? CLAY_TITLES[src];
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className={`tab-btn-icon ${clay ? "design-classic-only" : ""} ${glow}`}
        loading="eager"
        fetchPriority="high"
      />
      {clay && heading && (
        // Knete: Seitenkopf wie auf dem Start, Titel links, Figur rechts.
        <header className="clay-page-head design-clay-only">
          <div className="min-w-0">
            <p className="clay-page-eyebrow">Via 1</p>
            <h1 className="clay-page-title">
              {heading}
              <span>.</span>
            </h1>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={clay} alt="" className="clay-obj" loading="eager" />
        </header>
      )}
      {clay && !heading && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={clay} alt="" className="clay-btn-icon clay-obj design-clay-only" loading="eager" />
      )}
    </>
  );
}
