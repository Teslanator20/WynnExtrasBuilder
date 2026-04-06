// Zustand store for current build state

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Item, ClassType, Element, SkillPoints, ItemType } from '../data/items'
import type { TomeSlot } from '../data/tomes'
import type { CraftedSourceData } from '../data/crafting'

export type { CraftedSourceData }

// Equipment slot names
export type EquipmentSlot =
  | 'helmet'
  | 'chestplate'
  | 'leggings'
  | 'boots'
  | 'weapon'
  | 'ring1'
  | 'ring2'
  | 'bracelet'
  | 'necklace'

export const EQUIPMENT_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots',
  'weapon', 'ring1', 'ring2', 'bracelet', 'necklace',
]

// Map class to its weapon type
export function classToWeaponType(classType: ClassType): ItemType {
  switch (classType) {
    case 'warrior': return 'spear'
    case 'archer': return 'bow'
    case 'mage': return 'wand'
    case 'assassin': return 'dagger'
    case 'shaman': return 'relik'
  }
}

// Map slot to item type for validation
export function slotToItemType(slot: EquipmentSlot): ItemType | ItemType[] {
  switch (slot) {
    case 'helmet': return 'helmet'
    case 'chestplate': return 'chestplate'
    case 'leggings': return 'leggings'
    case 'boots': return 'boots'
    case 'weapon': return ['spear', 'wand', 'dagger', 'bow', 'relik']
    case 'ring1':
    case 'ring2': return 'ring'
    case 'bracelet': return 'bracelet'
    case 'necklace': return 'necklace'
  }
}

// Powder assignment per item
export interface PowderAssignment {
  element: Element
  tier: number // 1-6
}

// Build state
interface BuildState {
  // Level
  level: number

  // Class
  classType: ClassType

  // Equipment
  equipment: Record<EquipmentSlot, Item | null>

  // Powders per slot
  powders: Record<EquipmentSlot, PowderAssignment[]>

  // Manual skill points
  skillPoints: SkillPoints

  // Tomes
  tomes: Record<TomeSlot, string | null> // tome name or null

  // Guild tome skill point bonuses (+0 to +4 per skill)
  guildTomeSkillPoints: SkillPoints

  // Aspects (up to 5 per class, stored as aspect names or null)
  aspects: (string | null)[]
  aspectTiers: number[] // parallel to aspects, 0-3

  // Build metadata
  buildName: string
  customBuildName: string | null  // null = use auto-generated name
  isFavorited: boolean

  // Saved crafted items (persists across builds in this session)
  savedCraftedItems: Item[]
  favoritedCraftedItemNames: string[]
  saveCraftedItem: (item: Item) => void
  removeSavedCraftedItem: (name: string) => void
  toggleFavoriteCraftedItem: (name: string) => void

  // Per-slot crafted source data (for WB binary re-encoding)
  craftedSources: Partial<Record<EquipmentSlot, CraftedSourceData>>
  setCraftedSource: (slot: EquipmentSlot, data: CraftedSourceData | null) => void

  // Actions
  setLevel: (level: number, maxLevel?: number) => void
  setClass: (classType: ClassType) => void
  setEquipment: (slot: EquipmentSlot, item: Item | null) => void
  clearEquipment: (slot: EquipmentSlot) => void
  clearAllEquipment: () => void
  setPowders: (slot: EquipmentSlot, powders: PowderAssignment[]) => void
  addPowder: (slot: EquipmentSlot, powder: PowderAssignment) => void
  removePowder: (slot: EquipmentSlot, index: number) => void
  setSkillPoint: (skill: keyof SkillPoints, value: number) => void
  setSkillPoints: (points: SkillPoints) => void
  resetSkillPoints: () => void
  setTome: (slot: TomeSlot, tomeName: string | null) => void
  setGuildTomeSkillPoint: (skill: keyof SkillPoints, value: number) => void
  setAspect: (index: number, name: string | null) => void
  setAspects: (aspects: (string | null)[]) => void
  setAspectTier: (index: number, tier: number) => void
  setAspectTiers: (tiers: number[]) => void
  setBuildName: (name: string) => void
  setCustomBuildName: (name: string | null) => void
  setFavorited: (fav: boolean) => void
  // Active ability tree node IDs (shared with SpellDisplay for damage calc)
  activeAbilityNodes: number[]
  setActiveAbilityNodes: (ids: number[]) => void
  // Radiance/Divine Honor boosts
  radianceEnabled: boolean
  divineHonorEnabled: boolean
  setRadiance: (enabled: boolean) => void
  setDivineHonor: (enabled: boolean) => void

  // Team / party buffs
  warScreamEnabled: boolean      // Warrior War Scream: +20% resistance to allies
  emboldCryEnabled: boolean      // Warrior Emboldening Cry: +8% dmg +5% resistance
  vengefulSpiritEnabled: boolean // Shaman Vengeful Spirit: +20% dmg to allies
  fortitudeEnabled: boolean      // Mage Fortitude: +40% dmg to allies
  eldritchCallEnabled: boolean   // Shaman Eldritch Call: -15% enemy resistance
  setWarScream: (enabled: boolean) => void
  setEmboldCry: (enabled: boolean) => void
  setVengefulSpirit: (enabled: boolean) => void
  setFortitude: (enabled: boolean) => void
  setEldritchCall: (enabled: boolean) => void

  // Ability tree toggle states (keyed by toggle name string)
  atreeToggles: Record<string, boolean>
  setAtreeToggle: (toggleName: string, active: boolean) => void
  // Ability tree slider values (keyed by slider name string)
  atreeSliders: Record<string, number>
  setAtreeSlider: (sliderName: string, value: number) => void

  // Powder special toggles (weapon specials with "Damage Boost": Courage, Curse, Wind Prison)
  powderSpecialToggles: Record<string, boolean>
  setPowderSpecialToggle: (name: string, enabled: boolean) => void
  // Armor powder boost sliders — element-specific damage % from armor specials (keyed by element)
  armorPowderBoosts: Record<string, number>
  setArmorPowderBoost: (element: string, value: number) => void

  renameCraftedInSlot: (slot: EquipmentSlot, newName: string) => void
  resetBuild: () => void
}

const emptyEquipment = (): Record<EquipmentSlot, Item | null> => ({
  helmet: null,
  chestplate: null,
  leggings: null,
  boots: null,
  weapon: null,
  ring1: null,
  ring2: null,
  bracelet: null,
  necklace: null,
})

const emptyPowders = (): Record<EquipmentSlot, PowderAssignment[]> => ({
  helmet: [],
  chestplate: [],
  leggings: [],
  boots: [],
  weapon: [],
  ring1: [],
  ring2: [],
  bracelet: [],
  necklace: [],
})

const emptySkillPoints = (): SkillPoints => ({
  strength: 0,
  dexterity: 0,
  intelligence: 0,
  defense: 0,
  agility: 0,
})

const MAX_MANUAL_SKILL_POINTS = 150

function clampManualSkillPoint(value: number): number {
  return Math.max(0, Math.min(MAX_MANUAL_SKILL_POINTS, value))
}

const emptyTomes = (): Record<TomeSlot, string | null> => ({
  weapon_tome_1: null,
  armor_tome_1: null,
  guild_tome_1: null,
  guild_tome_2: null,
  guild_tome_3: null,
  guild_tome_4: null,
  guild_tome_5: null,
  guild_tome_6: null,
  guild_tome_7: null,
  guild_tome_8: null,
  guild_tome_9: null,
  guild_tome_10: null,
  guild_tome_11: null,
  guild_tome_12: null,
})

export const useBuildStore = create<BuildState>()(
  persist(
  (set) => ({
  level: 121,
  classType: 'warrior',
  equipment: emptyEquipment(),
  powders: emptyPowders(),
  skillPoints: emptySkillPoints(),
  tomes: emptyTomes(),
  guildTomeSkillPoints: emptySkillPoints(),
  aspects: Array(5).fill(null),
  aspectTiers: Array(5).fill(0),
  buildName: 'My Build',
  customBuildName: null,
  isFavorited: false,
  savedCraftedItems: [],
  favoritedCraftedItemNames: [],
  craftedSources: {},
  activeAbilityNodes: [],
  radianceEnabled: false,
  divineHonorEnabled: false,
  warScreamEnabled: false,
  emboldCryEnabled: false,
  vengefulSpiritEnabled: false,
  fortitudeEnabled: false,
  eldritchCallEnabled: false,
  atreeToggles: {},
  atreeSliders: {},
  powderSpecialToggles: {},
  armorPowderBoosts: {},

  setLevel: (level, maxLevel = 121) => set({ level: Math.max(1, Math.min(maxLevel, level)) }),

  setClass: (classType) => set({ classType, aspects: Array(5).fill(null), aspectTiers: Array(5).fill(0), activeAbilityNodes: [], atreeToggles: {}, atreeSliders: {} }),

  setEquipment: (slot, item) => set((state) => {
    const rest = { ...state.craftedSources }
    delete rest[slot]
    return {
      equipment: { ...state.equipment, [slot]: item },
      powders: { ...state.powders, [slot]: [] }, // reset powders when changing item
      craftedSources: rest, // clear crafted source when item changes
    }
  }),

  clearEquipment: (slot) => set((state) => {
    const rest = { ...state.craftedSources }
    delete rest[slot]
    return {
      equipment: { ...state.equipment, [slot]: null },
      powders: { ...state.powders, [slot]: [] },
      craftedSources: rest,
    }
  }),

  clearAllEquipment: () => set({
    equipment: emptyEquipment(),
    powders: emptyPowders(),
    skillPoints: emptySkillPoints(),
    craftedSources: {},
    activeAbilityNodes: [],
    atreeToggles: {},
    atreeSliders: {},
  }),

  setPowders: (slot, powders) => set((state) => ({
    powders: { ...state.powders, [slot]: powders },
  })),

  addPowder: (slot, powder) => set((state) => {
    const item = state.equipment[slot]
    const current = state.powders[slot]
    if (!item || current.length >= item.powderSlots) return state
    return { powders: { ...state.powders, [slot]: [...current, powder] } }
  }),

  removePowder: (slot, index) => set((state) => ({
    powders: {
      ...state.powders,
      [slot]: state.powders[slot].filter((_, i) => i !== index),
    },
  })),

  setSkillPoint: (skill, value) => set((state) => ({
    skillPoints: {
      ...state.skillPoints,
      [skill]: clampManualSkillPoint(value),
    },
  })),

  setSkillPoints: (points) => set({
    skillPoints: {
      strength: clampManualSkillPoint(points.strength),
      dexterity: clampManualSkillPoint(points.dexterity),
      intelligence: clampManualSkillPoint(points.intelligence),
      defense: clampManualSkillPoint(points.defense),
      agility: clampManualSkillPoint(points.agility),
    },
  }),

  resetSkillPoints: () => set({ skillPoints: emptySkillPoints() }),

  setTome: (slot, tomeName) => set((state) => ({
    tomes: { ...state.tomes, [slot]: tomeName },
  })),

  setGuildTomeSkillPoint: (skill, value) => set((state) => ({
    guildTomeSkillPoints: {
      ...state.guildTomeSkillPoints,
      [skill]: Math.max(0, Math.min(4, value)),
    },
  })),

  setAspect: (index, name) => set((state) => {
    const next = [...state.aspects]
    next[index] = name
    return { aspects: next }
  }),

  setAspects: (aspects) => set({ aspects }),

  setAspectTier: (index, tier) => set((state) => {
    const next = [...state.aspectTiers]
    next[index] = tier
    return { aspectTiers: next }
  }),

  setAspectTiers: (tiers) => set({ aspectTiers: tiers }),

  setBuildName: (name) => set({ buildName: name }),

  setCustomBuildName: (name) => set({ customBuildName: name }),

  setFavorited: (fav) => set({ isFavorited: fav }),

  saveCraftedItem: (item) => set((state) => {
    const idx = state.savedCraftedItems.findIndex(i => i.name === item.name)
    if (idx >= 0) {
      const next = [...state.savedCraftedItems]
      next[idx] = item
      return { savedCraftedItems: next }
    }
    return { savedCraftedItems: [...state.savedCraftedItems, item] }
  }),

  removeSavedCraftedItem: (name) => set((state) => ({
    savedCraftedItems: state.savedCraftedItems.filter(i => i.name !== name),
  })),

  toggleFavoriteCraftedItem: (name) => set((state) => {
    const isFav = state.favoritedCraftedItemNames.includes(name)
    return {
      favoritedCraftedItemNames: isFav
        ? state.favoritedCraftedItemNames.filter(n => n !== name)
        : [...state.favoritedCraftedItemNames, name],
    }
  }),

  setCraftedSource: (slot, data) => set((state) => {
    if (data === null) {
      const rest = { ...state.craftedSources }
      delete rest[slot]
      return { craftedSources: rest }
    }
    return { craftedSources: { ...state.craftedSources, [slot]: data } }
  }),

  setActiveAbilityNodes: (ids) => set({ activeAbilityNodes: ids }),

  setRadiance: (enabled) => set({ radianceEnabled: enabled }),
  setDivineHonor: (enabled) => set({ divineHonorEnabled: enabled }),

  setWarScream: (enabled) => set({ warScreamEnabled: enabled }),
  setEmboldCry: (enabled) => set({ emboldCryEnabled: enabled }),
  setVengefulSpirit: (enabled) => set({ vengefulSpiritEnabled: enabled }),
  setFortitude: (enabled) => set({ fortitudeEnabled: enabled }),
  setEldritchCall: (enabled) => set({ eldritchCallEnabled: enabled }),

  setAtreeToggle: (toggleName, active) => set((state) => ({
    atreeToggles: { ...state.atreeToggles, [toggleName]: active },
  })),

  setAtreeSlider: (sliderName, value) => set((state) => ({
    atreeSliders: { ...state.atreeSliders, [sliderName]: value },
  })),

  setPowderSpecialToggle: (name, enabled) => set((state) => ({
    powderSpecialToggles: { ...state.powderSpecialToggles, [name]: enabled },
  })),

  setArmorPowderBoost: (element, value) => set((state) => ({
    armorPowderBoosts: { ...state.armorPowderBoosts, [element]: value },
  })),

  renameCraftedInSlot: (slot, newName) => set((state) => {
    const item = state.equipment[slot]
    if (!item || !item.isCrafted) return state
    const renamed = { ...item, name: newName, displayName: newName }
    return {
      equipment: { ...state.equipment, [slot]: renamed },
      savedCraftedItems: state.savedCraftedItems.map(i => i.name === item.name ? renamed : i),
    }
  }),

  resetBuild: () => set({
    level: 121,
    classType: 'warrior',
    equipment: emptyEquipment(),
    powders: emptyPowders(),
    skillPoints: emptySkillPoints(),
    tomes: emptyTomes(),
    guildTomeSkillPoints: emptySkillPoints(),
    aspects: Array(5).fill(null),
    aspectTiers: Array(5).fill(0),
    buildName: 'My Build',
    customBuildName: null,
    isFavorited: false,
    craftedSources: {},
    radianceEnabled: false,
    divineHonorEnabled: false,
    warScreamEnabled: false,
    emboldCryEnabled: false,
    vengefulSpiritEnabled: false,
    fortitudeEnabled: false,
    eldritchCallEnabled: false,
    activeAbilityNodes: [],
    atreeToggles: {},
    atreeSliders: {},
    powderSpecialToggles: {},
    armorPowderBoosts: {},
  }),
  }),
  {
    name: 'wynnextras-build',
    version: 2,
    migrate: (s: unknown, version: number) => {
      const state = s as Partial<BuildState>
      if (version < 2) {
        // Fruma migration: bump default level from 106 to 121
        if (state.level === 106) state.level = 121
      }
      return state as BuildState
    },
    // Persist everything except function actions
    partialize: (state) => ({
      level: state.level,
      classType: state.classType,
      buildName: state.buildName,
      customBuildName: state.customBuildName,
      isFavorited: state.isFavorited,
      equipment: state.equipment,
      powders: state.powders,
      skillPoints: state.skillPoints,
      tomes: state.tomes,
      guildTomeSkillPoints: state.guildTomeSkillPoints,
      aspects: state.aspects,
      aspectTiers: state.aspectTiers,
      savedCraftedItems: state.savedCraftedItems,
      favoritedCraftedItemNames: state.favoritedCraftedItemNames,
      craftedSources: state.craftedSources,
      activeAbilityNodes: state.activeAbilityNodes,
      radianceEnabled: state.radianceEnabled,
      divineHonorEnabled: state.divineHonorEnabled,
      warScreamEnabled: state.warScreamEnabled,
      emboldCryEnabled: state.emboldCryEnabled,
      vengefulSpiritEnabled: state.vengefulSpiritEnabled,
      fortitudeEnabled: state.fortitudeEnabled,
      eldritchCallEnabled: state.eldritchCallEnabled,
      atreeToggles: state.atreeToggles,
      atreeSliders: state.atreeSliders,
      powderSpecialToggles: state.powderSpecialToggles,
      armorPowderBoosts: state.armorPowderBoosts,
    }),
  }
))

// Selector helpers
export function getEquippedItems(state: BuildState): Item[] {
  return EQUIPMENT_SLOTS
    .map(slot => state.equipment[slot])
    .filter((item): item is Item => item !== null)
}

export function getTotalSkillReqs(state: BuildState): SkillPoints {
  const reqs = emptySkillPoints()
  for (const slot of EQUIPMENT_SLOTS) {
    const item = state.equipment[slot]
    if (!item) continue
    for (const [skill, val] of Object.entries(item.skillReqs)) {
      const key = skill as keyof SkillPoints
      reqs[key] = Math.max(reqs[key], val ?? 0)
    }
  }
  return reqs
}
