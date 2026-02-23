import { type ReactNode, type ChangeEvent, type KeyboardEvent } from "react";

interface GlowInputProps {
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  className?: string;
  icon?: ReactNode;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  onClear?: () => void;
  autoComplete?: string;
}

export function GlowInput({
  value,
  onChange,
  placeholder,
  className = "",
  icon,
  onKeyDown,
  onClear,
  autoComplete = "off",
}: GlowInputProps) {
  const hasRight = onClear && value.length > 0;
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
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className={[
          "w-full rounded-lg text-sm text-text-primary bg-surface",
          "border border-border",
          "placeholder-text-muted",
          "transition-all duration-200 ease-out",
          "outline-none",
          "focus:border-glow-purple/50 focus:shadow-[var(--shadow-glow-focus)]",
          icon ? "pl-10" : "px-4",
          hasRight ? "pr-8 py-2.5" : "pr-4 py-2.5",
        ].join(" ")}
      />
      {hasRight && (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
          tabIndex={-1}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M3 3L11 11M11 3L3 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
        </button>
      )}
    </div>
  );
}
