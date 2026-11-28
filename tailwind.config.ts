import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // ─── Civil Defense Simulation Design System ───────────────────────────
      colors: {
        // Background system — deep charcoal-green atmosphere
        forest: {
          950: "#0a1a0d",  // Page background (deepest)
          900: "#0f2010",  // Card backgrounds
          800: "#152a18",  // Hover states, raised surfaces
          700: "#1e4028",  // Borders, dividers
          500: "#2d6a4f",  // Active UI elements, links
          300: "#52b788",  // Accent green (safe state)
        },
        // Fire accent system — danger, action, warning
        fire: {
          600: "#e85d04",  // Primary CTA, active fire cells
          500: "#f48c06",  // Hover on CTAs
          400: "#faa307",  // Parameter value highlights
        },
        ember: {
          700: "#9d0208",  // Danger zones, critical alerts
          500: "#dc2f02",  // High-risk indicators
        },
        // Text system
        "text-primary":   "#f1f5f9",
        "text-secondary": "#94a3b8",
        "text-muted":     "#64748b",
        "text-accent":    "#fbbf24",
        // HUD / data system
        "hud-bg":         "rgba(10,26,13,0.85)",
        "hud-border":     "rgba(45,106,79,0.4)",
        "hud-highlight":  "rgba(248,140,6,0.15)",
      },

      // ─── Typography ────────────────────────────────────────────────────────
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      fontSize: {
        display: ["clamp(2.5rem,6vw,5rem)", { letterSpacing: "-0.03em", lineHeight: "1.05" }],
        heading: ["clamp(1.5rem,3vw,2.5rem)", { letterSpacing: "-0.02em", lineHeight: "1.2" }],
        body:    ["1rem",    { lineHeight: "1.75" }],
        label:   ["0.75rem", { letterSpacing: "0.08em", lineHeight: "1" }],
      },

      // ─── Spacing & Layout ──────────────────────────────────────────────────
      borderRadius: {
        card: "12px",
        hud:  "8px",
        pill: "9999px",
      },

      // ─── Box Shadows ────────────────────────────────────────────────────────
      boxShadow: {
        "fire-glow":   "0 0 24px rgba(232,93,4,0.35), 0 0 8px rgba(232,93,4,0.2)",
        "forest-card": "0 4px 24px rgba(0,0,0,0.4), 0 1px 4px rgba(0,0,0,0.3)",
        "hud-panel":   "0 8px 32px rgba(0,0,0,0.5)",
      },

      // ─── Animations ─────────────────────────────────────────────────────────
      animation: {
        "fade-in":     "fadeIn 0.6s ease-out forwards",
        "slide-up":    "slideUp 0.5s ease-out forwards",
        "pulse-fire":  "pulseFire 2s ease-in-out infinite",
        "flicker":     "flicker 0.15s ease-in-out infinite alternate",
      },
      keyframes: {
        fadeIn:    { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideUp:   { "0%": { opacity: "0", transform: "translateY(20px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        pulseFire: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.7" } },
        flicker:   { "0%": { opacity: "0.9" }, "100%": { opacity: "1" } },
      },

      // ─── Background gradients ───────────────────────────────────────────────
      backgroundImage: {
        "forest-gradient": "linear-gradient(180deg, #0a1a0d 0%, #0f2010 100%)",
        "fire-gradient":   "radial-gradient(ellipse at center, #f48c06 0%, #e85d04 50%, #9d0208 100%)",
        "section-overlay": "linear-gradient(to bottom, #0a1a0d, transparent 15%, transparent 85%, #0a1a0d)",
      },

      // ─── Backdrop blur ──────────────────────────────────────────────────────
      backdropBlur: {
        hud: "12px",
      },
    },
  },
  plugins: [],
};

export default config;
