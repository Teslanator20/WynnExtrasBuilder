import { type ReactNode } from "react";
import type React from "react";
import { motion } from "framer-motion";
import { hexToRgb } from "../../theme/colors";

/** Build a many-stop gradient to prevent 8-bit banding on subtle fades.
 *  Layers the tint on top of the glass base color so there's no cutoff. */
function smoothGradient(rgb: string, maxAlpha: number, steps = 24): string {
  const stops: string[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    // ease-in: color stays strong, fades toward the end
    const alpha = maxAlpha * (1 - t * t)
    stops.push(`rgba(${rgb},${alpha.toFixed(4)}) ${(t * 100).toFixed(1)}%`)
  }
  return `${stops.join(',')}`
}

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  glow?: "none" | "subtle" | "medium" | "strong";
  hoverable?: boolean;
  padding?: "sm" | "md" | "lg";
  onClick?: () => void;
  /** When provided, hover shifts border to this color instead of default purple glow */
  glowColor?: string;
}

const paddingMap = {
  sm: "p-3",
  md: "p-5",
  lg: "p-8",
} as const;

const glowMap = {
  none: "none",
  subtle: "var(--shadow-glow-sm)",
  medium: "var(--shadow-glow-md)",
  strong: "var(--shadow-glow-lg)",
} as const;

export function GlassCard({
  children,
  className = "",
  style,
  glow = "none",
  hoverable = false,
  padding = "md",
  onClick,
  glowColor,
}: GlassCardProps) {
  const baseClasses = `glass rounded-xl ${paddingMap[padding]} ${className}`;

  if (hoverable) {
    // Rarity-tinted cards: directional gradient + outer glow for equipped items
    if (glowColor) {
      const rgb = hexToRgb(glowColor);
      return (
        <motion.div
          className={baseClasses}
          style={{
            borderColor: `rgba(${rgb}, 0.22)`,
            background: `linear-gradient(to right, ${smoothGradient(rgb, 0.13)}), rgba(255,255,255,0.05)`,
            boxShadow: `0 0 12px rgba(${rgb}, 0.08), inset 0 1px 0 rgba(${rgb}, 0.06)`,
            ...style,
          }}
          whileHover={{
            borderColor: `rgba(${rgb}, 0.38)`,
            boxShadow: `0 0 20px rgba(${rgb}, 0.18), 0 4px 12px rgba(${rgb}, 0.10), inset 0 1px 0 rgba(${rgb}, 0.08)`,
            y: -2,
          }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          onClick={onClick}
        >
          {children}
        </motion.div>
      );
    }

    return (
      <motion.div
        className={baseClasses}
        style={{
          boxShadow: glow !== "none" ? glowMap[glow] : "none",
          ...style,
        }}
        whileHover={{
          borderColor: "rgba(255, 255, 255, 0.16)",
          boxShadow: `0 0 14px rgba(176, 38, 255, 0.06), inset 0 0 0 40px rgba(176, 38, 255, 0.04)`,
          y: -2,
        }}
        transition={{ duration: 0.15, ease: "easeOut" }}
        onClick={onClick}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div
      className={baseClasses}
      style={{
        boxShadow: glow !== "none" ? glowMap[glow] : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
