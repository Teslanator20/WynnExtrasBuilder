// Solver boosts — buff toggles and guild tome mode selector

import { useSolverStore } from '../../store/solverStore'
import type { GuildTomeMode } from '../../calc/solverEngine'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'

interface BoostToggleProps {
  label: string
  detail: string
  enabled: boolean
  onToggle: () => void
  activeColor: string
  activeBorder: string
  activeText: string
}

function BoostToggle({ label, detail, enabled, onToggle, activeColor, activeBorder, activeText }: BoostToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left px-2 py-1.5 rounded cursor-pointer transition-all"
      style={{
        background: enabled ? activeColor : 'var(--color-surface)',
        border: enabled ? `1px solid ${activeBorder}` : '1px solid var(--color-border)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span
          className="text-[11px] font-medium truncate"
          style={{ color: enabled ? activeText : 'var(--color-text-muted)' }}
        >
          {label}
        </span>
        <span
          className="text-[9px] font-mono shrink-0"
          style={{ color: enabled ? activeText : 'var(--color-text-dim)' }}
        >
          {detail}
        </span>
      </div>
    </button>
  )
}

const GUILD_TOME_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'standard', label: 'Standard (+4 SP)' },
  { value: 'rainbow', label: 'Rainbow (+5 SP)' },
]

export function SolverBoosts() {
  const radianceEnabled = useSolverStore(s => s.radianceEnabled)
  const divineHonorEnabled = useSolverStore(s => s.divineHonorEnabled)
  const warScreamEnabled = useSolverStore(s => s.warScreamEnabled)
  const emboldCryEnabled = useSolverStore(s => s.emboldCryEnabled)
  const vengefulSpiritEnabled = useSolverStore(s => s.vengefulSpiritEnabled)
  const fortitudeEnabled = useSolverStore(s => s.fortitudeEnabled)
  const eldritchCallEnabled = useSolverStore(s => s.eldritchCallEnabled)
  const shineEnabled = useSolverStore(s => s.shineEnabled)
  const guildTomeMode = useSolverStore(s => s.guildTomeMode)
  const setBoost = useSolverStore(s => s.setBoost)
  const setGuildTomeMode = useSolverStore(s => s.setGuildTomeMode)

  return (
    <GlassCard padding="sm">
      <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">Boosts</h3>

      {/* Major IDs */}
      <div className="mb-2">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Major IDs</div>
        <div className="flex flex-col gap-1">
          <BoostToggle
            label="Radiance" detail="+20% all stats"
            enabled={radianceEnabled}
            onToggle={() => setBoost('radianceEnabled', !radianceEnabled)}
            activeColor="rgba(255,200,80,0.15)"
            activeBorder="rgba(255,200,80,0.45)"
            activeText="#FFCC55"
          />
          <BoostToggle
            label="Divine Honor" detail="+10% all stats"
            enabled={divineHonorEnabled}
            onToggle={() => setBoost('divineHonorEnabled', !divineHonorEnabled)}
            activeColor="rgba(180,140,255,0.15)"
            activeBorder="rgba(180,140,255,0.45)"
            activeText="#B88CFF"
          />
          <BoostToggle
            label="Shine" detail="+5% dmg"
            enabled={shineEnabled}
            onToggle={() => setBoost('shineEnabled', !shineEnabled)}
            activeColor="rgba(255,255,200,0.12)"
            activeBorder="rgba(255,255,200,0.4)"
            activeText="#FFFFC8"
          />
        </div>
      </div>

      {/* Party Buffs */}
      <div className="mb-2">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Party Buffs</div>
        <div className="flex flex-col gap-1">
          <BoostToggle
            label="War Scream" detail="+20% resistance"
            enabled={warScreamEnabled}
            onToggle={() => setBoost('warScreamEnabled', !warScreamEnabled)}
            activeColor="rgba(255,100,100,0.12)"
            activeBorder="rgba(255,100,100,0.4)"
            activeText="#FF7777"
          />
          <BoostToggle
            label="Emboldening Cry" detail="+8% dmg, +5% res"
            enabled={emboldCryEnabled}
            onToggle={() => setBoost('emboldCryEnabled', !emboldCryEnabled)}
            activeColor="rgba(255,150,50,0.12)"
            activeBorder="rgba(255,150,50,0.4)"
            activeText="#FF9933"
          />
          <BoostToggle
            label="Vengeful Spirit" detail="+20% dmg"
            enabled={vengefulSpiritEnabled}
            onToggle={() => setBoost('vengefulSpiritEnabled', !vengefulSpiritEnabled)}
            activeColor="rgba(100,200,255,0.12)"
            activeBorder="rgba(100,200,255,0.4)"
            activeText="#64C8FF"
          />
          <BoostToggle
            label="Fortitude" detail="+40% dmg"
            enabled={fortitudeEnabled}
            onToggle={() => setBoost('fortitudeEnabled', !fortitudeEnabled)}
            activeColor="rgba(100,255,180,0.12)"
            activeBorder="rgba(100,255,180,0.4)"
            activeText="#64FFB4"
          />
          <BoostToggle
            label="Eldritch Call" detail="-15% enemy res"
            enabled={eldritchCallEnabled}
            onToggle={() => setBoost('eldritchCallEnabled', !eldritchCallEnabled)}
            activeColor="rgba(150,50,255,0.12)"
            activeBorder="rgba(150,50,255,0.4)"
            activeText="#9632FF"
          />
        </div>
      </div>

      {/* Guild Tome */}
      <div>
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Guild Tome</div>
        <DarkSelect
          value={guildTomeMode}
          onChange={v => setGuildTomeMode(v as GuildTomeMode)}
          options={GUILD_TOME_OPTIONS}
        />
      </div>
    </GlassCard>
  )
}
