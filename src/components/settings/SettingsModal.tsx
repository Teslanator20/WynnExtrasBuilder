import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../ui/Modal'
import { useProfileStore } from '../../store/profileStore'
import { fetchPlayer } from '../../api/wynnApi'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      aria-checked={value}
      role="switch"
      className={`relative w-10 h-6 rounded-full transition-colors duration-200 cursor-pointer shrink-0 border ${
        value ? 'bg-glow-purple/50 border-glow-purple/50' : 'bg-white/10 border-white/15'
      }`}
    >
      <span
        className={`absolute top-0.5 w-[18px] h-[18px] rounded-full bg-white shadow transition-all duration-200 ${
          value ? 'left-[19px]' : 'left-0.5'
        }`}
      />
    </button>
  )
}

function SettingRow({ label, description, value, onChange }: {
  label: string; description: string; value: boolean; onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-border last:border-0">
      <div className="min-w-0">
        <div className="text-sm text-text-primary">{label}</div>
        <div className="text-xs text-text-muted mt-0.5">{description}</div>
      </div>
      <Toggle value={value} onChange={onChange} />
    </div>
  )
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const navigate = useNavigate()
  const username = useProfileStore((s) => s.username)
  const avatarUrl = useProfileStore((s) => s.avatarUrl)
  const logout = useProfileStore((s) => s.logout)
  const minecraftUsername = useProfileStore((s) => s.minecraftUsername)
  const syncMinecraftUsername = useProfileStore((s) => s.syncMinecraftUsername)
  const libraryPublic = useProfileStore((s) => s.libraryPublic)
  const setLibraryPublic = useProfileStore((s) => s.setLibraryPublic)
  const shareAspects = useProfileStore((s) => s.shareAspects)
  const setShareAspects = useProfileStore((s) => s.setShareAspects)

  const [mcInput, setMcInput] = useState('')
  const [linking, setLinking] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)

  async function handleLinkMinecraft() {
    const name = mcInput.trim()
    if (!name) return
    setLinking(true)
    setLinkError(null)
    try {
      const player = await fetchPlayer(name)
      await syncMinecraftUsername(player.username)
      setMcInput('')
    } catch (e) {
      setLinkError(e instanceof Error ? e.message : 'Player not found')
    } finally {
      setLinking(false)
    }
  }

  function handleLogout() {
    logout()
    onClose()
    navigate('/')
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Settings" size="md">
      <div className="flex flex-col gap-6">

        <section>
          <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-3">Account</h3>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {minecraftUsername ? (
                <img src={`https://crafthead.net/avatar/${minecraftUsername}/36`} alt={minecraftUsername} className="w-9 h-9 rounded object-cover shrink-0 border border-border" />
              ) : avatarUrl ? (
                <img src={avatarUrl} alt={username ?? 'avatar'} className="w-9 h-9 rounded-full object-cover shrink-0 border border-border" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-surface border border-border flex items-center justify-center shrink-0 text-text-muted text-sm font-bold">
                  {username?.[0]?.toUpperCase() ?? '?'}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-text-primary truncate">{username}</div>
                <div className="text-xs text-text-muted mt-0.5">Google account</div>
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

        <section>
          <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-3">Minecraft Account</h3>
          {minecraftUsername ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src={`https://crafthead.net/avatar/${minecraftUsername}/32`} alt={minecraftUsername} className="w-8 h-8 rounded object-cover border border-border shrink-0" />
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
                  disabled={linking || !mcInput.trim()}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                >
                  {linking ? 'Linking…' : 'Link'}
                </button>
              </div>
              {linkError && <p className="text-red-400 text-xs mt-2">{linkError}</p>}
            </div>
          )}
        </section>

        <section>
          <h3 className="text-[10px] text-text-muted uppercase tracking-wider mb-1">Privacy</h3>
          <div>
            <SettingRow label="Public Library" description="Allow other players to browse your saved builds" value={libraryPublic} onChange={setLibraryPublic} />
            <SettingRow label="Share Aspects" description="Show your equipped aspects on your public profile" value={shareAspects} onChange={setShareAspects} />
          </div>
        </section>

      </div>
    </Modal>
  )
}
