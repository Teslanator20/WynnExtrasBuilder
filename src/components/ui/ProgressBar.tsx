interface ProgressBarProps {
  value: number;
  max: number;
  color?: string;
  label?: string;
  showValue?: boolean;
  size?: "sm" | "md";
}

const sizeClasses = {
  sm: "h-1.5",
  md: "h-2.5",
} as const;

export function ProgressBar({
  value,
  max,
  color,
  label,
  showValue = false,
  size = "md",
}: ProgressBarProps) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const fillColor = color ?? "var(--color-glow-purple)";

  return (
    <div className="w-full">
      {(label || showValue) && (
        <div className="flex items-center justify-between mb-1.5">
          {label && (
            <span className="text-xs text-text-secondary">{label}</span>
          )}
          {showValue && (
            <span className="text-xs text-text-muted">
              {value}/{max}
            </span>
          )}
        </div>
      )}
      <div className={`w-full bg-surface rounded-full overflow-hidden ${sizeClasses[size]}`}>
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${percent}%`,
            backgroundColor: fillColor,
            boxShadow: `0 0 8px ${fillColor}66, 0 0 16px ${fillColor}33`,
          }}
        />
      </div>
    </div>
  );
}
