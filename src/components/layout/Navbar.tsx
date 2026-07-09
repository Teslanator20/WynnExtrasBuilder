import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";
import { useProfileStore } from "../../store/profileStore";
import { SettingsModal } from "../settings/SettingsModal";
import { useBuildStore } from "../../store/buildStore";
import { useFavoritesStore } from "../../store/favoritesStore";

type NavChild = { to: string; label: string }
type NavEntry =
  | { to: string; label: string; children?: undefined }
  | { label: string; children: readonly NavChild[]; to?: undefined }

const NAV_ENTRIES: readonly NavEntry[] = [
  { to: "/builder", label: "Builder" },
  {
    label: "Tools",
    children: [
      { to: "/solver", label: "Solver" },
      { to: "/compare", label: "Compare" },
      { to: "/crafter", label: "Crafter" },
      { to: "/custom", label: "Custom Items" },
    ],
  },
  { to: "/atlas", label: "Items" },
  {
    label: "Loot",
    children: [
      { to: "/lootpool", label: "Loot Pool" },
      { to: "/gambits", label: "Gambits" },
      { to: "/leaderboard", label: "Leaderboard" },
      { to: "/twp", label: "TWP" },
    ],
  },
  {
    label: "Community",
    children: [
      { to: "/browse", label: "Browse Builds" },
      { to: "/library", label: "My Library" },
    ],
  },
  { to: "/profile", label: "Profile" },
];

function NavDropdown({
  entry,
  isActive,
}: {
  entry: Extract<NavEntry, { children: readonly NavChild[] }>
  isActive: (to: string) => boolean
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const groupActive = entry.children.some((c) => isActive(c.to));

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={[
          "flex items-center gap-1 px-3 py-1.5 text-sm rounded-full transition-all duration-200 whitespace-nowrap cursor-pointer",
          groupActive || open
            ? "bg-surface-hover text-text-primary"
            : "text-text-muted hover:text-text-primary",
        ].join(" ")}
      >
        {entry.label}
        <svg
          className="w-3 h-3 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full mt-2 min-w-44 rounded-xl border border-border py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
          style={{ background: "var(--dropdown-bg)", zIndex: "var(--z-dropdown)" }}
        >
          {entry.children.map((child) => (
            <Link
              key={child.to}
              to={child.to}
              role="menuitem"
              className={[
                "block px-4 py-2 text-sm no-underline transition-colors",
                isActive(child.to)
                  ? "text-text-primary bg-surface-hover"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface",
              ].join(" ")}
            >
              {child.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const username = useProfileStore((s) => s.username);
  const avatarUrl = useProfileStore((s) => s.avatarUrl);
  const isLoggedIn = useProfileStore((s) => s.isLoggedIn);
  const minecraftUsername = useProfileStore((s) => s.minecraftUsername);
  const displayAvatar = minecraftUsername
    ? `https://crafthead.net/helm/${minecraftUsername}/32`
    : avatarUrl;
  const isLanding = location.pathname === '/';
  // showNavDownload: true when navbar download button should be visible
  // - non-landing pages: always true
  // - landing page: true only when hero badge has scrolled out of view
  const [showNavDownload, setShowNavDownload] = useState(!isLanding);

  const syncNavDownloadVisibility = useCallback(() => {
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
  }, [isLanding])

  useEffect(() => {
    let cleanup: (() => void) | void
    queueMicrotask(() => {
      cleanup = syncNavDownloadVisibility()
    })
    return () => {
      if (cleanup) cleanup()
    }
  }, [syncNavDownloadVisibility]);

  const closeMobileMenu = useCallback(() => {
    setMenuOpen(false)
  }, [])

  // Close menu when route changes
  useEffect(() => {
    queueMicrotask(() => closeMobileMenu())
  }, [location.pathname, closeMobileMenu]);

  function isActive(to: string) {
    return location.pathname === to || location.pathname.startsWith(to + "/");
  }

  function handleNewBuild() {
    if (!isActive('/builder')) return
    const { equipment, buildName, classType, level, resetBuild } = useBuildStore.getState()
    const hasItems = Object.values(equipment).some(Boolean)
    if (hasItems) {
      const hash = window.location.hash.slice(1)
      if (hash) useFavoritesStore.getState().addRecentBuild({
        hash, name: buildName, classType, level,
      })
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
          <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(199, 125, 255,0.6)]" />
          <span className="text-lg font-bold text-text-primary">WynnExtras</span>
          <svg
            className="md:hidden w-3 h-3 text-text-muted transition-transform duration-200"
            style={{ transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </Link>
          <a
            href="https://discord.gg/jfe2c8S9z8"
            target="_blank"
            rel="noopener noreferrer"
            title="Join our Discord"
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-full border border-border bg-surface text-text-secondary hover:text-[#5865F2] hover:border-[#5865F2]/40 hover:bg-surface-hover transition-all duration-200"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
            </svg>
          </a>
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
            {NAV_ENTRIES.map((entry) =>
              entry.children ? (
                <NavDropdown key={entry.label} entry={entry} isActive={isActive} />
              ) : (
                <Link
                  key={entry.to}
                  to={entry.to}
                  onClick={entry.to === '/builder' ? (e: React.MouseEvent) => { handleNewBuild(); if (isActive(entry.to)) e.preventDefault() } : undefined}
                  className={[
                    "px-3 py-1.5 text-sm rounded-full transition-all duration-200 no-underline whitespace-nowrap",
                    isActive(entry.to)
                      ? "bg-surface-hover text-text-primary"
                      : "text-text-muted hover:text-text-primary",
                  ].join(" ")}
                >
                  {entry.label}
                </Link>
              )
            )}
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

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all duration-200 cursor-pointer"
            aria-label="Info"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </button>

          {isLoggedIn ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Open settings"
                className="inline-flex items-center gap-2 text-sm font-medium text-text-primary bg-surface border border-border rounded-full pl-2 pr-4 py-1.5 hover:border-glow-purple/30 hover:bg-surface-hover transition-all cursor-pointer"
              >
                {displayAvatar ? (
                  <img src={displayAvatar} alt={username ?? 'Account'} className={`w-6 h-6 object-cover ${minecraftUsername ? 'rounded' : 'rounded-full'}`} />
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
              className="hidden sm:inline-flex items-center justify-center gap-2 bg-surface border border-border text-text-primary rounded-full px-5 py-2 text-sm font-medium no-underline transition-all duration-200 hover:bg-surface-hover hover:border-glow-purple/40 hover:shadow-[0_0_12px_rgba(199, 125, 255,0.2)] cursor-pointer select-none"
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
        <div className="fixed top-16 left-0 right-0 z-[35] md:hidden border-b border-border mobile-menu-bg max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <div className="px-4 py-3 flex flex-col gap-1">
            <Link to="/" onClick={() => setMenuOpen(false)} className={["px-4 py-3 rounded-lg text-sm no-underline transition-colors", location.pathname === "/" ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary hover:bg-surface"].join(" ")}>
              Home
            </Link>
            {NAV_ENTRIES.map((entry) =>
              entry.children ? (
                <div key={entry.label}>
                  <div className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-text-dim select-none">
                    {entry.label}
                  </div>
                  {entry.children.map((child) => (
                    <Link
                      key={child.to}
                      to={child.to}
                      onClick={() => setMenuOpen(false)}
                      className={["block px-4 py-3 rounded-lg text-sm no-underline transition-colors", isActive(child.to) ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary hover:bg-surface"].join(" ")}
                    >
                      {child.label}
                    </Link>
                  ))}
                </div>
              ) : (
                <Link
                  key={entry.to}
                  to={entry.to}
                  onClick={(e) => { setMenuOpen(false); if (entry.to === '/builder') { handleNewBuild(); if (isActive(entry.to)) e.preventDefault() } }}
                  className={["px-4 py-3 rounded-lg text-sm no-underline transition-colors", isActive(entry.to) ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary hover:bg-surface"].join(" ")}
                >
                  {entry.label}
                </Link>
              )
            )}
            <a
              href="https://discord.gg/jfe2c8S9z8"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="px-4 py-3 rounded-lg text-sm no-underline text-text-muted hover:text-[#5865F2] hover:bg-surface transition-colors flex items-center gap-2"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
              </svg>
              Discord
            </a>
            <a
              href="https://modrinth.com/mod/wynnextras"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="px-4 py-3 rounded-lg text-sm no-underline text-text-muted hover:text-text-primary hover:bg-surface transition-colors flex items-center gap-2"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download WynnExtras
            </a>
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
