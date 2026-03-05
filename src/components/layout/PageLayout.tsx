import { type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Navbar } from "./Navbar";
import { useTheme } from "../../hooks/useTheme";
import { useLoadData } from "../../data/useLoadData";

interface PageLayoutProps {
  children: ReactNode;
}

export function PageLayout({ children }: PageLayoutProps) {
  const location = useLocation();
  // Load beta data when on /beta route or when ?beta=1 query param is set
  const isBeta = location.pathname.startsWith('/beta') || new URLSearchParams(location.search).has('beta');
  useLoadData(isBeta ? 'beta' : 'production')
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

      {/* Page content */}
      <div className="relative z-10 pt-16">{children}</div>
    </div>
  );
}
