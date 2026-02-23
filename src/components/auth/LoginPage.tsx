import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "../../lib/supabase";

export function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  }

  async function handleGoogleSignIn() {
    setLoading(true);
    // Debug: show what Supabase URL is configured
    const sbUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    if (!sbUrl) {
      showToast("❌ VITE_SUPABASE_URL not set — check Vercel env vars");
      setLoading(false);
      return;
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      showToast(`Error: ${error.message}`);
      setLoading(false);
      return;
    }
    if (data?.url) {
      // Debug: show where we're redirecting
      try {
        const u = new URL(data.url);
        showToast(`→ ${u.hostname}`);
      } catch {}
      setTimeout(() => { window.location.href = data.url; }, 1200);
    } else {
      showToast("No redirect URL returned from Supabase");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6 py-12 relative overflow-hidden">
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

      <motion.div
        className="glass-strong rounded-2xl w-full max-w-md relative z-10"
        style={{ boxShadow: "var(--shadow-glow-md)" }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <div className="p-8">
          <div className="text-center mb-8">
            <div className="flex items-center justify-center gap-2 mb-3">
              <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(176,38,255,0.6)]" />
              <span className="text-lg font-bold text-text-primary">WynnExtras</span>
            </div>
            <h1 className="text-2xl font-bold text-text-primary">Welcome</h1>
            <p className="text-sm text-text-muted mt-1.5">
              Sign in to save builds and sync your favorites across devices
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-3 rounded-full border border-border bg-transparent text-text-primary text-sm py-3 transition-all duration-200 cursor-pointer hover:border-glow-purple/50 hover:shadow-[0_0_20px_rgba(176,38,255,0.3)] active:border-glow-purple/70 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
              <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
              <path fill="#FBBC05" d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"/>
              <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z"/>
            </svg>
            {loading ? "Redirecting…" : "Continue with Google"}
          </button>

          <p className="text-center text-xs text-text-dim mt-6">
            By signing in you agree to save your build data in the cloud.
          </p>
        </div>
      </motion.div>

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
