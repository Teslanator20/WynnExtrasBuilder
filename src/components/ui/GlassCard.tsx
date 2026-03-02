import { type ReactNode } from "react";
import type React from "react";
import { motion } from "framer-motion";
import { rarityGlow } from "../../theme/colors";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  glow?: "none" | "subtle" | "medium" | "strong";
  hoverable?: boolean;
  padding?: "sm" | "md" | "lg";
  onClick?: () => void;
  /** When provided, hover glow uses this hex color instead of default purple */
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
    const restShadow = glowColor
      ? rarityGlow(glowColor, glow === "none" ? "sm" : glow === "subtle" ? "sm" : glow === "medium" ? "md" : "lg")
      : glow !== "none" ? glowMap[glow] : "none";
    const hoverShadow = glowColor
      ? rarityGlow(glowColor, "md")
      : glowMap[glow === "none" ? "medium" : glow];

    return (
      <motion.div
        className={baseClasses}
        style={{
          boxShadow: restShadow,
          ...style,
        }}
        whileHover={{
          scale: 1.01,
          boxShadow: hoverShadow,
        }}
        transition={{ duration: 0.2, ease: "easeOut" }}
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
