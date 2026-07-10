import { AnimatePresence, motion } from "framer-motion";

interface DropdownItem {
  id: string;
  label: string;
  sublabel?: string;
  color?: string;
}

interface DropdownProps {
  items: DropdownItem[];
  onSelect: (id: string) => void;
  isOpen: boolean;
  maxHeight?: number;
  className?: string;
}

export function Dropdown({
  items,
  onSelect,
  isOpen,
  maxHeight = 280,
  className = "",
}: DropdownProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className={`panel-overlay rounded-xl overflow-hidden ${className}`}
          initial={{ opacity: 0, y: -8, scaleY: 0.95 }}
          animate={{ opacity: 1, y: 0, scaleY: 1 }}
          exit={{ opacity: 0, y: -8, scaleY: 0.95 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          style={{ transformOrigin: "top", maxHeight }}
        >
          <div
            className="overflow-y-auto"
            style={{ maxHeight }}
          >
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-surface-hover cursor-pointer transition-colors duration-150 text-left"
                onClick={() => onSelect(item.id)}
              >
                {item.color && (
                  <span
                    className="w-[3px] self-stretch rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-text-primary truncate">
                    {item.label}
                  </div>
                  {item.sublabel && (
                    <div className="text-xs text-text-muted truncate">
                      {item.sublabel}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
