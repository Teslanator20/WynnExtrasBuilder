import { motion } from 'framer-motion'
import { useLoadData } from '../../data/useLoadData'
import { useBuildStore } from '../../store/buildStore'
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
import { GlassCard } from '../ui/GlassCard'
import { ClassIcon } from '../ui/ClassIcon'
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
  const buildName = useBuildStore((s) => s.buildName)
  const setBuildName = useBuildStore((s) => s.setBuildName)
  const isFavorited = useBuildStore((s) => s.isFavorited)
  const setFavorited = useBuildStore((s) => s.setFavorited)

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

  // Check which equipment slots have powder-capable items
  const slotsWithPowders = (['helmet', 'chestplate', 'leggings', 'boots', 'weapon'] as const)
    .filter(slot => equipment[slot] && equipment[slot]!.powderSlots > 0)

  return (
    <div className="max-w-[1400px] mx-auto px-4 py-6">
      {/* Header Bar */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="mb-6"
      >
      <GlassCard padding="sm">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            {/* Class selector */}
            <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-0.5">
              {CLASSES.map((cls) => (
                <button
                  key={cls.type}
                  onClick={() => setClass(cls.type)}
                  className={`px-3.5 py-1.5 text-sm rounded-full transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
                    classType === cls.type
                      ? 'bg-glow-purple/20 text-text-primary font-medium border border-glow-purple/30'
                      : 'text-text-muted hover:text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <ClassIcon classType={cls.type} size={14} />
                  <span className="hidden sm:inline">{cls.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4">
              {/* Level input */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted uppercase tracking-wider">Level</span>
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
                    max={106}
                    value={level}
                    onChange={(e) => setLevel(parseInt(e.target.value) || 1)}
                    className="w-10 bg-transparent text-sm text-text-primary text-center outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    onClick={() => setLevel(Math.min(106, level + 1))}
                    disabled={level >= 106}
                    className="px-2 py-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer text-sm leading-none"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Build share inline */}
              <BuildShareBar />
            </div>
          </div>

          {/* Build name + favorite */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFavorited(!isFavorited)}
              title={isFavorited ? 'Unfavorite' : 'Favorite'}
              className={`text-xl leading-none transition-colors cursor-pointer shrink-0 ${
                isFavorited ? 'text-yellow-400' : 'text-text-muted hover:text-yellow-300'
              }`}
            >
              {isFavorited ? '★' : '☆'}
            </button>
            <input
              type="text"
              value={buildName}
              onChange={(e) => setBuildName(e.target.value)}
              placeholder="Build name..."
              className="flex-1 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 focus:shadow-[0_0_0_2px_rgba(176,38,255,0.3)] transition-all placeholder-text-muted"
            />
          </div>
        </div>
      </GlassCard>
      </motion.div>

      {/* Equipment — full width */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
        className="mb-5"
      >
      <GlassCard padding="sm">
        <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Equipment</h2>
        <EquipmentGrid />
      </GlassCard>
      </motion.div>

      {/* Main Layout — below equipment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Powders + Skills */}
        <motion.div
          className="lg:col-span-4 flex flex-col gap-5"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.18, ease: 'easeOut' }}
        >
          {slotsWithPowders.length > 0 && (
            <GlassCard padding="sm">
              <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Powders</h2>
              <div className="flex flex-col gap-2">
                {slotsWithPowders.map(slot => (
                  <PowderSelector key={slot} slot={slot} />
                ))}
              </div>
            </GlassCard>
          )}

          <GlassCard padding="sm">
            <SkillPointPanel />
          </GlassCard>

          <TomePanel />
        </motion.div>

        {/* Center Column: Stats */}
        <motion.div
          className="lg:col-span-4 flex flex-col gap-5"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.24, ease: 'easeOut' }}
        >
          <StatDisplay />
        </motion.div>

        {/* Right Column: Spells + Aspects + Sets */}
        <motion.div
          className="lg:col-span-4 flex flex-col gap-5"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3, ease: 'easeOut' }}
        >
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Damage</h2>
            <SpellDisplay />
          </GlassCard>

          <AspectPanel />
          <ItemSetBonuses />
        </motion.div>
      </div>

      {/* Ability Tree - full width below */}
      <motion.div
        className="mt-6"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.36, ease: 'easeOut' }}
      >
        <AbilityTree classType={classType} />
      </motion.div>
    </div>
  )
}
