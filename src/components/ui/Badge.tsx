import { type ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  variant?:
    | "new"
    | "mythic"
    | "fabled"
    | "legendary"
    | "rare"
    | "unique"
    | "set"
    | "normal"
    | "crafted"
    | "custom";
  color?: string;
  size?: "sm" | "md";
}

const sizeClasses = {
  sm: "text-[10px] px-2 py-0.5",
  md: "text-xs px-2.5 py-0.5",
} as const;

const variantClasses: Record<string, string> = {
  new: "bg-success text-black font-semibold",
  mythic: "bg-mythic/20 text-mythic border border-mythic/30",
  fabled: "bg-fabled/20 text-fabled border border-fabled/30",
  legendary: "bg-legendary/20 text-legendary border border-legendary/30",
  rare: "bg-rare/20 text-rare border border-rare/30",
  unique: "bg-unique/20 text-unique border border-unique/30",
  set: "bg-set-item/20 text-set-item border border-set-item/30",
  normal: "bg-white/10 text-text-secondary border border-white/10",
  crafted: "bg-crafted/20 text-crafted border border-crafted/30",
};

export function Badge({
  children,
  variant = "normal",
  color,
  size = "sm",
}: BadgeProps) {
  const isCustom = variant === "custom" && color;

  const classes = [
    "inline-flex items-center rounded-full leading-none whitespace-nowrap",
    sizeClasses[size],
    isCustom ? "" : variantClasses[variant] ?? variantClasses.normal,
  ].join(" ");

  const customStyle = isCustom
    ? {
        backgroundColor: `${color}33`,
        color,
        border: `1px solid ${color}4D`,
      }
    : undefined;

  return (
    <span className={classes} style={customStyle}>
      {children}
    </span>
  );
}
