import { type ReactNode } from "react";
import type React from "react";
import { motion } from "framer-motion";
import { hexToRgb } from "../../theme/colors";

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
    // When glowColor is set: no shadow, just a border-color shift on hover
    if (glowColor) {
      const rgb = hexToRgb(glowColor);
      return (
        <motion.div
          className={baseClasses}
          style={{
            borderColor: "rgba(255, 255, 255, 0.08)",
            ...style,
          }}
          whileHover={{
            borderColor: `rgba(${rgb}, 0.25)`,
            boxShadow: `0 2px 12px rgba(${rgb}, 0.08)`,
            y: -1,
          }}
          whileTap={{ scale: 0.99, y: 0 }}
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
          boxShadow: glowMap[glow === "none" ? "medium" : glow],
          y: -1,
        }}
        whileTap={{ scale: 0.99, y: 0 }}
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
