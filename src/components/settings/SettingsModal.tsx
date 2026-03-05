import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../ui/Modal'
import { useProfileStore } from '../../store/profileStore'
import { supabase } from '../../lib/supabase'
import { CHANGELOG } from '../../data/changelog'

type SettingsTab = 'account' | 'credits' | 'changelog'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
}

const PROVIDER_LABELS: Record<string, string> = {
  google: 'Google',
  discord: 'Discord',
}

const LINKABLE_PROVIDERS = ['google', 'discord'] as const

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const navigate = useNavigate()
  const isLoggedIn = useProfileStore((s) => s.isLoggedIn)
  const username = useProfileStore((s) => s.username)
  const avatarUrl = useProfileStore((s) => s.avatarUrl)
  const providers = useProfileStore((s) => s.providers)
  const logout = useProfileStore((s) => s.logout)
  const minecraftUsername = useProfileStore((s) => s.minecraftUsername)
  const syncMinecraftUsername = useProfileStore((s) => s.syncMinecraftUsername)

  const [activeTab, setActiveTab] = useState<SettingsTab>('account')
  const [mcInput, setMcInput] = useState('')
  const [linkingProvider, setLinkingProvider] = useState<string | null>(null)

  async function handleLinkMinecraft() {
    const name = mcInput.trim()
    if (!name) return
    await syncMinecraftUsername(name)
    setMcInput('')
  }

  function handleLogout() {
    logout()
    onClose()
    navigate('/')
  }

  async function handleLinkProvider(provider: 'google' | 'discord') {
    setLinkingProvider(provider)
    try {
      await supabase.auth.linkIdentity({
        provider,
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          ...(provider === 'discord' && { scopes: 'identify' }),
        },
      })
    } catch {
      setLinkingProvider(null)
    }
  }

  const tabs: { key: SettingsTab; label: string }[] = [
    { key: 'account', label: 'Account' },
    { key: 'credits', label: 'Credits' },
    { key: 'changelog', label: 'Changelog' },
  ]

  const unlinkedProviders = LINKABLE_PROVIDERS.filter((p) => !providers.includes(p))

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Settings" size="md">
      <div className="flex flex-col gap-6">

        {/* Tab bar */}
        <div className="flex gap-1 bg-surface/50 rounded-lg p-0.5">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 text-xs font-medium py-1.5 rounded-md transition-all cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-surface text-text-primary shadow-sm'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Account tab */}
        {activeTab === 'account' && (
          <>
            {!isLoggedIn ? (
              <section>
                <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-3">Account</h3>
                <p className="text-xs text-text-secondary mb-3">Sign in to sync builds, save favorites, and link your Minecraft account.</p>
                <button
                  type="button"
                  onClick={() => { onClose(); navigate('/login') }}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-glow-purple border-0 text-white hover:bg-glow-purple/80 transition-colors cursor-pointer"
                >
                  Sign in
                </button>
              </section>
            ) : (
              <>
                <section>
                  <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-3">Account</h3>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {minecraftUsername ? (
                        <img src={`https://crafthead.net/helm/${minecraftUsername}/36`} alt={minecraftUsername} className="w-9 h-9 rounded object-cover shrink-0 border border-border" />
                      ) : avatarUrl ? (
                        <img src={avatarUrl} alt={username ?? 'avatar'} className="w-9 h-9 rounded-full object-cover shrink-0 border border-border" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-surface border border-border flex items-center justify-center shrink-0 text-text-muted text-sm font-bold">
                          {username?.[0]?.toUpperCase() ?? '?'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-text-primary truncate">{username}</div>
                        <div className="flex items-center gap-1.5 mt-1">
                          {providers.map((p) => (
                            <span
                              key={p}
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-glow-purple/15 text-glow-purple border border-glow-purple/20"
                            >
                              {PROVIDER_LABELS[p] ?? p}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-xs text-text-muted hover:text-red-400 bg-surface border border-border hover:border-red-400/30 rounded-full px-3 py-1.5 transition-all cursor-pointer shrink-0"
                    >
                      Log out
                    </button>
                  </div>
                </section>

                {/* Link additional providers */}
                {unlinkedProviders.length > 0 && (
                  <section>
                    <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-3">Link Accounts</h3>
                    <div className="flex gap-2">
                      {unlinkedProviders.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => handleLinkProvider(p)}
                          disabled={linkingProvider === p}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-surface border border-border hover:border-glow-purple/40 text-text-secondary hover:text-text-primary transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {linkingProvider === p ? 'Linking...' : `Link ${PROVIDER_LABELS[p]}`}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {isLoggedIn && (
              <section>
                <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-3">Minecraft Account</h3>
                {minecraftUsername ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img src={`https://crafthead.net/helm/${minecraftUsername}/32`} alt={minecraftUsername} className="w-8 h-8 rounded object-cover border border-border shrink-0" />
                      <div>
                        <div className="text-sm font-semibold text-text-primary">{minecraftUsername}</div>
                        <div className="text-xs text-text-muted mt-0.5">Linked Minecraft account</div>
                      </div>
                    </div>
                    <button type="button" onClick={() => syncMinecraftUsername(null)} className="text-xs text-text-muted hover:text-red-400 transition-colors cursor-pointer">
                      Unlink
                    </button>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs text-text-muted mb-3">
                      Link your Minecraft account to enable loot pool tracking and aspect progression.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={mcInput}
                        onChange={(e) => setMcInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleLinkMinecraft() }}
                        placeholder="Minecraft username..."
                        className="flex-1 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 focus:shadow-[0_0_0_2px_rgba(176,38,255,0.15)] transition-all placeholder-text-muted"
                      />
                      <button
                        type="button"
                        onClick={handleLinkMinecraft}
                        disabled={!mcInput.trim()}
                        className="px-4 py-1.5 rounded-lg text-xs font-medium bg-glow-purple border-0 text-white hover:bg-glow-purple/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                      >
                        Link
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* Credits tab */}
        {activeTab === 'credits' && (
          <div className="flex flex-col gap-5">
            <section>
              <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-2">Calculations</h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                All damage, EHP, and stat calculations are based on{' '}
                <a
                  href="https://wynnbuilder.github.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-glow-purple hover:underline"
                >
                  WynnBuilder
                </a>{' '}
                by hppeng.
              </p>
            </section>

            <section>
              <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-2">Contributors</h3>
              <div className="flex flex-col gap-3">
                <div>
                  <a
                    href="https://github.com/Teslanator20"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-glow-purple hover:underline"
                  >
                    Teslanator20
                  </a>
                  <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                    Core development.
                  </p>
                </div>
                <div>
                  <a
                    href="https://github.com/OneNoted"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-glow-purple hover:underline"
                  >
                    OneNoted
                  </a>
                  <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                    Visual improvements and bug fixes.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Changelog tab */}
        {activeTab === 'changelog' && (
          <div className="flex flex-col gap-4 max-h-[50vh] overflow-y-auto pr-1">
            {CHANGELOG.map((entry) => (
              <div key={entry.version} className="border border-border rounded-lg p-3">
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-xs font-semibold text-text-primary">v{entry.version}</span>
                  <span className="text-[10px] text-text-muted">{entry.date}</span>
                </div>
                <ul className="flex flex-col gap-1">
                  {entry.changes.map((change, i) => (
                    <li key={i} className="text-xs text-text-secondary flex gap-1.5">
                      <span className="text-text-muted shrink-0">-</span>
                      <span>{change}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

      </div>
    </Modal>
  )
}
