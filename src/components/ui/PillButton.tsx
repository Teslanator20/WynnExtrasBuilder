import { type ReactNode, type ButtonHTMLAttributes } from "react";

interface PillButtonBaseProps {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  disabled?: boolean;
}

interface PillButtonAsButton extends PillButtonBaseProps {
  as?: "button";
  href?: never;
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>["onClick"];
}

interface PillButtonAsAnchor extends PillButtonBaseProps {
  as: "a";
  href?: string;
  onClick?: () => void;
}

type PillButtonProps = PillButtonAsButton | PillButtonAsAnchor;

const sizeClasses = {
  sm: "text-xs px-4 py-1.5",
  md: "text-sm px-5 py-2",
  lg: "text-base px-6 py-2.5",
} as const;

const variantClasses = {
  primary:
    "bg-white text-black font-medium hover:bg-white/90 active:bg-white/80",
  secondary: [
    "bg-transparent border border-white/15 text-white",
    "hover:border-glow-purple/50 hover:shadow-[0_0_20px_rgba(176,38,255,0.3)]",
    "active:border-glow-purple/70",
  ].join(" "),
  ghost:
    "bg-transparent text-white hover:bg-white/5 active:bg-white/10",
} as const;

export function PillButton({
  children,
  variant = "primary",
  size = "md",
  className = "",
  disabled = false,
  as = "button",
  href,
  onClick,
}: PillButtonProps) {
  const classes = [
    "inline-flex items-center justify-center rounded-full",
    "transition-all duration-200 ease-out",
    "cursor-pointer select-none",
    sizeClasses[size],
    variantClasses[variant],
    disabled ? "opacity-50 pointer-events-none" : "",
    className,
  ].join(" ");

  if (as === "a") {
    return (
      <a
        href={href}
        className={classes}
        onClick={onClick as () => void}
        role="button"
        tabIndex={disabled ? -1 : 0}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      className={classes}
      onClick={onClick as ButtonHTMLAttributes<HTMLButtonElement>["onClick"]}
      disabled={disabled}
      type="button"
    >
      {children}
    </button>
  );
}
