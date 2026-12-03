/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "rgb(var(--ns-blue-rgb) / <alpha-value>)",
        secondary: "rgb(var(--ns-indigo-rgb) / <alpha-value>)",
        ns: {
          blue: "rgb(var(--ns-blue-rgb) / <alpha-value>)",
          green: "rgb(var(--ns-green-rgb) / <alpha-value>)",
          amber: "rgb(var(--ns-amber-rgb) / <alpha-value>)",
          red: "rgb(var(--ns-red-rgb) / <alpha-value>)",
          indigo: "rgb(var(--ns-indigo-rgb) / <alpha-value>)",
        },
        background: {
          light: "#F5F6F8",
          dark: "#0B0D11",
        },
        surface: {
          light: "#FFFFFF",
          dark: "#14171F",
        },
        fill: {
          primary: "rgb(var(--ns-blue-rgb) / <alpha-value>)",
          secondary: "rgb(var(--ns-green-rgb) / <alpha-value>)",
          tertiary: "rgb(var(--ns-amber-rgb) / <alpha-value>)",
          quaternary: "rgb(var(--ns-red-rgb) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Display",
          "SF Pro Text",
          "Plus Jakarta Sans",
          "Inter",
          "Helvetica Neue",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "SF Mono",
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },
      boxShadow: {
        ios: "0 2px 8px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.04)",
        "ios-md": "0 4px 14px rgba(0,0,0,0.07), 0 2px 6px rgba(0,0,0,0.04)",
        "ios-lg": "0 10px 30px rgba(0,0,0,0.08), 0 4px 10px rgba(0,0,0,0.04)",
        "ios-xl": "0 20px 50px rgba(0,0,0,0.10), 0 8px 16px rgba(0,0,0,0.05)",
        "vision-glass":
          "0 16px 40px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.14)",
      },
      borderRadius: {
        ios: "14px",
        "ios-lg": "22px",
        "ios-xl": "32px",
        "ios-2xl": "44px",
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      opacity: {
        12: "0.12",
        88: "0.88",
        92: "0.92",
      },
    },
  },
  plugins: [],
};
