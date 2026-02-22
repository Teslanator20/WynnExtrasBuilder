import { useState, type FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useProfileStore } from "../../store/profileStore";

type View = "login" | "register";

export function LoginPage() {
  const [view, setView] = useState<View>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const login = useProfileStore((s) => s.login);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const name = username.trim();
    if (!name) { showToast("Please enter a username"); return; }
    if (!password) { showToast("Please enter a password"); return; }
    if (view === "register" && password !== confirmPassword) {
      showToast("Passwords don't match");
      return;
    }
    login(name);
    navigate(from, { replace: true });
  }

  function handleSocialClick(provider: string) {
    showToast(`${provider} sign-in coming soon!`);
  }

  function toggleView() {
    setView(view === "login" ? "register" : "login");
    setUsername("");
    setPassword("");
    setConfirmPassword("");
  }

  const inputClasses = [
    "w-full rounded-lg text-sm text-text-primary bg-surface",
    "border border-border",
    "placeholder-text-muted",
    "transition-all duration-200 ease-out",
    "outline-none",
    "focus:border-glow-purple/50 focus:shadow-[0_0_0_2px_rgba(176,38,255,0.3)]",
    "px-4 py-2.5",
  ].join(" ");

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6 py-12 relative overflow-hidden">
      {/* Background glow orb */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 animate-pulse-glow pointer-events-none"
        style={{
          width: "420px",
          height: "420px",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(176, 38, 255, 0.12) 0%, rgba(176, 38, 255, 0.04) 40%, transparent 70%)",
          filter: "blur(80px)",
        }}
      />

      {/* Glass card */}
      <motion.div
        className="glass-strong rounded-2xl w-full max-w-md relative z-10"
        style={{ boxShadow: "var(--shadow-glow-md)" }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <div className="p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex items-center justify-center gap-2 mb-3">
              <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(176,38,255,0.6)]" />
              <span className="text-lg font-bold text-text-primary">WynnExtras</span>
            </div>
            <h1 className="text-2xl font-bold text-text-primary">
              {view === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-sm text-text-muted mt-1.5">
              {view === "login"
                ? "Sign in to save your builds and favorites"
                : "Get started with WynnExtras for free"}
            </p>
          </div>

          {/* Social buttons */}
          <div className="flex gap-3 mb-6">
            <button
              type="button"
              onClick={() => handleSocialClick("Google")}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-border bg-transparent text-text-primary text-sm py-2.5 transition-all duration-200 cursor-pointer hover:border-glow-purple/50 hover:shadow-[0_0_20px_rgba(176,38,255,0.3)] active:border-glow-purple/70"
            >
              <span className="font-bold text-base" style={{ fontFamily: "sans-serif" }}>G</span>
              <span>Google</span>
            </button>
            <button
              type="button"
              onClick={() => handleSocialClick("Apple")}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-border bg-transparent text-text-primary text-sm py-2.5 transition-all duration-200 cursor-pointer hover:border-glow-purple/50 hover:shadow-[0_0_20px_rgba(176,38,255,0.3)] active:border-glow-purple/70"
            >
              <span className="font-bold text-base"></span>
              <span>Apple</span>
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 mb-6">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-text-dim">or continue with</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          {/* Form */}
          <AnimatePresence mode="wait">
            <motion.form
              key={view}
              onSubmit={handleSubmit}
              initial={{ opacity: 0, x: view === "login" ? -12 : 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: view === "login" ? 12 : -12 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="space-y-4"
            >
              {/* Username */}
              <div>
                <label htmlFor="username" className="block text-xs text-text-secondary mb-1.5">
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Your Username"
                  className={inputClasses}
                />
              </div>

              {/* Password */}
              <div>
                <label htmlFor="password" className="block text-xs text-text-secondary mb-1.5">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={inputClasses}
                />
              </div>

              {/* Confirm password (register only) */}
              {view === "register" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <label htmlFor="confirm-password" className="block text-xs text-text-secondary mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className={inputClasses}
                  />
                </motion.div>
              )}

              {/* Submit button */}
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center bg-glow-purple text-white rounded-full px-6 py-2.5 text-sm font-medium transition-all duration-200 cursor-pointer hover:bg-glow-purple/90 hover:scale-[1.01] active:bg-glow-purple/80 mt-2"
              >
                {view === "login" ? "Sign In" : "Create Account"}
              </button>
            </motion.form>
          </AnimatePresence>

          {/* Toggle view link */}
          <p className="text-center text-sm text-text-muted mt-6">
            {view === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={toggleView}
              className="text-glow-purple hover:text-glow-pink transition-colors duration-200 cursor-pointer bg-transparent border-none font-medium"
            >
              {view === "login" ? "Create one" : "Sign in"}
            </button>
          </p>
        </div>
      </motion.div>

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className="fixed bottom-8 left-1/2 z-50 glass-strong rounded-full px-6 py-3 text-sm text-text-primary shadow-glow-md"
            initial={{ opacity: 0, y: 20, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 20, x: "-50%" }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
