import { type ReactNode, useState } from "react";
import { useLocation } from "react-router-dom";
import { Navbar } from "./Navbar";
import { useTheme } from "../../hooks/useTheme";
import { useLoadData } from "../../data/useLoadData";

interface PageLayoutProps {
  children: ReactNode;
}

export function PageLayout({ children }: PageLayoutProps) {
  const location = useLocation();
  // Load correct data source based on route
  const dataSource = location.pathname.startsWith('/beta') || new URLSearchParams(location.search).has('beta')
    ? 'beta' as const
    : location.pathname.startsWith('/legacy')
    ? 'legacy' as const
    : 'production' as const
  useLoadData(dataSource)
  const { theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div className="min-h-screen bg-bg-base relative">
      {/* Background ambient glow — soft diffused gradients, no visible shapes */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: isDark
            ? [
                "radial-gradient(ellipse 90% 50% at 70% 0%, rgba(176, 38, 255, 0.06) 0%, transparent 60%)",
                "radial-gradient(ellipse 60% 80% at 0% 60%, rgba(90, 20, 160, 0.05) 0%, transparent 50%)",
                "radial-gradient(ellipse 50% 40% at 100% 100%, rgba(120, 0, 200, 0.03) 0%, transparent 50%)",
              ].join(", ")
            : [
                "radial-gradient(ellipse 90% 50% at 70% 0%, rgba(176, 38, 255, 0.04) 0%, transparent 60%)",
                "radial-gradient(ellipse 60% 80% at 0% 60%, rgba(140, 80, 200, 0.03) 0%, transparent 50%)",
              ].join(", "),
        }}
      />

      {/* Navbar */}
      <Navbar />

      {/* WIP banner */}
      <WipBanner />

      {/* Page content */}
      <div className="relative z-10 pt-16">{children}</div>
    </div>
  );
}

function WipBanner() {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('wip-dismissed') === '1');
  if (dismissed) return null;
  return (
    <div className="fixed top-16 inset-x-0 z-40 bg-amber-500/10 border-b border-amber-500/20 backdrop-blur-sm">
      <div className="max-w-screen-xl mx-auto px-4 py-1.5 flex items-center justify-center gap-3 text-xs text-amber-300/90">
        <span>This site is still a work in progress — some features may be incomplete or change.</span>
        <button
          onClick={() => { setDismissed(true); localStorage.setItem('wip-dismissed', '1'); }}
          className="shrink-0 text-amber-400/60 hover:text-amber-300 transition-colors cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
