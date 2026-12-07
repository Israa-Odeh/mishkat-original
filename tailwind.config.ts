import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { sand: "#F3ECDC", sand2: "#E8DDC4", emerald: "#0E6B57", forest: "#123F34", gold: "#B08A3E", ink: "#22302B" },
      fontFamily: { display: ["var(--font-kufi)"], body: ["var(--font-tajawal)"] },
    },
  },
  plugins: [],
};
export default config;
