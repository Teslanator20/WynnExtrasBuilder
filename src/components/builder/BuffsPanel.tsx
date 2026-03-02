import { useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { getAtreeToggles, getAtreeSliders } from '../../calc/atreeEffects'
import { GlassCard } from '../ui/GlassCard'

interface BuffToggleProps {
  label: string
  detail: string
  enabled: boolean
  onToggle: () => void
  color: string
  activeColor: string
  activeBorder: string
  activeText: string
}

function BuffToggle({ label, detail, enabled, onToggle, activeColor, activeBorder, activeText }: BuffToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left px-2 py-1.5 rounded cursor-pointer transition-all"
      style={{
        background: enabled ? activeColor : 'rgba(255,255,255,0.03)',
        border: enabled ? `1px solid ${activeBorder}` : '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span
          className="text-[11px] font-medium truncate"
          style={{ color: enabled ? activeText : '#666' }}
          title={label}
        >
          {label}
        </span>
        <span
          className="text-[9px] font-mono shrink-0"
          style={{ color: enabled ? activeText : '#444' }}
        >
          {detail}
        </span>
      </div>
    </button>
  )
}

export function BuffsPanel() {
  const radianceEnabled = useBuildStore((s) => s.radianceEnabled)
  const divineHonorEnabled = useBuildStore((s) => s.divineHonorEnabled)
  const warScreamEnabled = useBuildStore((s) => s.warScreamEnabled)
  const emboldCryEnabled = useBuildStore((s) => s.emboldCryEnabled)
  const vengefulSpiritEnabled = useBuildStore((s) => s.vengefulSpiritEnabled)
  const fortitudeEnabled = useBuildStore((s) => s.fortitudeEnabled)
  const eldritchCallEnabled = useBuildStore((s) => s.eldritchCallEnabled)

  const setRadiance = useBuildStore((s) => s.setRadiance)
  const setDivineHonor = useBuildStore((s) => s.setDivineHonor)
  const setWarScream = useBuildStore((s) => s.setWarScream)
  const setEmboldCry = useBuildStore((s) => s.setEmboldCry)
  const setVengefulSpirit = useBuildStore((s) => s.setVengefulSpirit)
  const setFortitude = useBuildStore((s) => s.setFortitude)
  const setEldritchCall = useBuildStore((s) => s.setEldritchCall)

  const classType = useBuildStore((s) => s.classType)
  const activeAbilityNodes = useBuildStore((s) => s.activeAbilityNodes)
  const atreeToggles = useBuildStore((s) => s.atreeToggles)
  const atreeSliders = useBuildStore((s) => s.atreeSliders)
  const setAtreeToggle = useBuildStore((s) => s.setAtreeToggle)
  const setAtreeSlider = useBuildStore((s) => s.setAtreeSlider)
  const atreeData = useDataStore((s) => s.atreeData)

  // Build active node objects from IDs
  const activeNodes = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes: import('../../data/atree').AbilityNode[] = (atreeData as Record<string, import('../../data/atree').AbilityNode[]>)[classKey] ?? []
    const nodeById = new Map(nodes.map(n => [n.id, n]))
    return activeAbilityNodes.flatMap(id => { const n = nodeById.get(id); return n ? [n] : [] })
  }, [classType, atreeData, activeAbilityNodes])

  const availableToggles = useMemo(() => getAtreeToggles(activeNodes), [activeNodes])
  const availableSliders = useMemo(() => getAtreeSliders(activeNodes), [activeNodes])

  return (
    <GlassCard padding="sm">
      <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">Active Buffs</h3>

      {/* Major IDs (own character) */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Major IDs</div>
        <div className="flex flex-col gap-1">
          <BuffToggle
            label="Radiance"
            detail="+20% all stats"
            enabled={radianceEnabled}
            onToggle={() => setRadiance(!radianceEnabled)}
            color="rgba(255,200,80,0.15)"
            activeColor="rgba(255,200,80,0.15)"
            activeBorder="rgba(255,200,80,0.45)"
            activeText="#FFCC55"
          />
          <BuffToggle
            label="Divine Honor"
            detail="+10% all stats"
            enabled={divineHonorEnabled}
            onToggle={() => setDivineHonor(!divineHonorEnabled)}
            color="rgba(180,140,255,0.15)"
            activeColor="rgba(180,140,255,0.15)"
            activeBorder="rgba(180,140,255,0.45)"
            activeText="#B88CFF"
          />
        </div>
      </div>

      {/* Warrior party buffs */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Warrior</div>
        <div className="flex flex-col gap-1">
          <BuffToggle
            label="War Scream"
            detail="+20% resistance"
            enabled={warScreamEnabled}
            onToggle={() => setWarScream(!warScreamEnabled)}
            color="rgba(255,100,100,0.12)"
            activeColor="rgba(255,100,100,0.12)"
            activeBorder="rgba(255,100,100,0.4)"
            activeText="#FF7777"
          />
          <BuffToggle
            label="Emboldening Cry"
            detail="+8% dmg, +5% res"
            enabled={emboldCryEnabled}
            onToggle={() => setEmboldCry(!emboldCryEnabled)}
            color="rgba(255,150,50,0.12)"
            activeColor="rgba(255,150,50,0.12)"
            activeBorder="rgba(255,150,50,0.4)"
            activeText="#FF9933"
          />
        </div>
      </div>

      {/* Shaman party buffs */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Shaman</div>
        <div className="flex flex-col gap-1">
          <BuffToggle
            label="Vengeful Spirit"
            detail="+20% dmg to allies"
            enabled={vengefulSpiritEnabled}
            onToggle={() => setVengefulSpirit(!vengefulSpiritEnabled)}
            color="rgba(100,200,255,0.12)"
            activeColor="rgba(100,200,255,0.12)"
            activeBorder="rgba(100,200,255,0.4)"
            activeText="#64C8FF"
          />
          <BuffToggle
            label="Eldritch Call"
            detail="-15% enemy resistance"
            enabled={eldritchCallEnabled}
            onToggle={() => setEldritchCall(!eldritchCallEnabled)}
            color="rgba(150,50,255,0.12)"
            activeColor="rgba(150,50,255,0.12)"
            activeBorder="rgba(150,50,255,0.4)"
            activeText="#9632FF"
          />
        </div>
      </div>

      {/* Mage party buffs */}
      <div className={availableToggles.size > 0 || availableSliders.size > 0 ? 'mb-3' : ''}>
        <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Mage</div>
        <div className="flex flex-col gap-1">
          <BuffToggle
            label="Fortitude"
            detail="+40% dmg to allies"
            enabled={fortitudeEnabled}
            onToggle={() => setFortitude(!fortitudeEnabled)}
            color="rgba(100,255,180,0.12)"
            activeColor="rgba(100,255,180,0.12)"
            activeBorder="rgba(100,255,180,0.4)"
            activeText="#64FFB4"
          />
        </div>
      </div>

      {/* Ability tree toggles & sliders — only shown when active nodes provide them */}
      {(availableToggles.size > 0 || availableSliders.size > 0) && (
        <div>
          <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Ability Tree</div>
          <div className="flex flex-col gap-1.5">
            {[...availableToggles.entries()].map(([toggleName, displayName]) => {
              const isOn = atreeToggles[toggleName] || false
              return (
                <button
                  key={toggleName}
                  type="button"
                  onClick={() => setAtreeToggle(toggleName, !isOn)}
                  className="w-full text-left px-2 py-1.5 rounded cursor-pointer transition-all"
                  style={{
                    background: isOn ? 'rgba(80,200,120,0.15)' : 'rgba(255,255,255,0.03)',
                    border: isOn ? '1px solid rgba(80,200,120,0.45)' : '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: isOn ? '#55FF55' : '#666' }}
                  >
                    {displayName}
                  </span>
                </button>
              )
            })}
            {[...availableSliders.entries()].map(([sliderName, info]) => {
              const val = atreeSliders[sliderName] ?? info.defaultVal
              return (
                <div key={sliderName} className="px-2 py-1.5 rounded" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-text-secondary truncate">{sliderName}</span>
                    <span className="text-[10px] font-mono text-text-muted">{val}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={info.max}
                    step={info.step || 1}
                    value={val}
                    onChange={(e) => setAtreeSlider(sliderName, Number(e.target.value))}
                    className="w-full h-1 accent-purple-500"
                  />
                </div>
              )
            })}
          </div>
        </div>
      )}
    </GlassCard>
  )
}
