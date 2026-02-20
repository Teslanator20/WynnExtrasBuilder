import { Link, useLocation } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/builder", label: "Builder" },
  { to: "/atlas", label: "Atlas" },
  { to: "/crafter", label: "Crafter" },
] as const;

export function Navbar() {
  const location = useLocation();
  const { theme, toggle } = useTheme();

  return (
    <nav className="glass-light fixed top-0 left-0 right-0 z-40 border-b border-border h-16 px-6 flex items-center justify-between">
      {/* Left: Logo */}
      <Link to="/" className="flex items-center gap-2 no-underline">
        <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(176,38,255,0.6)]" />
        <span className="text-lg font-bold text-text-primary">WynnPalace</span>
      </Link>

      {/* Center: Nav pill */}
      <div className="absolute left-1/2 -translate-x-1/2 flex items-center rounded-full border border-border bg-surface p-1">
        {navLinks.map((link) => {
          const isActive = location.pathname === link.to;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={[
                "px-4 py-1.5 text-sm rounded-full transition-all duration-200 no-underline",
                isActive
                  ? "bg-surface-hover text-text-primary"
                  : "text-text-muted hover:text-text-primary",
              ].join(" ")}
            >
              {link.label}
            </Link>
          );
        })}
      </div>

      {/* Right: Theme toggle + Login Button */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          className="w-9 h-9 rounded-full flex items-center justify-center bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all duration-200 cursor-pointer"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>

        <Link
          to="/login"
          className="inline-flex items-center justify-center gap-2 bg-surface border border-border text-text-primary rounded-full px-5 py-2 text-sm font-medium no-underline transition-all duration-200 hover:bg-surface-hover hover:border-glow-purple/40 hover:shadow-[0_0_12px_rgba(176,38,255,0.2)] cursor-pointer select-none"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          Login
        </Link>
      </div>
    </nav>
  );
}
