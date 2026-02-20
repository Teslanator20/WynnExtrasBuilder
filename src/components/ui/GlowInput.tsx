import { type ReactNode, type ChangeEvent } from "react";

interface GlowInputProps {
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  className?: string;
  icon?: ReactNode;
}

export function GlowInput({
  value,
  onChange,
  placeholder,
  className = "",
  icon,
}: GlowInputProps) {
  return (
    <div className={`relative ${className}`}>
      {icon && (
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none">
          {icon}
        </div>
      )}
      <input
        type="text"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={[
          "w-full rounded-lg text-sm text-text-primary bg-surface",
          "border border-border",
          "placeholder-text-muted",
          "transition-all duration-200 ease-out",
          "outline-none",
          "focus:border-glow-purple/50 focus:shadow-[var(--shadow-glow-focus)]",
          icon ? "pl-10 pr-4 py-2.5" : "px-4 py-2.5",
        ].join(" ")}
      />
    </div>
  );
}
