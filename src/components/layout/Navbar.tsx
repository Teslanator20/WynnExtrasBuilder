import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";
import { useProfileStore } from "../../store/profileStore";
import { SettingsModal } from "../settings/SettingsModal";
import { useBuildStore } from "../../store/buildStore";
import { useFavoritesStore } from "../../store/favoritesStore";

const navLinks = [
  { to: "/builder", label: "Builder" },
  { to: "/library", label: "Library" },
  { to: "/browse", label: "Browse" },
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
  const avatarUrl = useProfileStore((s) => s.avatarUrl);
  const isLoggedIn = useProfileStore((s) => s.isLoggedIn);
  const isLanding = location.pathname === '/';
  // showNavDownload: true when navbar download button should be visible
  // - non-landing pages: always true
  // - landing page: true only when hero badge has scrolled out of view
  const [showNavDownload, setShowNavDownload] = useState(!isLanding);

  useEffect(() => {
    if (!isLanding) { setShowNavDownload(true); return; }
    setShowNavDownload(false);
    const badge = document.querySelector('.hero-dl-badge');
    if (!badge) { setShowNavDownload(true); return; }
    const obs = new IntersectionObserver(
      ([entry]) => setShowNavDownload(!entry.isIntersecting),
      { threshold: 0, rootMargin: '-75px 0px 0px 0px' }
    );
    obs.observe(badge);
    return () => obs.disconnect();
  }, [isLanding]);

  // Close menu when route changes
  useEffect(() => { setMenuOpen(false) }, [location.pathname]);

  function isActive(to: string) {
    return location.pathname === to || location.pathname.startsWith(to + "/");
  }

  function handleBuilderClick(e: React.MouseEvent) {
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
      <nav className="navbar-root fixed top-0 left-0 right-0 z-40 border-b border-border h-16 px-4 flex items-center gap-4">
        {/* Logo + download */}
        <div className="flex items-center gap-3 shrink-0">
        <Link
          to="/"
          className="flex items-center gap-2 no-underline shrink-0"
          onClick={(e) => {
            if (window.innerWidth < 768) { e.preventDefault(); setMenuOpen((v) => !v); }
          }}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(176,38,255,0.6)]" />
          <span className="text-lg font-bold text-text-primary">WynnExtras</span>
          <svg
            className="md:hidden w-3 h-3 text-text-muted transition-transform duration-200"
            style={{ transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </Link>
          <motion.a
            href="https://modrinth.com/mod/wynnextras"
            target="_blank"
            rel="noopener noreferrer"
            animate={{ opacity: showNavDownload ? 1 : 0, y: showNavDownload ? 0 : 10, pointerEvents: showNavDownload ? 'auto' : 'none' }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-surface text-text-secondary text-xs font-medium no-underline hover:text-text-primary hover:border-glow-purple/40 hover:bg-surface-hover transition-colors duration-200"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download
          </motion.a>
        </div>

        {/* Nav pill */}
        <div className="hidden md:flex flex-1 justify-center min-w-0">
          <div className="flex items-center rounded-full border border-border bg-surface p-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={link.to === '/builder' ? handleBuilderClick : undefined}
                className={[
                  "px-3 py-1.5 text-sm rounded-full transition-all duration-200 no-underline whitespace-nowrap",
                  isActive(link.to) ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary",
                ].join(" ")}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Right */}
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

          {isLoggedIn ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Open settings"
                className="inline-flex items-center gap-2 text-sm font-medium text-text-primary bg-surface border border-border rounded-full pl-2 pr-4 py-1.5 hover:border-glow-purple/30 hover:bg-surface-hover transition-all cursor-pointer"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt={username ?? 'Account'} className="w-6 h-6 rounded-full object-cover" />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-glow-purple/20 flex items-center justify-center text-xs font-bold text-glow-purple">
                    {username ? username[0].toUpperCase() : '?'}
                  </span>
                )}
                {username ?? 'Account'}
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

      {/* Mobile dropdown */}
      {menuOpen && (
        <div className="fixed top-16 left-0 right-0 z-30 md:hidden border-b border-border" style={{ background: '#1a1025' }}>
          <div className="px-4 py-3 flex flex-col gap-1">
            <Link to="/" onClick={() => setMenuOpen(false)} className={["px-4 py-3 rounded-lg text-sm no-underline transition-colors", location.pathname === "/" ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary hover:bg-surface"].join(" ")}>
              Home
            </Link>
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={(e) => { setMenuOpen(false); if (link.to === '/builder') handleBuilderClick(e) }}
                className={["px-4 py-3 rounded-lg text-sm no-underline transition-colors", isActive(link.to) ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary hover:bg-surface"].join(" ")}
              >
                {link.label}
              </Link>
            ))}
            {isLoggedIn ? (
              <button
                onClick={() => { setSettingsOpen(true); setMenuOpen(false) }}
                className="px-4 py-3 rounded-lg text-sm text-text-muted hover:text-text-primary hover:bg-surface transition-colors text-left cursor-pointer sm:hidden"
              >
                Settings ({username ?? 'Account'})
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
