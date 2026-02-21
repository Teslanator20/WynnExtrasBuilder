import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFavoritesStore } from '../../store/favoritesStore'
import { GlassCard } from '../ui/GlassCard'
import { RARITY_COLORS } from '../../theme/colors'
import type { ClassType } from '../../data/items'

const CLASS_COLORS: Record<ClassType, string> = {
  warrior:  '#FF5555',
  archer:   '#55FF55',
  mage:     '#55FFFF',
  assassin: '#FFFF55',
  shaman:   '#FF55FF',
}
const CLASS_LABELS: Record<ClassType, string> = {
  warrior: 'WAR', archer: 'ARR', mage: 'MAG', assassin: 'ASN', shaman: 'SHA',
}
const SKILL_LABELS: Record<string, string> = {
  ARMOURING: 'Armouring', TAILORING: 'Tailoring', WEAPONSMITHING: 'Weaponsmithing',
  WOODWORKING: 'Woodworking', JEWELING: 'Jeweling', COOKING: 'Cooking',
  ALCHEMISM: 'Alchemism', SCRIBING: 'Scribing',
}

function timeAgo(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`
  return `${Math.floor(d / 86_400_000)}d ago`
}

const TrashIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
    <polyline points="3 6 5 6 21 6"/>
    <path d="m19 6-.867 14.142A2 2 0 0 1 16.138 22H7.862a2 2 0 0 1-1.995-1.858L5 6m5 0V4h4v2"/>
  </svg>
)

type Tab = 'builds' | 'items' | 'recipes'

export function LibraryPage() {
  const [tab, setTab] = useState<Tab>('builds')
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  const builds   = useFavoritesStore((s) => s.builds)
  const items    = useFavoritesStore((s) => s.items)
  const recipes  = useFavoritesStore((s) => s.recipes)
  const removeBuild  = useFavoritesStore((s) => s.removeBuild)
  const removeItem   = useFavoritesStore((s) => s.removeItem)
  const toggleRecipe = useFavoritesStore((s) => s.toggleRecipe)

  const q = query.toLowerCase()
  const filteredBuilds  = builds.filter((b) => b.name.toLowerCase().includes(q))
  const filteredItems   = items.filter((i) => (i.displayName ?? i.name).toLowerCase().includes(q))
  const filteredRecipes = recipes.filter(
    (r) => r.name.toLowerCase().includes(q) || (SKILL_LABELS[r.skill] ?? r.skill).toLowerCase().includes(q),
  )

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'builds',  label: 'Builds',  count: builds.length },
    { key: 'items',   label: 'Items',   count: items.length },
    { key: 'recipes', label: 'Recipes', count: recipes.length },
  ]

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text-primary mb-1">Library</h1>
        <p className="text-sm text-text-muted">Your saved builds, items, and crafting recipes</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-surface border border-border rounded-full p-1 w-fit mb-5">
        {tabs.map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => { setTab(key); setQuery('') }}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium transition-all cursor-pointer ${
              tab === key
                ? 'bg-glow-purple/20 text-glow-purple'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {label}
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${
              tab === key ? 'bg-glow-purple/20 text-glow-purple' : 'bg-surface-hover text-text-dim'
            }`}>
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* Filter */}
      <div className="relative mb-5">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        </svg>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Filter ${tab}…`}
          className="w-full bg-surface border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
        />
      </div>

      {/* ── Builds ── */}
      {tab === 'builds' && (
        <div className="space-y-2">
          {filteredBuilds.length === 0 && (
            <EmptyState
              empty={builds.length === 0}
              emptyMsg="No saved builds yet. Click ★ in the builder to save a build."
              filteredMsg="No builds match your filter."
            />
          )}
          {filteredBuilds.map((build) => {
            const cc = CLASS_COLORS[build.classType]
            return (
              <GlassCard key={build.id} padding="sm" hoverable>
                <div className="flex items-center gap-4">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0"
                    style={{ background: `${cc}22`, color: cc, border: `1px solid ${cc}44` }}
                  >
                    {CLASS_LABELS[build.classType]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-text-primary truncate">{build.name}</div>
                    <div className="text-xs text-text-muted mt-0.5">
                      Lv.&nbsp;{build.level} · {build.classType.charAt(0).toUpperCase() + build.classType.slice(1)} · {timeAgo(build.savedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => navigate(`/builder/${build.hash}`)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium bg-glow-purple/15 text-glow-purple border border-glow-purple/25 hover:bg-glow-purple/25 transition-all cursor-pointer"
                    >
                      Load
                    </button>
                    <button
                      onClick={() => removeBuild(build.id)}
                      className="p-1.5 text-text-muted hover:text-red-400 transition-colors cursor-pointer rounded-lg hover:bg-red-400/10"
                      aria-label="Remove"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}

      {/* ── Items ── */}
      {tab === 'items' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {filteredItems.length === 0 && (
            <div className="col-span-2">
              <EmptyState
                empty={items.length === 0}
                emptyMsg="No saved items yet. Click ★ on an equipped item to save it."
                filteredMsg="No items match your filter."
              />
            </div>
          )}
          {filteredItems.map((item) => {
            const color = (RARITY_COLORS as Record<string, string>)[item.rarity] ?? '#FFFFFF'
            return (
              <GlassCard key={item.name} padding="sm">
                <div className="flex items-center gap-3" style={{ borderLeft: `3px solid ${color}`, paddingLeft: '10px' }}>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color }}>
                      {item.displayName ?? item.name}
                    </div>
                    <div className="text-xs text-text-muted capitalize mt-0.5">
                      {item.type.replace(/_/g, ' ')} · Lv.&nbsp;{item.level} · {timeAgo(item.savedAt)}
                    </div>
                  </div>
                  <button
                    onClick={() => removeItem(item.name)}
                    className="p-1.5 text-text-muted hover:text-red-400 transition-colors cursor-pointer rounded-lg hover:bg-red-400/10 shrink-0"
                    aria-label="Remove"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}

      {/* ── Recipes ── */}
      {tab === 'recipes' && (
        <div className="space-y-2">
          {filteredRecipes.length === 0 && (
            <EmptyState
              empty={recipes.length === 0}
              emptyMsg="No saved recipes yet. Click ★ in the crafter to save a recipe."
              filteredMsg="No recipes match your filter."
            />
          )}
          {filteredRecipes.map((recipe) => (
            <GlassCard key={recipe.recipeId} padding="sm" hoverable>
              <div className="flex items-center gap-4">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center text-lg bg-surface-hover shrink-0">
                  🔨
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-text-primary">
                    {recipe.name}
                    <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-surface-hover text-text-muted font-normal">
                      {SKILL_LABELS[recipe.skill] ?? recipe.skill}
                    </span>
                  </div>
                  <div className="text-xs text-text-muted mt-0.5">{timeAgo(recipe.savedAt)}</div>
                </div>
                <button
                  onClick={() => toggleRecipe(recipe)}
                  className="p-1.5 text-text-muted hover:text-red-400 transition-colors cursor-pointer rounded-lg hover:bg-red-400/10 shrink-0"
                  aria-label="Remove"
                >
                  <TrashIcon />
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}

function EmptyState({ empty, emptyMsg, filteredMsg }: { empty: boolean; emptyMsg: string; filteredMsg: string }) {
  return (
    <div className="text-center py-16 text-text-muted text-sm">
      <div className="text-3xl mb-3 opacity-40">✦</div>
      {empty ? emptyMsg : filteredMsg}
    </div>
  )
}
