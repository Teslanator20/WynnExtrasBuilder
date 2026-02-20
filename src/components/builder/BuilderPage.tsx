import { useEffect, useRef } from 'react'
import { useBuildStore } from '../../store/buildStore'
import type { EquipmentSlot } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { useLoadData } from '../../data/useLoadData'
import { decodeBuild } from '../../calc/encoding'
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
import type { ClassType } from '../../data/items'

const CLASSES: { type: ClassType; label: string; icon: string }[] = [
  { type: 'warrior', label: 'Warrior', icon: '⚔' },
  { type: 'archer', label: 'Archer', icon: '🏹' },
  { type: 'mage', label: 'Mage', icon: '✦' },
  { type: 'assassin', label: 'Assassin', icon: '🗡' },
  { type: 'shaman', label: 'Shaman', icon: '☀' },
]

const OUR_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots',
  'weapon', 'ring1', 'ring2', 'bracelet', 'necklace',
]

export function BuilderPage() {
  const { isLoading, error, isLoaded } = useLoadData()
  const classType = useBuildStore((s) => s.classType)
  const setClass = useBuildStore((s) => s.setClass)
  const level = useBuildStore((s) => s.level)
  const setLevel = useBuildStore((s) => s.setLevel)
  const equipment = useBuildStore((s) => s.equipment)
  const setEquipment = useBuildStore((s) => s.setEquipment)
  const setPowders = useBuildStore((s) => s.setPowders)
  const setSkillPoints = useBuildStore((s) => s.setSkillPoints)
  const buildName = useBuildStore((s) => s.buildName)
  const setBuildName = useBuildStore((s) => s.setBuildName)
  const isFavorited = useBuildStore((s) => s.isFavorited)
  const setFavorited = useBuildStore((s) => s.setFavorited)
  const getItemById = useDataStore((s) => s.getItemById)
  const hashApplied = useRef(false)

  // Load build from URL hash on mount
  useEffect(() => {
    if (!isLoaded || hashApplied.current) return
    const hash = window.location.hash.slice(1)
    if (!hash) return
    hashApplied.current = true

    const build = decodeBuild(hash)
    if (!build) return

    // Apply class first
    setClass(build.classType)
    setLevel(build.level)
    setSkillPoints(build.skillPoints)

    // Clear and set equipment
    for (const slot of OUR_SLOTS) {
      setEquipment(slot, null)
    }
    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const itemId = build.itemIds[i]
      if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (build.powders[i]?.length > 0) {
            setPowders(slot, build.powders[i])
          }
        }
      }
    }
  }, [isLoaded, setClass, setLevel, setSkillPoints, setEquipment, setPowders, getItemById])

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
      <GlassCard padding="sm" className="mb-6">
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
                  <span className="text-xs">{cls.icon}</span>
                  <span className="hidden sm:inline">{cls.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4">
              {/* Level input */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted uppercase tracking-wider">Level</span>
                <input
                  type="number"
                  min={1}
                  max={106}
                  value={level}
                  onChange={(e) => setLevel(parseInt(e.target.value) || 1)}
                  className="w-16 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary text-center outline-none focus:border-glow-purple/50 focus:shadow-[0_0_0_2px_rgba(176,38,255,0.3)] transition-all"
                />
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

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Equipment + Powders */}
        <div className="lg:col-span-3 flex flex-col gap-5">
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Equipment</h2>
            <EquipmentGrid />
          </GlassCard>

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
        </div>

        {/* Center Column: Skills + Stats + Sets */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          <GlassCard padding="sm">
            <SkillPointPanel />
          </GlassCard>

          <StatDisplay />

          <ItemSetBonuses />
        </div>

        {/* Right Column: Spells + Tomes + Aspects */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Damage</h2>
            <SpellDisplay />
          </GlassCard>

          <TomePanel />
          <AspectPanel />
        </div>
      </div>

      {/* Ability Tree - full width below */}
      <div className="mt-6">
        <AbilityTree classType={classType} />
      </div>
    </div>
  )
}
