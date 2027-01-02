/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      // Token "Mint Sorbet" dari RiPi Food Design System.
      colors: {
        primary: { DEFAULT: "#005C55", dark: "#00443F", tint: "#D9E5E2" },
        rose: { DEFAULT: "#B5005D", dark: "#91004A" },
        amber: { DEFAULT: "#7D4200", tint: "#FFEDE3" },
        surface: { DEFAULT: "#F7FAF8", low: "#F1F4F3", mid: "#EBEFED" },
        ink: { DEFAULT: "#181C1C", soft: "#3E4947" },
        line: "#BDC9C6",
        danger: "#BA1A1A",
      },
      fontFamily: {
        sans: ["Rubik", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Outfit", "Rubik", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
