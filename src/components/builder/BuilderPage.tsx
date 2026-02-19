import { useBuildStore } from '../../store/buildStore'
import { useLoadData } from '../../data/useLoadData'
import { EquipmentGrid } from './EquipmentGrid'
import { SkillPointPanel } from './SkillPointPanel'
import { StatDisplay } from './StatDisplay'
import { SpellDisplay } from './SpellDisplay'
import { PowderSelector } from './PowderSelector'
import { TomePanel } from './TomePanel'
import { AspectPanel } from './AspectPanel'
import { ItemSetBonuses } from './ItemSetBonuses'
import { BuildShareBar } from './BuildShareBar'
import { AbilityTree } from './AbilityTree'
import type { ClassType } from '../../data/items'

const CLASSES: { type: ClassType; label: string }[] = [
  { type: 'warrior', label: 'Warrior' },
  { type: 'archer', label: 'Archer' },
  { type: 'mage', label: 'Mage' },
  { type: 'assassin', label: 'Assassin' },
  { type: 'shaman', label: 'Shaman' },
]

export function BuilderPage() {
  const { isLoading, error } = useLoadData()
  const classType = useBuildStore((s) => s.classType)
  const setClass = useBuildStore((s) => s.setClass)
  const level = useBuildStore((s) => s.level)
  const setLevel = useBuildStore((s) => s.setLevel)
  const equipment = useBuildStore((s) => s.equipment)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-glow-purple border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-text-muted text-sm">Loading item database...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center glass rounded-xl p-8 max-w-md">
          <p className="text-error text-lg font-semibold mb-2">Failed to load data</p>
          <p className="text-text-muted text-sm">{error}</p>
        </div>
      </div>
    )
  }

  // Check which equipment slots have powder-capable items
  const slotsWithPowders = (['helmet', 'chestplate', 'leggings', 'boots', 'weapon'] as const)
    .filter(slot => equipment[slot] && equipment[slot]!.powderSlots > 0)

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Top bar: Class + Level */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-8">
        {/* Class selector */}
        <div className="flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.03] p-1">
          {CLASSES.map((cls) => (
            <button
              key={cls.type}
              onClick={() => setClass(cls.type)}
              className={`px-4 py-1.5 text-sm rounded-full transition-all duration-200 cursor-pointer ${
                classType === cls.type
                  ? 'bg-white/10 text-white font-medium'
                  : 'text-text-muted hover:text-white hover:bg-white/5'
              }`}
            >
              {cls.label}
            </button>
          ))}
        </div>

        {/* Level input */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-text-muted">Lv.</span>
          <input
            type="number"
            min={1}
            max={106}
            value={level}
            onChange={(e) => setLevel(parseInt(e.target.value) || 1)}
            className="w-16 bg-white/5 border border-white/[0.08] rounded-lg px-3 py-1.5 text-sm text-white text-center outline-none focus:border-glow-purple/50 focus:shadow-[0_0_0_2px_rgba(176,38,255,0.3)] transition-all"
          />
        </div>
      </div>

      {/* Main 3-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Equipment */}
        <div className="lg:col-span-4">
          <EquipmentGrid />

          {/* Powder selectors for equipped items */}
          {slotsWithPowders.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              <h3 className="text-sm font-medium text-text-secondary">Powders</h3>
              {slotsWithPowders.map(slot => (
                <PowderSelector key={slot} slot={slot} />
              ))}
            </div>
          )}
        </div>

        {/* Center: Skills + Stats */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <SkillPointPanel />
          <StatDisplay />
          <ItemSetBonuses />
        </div>

        {/* Right: Spells + Tomes + Aspects + Share */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <SpellDisplay />
          <TomePanel />
          <AspectPanel />
          <BuildShareBar />
        </div>
      </div>

      {/* Ability Tree - full width below */}
      <div className="mt-8">
        <AbilityTree classType={classType} />
      </div>
    </div>
  )
}
