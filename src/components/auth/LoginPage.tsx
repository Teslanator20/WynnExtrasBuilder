import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "../../lib/supabase";

export function LoginPage() {
  const [oauthLoading, setOauthLoading] = useState<"google" | "discord" | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok?: boolean } | null>(null);

  function showToast(msg: string, ok = false) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  }

  async function handleOAuth(provider: "google" | "discord") {
    setOauthLoading(provider);
    if (provider === 'discord') {
      // Route through our edge function to strip the 'email' scope
      // that Supabase GoTrue always adds (no config to disable it).
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
      window.location.href = `${supabaseUrl}/functions/v1/discord-auth?redirect_to=${encodeURIComponent(window.location.origin)}`
      return
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    });
    if (error) { showToast(error.message); setOauthLoading(null); return; }
    if (data?.url) window.location.href = data.url;
    else { showToast("Could not get sign-in URL — check Supabase config"); setOauthLoading(null); }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6 py-12 relative overflow-hidden">
      {/* bg glow */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 pointer-events-none"
        style={{
          width: "480px", height: "480px", borderRadius: "50%",
          background: "radial-gradient(circle, rgba(199, 125, 255,0.10) 0%, rgba(199, 125, 255,0.03) 50%, transparent 70%)",
          filter: "blur(80px)",
        }}
      />

      <motion.div
        className="glass-strong rounded-2xl w-full max-w-sm relative z-10"
        style={{ boxShadow: "var(--shadow-glow-md)" }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <div className="p-8">
          {/* header */}
          <div className="text-center mb-7">
            <div className="flex items-center justify-center gap-2 mb-3">
              <span className="w-2.5 h-2.5 rounded-full bg-glow-purple shadow-[0_0_8px_rgba(199, 125, 255,0.6)]" />
              <span className="text-lg font-bold text-text-primary">WynnExtras</span>
            </div>
            <h1 className="text-2xl font-bold text-text-primary">Welcome</h1>
            <p className="text-sm text-text-muted mt-1.5">
              Sign in to save builds and sync your favorites across devices
            </p>
          </div>

          {/* OAuth buttons */}
          <div className="flex flex-col gap-3">
            <OAuthButton
              onClick={() => handleOAuth("google")}
              loading={oauthLoading === "google"}
              disabled={oauthLoading !== null}
              icon={
                <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true">
                  <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
                  <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
                  <path fill="#FBBC05" d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"/>
                  <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z"/>
                </svg>
              }
              label="Continue with Google"
            />
            <OAuthButton
              onClick={() => handleOAuth("discord")}
              loading={oauthLoading === "discord"}
              disabled={oauthLoading !== null}
              icon={
                <svg width="18" height="14" viewBox="0 0 24 18" fill="none" aria-hidden="true">
                  <path d="M20.317 1.492a19.84 19.84 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.566 18.566 0 0 0-5.487 0 12.36 12.36 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 1.492a.07.07 0 0 0-.032.027C.533 6.093-.32 10.555.099 14.961a.08.08 0 0 0 .031.055 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.442a.061.061 0 0 0-.031-.03zM8.02 12.278c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" fill="#5865F2"/>
                </svg>
              }
              label="Continue with Discord"
            />
          </div>

        </div>
      </motion.div>

      {/* toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className={`fixed bottom-8 left-1/2 z-50 glass-strong rounded-full px-6 py-3 text-sm shadow-glow-md ${toast.ok ? "text-emerald-400" : "text-text-primary"}`}
            initial={{ opacity: 0, y: 20, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 20, x: "-50%" }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function OAuthButton({
  onClick, loading, disabled, icon, label,
}: {
  onClick: () => void;
  loading: boolean;
  disabled: boolean;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex-1 inline-flex items-center justify-center gap-2.5 rounded-full border border-border bg-transparent text-text-primary text-sm py-2.5 transition-all duration-200 cursor-pointer hover:border-glow-purple/40 hover:bg-white/[0.03] hover:shadow-[0_0_16px_rgba(199, 125, 255,0.15)] disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {loading ? (
        <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
        </svg>
      ) : icon}
      {label}
    </button>
  );
}
