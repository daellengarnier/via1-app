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
        // Redesign 2026-12 ("Haus bei Nacht")
        night: {
          bg: "#0e1116",
          deep: "#0b0e13",
          card: "#161a22",
          line: "#232937",
          raised: "#1d222c",
          edge: "#2a3140",
          text: "#eef1f6",
          muted: "#8b93a3",
          soft: "#a4acbb",
          aqua: "#62d0ff",
          amber: "#ffb547",
          lilac: "#b9a4ff",
          bean: "#c8a37a",
        },
      },
      fontFamily: {
        mono: ["JetBrains Mono", "monospace"],
        sans: ["Inter", "sans-serif"],
        display: ["Orbitron", "sans-serif"],
        grotesk: ["Space Grotesk", "Inter", "sans-serif"],
        heading: ["Playfair Display", "serif"],
        cinzel: ["Cinzel", "serif"],
        caveat: ["Caveat", "cursive"],
      },
    },
  },
  plugins: [],
};

export default config;
