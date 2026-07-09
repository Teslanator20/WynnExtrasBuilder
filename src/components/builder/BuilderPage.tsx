import { useState, useMemo, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useLoadData } from '../../data/useLoadData'
import { useDataSource } from '../../store/DataSourceContext'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { EquipmentGrid } from './EquipmentGrid'
import { SkillPointPanel } from './SkillPointPanel'
import { StatDisplay } from './StatDisplay'
import { SpellDisplay } from './SpellDisplay'
import { PowderSelector } from './PowderSelector'
import { PowderSpecialsDisplay } from './PowderSpecialsDisplay'
import { TomePanel } from './TomePanel'
import { AspectPanel } from './AspectPanel'
import { ItemSetBonuses } from './ItemSetBonuses'
import { CostAndRequirements } from './CostAndRequirements'
import { BuildShareBar } from './BuildShareBar'
import { AbilityTree } from './AbilityTree'
import { BuffsPanel } from './BuffsPanel'
import { GlassCard } from '../ui/GlassCard'
import { GlowOrb } from '../landing/GlowOrb'
import { ClassIcon } from '../ui/ClassIcon'
import type { ClassType } from '../../data/items'
import { getGameConstants } from '../../data/powders'

const CLASSES: { type: ClassType; label: string }[] = [
  { type: 'warrior', label: 'Warrior' },
  { type: 'archer', label: 'Archer' },
  { type: 'mage', label: 'Mage' },
  { type: 'assassin', label: 'Assassin' },
  { type: 'shaman', label: 'Shaman' },
]

type SecondaryTab = 'tomes' | 'aspects' | 'powders' | 'buffs'

export function BuilderPage() {
  const source = useDataSource()
  const { isLoading, error } = useLoadData(source)
  const classType = useBuildStore((s) => s.classType)
  const setClass = useBuildStore((s) => s.setClass)
  const level = useBuildStore((s) => s.level)
  const setLevel = useBuildStore((s) => s.setLevel)
  const equipment = useBuildStore((s) => s.equipment)
  const buildName = useBuildStore((s) => s.buildName)
  const setBuildName = useBuildStore((s) => s.setBuildName)
  const customBuildName = useBuildStore((s) => s.customBuildName)
  const setCustomBuildName = useBuildStore((s) => s.setCustomBuildName)
  const activeAbilityNodes = useBuildStore((s) => s.activeAbilityNodes)
  const atreeData = useDataStore((s) => s.atreeData)
  const maxLevel = getGameConstants(source).maxLevel

  // Auto-generated name: "{weapon} - {topArchetype}" (or just weapon / archetype / "Unnamed Build")
  const autoName = useMemo(() => {
    const weaponItem = equipment['weapon']
    const weaponName = weaponItem ? (weaponItem.displayName ?? weaponItem.name) : null
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes: import('../../data/atree').AbilityNode[] = (atreeData as Record<string, import('../../data/atree').AbilityNode[]>)[classKey] ?? []
    const nodeById = new Map(nodes.map(n => [n.id, n]))
    const counts: Record<string, number> = {}
    for (const id of activeAbilityNodes) {
      const node = nodeById.get(id)
      if (node?.archetype) counts[node.archetype] = (counts[node.archetype] ?? 0) + 1
    }
    const topArchetype = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    if (weaponName && topArchetype) return `${weaponName} - ${topArchetype}`
    if (weaponName) return weaponName
    if (topArchetype) return `${topArchetype} Build`
    return 'Unnamed Build'
  }, [equipment, activeAbilityNodes, classType, atreeData])

  // Keep the name input in sync with the auto-name whenever user hasn't set a custom name
  useEffect(() => {
    if (customBuildName === null) setBuildName(autoName)
  }, [autoName, customBuildName, setBuildName])

  const [activeTab, setActiveTab] = useState<SecondaryTab>('tomes')
  // Inline powder editor toggle — when true, the Equipment card expands
  // to show a PowderSelector per powderable slot directly below the grid.
  const [powderEditOpen, setPowderEditOpen] = useState(false)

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
        <GlassCard padding="lg" className="max-w-md text-center">
          <p className="text-error text-lg font-semibold mb-2">Failed to load data</p>
          <p className="text-text-muted text-sm">{error}</p>
        </GlassCard>
      </div>
    )
  }

  const slotsWithPowders = (['helmet', 'chestplate', 'leggings', 'boots', 'weapon'] as const)
    .filter(slot => equipment[slot] && equipment[slot]!.powderSlots > 0)

  const TABS: { id: SecondaryTab; label: string; badge?: number }[] = [
    { id: 'tomes', label: 'Tomes' },
    { id: 'aspects', label: 'Aspects' },
    { id: 'powders', label: 'Powders', badge: slotsWithPowders.length || undefined },
    { id: 'buffs', label: 'Buffs' },
  ]

  return (
    <div className="relative overflow-hidden max-w-[1400px] mx-auto px-3 sm:px-4 py-4 sm:py-6">
      <GlowOrb x="75%" y="-5%" size={700} color="rgba(123, 47, 191,0.08)" />
      <GlowOrb x="-8%" y="55%" size={600} color="rgba(92,174,255,0.06)" />
      {/* Header Bar — single flex-wrap row */}
      <div className="mb-6">
        <GlassCard padding="sm">
          <div className="flex flex-wrap items-center gap-3">
            {/* Class selector */}
            <div className="flex items-center gap-0.5 rounded-full border border-border bg-surface p-0.5 shrink-0">
              {CLASSES.map((cls) => (
                <button
                  key={cls.type}
                  onClick={() => setClass(cls.type)}
                  className={`px-3 py-1.5 text-sm rounded-full transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                    classType === cls.type
                      ? 'bg-glow-purple/20 text-text-primary font-medium border border-glow-purple/30'
                      : 'text-text-muted hover:text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <span style={{ transform: 'scale(2)', display: 'inline-flex', transformOrigin: 'center' }}>
                    <ClassIcon classType={cls.type} size={18} />
                  </span>
                  <span className="hidden sm:inline">{cls.label}</span>
                </button>
              ))}
            </div>

            {/* Level */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs text-text-muted">Lv</span>
              <div className="flex items-center rounded-lg border border-border bg-surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => setLevel(Math.max(1, level - 1))}
                  disabled={level <= 1}
                  className="px-2 py-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer text-sm leading-none"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={maxLevel}
                  value={level}
                  onChange={(e) => setLevel(parseInt(e.target.value) || 1, maxLevel)}
                  className="w-10 bg-transparent text-sm text-text-primary text-center outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => setLevel(Math.min(maxLevel, level + 1))}
                  disabled={level >= maxLevel}
                  className="px-2 py-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer text-sm leading-none"
                >
                  +
                </button>
              </div>
            </div>

            {/* Build name */}
            <input
              type="text"
              value={buildName}
              onChange={(e) => {
                const val = e.target.value
                setBuildName(val)
                setCustomBuildName(val)
              }}
              onBlur={(e) => {
                // Revert to auto-naming only when field is left empty
                if (!e.target.value) setCustomBuildName(null)
              }}
              placeholder="Build name..."
              className="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 focus:shadow-[0_0_0_2px_rgba(199, 125, 255,0.3)] transition-all placeholder-text-muted"
            />

            {/* Share / import */}
            <BuildShareBar />
          </div>
        </GlassCard>
      </div>

      {/* Main two-column layout — stacks on mobile, 7/5 split from md (768px) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5">

        {/* Left Column: Equipment → Cost → Sets → Stats */}
        <div className="md:col-span-7 flex flex-col gap-3">
          <GlassCard padding="sm">
            <div className="flex items-center justify-between mb-3 border-b border-white/[0.06] pb-3">
              <h2 className="text-xs text-text-muted uppercase tracking-wider">Equipment</h2>
              {slotsWithPowders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPowderEditOpen(v => !v)}
                  title={powderEditOpen ? 'Close powder editor' : 'Edit powders on equipped items'}
                  aria-pressed={powderEditOpen}
                  className={`text-[10px] font-medium px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                    powderEditOpen
                      ? 'bg-glow-purple/15 border-glow-purple/40 text-glow-purple shadow-[0_0_8px_rgba(199, 125, 255,0.25)]'
                      : 'bg-surface border-border text-text-muted hover:text-glow-purple hover:border-glow-purple/40 hover:bg-glow-purple/10'
                  }`}
                >
                  {powderEditOpen ? 'Done' : 'Edit Powders'}
                </button>
              )}
            </div>
            <EquipmentGrid />
            {powderEditOpen && slotsWithPowders.length > 0 && (
              <div className="mt-3 pt-3 border-t border-white/[0.06] flex flex-col gap-2">
                {slotsWithPowders.map(slot => (
                  <PowderSelector key={slot} slot={slot} />
                ))}
                <PowderSpecialsDisplay />
              </div>
            )}
          </GlassCard>
          <StatDisplay />
          <CostAndRequirements />
          <ItemSetBonuses />
        </div>

        {/* Right Column: Skills → Damage → Tabs */}
        <div className="md:col-span-5 flex flex-col gap-3">
          <GlassCard padding="sm">
            <SkillPointPanel />
          </GlassCard>

          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Damage</h2>
            <SpellDisplay />
          </GlassCard>

          {/* Tab buttons */}
          <div className="flex items-center gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all duration-150 cursor-pointer border ${
                  activeTab === tab.id
                    ? 'bg-glow-purple/15 text-text-primary font-medium border-glow-purple/30'
                    : 'text-text-muted border-transparent hover:text-text-secondary hover:bg-surface-hover'
                }`}
              >
                {tab.label}
                {tab.badge !== undefined && (
                  <span className="w-4 h-4 rounded-full bg-glow-purple/20 text-glow-purple text-[10px] flex items-center justify-center font-mono leading-none">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Active tab content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              {activeTab === 'tomes' && <TomePanel />}
              {activeTab === 'aspects' && <AspectPanel />}
              {activeTab === 'buffs' && <BuffsPanel />}
              {activeTab === 'powders' && (
                slotsWithPowders.length > 0 ? (
                  <GlassCard padding="sm">
                    <div className="flex flex-col gap-2">
                      {slotsWithPowders.map(slot => (
                        <PowderSelector key={slot} slot={slot} />
                      ))}
                    </div>
                    <PowderSpecialsDisplay />
                  </GlassCard>
                ) : (
                  <GlassCard padding="sm">
                    <p className="text-sm text-text-muted text-center py-6">
                      Equip items with powder slots to add powders
                    </p>
                  </GlassCard>
                )
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Ability Tree — full width */}
      <div className="mt-6">
        <AbilityTree classType={classType} />
      </div>
    </div>
  )
}
