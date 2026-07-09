import { useMemo } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import type { EquipmentSlot, PowderAssignment } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import { getAtreeToggles, getAtreeSliders } from '../../calc/atreeEffects'
import { getPowderSpecialPowerIndex, getPowderSpecialForElement, getPowderSpecialDataForSource } from '../../data/powders'
import type { Element } from '../../data/items'
import { ELEMENT_COLORS } from '../../theme/elements'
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
        background: enabled ? activeColor : 'var(--color-surface)',
        border: enabled ? `1px solid ${activeBorder}` : '1px solid var(--color-border)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span
          className="text-[11px] font-medium truncate"
          style={{ color: enabled ? activeText : 'var(--color-text-muted)' }}
          title={label}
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

// Weapon specials that have a "Damage Boost" effect (toggleable buffs)
const WEAPON_BOOST_SPECIALS = ['Courage', 'Curse', 'Wind Prison'] as const

// Element order matching POWDER_SPECIAL_DATA indexing
const ELEM_ORDER: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']

interface ActiveSpecialInfo {
  element: Element
  powerIndex: number
  isWeapon: boolean
  specialName: string
  damageBoost?: number // the "Damage Boost" value at this power level (weapon only)
}

function getActiveSpecialsForBuffs(powders: Record<EquipmentSlot, PowderAssignment[]>, source?: import('../../store/dataStore').DataSource): ActiveSpecialInfo[] {
  const actives: ActiveSpecialInfo[] = []
  const seen = new Set<string>() // avoid duplicates per element/type
  for (const slot of EQUIPMENT_SLOTS) {
    const slotPowders = powders[slot]
    if (!slotPowders || slotPowders.length < 2) continue
    const byElement: Record<string, PowderAssignment[]> = {}
    for (const p of slotPowders) {
      ;(byElement[p.element] ??= []).push(p)
    }
    for (const [element, ps] of Object.entries(byElement) as [Element, PowderAssignment[]][]) {
      if (ps.length < 2) continue
      const sorted = ps.map(p => p.tier).sort((a, b) => b - a)
      const powerIdx = getPowderSpecialPowerIndex(sorted[0], sorted[1], source)
      if (powerIdx < 0) continue
      const isWeapon = slot === 'weapon'
      const specialData = getPowderSpecialForElement(element, source)
      if (!specialData) continue
      const name = isWeapon ? specialData.weaponName : specialData.armorName
      const key = `${name}-${isWeapon}`
      if (seen.has(key)) continue
      seen.add(key)
      // Find damage boost for weapon specials
      let damageBoost: number | undefined
      if (isWeapon) {
        const boostEffect = specialData.weaponEffects.find(e => e.label === 'Damage Boost')
        if (boostEffect) damageBoost = boostEffect.values[powerIdx]
      }
      actives.push({ element, powerIndex: powerIdx, isWeapon, specialName: name, damageBoost })
    }
  }
  return actives
}

export function BuffsPanel() {
  const source = useDataSource()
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

  // Powder special state
  const powders = useBuildStore((s) => s.powders)
  const powderSpecialToggles = useBuildStore((s) => s.powderSpecialToggles)
  const setPowderSpecialToggle = useBuildStore((s) => s.setPowderSpecialToggle)
  const armorPowderBoosts = useBuildStore((s) => s.armorPowderBoosts)
  const setArmorPowderBoost = useBuildStore((s) => s.setArmorPowderBoost)

  // Build active node objects from IDs
  const activeNodes = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes: import('../../data/atree').AbilityNode[] = (atreeData as Record<string, import('../../data/atree').AbilityNode[]>)[classKey] ?? []
    const nodeById = new Map(nodes.map(n => [n.id, n]))
    return activeAbilityNodes.flatMap(id => { const n = nodeById.get(id); return n ? [n] : [] })
  }, [classType, atreeData, activeAbilityNodes])

  const availableToggles = useMemo(() => getAtreeToggles(activeNodes), [activeNodes])
  const availableSliders = useMemo(() => getAtreeSliders(activeNodes), [activeNodes])

  // Detect active powder specials
  const activeSpecials = useMemo(() => getActiveSpecialsForBuffs(powders, source), [powders, source])
  const weaponBoostSpecials = useMemo(
    () => activeSpecials.filter(s => s.isWeapon && WEAPON_BOOST_SPECIALS.includes(s.specialName as typeof WEAPON_BOOST_SPECIALS[number])),
    [activeSpecials]
  )
  const armorSpecials = useMemo(
    () => activeSpecials.filter(s => !s.isWeapon),
    [activeSpecials]
  )

  const hasPowderSpecials = weaponBoostSpecials.length > 0 || armorSpecials.length > 0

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
      <div className={hasPowderSpecials || availableToggles.size > 0 || availableSliders.size > 0 ? 'mb-3' : ''}>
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

      {/* Powder Specials — weapon toggles + armor sliders */}
      {hasPowderSpecials && (
        <div className={availableToggles.size > 0 || availableSliders.size > 0 ? 'mb-3' : ''}>
          <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Powder Specials</div>
          <div className="flex flex-col gap-1.5">
            {/* Weapon special toggles (Courage, Curse, Wind Prison) */}
            {weaponBoostSpecials.map(s => {
              const color = ELEMENT_COLORS[s.element]
              const isOn = powderSpecialToggles[s.specialName] || false
              const powerLabel = `Lv${s.powerIndex + 1}`
              return (
                <BuffToggle
                  key={s.specialName}
                  label={`${s.specialName} (${powerLabel})`}
                  detail={`+${s.damageBoost}% dmg`}
                  enabled={isOn}
                  onToggle={() => setPowderSpecialToggle(s.specialName, !isOn)}
                  color={`${color}20`}
                  activeColor={`${color}20`}
                  activeBorder={`${color}77`}
                  activeText={color}
                />
              )
            })}
            {/* Armor special sliders — direct element damage boost % (matches WB: slider = eDamPct) */}
            {armorSpecials.map(s => {
              const color = ELEMENT_COLORS[s.element]
              const elemIdx = ELEM_ORDER.indexOf(s.element)
              const cap = getPowderSpecialDataForSource(source)[elemIdx].cap
              const val = armorPowderBoosts[s.element] ?? 0
              const elemName = s.element.charAt(0).toUpperCase() + s.element.slice(1)
              return (
                <div key={s.element} className="px-2 py-1.5 rounded" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-light)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] truncate" style={{ color }}>{s.specialName}</span>
                    <span className="text-[10px] font-mono" style={{ color: val > 0 ? color : 'var(--color-text-dim)' }}>
                      +{val}% {elemName} Dmg
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={cap}
                    step={1}
                    value={val}
                    onChange={(e) => setArmorPowderBoost(s.element, Number(e.target.value))}
                    className="w-full h-1"
                    style={{ accentColor: color }}
                  />
                </div>
              )
            })}
          </div>
        </div>
      )}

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
                    background: isOn ? 'rgba(80,200,120,0.15)' : 'var(--color-surface)',
                    border: isOn ? '1px solid rgba(80,200,120,0.45)' : '1px solid var(--color-surface-light)',
                  }}
                >
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: isOn ? '#55FF55' : 'var(--color-text-muted)' }}
                  >
                    {displayName}
                  </span>
                </button>
              )
            })}
            {[...availableSliders.entries()].map(([sliderName, info]) => {
              const val = atreeSliders[sliderName] ?? info.defaultVal
              return (
                <div key={sliderName} className="px-2 py-1.5 rounded" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-light)' }}>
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
                    className="w-full h-1 accent-glow-purple"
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
