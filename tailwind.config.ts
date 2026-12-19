import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: "#b8f068",
        secondary: "#ff6b2b",
        dark: "#0a0a0a",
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
