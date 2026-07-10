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
  const isLegacy = location.pathname.startsWith('/legacy');
  useLoadData(isLegacy ? 'legacy' : 'production')
  const { theme } = useTheme();
  const isDark = theme === "dark";
  // WIP banner removed for launch; keep localStorage key retired
  void useState;
  void WipBanner;

  return (
    <div className="min-h-screen bg-bg-base relative">
      {/* Background ambience — neutral warm light-from-above, no colored shapes */}
      {isDark && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 90% 50% at 70% 0%, rgba(237, 230, 220, 0.03) 0%, transparent 60%)",
          }}
        />
      )}

      {/* Navbar */}
      <Navbar />

      {/* Page content */}
      <div className="relative z-10 pt-16">{children}</div>
    </div>
  );
}

function WipBanner({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="fixed top-16 inset-x-0 z-30 bg-amber-500/10 border-b border-amber-500/20 backdrop-blur-sm">
      <div className="max-w-screen-xl mx-auto px-4 py-1.5 flex items-center justify-center gap-3 text-xs text-amber-300/90">
        <span>This site is still a work in progress — some features may be incomplete or change.</span>
        <button
          onClick={onDismiss}
          className="shrink-0 text-amber-400/60 hover:text-amber-300 transition-colors cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
