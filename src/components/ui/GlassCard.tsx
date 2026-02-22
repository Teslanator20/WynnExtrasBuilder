import { type ReactNode } from "react";
import type React from "react";
import { motion } from "framer-motion";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  glow?: "none" | "subtle" | "medium" | "strong";
  hoverable?: boolean;
  padding?: "sm" | "md" | "lg";
  onClick?: () => void;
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
}: GlassCardProps) {
  const baseClasses = `glass rounded-xl ${paddingMap[padding]} ${className}`;

  if (hoverable) {
    return (
      <motion.div
        className={baseClasses}
        style={{
          boxShadow: glow !== "none" ? glowMap[glow] : "none",
          ...style,
        }}
        whileHover={{
          scale: 1.01,
          boxShadow: glowMap[glow === "none" ? "medium" : glow],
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
