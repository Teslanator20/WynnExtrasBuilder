// Solver configuration — import from builder, show build summary

import { useSolverStore } from '../../store/solverStore'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '../../calc/atreeEffects'
import { getTomeIdentifications, getTomeSkillBonuses } from '../../calc/stats'
import type { AbilityNode } from '../../data/atree'
import type { GuildTomeMode } from '../../calc/solverEngine'
import { GlassCard } from '../ui/GlassCard'
import { PillButton } from '../ui/PillButton'
import { RARITY_COLORS } from '../../theme/colors'

const CLASS_LABELS: Record<string, string> = {
  warrior: 'Warrior', archer: 'Archer', mage: 'Mage', assassin: 'Assassin', shaman: 'Shaman',
}

export function handleImportFromBuilder() {
  const bs = useBuildStore.getState()
  const atreeData = useDataStore.getState().atreeData
  const tomes = useDataStore.getState().tomes
  const importFromBuilder = useSolverStore.getState().importFromBuilder

  if (!bs.equipment.weapon) return false

  // Resolve active nodes
  const classKey = bs.classType.charAt(0).toUpperCase() + bs.classType.slice(1)
  const allNodes: AbilityNode[] = (atreeData as Record<string, AbilityNode[]>)[classKey] ?? []
  const nodeById = new Map(allNodes.map(n => [n.id, n]))
  const activeNodes = bs.activeAbilityNodes.flatMap(id => {
    const n = nodeById.get(id)
    return n ? [n] : []
  })

  // Compute atree raw stat bonuses
  const atreeRawStatIds = computeNonToggleRawStatIdBonuses(activeNodes)

  // Compute pre-scale stats for stat_scaling
  const preScaleStats: Record<string, number> = {}
  const tomeIds = getTomeIdentifications(bs.tomes, tomes)
  const tomeSP = getTomeSkillBonuses(bs.tomes, tomes)
  for (const [k, v] of Object.entries(atreeRawStatIds)) preScaleStats[k] = (preScaleStats[k] || 0) + v
  for (const [k, v] of Object.entries(tomeIds)) preScaleStats[k] = (preScaleStats[k] || 0) + v

  // Apply atree effects
  const atreeResult = applyAtreeEffects(
    bs.classType, activeNodes, preScaleStats, bs.atreeToggles, bs.atreeSliders,
  )

  // Detect guild tome mode
  const gtTotal = Object.values(bs.guildTomeSkillPoints).reduce((a, b) => a + b, 0)
  let guildTomeMode: GuildTomeMode = 'off'
  if (gtTotal >= 25) guildTomeMode = 'rainbow'
  else if (gtTotal >= 20) guildTomeMode = 'standard'

  const buildName = bs.customBuildName || bs.buildName || ''

  importFromBuilder({
    classType: bs.classType,
    level: bs.level,
    weapon: bs.equipment.weapon,
    weaponPowders: bs.powders.weapon || [],
    buildName,
    radianceEnabled: bs.radianceEnabled,
    divineHonorEnabled: bs.divineHonorEnabled,
    warScreamEnabled: bs.warScreamEnabled,
    emboldCryEnabled: bs.emboldCryEnabled,
    vengefulSpiritEnabled: bs.vengefulSpiritEnabled,
    fortitudeEnabled: bs.fortitudeEnabled,
    eldritchCallEnabled: bs.eldritchCallEnabled,
    spells: atreeResult.spells,
    meleeSpell: atreeResult.meleeSpell,
    extraIdentifications: atreeResult.extraIdentifications,
    damMult: atreeResult.damMult,
    defMult: atreeResult.defMult,
    healMult: atreeResult.healMult,
    atreeRawStatIds,
    tomeIdentifications: tomeIds,
    tomeSkillBonuses: tomeSP,
    guildTomeMode,
  })

  return true
}

const POWDER_COLORS: Record<string, string> = {
  earth: '#00AA00',
  thunder: '#FFAA00',
  water: '#55AAFF',
  fire: '#FF5555',
  air: '#EEEEEE',
}

export function SolverConfig() {
  const imported = useSolverStore(s => s.imported)
  const classType = useSolverStore(s => s.classType)
  const level = useSolverStore(s => s.level)
  const weapon = useSolverStore(s => s.weapon)
  const weaponPowders = useSolverStore(s => s.weaponPowders)
  const buildName = useSolverStore(s => s.buildName)
  const spells = useSolverStore(s => s.spells)
  const guildTomeMode = useSolverStore(s => s.guildTomeMode)

  // Check if builder has a weapon equipped
  const builderWeapon = useBuildStore(s => s.equipment.weapon)

  if (!imported) {
    return (
      <GlassCard padding="sm">
        <div className="text-center py-6">
          <div className="text-text-muted text-sm mb-1">Import your build to optimize it</div>
          <div className="text-text-dim text-[11px] mb-4">
            The solver keeps your weapon & ability tree fixed and finds the best armor + accessories
          </div>
          <PillButton
            variant="primary"
            onClick={() => handleImportFromBuilder()}
            disabled={!builderWeapon}
          >
            {builderWeapon ? 'Import from Builder' : 'No weapon in Builder'}
          </PillButton>
          {!builderWeapon && (
            <div className="text-[10px] text-text-dim mt-2">
              Go to /builder, equip a weapon and set up your ability tree first
            </div>
          )}
        </div>
      </GlassCard>
    )
  }

  return (
    <GlassCard padding="sm">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs text-text-muted uppercase tracking-wider">Imported Build</h3>
        <PillButton variant="ghost" size="sm" onClick={() => handleImportFromBuilder()}>
          Re-import
        </PillButton>
      </div>

      {/* Build summary */}
      <div className="space-y-1.5">
        {buildName && (
          <div className="text-sm font-medium text-text-primary truncate">{buildName}</div>
        )}
        <div className="flex items-center gap-3 text-xs">
          <span className="text-text-secondary">{CLASS_LABELS[classType] || classType}</span>
          <span className="text-text-dim">Lv{level}</span>
          {guildTomeMode !== 'off' && (
            <span className="text-text-dim">Guild: {guildTomeMode}</span>
          )}
        </div>
        {weapon && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-dim">Weapon:</span>
            <span
              className="text-xs font-medium truncate"
              style={{ color: RARITY_COLORS[weapon.rarity] || '#fff' }}
            >
              {weapon.name}
            </span>
            {weaponPowders.length > 0 && (
              <span className="flex gap-0.5 ml-1">
                {weaponPowders.map((p, i) => (
                  <span
                    key={i}
                    className="w-2 h-2 rounded-full inline-block"
                    style={{ backgroundColor: POWDER_COLORS[p.element] || '#888' }}
                    title={`${p.element} T${p.tier}`}
                  />
                ))}
              </span>
            )}
          </div>
        )}
        {spells.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-dim">Spells:</span>
            <span className="text-[11px] text-text-muted truncate">
              {spells.map(s => s.name).join(', ')}
            </span>
          </div>
        )}
      </div>
    </GlassCard>
  )
}
