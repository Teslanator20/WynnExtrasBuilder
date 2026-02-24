import {
  type ReactNode,
  type ReactElement,
  useState,
  useRef,
  useEffect,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

interface TooltipProps {
  children: ReactElement;
  content: ReactNode;
  position?: "top" | "bottom" | "left" | "right";
  /** Override the wrapper element's className. Defaults to "inline-flex". Use "block" to make the trigger fill its parent. */
  wrapperClassName?: string;
}

const OFFSET = 8;

export function Tooltip({
  children,
  content,
  position = "top",
  wrapperClassName = "inline-flex",
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    switch (position) {
      case "top":
        setCoords({ x: cx, y: rect.top - OFFSET });
        break;
      case "bottom":
        setCoords({ x: cx, y: rect.bottom + OFFSET });
        break;
      case "left":
        setCoords({ x: rect.left - OFFSET, y: cy });
        break;
      case "right":
        setCoords({ x: rect.right + OFFSET, y: cy });
        break;
    }
  }, [position]);

  const handleMouseEnter = () => {
    timeoutRef.current = setTimeout(() => {
      updatePosition();
      setVisible(true);
    }, 200);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setVisible(false);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  // Small slide offsets for the enter/exit animation only.
  // Centering/flipping is handled by positionStyle.transform on the outer wrapper div.
  const translateMap = {
    top:    { initial: { y: "4px"  }, animate: { y: "0px" } },
    bottom: { initial: { y: "-4px" }, animate: { y: "0px" } },
    left:   { initial: { x: "4px"  }, animate: { x: "0px" } },
    right:  { initial: { x: "-4px" }, animate: { x: "0px" } },
  };

  const positionStyle: Record<string, string | number> = { position: "fixed", zIndex: 99999 };
  switch (position) {
    case "top":
      positionStyle.left = coords.x;
      positionStyle.top = coords.y;
      positionStyle.transform = "translateX(-50%) translateY(-100%)";
      break;
    case "bottom":
      positionStyle.left = coords.x;
      positionStyle.top = coords.y;
      positionStyle.transform = "translateX(-50%)";
      break;
    case "left":
      positionStyle.left = coords.x;
      positionStyle.top = coords.y;
      positionStyle.transform = "translateX(-100%) translateY(-50%)";
      break;
    case "right":
      positionStyle.left = coords.x;
      positionStyle.top = coords.y;
      positionStyle.transform = "translateY(-50%)";
      break;
  }

  // Arrow styles
  const arrowPosition: Record<string, string | number> = { position: "absolute" as const, width: 8, height: 8 };
  switch (position) {
    case "top":
      Object.assign(arrowPosition, { bottom: -4, left: "50%", transform: "translateX(-50%) rotate(45deg)" });
      break;
    case "bottom":
      Object.assign(arrowPosition, { top: -4, left: "50%", transform: "translateX(-50%) rotate(45deg)" });
      break;
    case "left":
      Object.assign(arrowPosition, { right: -4, top: "50%", transform: "translateY(-50%) rotate(45deg)" });
      break;
    case "right":
      Object.assign(arrowPosition, { left: -4, top: "50%", transform: "translateY(-50%) rotate(45deg)" });
      break;
  }

  return (
    <>
      <div
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={wrapperClassName}
      >
        {children}
      </div>
      {createPortal(
        <AnimatePresence>
          {visible && (
            // Outer div handles all positioning (position:fixed + transform for centering/flipping).
            // Inner motion.div handles only opacity + a small slide — no transform conflict.
            <div style={positionStyle as React.CSSProperties}>
              <motion.div
                initial={{ opacity: 0, ...translateMap[position].initial }}
                animate={{ opacity: 1, ...translateMap[position].animate }}
                exit={{ opacity: 0, ...translateMap[position].initial }}
                transition={{ duration: 0.15, ease: "easeOut" }}
              >
                <div
                  className="relative rounded-lg px-3 py-2 text-sm text-text-primary"
                  style={{
                    background: 'rgba(8, 5, 18, 0.92)',
                    backdropFilter: 'blur(24px)',
                    WebkitBackdropFilter: 'blur(24px)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 0.5px rgba(255,255,255,0.06)',
                  }}
                >
                  {content}
                  <div
                    style={{
                      ...arrowPosition as React.CSSProperties,
                      background: 'rgba(8, 5, 18, 0.92)',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  />
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
