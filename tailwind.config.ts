import type { Config } from "tailwindcss";

const themeColor = (name: string) => "rgb(var(--ph-" + name + ") / <alpha-value>)";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        surface: themeColor("surface"),
        teal: {
          DEFAULT: "#00C9A7",
          50: themeColor("teal-50"),
          100: themeColor("teal-100"),
          200: themeColor("teal-200"),
          300: "#4DDCBF",
          400: "#1AD2AD",
          500: "#00C9A7",
          600: "#00A88A",
          700: "#00876E",
          800: themeColor("teal-800"),
          900: "#004536",
        },
        red: {
          50: themeColor("red-50"),
          200: themeColor("red-200"),
          600: themeColor("red-600"),
          700: themeColor("red-700"),
        },
        amber: {
          50: themeColor("amber-50"),
          200: themeColor("amber-200"),
          600: themeColor("amber-600"),
          700: themeColor("amber-700"),
        },
        emerald: {
          50: themeColor("emerald-50"),
          200: themeColor("emerald-200"),
          600: themeColor("emerald-600"),
          700: themeColor("emerald-700"),
        },
        orange: {
          50: themeColor("orange-50"),
          200: themeColor("orange-200"),
          600: themeColor("orange-600"),
          700: themeColor("orange-700"),
        },
        gray: {
          50: themeColor("gray-50"),
          200: themeColor("gray-200"),
          400: themeColor("gray-400"),
          500: themeColor("gray-500"),
        },
        navy: {
          DEFAULT: themeColor("navy-800"),
          50: themeColor("navy-50"),
          100: themeColor("navy-100"),
          200: themeColor("navy-200"),
          700: themeColor("navy-700"),
          800: themeColor("navy-800"),
          900: themeColor("navy-900"),
        },
      },
    },
  },
  plugins: [],
};
export default config;
