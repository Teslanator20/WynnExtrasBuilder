import { useState, Fragment } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useBuildStore } from '../../store/buildStore'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'
import { IDENTIFICATION_NAMES } from '../../data/items'
import { getItemCategory } from '../../data/items'
import type { Item, ItemType, Rarity, AttackSpeed, Element, ClassType } from '../../data/items'
import { RARITY_COLORS } from '../../theme/colors'

const ITEM_TYPES: { value: ItemType; label: string; category: string }[] = [
  { value: 'helmet', label: 'Helmet', category: 'Armor' },
  { value: 'chestplate', label: 'Chestplate', category: 'Armor' },
  { value: 'leggings', label: 'Leggings', category: 'Armor' },
  { value: 'boots', label: 'Boots', category: 'Armor' },
  { value: 'spear', label: 'Spear', category: 'Weapon' },
  { value: 'bow', label: 'Bow', category: 'Weapon' },
  { value: 'wand', label: 'Wand', category: 'Weapon' },
  { value: 'dagger', label: 'Dagger', category: 'Weapon' },
  { value: 'relik', label: 'Relik', category: 'Weapon' },
  { value: 'ring', label: 'Ring', category: 'Accessory' },
  { value: 'bracelet', label: 'Bracelet', category: 'Accessory' },
  { value: 'necklace', label: 'Necklace', category: 'Accessory' },
]

const RARITIES: { value: Rarity; label: string }[] = [
  { value: 'mythic', label: 'Mythic' },
  { value: 'fabled', label: 'Fabled' },
  { value: 'legendary', label: 'Legendary' },
  { value: 'rare', label: 'Rare' },
  { value: 'unique', label: 'Unique' },
  { value: 'set', label: 'Set' },
  { value: 'normal', label: 'Normal' },
  { value: 'crafted', label: 'Crafted' },
]

const WEAPON_CLASSES: Record<string, ClassType> = {
  spear: 'warrior', bow: 'archer', wand: 'mage', dagger: 'assassin', relik: 'shaman',
}

const ATTACK_SPEEDS: AttackSpeed[] = [
  'super_slow', 'very_slow', 'slow', 'normal', 'fast', 'very_fast', 'super_fast',
]

const ELEMENTS: { key: Element; label: string; color: string }[] = [
  { key: 'earth', label: 'Earth', color: '#00AA00' },
  { key: 'thunder', label: 'Thunder', color: '#FFAA00' },
  { key: 'water', label: 'Water', color: '#55AAFF' },
  { key: 'fire', label: 'Fire', color: '#FF5555' },
  { key: 'air', label: 'Air', color: '#EEEEEE' },
]

const SKILLS: { key: keyof SkillEntry; label: string }[] = [
  { key: 'strength', label: 'Strength' },
  { key: 'dexterity', label: 'Dexterity' },
  { key: 'intelligence', label: 'Intelligence' },
  { key: 'defense', label: 'Defense' },
  { key: 'agility', label: 'Agility' },
]

interface SkillEntry {
  strength: string
  dexterity: string
  intelligence: string
  defense: string
  agility: string
}

interface IdentEntry {
  name: string
  min: string
  max: string
}

interface DamageEntry {
  min: string
  max: string
  enabled: boolean
}

const ID_LABELS: Partial<Record<string, string>> = {
  rawStrength: 'Strength', rawDexterity: 'Dexterity', rawIntelligence: 'Intelligence',
  rawDefence: 'Defense', rawAgility: 'Agility',
  healthRegen: 'Health Regen %', rawHealthRegen: 'Health Regen Raw',
  manaRegen: 'Mana Regen', manaSteal: 'Mana Steal',
  lifeSteal: 'Life Steal', rawLifeSteal: 'Life Steal Raw',
  walkSpeed: 'Walk Speed', sprint: 'Sprint',
  exploding: 'Exploding', poison: 'Poison', thorns: 'Thorns', reflection: 'Reflection',
  stealing: 'Stealing', xpBonus: 'XP Bonus', lootBonus: 'Loot Bonus',
  rawHealth: 'Bonus HP',
  earthDamage: 'Earth Damage %', thunderDamage: 'Thunder Damage %',
  waterDamage: 'Water Damage %', fireDamage: 'Fire Damage %', airDamage: 'Air Damage %',
  earthDefence: 'Earth Defense', thunderDefence: 'Thunder Defense',
  waterDefence: 'Water Defense', fireDefence: 'Fire Defense', airDefence: 'Air Defense',
  spellDamage: 'Spell Damage %', rawSpellDamage: 'Spell Damage Raw',
  mainAttackDamage: 'Main Attack %', rawMainAttackDamage: 'Main Attack Raw',
  spellCostPct1: 'Spell Cost 1 %', spellCostRaw1: 'Spell Cost 1 Raw',
  spellCostPct2: 'Spell Cost 2 %', spellCostRaw2: 'Spell Cost 2 Raw',
  spellCostPct3: 'Spell Cost 3 %', spellCostRaw3: 'Spell Cost 3 Raw',
  spellCostPct4: 'Spell Cost 4 %', spellCostRaw4: 'Spell Cost 4 Raw',
  attackSpeed: 'Attack Speed %', rawAttackSpeed: 'Attack Speed Raw',
  jumpHeight: 'Jump Height', soulPointRegen: 'Soul Pt Regen',
  knockback: 'Knockback', slowEnemy: 'Slow Enemy', weakenEnemy: 'Weaken Enemy',
}

type EquipmentSlot = 'helmet' | 'chestplate' | 'leggings' | 'boots' | 'weapon' | 'ring1' | 'ring2' | 'bracelet' | 'necklace'

const SLOT_FOR_TYPE: Record<ItemType, EquipmentSlot> = {
  helmet: 'helmet', chestplate: 'chestplate', leggings: 'leggings', boots: 'boots',
  spear: 'weapon', bow: 'weapon', wand: 'weapon', dagger: 'weapon', relik: 'weapon',
  ring: 'ring1', bracelet: 'bracelet', necklace: 'necklace',
}

function emptySkills(): SkillEntry {
  return { strength: '', dexterity: '', intelligence: '', defense: '', agility: '' }
}

function parseSkillEntry(e: SkillEntry) {
  return {
    strength: parseInt(e.strength) || 0,
    dexterity: parseInt(e.dexterity) || 0,
    intelligence: parseInt(e.intelligence) || 0,
    defense: parseInt(e.defense) || 0,
    agility: parseInt(e.agility) || 0,
  }
}

export function CustomPage() {
  const navigate = useNavigate()
  const setEquipment = useBuildStore(s => s.setEquipment)
  const saveCraftedItem = useBuildStore(s => s.saveCraftedItem)

  // Metadata
  const [name, setName] = useState('Custom Item')
  const [type, setType] = useState<ItemType>('helmet')
  const [level, setLevel] = useState('100')
  const [rarity, setRarity] = useState<Rarity>('crafted')
  const [attackSpeed, setAttackSpeed] = useState<AttackSpeed>('normal')
  const [powderSlots, setPowderSlots] = useState('0')

  // Skill reqs / bonuses
  const [skillReqs, setSkillReqs] = useState<SkillEntry>(emptySkills())
  const [skillBonuses, setSkillBonuses] = useState<SkillEntry>(emptySkills())

  // Base stats
  const [health, setHealth] = useState('')
  const [neutralDmg, setNeutralDmg] = useState<{ min: string; max: string }>({ min: '', max: '' })
  const [elemDmg, setElemDmg] = useState<Record<Element, DamageEntry>>({
    earth: { min: '', max: '', enabled: false },
    thunder: { min: '', max: '', enabled: false },
    water: { min: '', max: '', enabled: false },
    fire: { min: '', max: '', enabled: false },
    air: { min: '', max: '', enabled: false },
  })
  const [elemDef, setElemDef] = useState<Record<Element, string>>({
    earth: '', thunder: '', water: '', fire: '', air: '',
  })

  // Identifications
  const [idents, setIdents] = useState<IdentEntry[]>([])

  // Status
  const [addedTo, setAddedTo] = useState<string | null>(null)

  const isWeapon = ['spear', 'bow', 'wand', 'dagger', 'relik'].includes(type)
  const isArmor = ['helmet', 'chestplate', 'leggings', 'boots'].includes(type)

  function buildItem(): Item {
    const reqs = parseSkillEntry(skillReqs)
    const bonuses = parseSkillEntry(skillBonuses)
    const lvl = parseInt(level) || 1

    const damage = isWeapon ? {
      ...(neutralDmg.min || neutralDmg.max ? { neutral: { min: parseInt(neutralDmg.min) || 0, max: parseInt(neutralDmg.max) || 0 } } : {}),
      ...Object.fromEntries(
        ELEMENTS
          .filter(e => elemDmg[e.key].enabled)
          .map(e => [e.key, { min: parseInt(elemDmg[e.key].min) || 0, max: parseInt(elemDmg[e.key].max) || 0 }])
      ),
    } : undefined

    return {
      name,
      type,
      category: getItemCategory(type),
      rarity,
      level: lvl,
      levelRange: { min: Math.max(1, lvl - 10), max: lvl },
      classReq: isWeapon ? WEAPON_CLASSES[type] : undefined,
      skillReqs: reqs,
      skillBonuses: bonuses,
      health: isArmor && health ? parseInt(health) : undefined,
      damage,
      attackSpeed: isWeapon ? attackSpeed : undefined,
      earthDefense: isArmor && elemDef.earth ? parseInt(elemDef.earth) : undefined,
      thunderDefense: isArmor && elemDef.thunder ? parseInt(elemDef.thunder) : undefined,
      waterDefense: isArmor && elemDef.water ? parseInt(elemDef.water) : undefined,
      fireDefense: isArmor && elemDef.fire ? parseInt(elemDef.fire) : undefined,
      airDefense: isArmor && elemDef.air ? parseInt(elemDef.air) : undefined,
      identifications: idents
        .filter(i => i.name)
        .map(i => {
          const min = parseInt(i.min); const max = parseInt(i.max)
          return { name: i.name, min: isNaN(min) ? 0 : min, max: isNaN(max) ? (isNaN(min) ? 0 : min) : max }
        }),
      powderSlots: parseInt(powderSlots) || 0,
      id: -1,
      isCrafted: true,
    }
  }

  function handleAddToBuild() {
    const item = buildItem()
    saveCraftedItem(item)
    const slot = SLOT_FOR_TYPE[type]
    // For rings, try ring2 if ring1 is taken
    const buildStore = useBuildStore.getState()
    let targetSlot: EquipmentSlot = slot
    if (type === 'ring' && buildStore.equipment.ring1 !== null) {
      targetSlot = 'ring2'
    }
    setEquipment(targetSlot, item)
    setAddedTo(targetSlot)
    setTimeout(() => setAddedTo(null), 2000)
    navigate('/builder')
  }

  function handleSaveOnly() {
    const item = buildItem()
    saveCraftedItem(item)
    setAddedTo('saved')
    setTimeout(() => setAddedTo(null), 2000)
  }

  function addIdent() {
    setIdents(prev => [...prev, { name: '', min: '', max: '' }])
  }

  function updateIdent(idx: number, field: keyof IdentEntry, value: string) {
    setIdents(prev => prev.map((e, i) => i === idx ? { ...e, [field]: value } : e))
  }

  function removeIdent(idx: number) {
    setIdents(prev => prev.filter((_, i) => i !== idx))
  }

  const inputCls = "bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 transition-colors w-full"

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <motion.div
        className="mb-6"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <h1 className="text-2xl font-bold text-white mb-1">Custom Item Creator</h1>
        <p className="text-sm text-text-muted">Build theorycrafting items with custom stats</p>
      </motion.div>

      <motion.div
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.12, ease: 'easeOut' }}
      >
        {/* Left column */}
        <div className="flex flex-col gap-5">

          {/* Metadata */}
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Item Info</h2>
            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Name</label>
                <input type="text" value={name} onChange={e => setName(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Type</label>
                  <DarkSelect
                    value={type}
                    onChange={v => setType(v as ItemType)}
                    groups={['Armor', 'Weapon', 'Accessory'].map(cat => ({
                      label: cat,
                      options: ITEM_TYPES.filter(t => t.category === cat).map(t => ({ value: t.value, label: t.label })),
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Level</label>
                  <input
                    type="number" min={1} max={106} value={level}
                    onChange={e => setLevel(e.target.value)}
                    className={inputCls + ' text-center'}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Rarity</label>
                <DarkSelect
                  value={rarity}
                  onChange={v => setRarity(v as Rarity)}
                  options={RARITIES.map(r => ({ value: r.value, label: r.label, color: RARITY_COLORS[r.value] }))}
                  triggerStyle={{ color: RARITY_COLORS[rarity] }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Powder Slots</label>
                  <DarkSelect
                    value={powderSlots}
                    onChange={setPowderSlots}
                    options={[0, 1, 2, 3, 4, 5, 6].map(n => ({ value: String(n), label: String(n) }))}
                  />
                </div>
                {isWeapon && (
                  <div>
                    <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Attack Speed</label>
                    <DarkSelect
                      value={attackSpeed}
                      onChange={v => setAttackSpeed(v as AttackSpeed)}
                      options={ATTACK_SPEEDS.map(s => ({ value: s, label: s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) }))}
                    />
                  </div>
                )}
              </div>
            </div>
          </GlassCard>

          {/* Skill Reqs & Bonuses */}
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Skills</h2>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 gap-y-2 items-center">
              <div />
              <span className="text-[10px] text-text-muted uppercase tracking-wider text-center">Req</span>
              <span className="text-[10px] text-text-muted uppercase tracking-wider text-center">Bonus</span>
              {SKILLS.map(sk => (
                <Fragment key={sk.key}>
                  <span className="text-xs text-text-secondary">{sk.label}</span>
                  <input
                    type="number" min={0} max={200}
                    value={skillReqs[sk.key]}
                    onChange={e => setSkillReqs(prev => ({ ...prev, [sk.key]: e.target.value }))}
                    placeholder="0"
                    className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                  />
                  <input
                    type="number" min={-200} max={200}
                    value={skillBonuses[sk.key]}
                    onChange={e => setSkillBonuses(prev => ({ ...prev, [sk.key]: e.target.value }))}
                    placeholder="0"
                    className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                  />
                </Fragment>
              ))}
            </div>
          </GlassCard>

          {/* Base Stats */}
          {(isArmor || isWeapon) && (
            <GlassCard padding="sm">
              <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Base Stats</h2>
              {isArmor && (
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-xs text-text-secondary w-20">Health</span>
                  <input
                    type="number" value={health}
                    onChange={e => setHealth(e.target.value)}
                    placeholder="0"
                    className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-24"
                  />
                </div>
              )}
              {isWeapon && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-secondary w-16">Neutral</span>
                    <input
                      type="number" value={neutralDmg.min}
                      onChange={e => setNeutralDmg(p => ({ ...p, min: e.target.value }))}
                      placeholder="min"
                      className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                    />
                    <span className="text-text-muted text-xs">–</span>
                    <input
                      type="number" value={neutralDmg.max}
                      onChange={e => setNeutralDmg(p => ({ ...p, max: e.target.value }))}
                      placeholder="max"
                      className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                    />
                  </div>
                  {ELEMENTS.map(elem => (
                    <div key={elem.key} className="flex items-center gap-2">
                      <button
                        onClick={() => setElemDmg(p => ({ ...p, [elem.key]: { ...p[elem.key], enabled: !p[elem.key].enabled } }))}
                        className="text-xs w-16 text-left transition-opacity cursor-pointer"
                        style={{ color: elemDmg[elem.key].enabled ? elem.color : 'var(--color-text-dim)' }}
                      >
                        {elem.label}
                      </button>
                      {elemDmg[elem.key].enabled && (
                        <>
                          <input
                            type="number" value={elemDmg[elem.key].min}
                            onChange={e => setElemDmg(p => ({ ...p, [elem.key]: { ...p[elem.key], min: e.target.value } }))}
                            placeholder="min"
                            className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                          />
                          <span className="text-text-muted text-xs">–</span>
                          <input
                            type="number" value={elemDmg[elem.key].max}
                            onChange={e => setElemDmg(p => ({ ...p, [elem.key]: { ...p[elem.key], max: e.target.value } }))}
                            placeholder="max"
                            className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                          />
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          )}

          {/* Element Defenses (armor) */}
          {isArmor && (
            <GlassCard padding="sm">
              <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Element Defenses</h2>
              <div className="grid grid-cols-2 gap-2">
                {ELEMENTS.map(elem => (
                  <div key={elem.key} className="flex items-center gap-2">
                    <span className="text-xs w-16" style={{ color: elem.color }}>{elem.label}</span>
                    <input
                      type="number" value={elemDef[elem.key]}
                      onChange={e => setElemDef(p => ({ ...p, [elem.key]: e.target.value }))}
                      placeholder="0"
                      className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-20"
                    />
                  </div>
                ))}
              </div>
            </GlassCard>
          )}
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-5">

          {/* Identifications */}
          <GlassCard padding="sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs text-text-muted uppercase tracking-wider">Identifications</h2>
              <button
                onClick={addIdent}
                className="text-xs px-2 py-1 rounded border border-glow-purple/30 bg-glow-purple/10 text-glow-purple hover:bg-glow-purple/20 transition-colors cursor-pointer"
              >
                + Add
              </button>
            </div>
            {idents.length === 0 && (
              <p className="text-xs text-text-muted py-2">No identifications. Click + Add to begin.</p>
            )}
            <div className="flex flex-col gap-2">
              {idents.map((ident, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <DarkSelect
                    value={ident.name}
                    onChange={v => updateIdent(idx, 'name', v)}
                    placeholder="Select stat..."
                    options={IDENTIFICATION_NAMES.map(n => ({ value: n, label: ID_LABELS[n] || n }))}
                    className="flex-1"
                  />
                  <input
                    type="number" value={ident.min}
                    onChange={e => {
                      updateIdent(idx, 'min', e.target.value)
                      if (!ident.max) updateIdent(idx, 'max', e.target.value)
                    }}
                    placeholder="min"
                    className="bg-surface border border-border rounded px-1.5 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                  />
                  <span className="text-text-muted text-xs">–</span>
                  <input
                    type="number" value={ident.max}
                    onChange={e => updateIdent(idx, 'max', e.target.value)}
                    placeholder="max"
                    className="bg-surface border border-border rounded px-1.5 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 text-center w-16"
                  />
                  <button
                    onClick={() => removeIdent(idx)}
                    className="text-text-muted hover:text-red-400 transition-colors cursor-pointer text-sm leading-none"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Preview */}
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Preview</h2>
            <div className="bg-surface/50 rounded-lg p-3 font-mono text-xs leading-relaxed">
              <div className="font-semibold mb-1" style={{ color: RARITY_COLORS[rarity] }}>{name || 'Unnamed'}</div>
              <div className="text-gray-400">
                {type.charAt(0).toUpperCase() + type.slice(1)} · Level {level} · {RARITIES.find(r => r.value === rarity)?.label}
              </div>
              {isWeapon && <div className="text-gray-400">{attackSpeed.replace(/_/g, ' ')} · {powderSlots} powder slots</div>}
              {isArmor && health && <div className="text-red-300">❤ {health} HP</div>}
              {isWeapon && (neutralDmg.min || neutralDmg.max) && (
                <div className="text-gray-200">Neutral: {neutralDmg.min}–{neutralDmg.max}</div>
              )}
              {ELEMENTS.filter(e => elemDmg[e.key].enabled).map(e => (
                <div key={e.key} style={{ color: e.color }}>
                  {e.label}: {elemDmg[e.key].min}–{elemDmg[e.key].max}
                </div>
              ))}
              {SKILLS.filter(sk => parseInt(skillReqs[sk.key]) > 0).map(sk => (
                <div key={sk.key} className="text-yellow-200">Req {sk.label}: {skillReqs[sk.key]}</div>
              ))}
              {SKILLS.filter(sk => parseInt(skillBonuses[sk.key]) !== 0 && skillBonuses[sk.key] !== '').map(sk => (
                <div key={sk.key} className="text-green-300">+{skillBonuses[sk.key]} {sk.label}</div>
              ))}
              {idents.filter(i => i.name).map((i, idx) => (
                <div key={idx} className="text-green-300">
                  +{i.max || i.min} {ID_LABELS[i.name] || i.name}
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Add to Build */}
          <GlassCard padding="sm">
            <h2 className="text-xs text-text-muted uppercase tracking-wider mb-3">Actions</h2>
            <p className="text-xs text-text-muted mb-3">
              Item will be added to the <span className="text-text-secondary capitalize">{SLOT_FOR_TYPE[type]}</span> slot in the builder.
              Saved items are also searchable from any equipment slot.
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={handleAddToBuild}
                className={`w-full py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                  addedTo && addedTo !== 'saved'
                    ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                    : 'bg-glow-purple/20 text-glow-purple border border-glow-purple/30 hover:bg-glow-purple/30'
                }`}
              >
                {addedTo && addedTo !== 'saved' ? `Added to ${addedTo}! Redirecting...` : 'Save & Add to Builder'}
              </button>
              <button
                onClick={handleSaveOnly}
                className={`w-full py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                  addedTo === 'saved'
                    ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                    : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                }`}
              >
                {addedTo === 'saved' ? 'Saved!' : 'Save to Library'}
              </button>
            </div>
          </GlassCard>
        </div>
      </motion.div>
    </div>
  )
}
