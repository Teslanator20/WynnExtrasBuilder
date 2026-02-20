import { useState, useMemo } from 'react'
import { useDataStore } from '../../store/dataStore'
import { useLoadData } from '../../data/useLoadData'
import { RARITY_COLORS } from '../../theme/colors'
import { ItemTooltip } from '../builder/ItemTooltip'
import type { Item, ItemType, Rarity, ClassType } from '../../data/items'

const ALL_TYPES: { value: ItemType | ''; label: string }[] = [
  { value: '', label: 'All Types' },
  { value: 'helmet', label: 'Helmet' },
  { value: 'chestplate', label: 'Chestplate' },
  { value: 'leggings', label: 'Leggings' },
  { value: 'boots', label: 'Boots' },
  { value: 'spear', label: 'Spear' },
  { value: 'bow', label: 'Bow' },
  { value: 'wand', label: 'Wand' },
  { value: 'dagger', label: 'Dagger' },
  { value: 'relik', label: 'Relik' },
  { value: 'ring', label: 'Ring' },
  { value: 'bracelet', label: 'Bracelet' },
  { value: 'necklace', label: 'Necklace' },
]

const ALL_RARITIES: { value: Rarity | ''; label: string }[] = [
  { value: '', label: 'All Rarities' },
  { value: 'mythic', label: 'Mythic' },
  { value: 'fabled', label: 'Fabled' },
  { value: 'legendary', label: 'Legendary' },
  { value: 'rare', label: 'Rare' },
  { value: 'unique', label: 'Unique' },
  { value: 'set', label: 'Set' },
  { value: 'normal', label: 'Normal' },
]

const RARITY_ORDER: Record<string, number> = {
  mythic: 0, fabled: 1, legendary: 2, rare: 3, unique: 4, set: 5, normal: 6, crafted: 7,
}

const ALL_CLASSES: { value: ClassType | ''; label: string }[] = [
  { value: '', label: 'All Classes' },
  { value: 'warrior', label: 'Warrior' },
  { value: 'archer', label: 'Archer' },
  { value: 'mage', label: 'Mage' },
  { value: 'assassin', label: 'Assassin' },
  { value: 'shaman', label: 'Shaman' },
]

type SortKey = 'level' | 'rarity' | 'name' | 'type'

const PAGE_SIZE = 60

function getItemKey(item: Item): string {
  const dmg = item.damage
  if (dmg) {
    const parts = []
    if (dmg.neutral) parts.push(`${dmg.neutral.min}-${dmg.neutral.max}`)
    if (dmg.earth) parts.push(`✤${dmg.earth.min}-${dmg.earth.max}`)
    if (dmg.thunder) parts.push(`✦${dmg.thunder.min}-${dmg.thunder.max}`)
    if (dmg.water) parts.push(`❉${dmg.water.min}-${dmg.water.max}`)
    if (dmg.fire) parts.push(`✹${dmg.fire.min}-${dmg.fire.max}`)
    if (dmg.air) parts.push(`❋${dmg.air.min}-${dmg.air.max}`)
    return parts.join(' ')
  }
  if (item.health) return `${item.health} HP`
  return ''
}

function getTopIds(item: Item, count = 2): string {
  if (!item.identifications || item.identifications.length === 0) return ''
  return item.identifications
    .slice(0, count)
    .map(id => {
      const name = id.name.replace(/([A-Z])/g, ' $1').trim()
      const val = id.max > 0 ? `+${id.max}` : `${id.max}`
      return `${val}${id.raw ? '' : '%'} ${name}`
    })
    .join(' · ')
}

export function AtlasPage() {
  const { isLoading } = useLoadData()
  const items = useDataStore(s => s.items)

  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<ItemType | ''>('')
  const [rarityFilter, setRarityFilter] = useState<Rarity | ''>('')
  const [classFilter, setClassFilter] = useState<ClassType | ''>('')
  const [minLevel, setMinLevel] = useState('')
  const [maxLevel, setMaxLevel] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('level')
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(0)
  const [hoveredItem, setHoveredItem] = useState<Item | null>(null)
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 })

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    const minLv = minLevel ? parseInt(minLevel) : 0
    const maxLv = maxLevel ? parseInt(maxLevel) : 999

    return items
      .filter(item => {
        if (item.rarity === 'crafted') return false
        if (typeFilter && item.type !== typeFilter) return false
        if (rarityFilter && item.rarity !== rarityFilter) return false
        if (classFilter && item.classReq && item.classReq !== classFilter) return false
        if (classFilter && !item.classReq && ['spear','bow','wand','dagger','relik'].includes(item.type)) return false
        if (item.level < minLv || item.level > maxLv) return false
        if (q && !item.name.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        let cmp = 0
        switch (sortKey) {
          case 'level': cmp = a.level - b.level; break
          case 'rarity': cmp = (RARITY_ORDER[a.rarity] ?? 9) - (RARITY_ORDER[b.rarity] ?? 9); break
          case 'name': cmp = a.name.localeCompare(b.name); break
          case 'type': cmp = a.type.localeCompare(b.type); break
        }
        return sortAsc ? cmp : -cmp
      })
  }, [items, query, typeFilter, rarityFilter, classFilter, minLevel, maxLevel, sortKey, sortAsc])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const paged = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortAsc(a => !a)
    else { setSortKey(key); setSortAsc(false) }
    setPage(0)
  }

  function resetFilters() {
    setQuery(''); setTypeFilter(''); setRarityFilter(''); setClassFilter('')
    setMinLevel(''); setMaxLevel(''); setPage(0)
  }

  const SortArrow = ({ k }: { k: SortKey }) => (
    <span className="ml-1 text-[10px] opacity-50">
      {sortKey === k ? (sortAsc ? '↑' : '↓') : '↕'}
    </span>
  )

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

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Item Atlas</h1>
        <p className="text-sm text-text-muted">{filtered.length.toLocaleString()} items</p>
      </div>

      {/* Filters */}
      <div className="glass-light rounded-xl p-4 mb-6 border border-white/[0.06]">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Search</label>
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setPage(0) }}
              placeholder="Item name..."
              className="w-full bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
            />
          </div>

          <div>
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Type</label>
            <select
              value={typeFilter}
              onChange={e => { setTypeFilter(e.target.value as ItemType | ''); setPage(0) }}
              className="bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 cursor-pointer"
            >
              {ALL_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Rarity</label>
            <select
              value={rarityFilter}
              onChange={e => { setRarityFilter(e.target.value as Rarity | ''); setPage(0) }}
              className="bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 cursor-pointer"
            >
              {ALL_RARITIES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Class</label>
            <select
              value={classFilter}
              onChange={e => { setClassFilter(e.target.value as ClassType | ''); setPage(0) }}
              className="bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 cursor-pointer"
            >
              {ALL_CLASSES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Level</label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={minLevel}
                onChange={e => { setMinLevel(e.target.value); setPage(0) }}
                placeholder="0"
                min={0} max={106}
                className="w-14 bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 text-center"
              />
              <span className="text-text-muted text-xs">–</span>
              <input
                type="number"
                value={maxLevel}
                onChange={e => { setMaxLevel(e.target.value); setPage(0) }}
                placeholder="106"
                min={0} max={106}
                className="w-14 bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 text-center"
              />
            </div>
          </div>

          <button
            onClick={resetFilters}
            className="px-3 py-1.5 rounded-lg text-xs text-text-muted border border-border hover:text-text-primary hover:border-white/25 transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="glass-light rounded-xl border border-white/[0.06] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                <th
                  className="px-4 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('name')}
                >
                  Name <SortArrow k="name" />
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('type')}
                >
                  Type <SortArrow k="type" />
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('level')}
                >
                  Lv. <SortArrow k="level" />
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('rarity')}
                >
                  Rarity <SortArrow k="rarity" />
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider">
                  Base Stats
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider hidden lg:table-cell">
                  Identifications
                </th>
              </tr>
            </thead>
            <tbody>
              {paged.map((item) => (
                <tr
                  key={`${item.id}-${item.name}`}
                  className="border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors relative cursor-default"
                  onMouseEnter={(e) => {
                    setHoveredItem(item)
                    setTooltipPos({ x: e.clientX + 16, y: e.clientY - 10 })
                  }}
                  onMouseMove={(e) => setTooltipPos({ x: e.clientX + 16, y: e.clientY - 10 })}
                  onMouseLeave={() => setHoveredItem(null)}
                >
                  <td className="px-4 py-2">
                    <span className="font-medium" style={{ color: RARITY_COLORS[item.rarity] || '#FFFFFF' }}>
                      {item.name}
                    </span>
                    {item.classReq && (
                      <span className="ml-2 text-[10px] text-text-muted capitalize">{item.classReq}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-secondary capitalize">{item.type}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-primary">{item.level}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className="text-[11px] px-1.5 py-0.5 rounded capitalize"
                      style={{
                        color: RARITY_COLORS[item.rarity] || '#FFFFFF',
                        background: `${RARITY_COLORS[item.rarity]}18` || 'transparent',
                      }}
                    >
                      {item.rarity}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-muted">{getItemKey(item)}</span>
                  </td>
                  <td className="px-3 py-2 hidden lg:table-cell">
                    <span className="text-[11px] text-text-muted">{getTopIds(item)}</span>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-muted text-sm">
                    No items match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-xs text-text-muted">
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex gap-1">
            <button
              onClick={() => setPage(0)}
              disabled={page === 0}
              className="px-2 py-1 text-xs rounded border border-border text-text-muted hover:text-text-primary hover:border-white/25 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              «
            </button>
            <button
              onClick={() => setPage(p => p - 1)}
              disabled={page === 0}
              className="px-2 py-1 text-xs rounded border border-border text-text-muted hover:text-text-primary hover:border-white/25 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              ‹
            </button>
            {/* Page numbers around current */}
            {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
              const p = Math.max(0, Math.min(totalPages - 7, page - 3)) + i
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                    p === page
                      ? 'border-glow-purple/40 bg-glow-purple/15 text-glow-purple'
                      : 'border-border text-text-muted hover:text-text-primary hover:border-white/25'
                  }`}
                >
                  {p + 1}
                </button>
              )
            })}
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={page >= totalPages - 1}
              className="px-2 py-1 text-xs rounded border border-border text-text-muted hover:text-text-primary hover:border-white/25 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              ›
            </button>
            <button
              onClick={() => setPage(totalPages - 1)}
              disabled={page >= totalPages - 1}
              className="px-2 py-1 text-xs rounded border border-border text-text-muted hover:text-text-primary hover:border-white/25 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              »
            </button>
          </div>
        </div>
      )}

      {/* Hover tooltip */}
      {hoveredItem && (
        <div
          style={{
            position: 'fixed',
            left: tooltipPos.x,
            top: tooltipPos.y,
            zIndex: 99999,
            pointerEvents: 'none',
            maxWidth: 320,
          }}
        >
          <ItemTooltip item={hoveredItem} />
        </div>
      )}
    </div>
  )
}
