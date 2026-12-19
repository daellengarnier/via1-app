import type { Config } from "tailwindcss";

// Design-Schalter (2026-12): Grundfarben als CSS-Variablen, damit das
// Knete-Design (html[data-design="clay"]) die ganze App umfaerben kann,
// ohne jede Seite anzufassen. Werte in src/app/globals.css.
const v = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;
const grays = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const gray = Object.fromEntries(grays.map((n) => [n, v(`gray-${n}`)]));

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: v("accent"),
        secondary: v("secondary"),
        dark: v("dark"),
        white: v("white"),
        black: v("black"),
        gray,
        // Redesign 2026-12 ("Knete")
        clay: {
          bg: "#ede0cb",
          deep: "#e6d6bc",
          card: "#f4e9d7",
          line: "#e3d2b6",
          raised: "#fbf4e8",
          edge: "#dcc7a6",
          ink: "#3b2a1e",
          muted: "#8a6f56",
          soft: "#6f5741",
          label: "#a07a55",
          coral: "#e2735a",
          brick: "#c0604a",
          mint: "#9fdcc0",
          peach: "#f2a48e",
          lilac: "#cdbff0",
          // fixes Weiss fuer Schrift auf farbigen Pillen (white ist umschaltbar)
          white: "#fffaf3",
        },
      },
      fontFamily: {
        mono: ["JetBrains Mono", "monospace"],
        sans: ["Inter", "sans-serif"],
        display: ["Orbitron", "sans-serif"],
        fraunces: ["Fraunces", "Georgia", "serif"],
        nunito: ["Nunito", "Inter", "sans-serif"],
        heading: ["Playfair Display", "serif"],
        cinzel: ["Cinzel", "serif"],
        caveat: ["Caveat", "cursive"],
      },
    },
  },
  plugins: [],
};

export default config;
