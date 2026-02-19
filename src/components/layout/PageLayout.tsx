import { type ReactNode } from "react";
import { Navbar } from "./Navbar";

interface PageLayoutProps {
  children: ReactNode;
}

export function PageLayout({ children }: PageLayoutProps) {
  return (
    <div className="min-h-screen bg-bg-base relative">
      {/* Background radial gradient */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(18, 8, 31, 0.8) 0%, transparent 70%)",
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
          borderTop: "1.5px solid rgba(176, 38, 255, 0.15)",
          borderRight: "1.5px solid rgba(176, 38, 255, 0.10)",
          borderBottom: "1.5px solid transparent",
          borderLeft: "1.5px solid transparent",
          transform: "rotate(-30deg)",
          mixBlendMode: "screen",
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
          borderBottom: "1.5px solid rgba(176, 38, 255, 0.12)",
          borderLeft: "1.5px solid rgba(176, 38, 255, 0.08)",
          transform: "rotate(15deg)",
          mixBlendMode: "screen",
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
          borderTop: "1px solid rgba(255, 0, 255, 0.06)",
          borderRight: "1px solid rgba(255, 0, 255, 0.04)",
          borderBottom: "1px solid transparent",
          borderLeft: "1px solid transparent",
          transform: "rotate(60deg)",
          mixBlendMode: "screen",
        }}
      />

      {/* Navbar */}
      <Navbar />

      {/* Page content */}
      <div className="relative z-10 pt-16">{children}</div>
    </div>
  );
}
