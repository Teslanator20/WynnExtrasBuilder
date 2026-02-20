import { Link, useLocation } from "react-router-dom";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/builder", label: "Builder" },
  { to: "/crafter", label: "Crafter" },
] as const;

export function Navbar() {
  const location = useLocation();

  return (
    <nav className="glass-light fixed top-0 left-0 right-0 z-40 border-b border-white/[0.08] h-16 px-6 flex items-center justify-between">
      {/* Left: Logo */}
      <Link to="/" className="flex items-center gap-2 no-underline">
        <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(176,38,255,0.6)]" />
        <span className="text-lg font-bold text-white">WynnPalace</span>
      </Link>

      {/* Center: Nav pill */}
      <div className="absolute left-1/2 -translate-x-1/2 flex items-center rounded-full border border-white/15 bg-white/[0.03] p-1">
        {navLinks.map((link) => {
          const isActive = location.pathname === link.to;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={[
                "px-4 py-1.5 text-sm rounded-full transition-all duration-200 no-underline",
                isActive
                  ? "bg-white/10 text-white"
                  : "text-text-muted hover:text-white",
              ].join(" ")}
            >
              {link.label}
            </Link>
          );
        })}
      </div>

      {/* Right: Login Button */}
      <Link
        to="/login"
        className="inline-flex items-center justify-center gap-2 bg-white/[0.06] border border-white/15 text-white rounded-full px-5 py-2 text-sm font-medium no-underline transition-all duration-200 hover:bg-white/10 hover:border-glow-purple/40 hover:shadow-[0_0_12px_rgba(176,38,255,0.2)] cursor-pointer select-none"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        Login
      </Link>
    </nav>
  );
}
