import type { Config } from "tailwindcss";

// Design tokens from the Stitch "Hospital Information Management System" design system
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#00494E", "on-primary": "#FFFFFF", "primary-container": "#0F6268", "on-primary-container": "#95DBE2",
        secondary: "#3F6373", "on-secondary": "#FFFFFF", "secondary-container": "#C2E8FB", "on-secondary-container": "#2C5262",
        tertiary: "#563D00", "tertiary-container": "#735304", "on-tertiary-container": "#F6C974",
        error: "#BA1A1A", "on-error": "#FFFFFF", "error-container": "#FFDAD5", "on-error-container": "#930009",
        warning: "#9B4500", "on-warning": "#FFFFFF", "warning-container": "#FFDBCA", "on-warning-container": "#331200",
        success: "#006D30", "on-success": "#FFFFFF", "success-container": "#95F8A7", "on-success-container": "#00210A",
        background: "#F2FBFC", "on-background": "#151D1E",
        surface: "#F2FBFC", "surface-dim": "#D3DCDD", "surface-bright": "#F2FBFC",
        "surface-container-lowest": "#FFFFFF", "surface-container-low": "#ECF5F6", "surface-container": "#E6F0F0",
        "surface-container-high": "#E1EAEB", "surface-container-highest": "#DBE4E5",
        "on-surface": "#151D1E", "surface-variant": "#DAE4E5", "on-surface-variant": "#3F4849",
        outline: "#6F797A", "outline-variant": "#BEC8C9",
        "inverse-surface": "#293233", "inverse-on-surface": "#E9F2F3", "inverse-primary": "#8CD2D8",
      },
      borderRadius: { sm: "4px", DEFAULT: "8px", md: "12px", lg: "16px", full: "9999px" },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        headline: ["var(--font-display)", "sans-serif"],
        title: ["var(--font-body)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        label: ["var(--font-body)", "sans-serif"],
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "display-lg": ["38px", { lineHeight: "46px", letterSpacing: "-0.5px", fontWeight: "700" }],
        "display-md": ["30px", { lineHeight: "36px", letterSpacing: "-0.25px", fontWeight: "700" }],
        "headline-lg": ["30px", { lineHeight: "38px", letterSpacing: "-0.3px", fontWeight: "700" }],
        "headline-md": ["24px", { lineHeight: "30px", letterSpacing: "-0.2px", fontWeight: "700" }],
        "title-lg": ["20px", { lineHeight: "28px", letterSpacing: "-0.1px", fontWeight: "600" }],
        "title-md": ["16px", { lineHeight: "22px", fontWeight: "600" }],
        "body-lg": ["14px", { lineHeight: "22px" }],
        "body-md": ["13px", { lineHeight: "19px" }],
        "body-sm": ["12px", { lineHeight: "17px", letterSpacing: "0.1px" }],
        "label-lg": ["13px", { lineHeight: "18px", letterSpacing: "0.1px", fontWeight: "600" }],
        "label-md": ["12px", { lineHeight: "16px", letterSpacing: "0.25px", fontWeight: "500" }],
        "label-sm": ["11px", { lineHeight: "16px", letterSpacing: "0.5px", fontWeight: "600" }],
      },
      transitionTimingFunction: { "surface-enter": "cubic-bezier(0.2, 0, 0, 1)" },
    },
  },
  plugins: [],
} satisfies Config;
