import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          500: "#22c55e",
          600: "#16a34a",
          700: "#15803d",
          800: "#166534",
        },
      },
      borderRadius: { card: "0.75rem" },
      fontSize: { base: ["16px", "1.5"] },
      minHeight: { tap: "44px" },
      minWidth: { tap: "44px" },
      keyframes: {
        shimmer: { "0%": { backgroundPosition: "200% 0" }, "100%": { backgroundPosition: "-200% 0" } },
      },
      animation: { shimmer: "shimmer 1.6s linear infinite" },
    },
  },
  plugins: [],
};

export default config;
