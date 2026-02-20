import { type ReactNode } from "react";
import { Navbar } from "./Navbar";
import { useTheme } from "../../hooks/useTheme";

interface PageLayoutProps {
  children: ReactNode;
}

export function PageLayout({ children }: PageLayoutProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div className="min-h-screen bg-bg-base relative">
      {/* Background radial gradient */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: isDark
            ? "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(18, 8, 31, 0.8) 0%, transparent 70%)"
            : "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(235, 229, 245, 0.8) 0%, transparent 70%)",
        }}
      />

      {/* Decorative glow arc - top right */}
      <div
        className="fixed pointer-events-none"
        style={{
          width: "750px",
          height: "750px",
          top: "-280px",
          right: "-200px",
          borderRadius: "50%",
          borderTop: `1.5px solid rgba(176, 38, 255, ${isDark ? 0.15 : 0.1})`,
          borderRight: `1.5px solid rgba(176, 38, 255, ${isDark ? 0.10 : 0.06})`,
          borderBottom: "1.5px solid transparent",
          borderLeft: "1.5px solid transparent",
          transform: "rotate(-30deg)",
          mixBlendMode: isDark ? "screen" : "multiply",
        }}
      />

      {/* Decorative glow arc - bottom left */}
      <div
        className="fixed pointer-events-none"
        style={{
          width: "650px",
          height: "650px",
          bottom: "-250px",
          left: "-180px",
          borderRadius: "50%",
          borderTop: "1.5px solid transparent",
          borderRight: "1.5px solid transparent",
          borderBottom: `1.5px solid rgba(176, 38, 255, ${isDark ? 0.12 : 0.08})`,
          borderLeft: `1.5px solid rgba(176, 38, 255, ${isDark ? 0.08 : 0.05})`,
          transform: "rotate(15deg)",
          mixBlendMode: isDark ? "screen" : "multiply",
        }}
      />

      {/* Decorative glow arc - center left (subtle) */}
      <div
        className="fixed pointer-events-none"
        style={{
          width: "500px",
          height: "500px",
          top: "30%",
          left: "-150px",
          borderRadius: "50%",
          borderTop: `1px solid rgba(255, 0, 255, ${isDark ? 0.06 : 0.04})`,
          borderRight: `1px solid rgba(255, 0, 255, ${isDark ? 0.04 : 0.02})`,
          borderBottom: "1px solid transparent",
          borderLeft: "1px solid transparent",
          transform: "rotate(60deg)",
          mixBlendMode: isDark ? "screen" : "multiply",
        }}
      />

      {/* Navbar */}
      <Navbar />

      {/* Page content */}
      <div className="relative z-10 pt-16">{children}</div>
    </div>
  );
}
