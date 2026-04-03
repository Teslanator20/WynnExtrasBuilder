// Zustand store for solver state — config, worker lifecycle, progressive results

import { create } from 'zustand'
import type { Item, ClassType, SkillPoints } from '../data/items'
import type { PowderAssignment } from './buildStore'
import type {
  ComboRow, GuildTomeMode, SolverConfig, SolverResult,
  SerializedItem, StatThreshold, RollGroups, BuildScoreResult,
  BuildDirections,
} from '../calc/solverEngine'
import { ROLL_GROUP_DEFAULTS, DEFAULT_BUILD_DIRECTIONS, computeBuildScore } from '../calc/solverEngine'
import { computeSensitivityWeights, preparePools, filterItemsForSolver } from '../calc/solverEngine'
import type { SpellDefinition } from '../calc/damage'
import type { ParsedComboRow } from '../calc/comboDamage'
import { computeComboCycleTime } from '../calc/gameRules'
import { useBuildStore } from './buildStore'
import type { ItemSet } from '../data/sets'
import type { DataSource } from './dataStore'

export type SolverStatus = 'idle' | 'preparing' | 'running' | 'done' | 'cancelled'

export type { SolverTarget } from '../calc/solverEngine'
export type OptimizationTarget = import('../calc/solverEngine').SolverTarget

let comboIdCounter = 0

interface SolverState {
  // Whether a build has been imported
  imported: boolean
  // Config
  classType: ClassType
  level: number
  weapon: Item | null
  weaponPowders: PowderAssignment[]
  combo: ComboRow[]
  // Boosts
  radianceEnabled: boolean
  divineHonorEnabled: boolean
  warScreamEnabled: boolean
  emboldCryEnabled: boolean
  vengefulSpiritEnabled: boolean
  fortitudeEnabled: boolean
  eldritchCallEnabled: boolean
  shineEnabled: boolean
  // Guild tome
  guildTomeMode: GuildTomeMode
  // Constraints
  minEHP: number
  minWalkSpeed: number
  thresholds: StatThreshold[]
  lockedSlots: Partial<Record<import('./buildStore').EquipmentSlot, Item>>
  blacklist: string[]
  // Roll modes
  rollGroups: RollGroups
  // Build directions
  buildDirections: BuildDirections
  // Level range
  levelMin: number
  levelMax: number
  // No Major IDs
  noMajorIds: boolean
  // Mana constraint
  manaEnabled: boolean
  // Allow downtime
  allowDowntime: boolean
  // Optimization target
  target: OptimizationTarget
  // Atree data (pre-computed on main thread)
  spells: SpellDefinition[]
  meleeSpell: SpellDefinition | null
  extraIdentifications: Record<string, number>
  damMult: Record<string, number>
  defMult: Record<string, number>
  healMult: Record<string, number>
  atreeRawStatIds: Record<string, number>
  // Tomes
  tomeIdentifications: Record<string, number>
  tomeSkillBonuses: SkillPoints
  // Build name (for display)
  buildName: string
  // Combo engine data (from atree)
  _boostRegistry: import('../calc/boostRegistry').BoostEntry[]
  _healthConfig: import('../calc/manaSimulation').HealthConfig | null
  _atreeMerged: Map<number, any> | null
  _activeMajorIDs: Set<string> | null

  // Solver status
  status: SolverStatus
  workers: Worker[]
  // Progress
  totalChecked: number
  totalFeasible: number
  totalPossibilities: number
  results: SolverResult[]
  currentBuildScore: BuildScoreResult | null
  elapsedMs: number
  startTime: number | null
  timerInterval: ReturnType<typeof setInterval> | null

  // Actions
  setCombo: (combo: ComboRow[]) => void
  addComboRow: (row: ComboRow) => void
  removeComboRow: (id: string) => void
  setBoost: (key: string, value: boolean) => void
  setGuildTomeMode: (mode: GuildTomeMode) => void
  setMinEHP: (value: number) => void
  setMinWalkSpeed: (value: number) => void
  setBlacklist: (blacklist: string[]) => void
  addBlacklistItem: (name: string) => void
  removeBlacklistItem: (name: string) => void
  setTarget: (target: OptimizationTarget) => void
  setThresholds: (thresholds: StatThreshold[]) => void
  addThreshold: (threshold: StatThreshold) => void
  removeThreshold: (index: number) => void
  updateThreshold: (index: number, threshold: StatThreshold) => void
  setRollGroups: (rollGroups: RollGroups) => void
  setRollGroup: (group: keyof RollGroups, value: number) => void
  setBuildDirections: (dirs: BuildDirections) => void
  toggleBuildDirection: (dir: keyof BuildDirections) => void
  setLevelMin: (value: number) => void
  setLevelMax: (value: number) => void
  setNoMajorIds: (value: boolean) => void
  setManaEnabled: (value: boolean) => void
  setAllowDowntime: (value: boolean) => void
  setLockedSlots: (slots: Partial<Record<import('./buildStore').EquipmentSlot, Item>>) => void
  lockSlot: (slot: import('./buildStore').EquipmentSlot, item: Item) => void
  unlockSlot: (slot: import('./buildStore').EquipmentSlot) => void

  // Solver lifecycle
  startSolver: (items: Item[], sets: ItemSet[], source: DataSource) => void
  cancelSolver: () => void
  importFromBuilder: (state: {
    classType: ClassType
    level: number
    weapon: Item | null
    weaponPowders: PowderAssignment[]
    buildName: string
    radianceEnabled: boolean
    divineHonorEnabled: boolean
    warScreamEnabled: boolean
    emboldCryEnabled: boolean
    vengefulSpiritEnabled: boolean
    fortitudeEnabled: boolean
    eldritchCallEnabled: boolean
    spells: SpellDefinition[]
    meleeSpell: SpellDefinition | null
    extraIdentifications: Record<string, number>
    damMult: Record<string, number>
    defMult: Record<string, number>
    healMult: Record<string, number>
    atreeRawStatIds: Record<string, number>
    tomeIdentifications: Record<string, number>
    tomeSkillBonuses: SkillPoints
    guildTomeMode: GuildTomeMode
    boostRegistry?: import('../calc/boostRegistry').BoostEntry[]
    healthConfig?: import('../calc/manaSimulation').HealthConfig
    atreeMerged?: Map<number, any>
    activeMajorIDs?: Set<string>
  }) => void
}

const zeroSP = (): SkillPoints => ({
  strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0,
})

export const useSolverStore = create<SolverState>((set, get) => ({
  // Defaults
  imported: false,
  classType: 'warrior',
  level: 121,
  weapon: null,
  weaponPowders: [],
  combo: [],
  radianceEnabled: false,
  divineHonorEnabled: false,
  warScreamEnabled: false,
  emboldCryEnabled: false,
  vengefulSpiritEnabled: false,
  fortitudeEnabled: false,
  eldritchCallEnabled: false,
  shineEnabled: false,
  guildTomeMode: 'standard',
  minEHP: 0,
  minWalkSpeed: 0,
  thresholds: [],
  rollGroups: { ...ROLL_GROUP_DEFAULTS },
  buildDirections: { ...DEFAULT_BUILD_DIRECTIONS },
  levelMin: 1,
  levelMax: 121,
  noMajorIds: false,
  manaEnabled: false,
  allowDowntime: false,
  lockedSlots: {},
  blacklist: [],
  target: 'combo_damage',
  spells: [],
  meleeSpell: null,
  extraIdentifications: {},
  damMult: {},
  defMult: {},
  healMult: {},
  atreeRawStatIds: {},
  tomeIdentifications: {},
  tomeSkillBonuses: zeroSP(),
  buildName: '',
  // Combo engine fields
  _boostRegistry: [] as import('../calc/boostRegistry').BoostEntry[],
  _healthConfig: null as import('../calc/manaSimulation').HealthConfig | null,
  _atreeMerged: null as Map<number, any> | null,
  _activeMajorIDs: null as Set<string> | null,

  // Status
  status: 'idle',
  workers: [],
  totalChecked: 0,
  totalFeasible: 0,
  totalPossibilities: 0,
  results: [],
  currentBuildScore: null,
  elapsedMs: 0,
  startTime: null,
  timerInterval: null,

  // Config setters
  setCombo: (combo) => set({ combo }),
  addComboRow: (row) => set(s => ({ combo: [...s.combo, row] })),
  removeComboRow: (id) => set(s => ({ combo: s.combo.filter(r => r.id !== id) })),
  setBoost: (key, value) => set({ [key]: value } as Partial<SolverState>),
  setGuildTomeMode: (mode) => set({ guildTomeMode: mode }),
  setMinEHP: (value) => set({ minEHP: Math.max(0, value) }),
  setMinWalkSpeed: (value) => set({ minWalkSpeed: Math.max(0, value) }),
  setBlacklist: (blacklist) => set({ blacklist }),
  addBlacklistItem: (name) => set(s => ({
    blacklist: s.blacklist.includes(name) ? s.blacklist : [...s.blacklist, name],
  })),
  removeBlacklistItem: (name) => set(s => ({
    blacklist: s.blacklist.filter(n => n !== name),
  })),
  setTarget: (target) => set({ target }),
  setThresholds: (thresholds) => set({ thresholds }),
  addThreshold: (threshold) => set((s) => ({ thresholds: [...s.thresholds, threshold] })),
  removeThreshold: (index) => set((s) => ({ thresholds: s.thresholds.filter((_, i) => i !== index) })),
  updateThreshold: (index, threshold) => set((s) => ({
    thresholds: s.thresholds.map((t, i) => i === index ? threshold : t),
  })),
  setRollGroups: (rollGroups) => set({ rollGroups }),
  setRollGroup: (group, value) => set((s) => ({
    rollGroups: { ...s.rollGroups, [group]: Math.max(0, Math.min(100, value)) },
  })),
  setBuildDirections: (dirs) => set({ buildDirections: dirs }),
  toggleBuildDirection: (dir) => set((s) => ({
    buildDirections: { ...s.buildDirections, [dir]: !s.buildDirections[dir] },
  })),
  setLevelMin: (value) => set({ levelMin: Math.max(1, Math.min(121, value)) }),
  setLevelMax: (value) => set({ levelMax: Math.max(1, Math.min(121, value)) }),
  setNoMajorIds: (value) => set({ noMajorIds: value }),
  setManaEnabled: (value) => set({ manaEnabled: value }),
  setAllowDowntime: (value) => set({ allowDowntime: value }),
  setLockedSlots: (slots) => set({ lockedSlots: slots }),
  lockSlot: (slot, item) => set((s) => ({ lockedSlots: { ...s.lockedSlots, [slot]: item } })),
  unlockSlot: (slot) => set((s) => {
    const { [slot]: _, ...rest } = s.lockedSlots
    return { lockedSlots: rest }
  }),

  importFromBuilder: (state) => {
    // Auto-generate a default combo: one of each spell
    const combo: ComboRow[] = []
    for (const spell of state.spells) {
      combo.push({
        id: `import_${comboIdCounter++}`,
        spellIndex: spell.base_spell,
        spellName: spell.name,
      })
    }
    // If no spells, add melee
    if (combo.length === 0) {
      combo.push({
        id: `import_${comboIdCounter++}`,
        spellIndex: 0,
        spellName: 'Melee',
      })
    }

    // Detect guild tome mode from guildTomeSkillPoints
    const gtMode = state.guildTomeMode

    set({
      imported: true,
      classType: state.classType,
      level: state.level,
      weapon: state.weapon,
      weaponPowders: state.weaponPowders,
      buildName: state.buildName,
      radianceEnabled: state.radianceEnabled,
      divineHonorEnabled: state.divineHonorEnabled,
      warScreamEnabled: state.warScreamEnabled,
      emboldCryEnabled: state.emboldCryEnabled,
      vengefulSpiritEnabled: state.vengefulSpiritEnabled,
      fortitudeEnabled: state.fortitudeEnabled,
      eldritchCallEnabled: state.eldritchCallEnabled,
      spells: state.spells,
      meleeSpell: state.meleeSpell,
      extraIdentifications: state.extraIdentifications,
      damMult: state.damMult,
      defMult: state.defMult,
      healMult: state.healMult,
      atreeRawStatIds: state.atreeRawStatIds,
      tomeIdentifications: state.tomeIdentifications,
      tomeSkillBonuses: state.tomeSkillBonuses,
      guildTomeMode: gtMode,
      combo,
      // Combo engine data
      _boostRegistry: state.boostRegistry ?? [],
      _healthConfig: state.healthConfig ?? null,
      _atreeMerged: state.atreeMerged ?? null,
      _activeMajorIDs: state.activeMajorIDs ?? null,
      // Reset results
      status: 'idle',
      totalChecked: 0,
      totalFeasible: 0,
      totalPossibilities: 0,
      results: [],
      elapsedMs: 0,
    })
  },

  startSolver: (items, sets, source) => {
    const state = get()

    // Validate
    if (!state.weapon) return
    if (state.combo.length === 0 && state.target === 'combo_damage') return

    // Cancel any existing solver
    state.cancelSolver()

    set({ status: 'preparing', totalChecked: 0, totalFeasible: 0, totalPossibilities: 0, results: [], currentBuildScore: null })

    // Build parsed combo rows with resolved spell definitions
    const parsedCombo: ParsedComboRow[] = state.combo.map(row => {
      let spell: any = null
      if (row.spellIndex === 0) {
        // Melee — use meleeSpell definition if available
        spell = state.meleeSpell ? {
          ...state.meleeSpell,
          cost: null,         // Melee has no mana cost
          base_spell: 0,
          scaling: 'melee',
        } : { name: 'Melee', base_spell: 0, cost: null, scaling: 'melee', parts: [] }
      } else {
        const spellDef = state.spells.find(s => s.base_spell === row.spellIndex)
        if (spellDef) {
          spell = {
            ...spellDef,
            cost: spellDef.manaCost,  // WB uses .cost, we use .manaCost
          }
        }
      }
      return {
        qty: row.qty ?? 1,
        spell,
        boostTokens: row.boostTokens ?? [],
        dmgExcl: row.dmgExcl ?? false,
        manaExcl: row.manaExcl ?? false,
        pseudo: row.pseudo ?? null,
        isMeleeTime: row.isMeleeTime,
        castTime: row.castTime,
        delay: row.delay,
        dpsHitsOverride: row.dpsHitsOverride,
      }
    })

    // Build a minimal weapon stat map for cycle time calculation
    const weaponStatMap = new Map<string, any>()
    if (state.weapon?.attackSpeed) {
      weaponStatMap.set('atkSpd', state.weapon.attackSpeed)
    }

    const config: SolverConfig = {
      classType: state.classType,
      level: state.level,
      weapon: state.weapon,
      weaponPowders: state.weaponPowders,
      combo: state.combo,
      radianceEnabled: state.radianceEnabled,
      divineHonorEnabled: state.divineHonorEnabled,
      warScreamEnabled: state.warScreamEnabled,
      emboldCryEnabled: state.emboldCryEnabled,
      vengefulSpiritEnabled: state.vengefulSpiritEnabled,
      fortitudeEnabled: state.fortitudeEnabled,
      eldritchCallEnabled: state.eldritchCallEnabled,
      shineEnabled: state.shineEnabled,
      guildTomeMode: state.guildTomeMode,
      minEHP: state.minEHP,
      minWalkSpeed: state.minWalkSpeed,
      thresholds: state.thresholds,
      rollGroups: state.rollGroups,
      buildDirections: state.buildDirections,
      levelMin: state.levelMin,
      levelMax: state.levelMax,
      noMajorIds: state.noMajorIds,
      manaEnabled: state.manaEnabled,
      lockedSlots: state.lockedSlots,
      blacklist: state.blacklist,
      target: state.target,
      spells: state.spells,
      meleeSpell: state.meleeSpell,
      extraIdentifications: state.extraIdentifications,
      damMult: state.damMult,
      defMult: state.defMult,
      healMult: state.healMult,
      atreeRawStatIds: state.atreeRawStatIds,
      tomeIdentifications: state.tomeIdentifications,
      tomeSkillBonuses: state.tomeSkillBonuses,
      // Combo engine fields
      parsedCombo,
      boostRegistry: state._boostRegistry,
      healthConfig: state._healthConfig,
      atreeMerged: state._atreeMerged,
      activeMajorIDs: state._activeMajorIDs,
      comboTime: state.manaEnabled ? computeComboCycleTime(parsedCombo, weaponStatMap) : 0,
      allowDowntime: state.allowDowntime,
    }

    // Compute current build's score for comparison
    const buildState = useBuildStore.getState()
    const currentScore = computeBuildScore(config, buildState.equipment, buildState.powders, buildState.skillPoints, sets, source)
    set({ currentBuildScore: currentScore })

    // Use requestAnimationFrame to let UI update before heavy computation
    requestAnimationFrame(() => {
      // Build disabled SP types from build directions
      const disabledSP = new Set<string>()
      const dirMap: Record<string, string> = {
        strength: 'strength', dexterity: 'dexterity', intelligence: 'intelligence',
        defense: 'defense', agility: 'agility',
      }
      for (const [dir, skill] of Object.entries(dirMap)) {
        if (!config.buildDirections[dir as keyof BuildDirections]) disabledSP.add(skill)
      }

      // Filter items first, then use pools for calibrated sensitivity weights
      const rawPools = filterItemsForSolver(items, config.levelMax, config.classType, new Set(config.blacklist), {
        minLevel: config.levelMin,
        excludeMajorIds: config.noMajorIds,
        disabledSPTypes: disabledSP.size > 0 ? disabledSP : undefined,
      })
      const weights = computeSensitivityWeights(config, sets, source, rawPools)

      // Prepare pools (pass rawPools to avoid re-filtering)
      const { pools, partitionSlot, partitionSize, totalPossibilities } = preparePools(items, config, weights, sets, rawPools)
      set({ totalPossibilities })

      // Determine number of workers (reserve 2 threads for main thread + UI)
      const numWorkers = Math.max(1, Math.min(
        (navigator.hardwareConcurrency || 4) - 2,
        partitionSize,
        16,
      ))

      // Work-stealing: create 4× more partitions than workers for load balancing.
      // When a worker finishes its partition, it gets the next queued one.
      const numPartitions = Math.max(numWorkers * 4, partitionSize)
      const partChunkSize = Math.max(1, Math.ceil(partitionSize / numPartitions))
      const partitionQueue: { start: number; end: number; id: number }[] = []
      let nextPartitionId = 0
      for (let s = 0; s < partitionSize; s += partChunkSize) {
        partitionQueue.push({
          start: s,
          end: Math.min(s + partChunkSize, partitionSize),
          id: nextPartitionId++,
        })
      }

      // Convert pools to serializable format
      const serializedPools: Record<string, SerializedItem[]> = {}
      for (const [slot, pool] of pools) {
        serializedPools[slot] = pool
      }

      // Spawn workers
      const workers: Worker[] = []
      const workerChecked = new Array(numWorkers).fill(0)
      const workerFeasible = new Array(numWorkers).fill(0)
      const workerTop5: SolverResult[][] = new Array(numWorkers).fill(null).map(() => [])
      let activeWorkers = 0
      let allDone = false

      const startTime = Date.now()
      const timerInterval = setInterval(() => {
        set({ elapsedMs: Date.now() - startTime })
      }, 200)

      set({ startTime, timerInterval })

      // Dispatch next partition to a worker (work-stealing)
      function dispatchNext(worker: Worker, _wi: number): boolean {
        if (partitionQueue.length === 0) return false
        const part = partitionQueue.shift()!
        worker.postMessage({
          type: 'run',
          partitionStart: part.start,
          partitionEnd: part.end,
          partitionId: part.id,
        })
        return true
      }

      function mergeAndUpdateResults() {
        const allResults = workerTop5.flat()
        allResults.sort((a, b) => b.score - a.score)
        const merged = allResults.slice(0, 15)
        set({
          totalChecked: workerChecked.reduce((a: number, b: number) => a + b, 0),
          totalFeasible: workerFeasible.reduce((a: number, b: number) => a + b, 0),
          results: merged,
        })
      }

      function checkAllDone() {
        if (allDone) return
        if (activeWorkers <= 0 && partitionQueue.length === 0) {
          allDone = true
          const allResults = workerTop5.flat()
          allResults.sort((a, b) => b.score - a.score)
          const merged = allResults.slice(0, 15)

          clearInterval(timerInterval)
          set({
            status: 'done',
            totalChecked: workerChecked.reduce((a: number, b: number) => a + b, 0),
            totalFeasible: workerFeasible.reduce((a: number, b: number) => a + b, 0),
            results: merged,
            elapsedMs: Date.now() - startTime,
            workers: [],
            timerInterval: null,
          })

          for (const w of workers) w.terminate()
        }
      }

      for (let i = 0; i < numWorkers; i++) {
        if (partitionQueue.length === 0) break
        const firstPart = partitionQueue.shift()!

        const worker = new Worker(
          new URL('../workers/solver.worker.ts', import.meta.url),
          { type: 'module' },
        )

        const wi = i
        worker.onmessage = (e: MessageEvent) => {
          const msg = e.data

          if (msg.type === 'progress') {
            workerChecked[wi] = (workerChecked[wi] || 0) + 0 // accumulate on done
            // Update with latest from this worker
            workerChecked[wi] = msg.checked
            workerFeasible[wi] = msg.feasible
            workerTop5[wi] = msg.top5
            mergeAndUpdateResults()
          }

          if (msg.type === 'done') {
            if (msg.error) console.error(`[solver] worker ${wi} error:`, msg.error)
            // Accumulate completed partition stats
            workerChecked[wi] = msg.checked >= 0 ? msg.checked : workerChecked[wi]
            workerFeasible[wi] = msg.feasible >= 0 ? msg.feasible : workerFeasible[wi]
            if (msg.top5.length > 0) workerTop5[wi] = msg.top5

            // Work-stealing: try to dispatch next partition
            if (!dispatchNext(worker, wi)) {
              activeWorkers--
              checkAllDone()
            }
          }
        }

        // Send init with first partition
        worker.postMessage({
          type: 'init',
          config,
          itemPools: serializedPools,
          sets,
          source,
          partitionStart: firstPart.start,
          partitionEnd: firstPart.end,
          partitionSlot,
          workerIndex: i,
        })

        activeWorkers++
        workers.push(worker)
      }

      set({ status: 'running', workers })
    })
  },

  cancelSolver: () => {
    const { workers, timerInterval } = get()
    for (const w of workers) {
      w.postMessage({ type: 'cancel' })
      w.terminate()
    }
    if (timerInterval) clearInterval(timerInterval)
    set({
      status: get().totalChecked > 0 ? 'cancelled' : 'idle',
      workers: [],
      timerInterval: null,
      elapsedMs: get().startTime ? Date.now() - get().startTime! : 0,
    })
  },
}))
