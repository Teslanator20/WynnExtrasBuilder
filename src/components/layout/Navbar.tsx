import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";
import { useProfileStore } from "../../store/profileStore";
import { SettingsModal } from "../settings/SettingsModal";
import { useBuildStore } from "../../store/buildStore";
import { useFavoritesStore } from "../../store/favoritesStore";

const navLinks = [
  { to: "/builder", label: "Builder" },
  { to: "/library", label: "Library" },
  { to: "/lootpool", label: "Loot Pool" },
  { to: "/crafter", label: "Crafter" },
  { to: "/profile", label: "Profile" },
  { to: "/gambits", label: "Gambits" },
  { to: "/atlas", label: "Atlas" },
  { to: "/custom", label: "Custom" },
] as const;

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const username = useProfileStore((s) => s.username);
  const isLoggedIn = useProfileStore((s) => s.isLoggedIn);
  const logout = useProfileStore((s) => s.logout);

  // Close menu when route changes
  useEffect(() => { setMenuOpen(false) }, [location.pathname]);

  function isActive(to: string) {
    return location.pathname === to || location.pathname.startsWith(to + "/");
  }

  function handleBuilderClick(e: React.MouseEvent) {
    // Only intercept if already on the builder (so we're starting a new build)
    if (!isActive('/builder')) return
    e.preventDefault()
    const { equipment, buildName, classType, level, resetBuild } = useBuildStore.getState()
    const hasItems = Object.values(equipment).some(Boolean)
    if (hasItems) {
      const hash = window.location.hash.slice(1)
      if (hash) useFavoritesStore.getState().addRecentBuild({ hash, name: buildName, classType, level })
    }
    resetBuild()
    navigate('/builder')
  }

  return (
    <>
      <nav
        className="fixed top-0 left-0 right-0 z-40 border-b border-border h-16 px-4 flex items-center gap-4"
        style={{ background: 'rgba(18, 8, 31, 0.75)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }}
      >
        {/* Left: Logo — navigates on desktop, toggles menu on mobile */}
        <Link
          to="/"
          className="flex items-center gap-2 no-underline shrink-0"
          onClick={(e) => {
            if (window.innerWidth < 768) {
              e.preventDefault();
              setMenuOpen((v) => !v);
            }
          }}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(176,38,255,0.6)]" />
          <span className="text-lg font-bold text-text-primary">WynnPalace</span>
          {/* Chevron (mobile only) */}
          <svg
            className="md:hidden w-3 h-3 text-text-muted transition-transform duration-200"
            style={{ transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </Link>

        {/* Center: Nav pill (desktop only) — flex-1 so it fills available space and we center within */}
        <div className="hidden md:flex flex-1 justify-center min-w-0">
          <div className="flex items-center rounded-full border border-border bg-surface p-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={link.to === '/builder' ? handleBuilderClick : undefined}
                className={[
                  "px-3 py-1.5 text-sm rounded-full transition-all duration-200 no-underline whitespace-nowrap",
                  isActive(link.to)
                    ? "bg-surface-hover text-text-primary"
                    : "text-text-muted hover:text-text-primary",
                ].join(" ")}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Right: Theme toggle + Profile/Login */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggle}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all duration-200 cursor-pointer"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          {isLoggedIn && username ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Open settings"
                className="text-sm font-medium text-text-primary bg-surface border border-border rounded-full px-4 py-2 hover:border-glow-purple/30 hover:bg-surface-hover transition-all cursor-pointer"
              >
                {username}
              </button>
              <button
                onClick={() => { logout(); navigate('/') }}
                className="text-xs text-text-muted hover:text-text-primary bg-surface border border-border rounded-full px-3 py-2 transition-all hover:bg-surface-hover cursor-pointer"
              >
                Log out
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              state={{ from: location.pathname }}
              className="hidden sm:inline-flex items-center justify-center gap-2 bg-surface border border-border text-text-primary rounded-full px-5 py-2 text-sm font-medium no-underline transition-all duration-200 hover:bg-surface-hover hover:border-glow-purple/40 hover:shadow-[0_0_12px_rgba(176,38,255,0.2)] cursor-pointer select-none"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              Login
            </Link>
          )}
        </div>
      </nav>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Mobile dropdown menu */}
      {menuOpen && (
        <div
          className="fixed top-16 left-0 right-0 z-30 md:hidden border-b border-border"
          style={{ background: '#1a1025' }}
        >
          <div className="px-4 py-3 flex flex-col gap-1">
            {/* Home link in mobile menu */}
            <Link
              to="/"
              onClick={() => setMenuOpen(false)}
              className={[
                "px-4 py-3 rounded-lg text-sm no-underline transition-colors",
                location.pathname === "/"
                  ? "bg-surface-hover text-text-primary"
                  : "text-text-muted hover:text-text-primary hover:bg-surface",
              ].join(" ")}
            >
              Home
            </Link>
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={(e) => { setMenuOpen(false); if (link.to === '/builder') handleBuilderClick(e) }}
                className={[
                  "px-4 py-3 rounded-lg text-sm no-underline transition-colors",
                  isActive(link.to)
                    ? "bg-surface-hover text-text-primary"
                    : "text-text-muted hover:text-text-primary hover:bg-surface",
                ].join(" ")}
              >
                {link.label}
              </Link>
            ))}
            {isLoggedIn && username ? (
              <button
                onClick={() => { logout(); setMenuOpen(false); navigate('/') }}
                className="px-4 py-3 rounded-lg text-sm text-text-muted hover:text-red-400 hover:bg-surface transition-colors text-left cursor-pointer sm:hidden"
              >
                Log out ({username})
              </button>
            ) : (
              <Link
                to="/login"
                state={{ from: location.pathname }}
                onClick={() => setMenuOpen(false)}
                className="px-4 py-3 rounded-lg text-sm no-underline text-text-muted hover:text-text-primary hover:bg-surface transition-colors sm:hidden"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
