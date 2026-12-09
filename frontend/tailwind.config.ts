import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-urbanist)",
          "var(--font-devanagari)",
          "var(--font-telugu)",
          "var(--font-indic)",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        heading: [
          "var(--font-space-grotesk)",
          "var(--font-urbanist)",
          "var(--font-devanagari)",
          "var(--font-telugu)",
          "var(--font-indic)",
          "system-ui",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      borderRadius: {
        card: "1.125rem",
      },
    },
  },
  plugins: [],
};

export default config;
