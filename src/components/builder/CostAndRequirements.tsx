import { useMemo, useState } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { Panel } from '../ui/Panel'

const EMPTY_INGREDIENT_ID = 4000

export function CostAndRequirements() {
  const [speedMode, setSpeedMode] = useState(false)
  const equipment = useBuildStore((s) => s.equipment)
  const recipes = useDataStore((s) => s.recipes)
  const ingredients = useDataStore((s) => s.ingredients)

  const recipesById = useMemo(() => new Map(recipes.map(r => [r.id, r])), [recipes])
  const ingredientsById = useMemo(() => new Map(ingredients.map(i => [i.id, i])), [ingredients])

  const { quests, materials, ingredientCounts } = useMemo(() => {
    const quests: string[] = []
    const materialMap = new Map<string, number>()
    // Profession Speed halves the cost of each individual craft, rounded down —
    // so it has to be applied per item before summing, not on the total.
    const materialSpeedMap = new Map<string, number>()
    const ingredientMap = new Map<string, number>()

    for (const item of Object.values(equipment)) {
      if (!item) continue

      // Quest requirements
      if (item.quest && !quests.includes(item.quest)) {
        quests.push(item.quest)
      }

      // Crafted item costs
      if (item.isCrafted && item.craftSourceData) {
        const { recipeId, ingredientIds } = item.craftSourceData

        const recipe = recipesById.get(recipeId)
        if (recipe) {
          for (const mat of recipe.materials) {
            materialMap.set(mat.item, (materialMap.get(mat.item) ?? 0) + mat.amount)
            materialSpeedMap.set(
              mat.item,
              (materialSpeedMap.get(mat.item) ?? 0) + Math.floor(mat.amount / 2),
            )
          }
        }

        for (const ingId of ingredientIds) {
          if (ingId === EMPTY_INGREDIENT_ID) continue
          const ing = ingredientsById.get(ingId)
          if (ing) {
            ingredientMap.set(ing.displayName, (ingredientMap.get(ing.displayName) ?? 0) + 1)
          }
        }
      }
    }

    return {
      quests,
      materials: [...materialMap.entries()].map(
        ([name, amount]) => [name, amount, materialSpeedMap.get(name) ?? 0] as const,
      ),
      ingredientCounts: [...ingredientMap.entries()].sort((a, b) => b[1] - a[1]),
    }
  }, [equipment, recipesById, ingredientsById])

  if (quests.length === 0 && materials.length === 0 && ingredientCounts.length === 0) {
    return null
  }

  return (
    <Panel padding="sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs text-text-muted uppercase tracking-wider">Cost & Requirements</h2>
        {materials.length > 0 && (
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={speedMode}
              onChange={e => setSpeedMode(e.target.checked)}
              className="w-3.5 h-3.5 accent-accent cursor-pointer"
            />
            <span className="text-[10px] text-text-muted">Profession Speed</span>
          </label>
        )}
      </div>

      <div className="flex flex-col gap-3">
        {quests.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Quests</div>
            <div className="flex flex-col gap-0.5">
              {quests.map(q => (
                <div key={q} className="flex items-center gap-1.5 text-xs text-text-secondary">
                  <span className="text-warning">◆</span>
                  {q}
                </div>
              ))}
            </div>
          </div>
        )}

        {materials.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Materials</div>
            <div className="flex flex-col gap-0.5">
              {materials.map(([name, amount, speedAmount]) => (
                <div key={name} className="flex items-center justify-between text-xs">
                  <span className="text-text-secondary">{name}</span>
                  <span className="font-mono text-text-muted">
                    ×{speedMode ? speedAmount : amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {ingredientCounts.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Ingredients</div>
            <div className="flex flex-col gap-0.5">
              {ingredientCounts.map(([name, count]) => (
                <div key={name} className="flex items-center justify-between text-xs">
                  <span className="text-text-secondary">{name}</span>
                  {count > 1 && (
                    <span className="font-mono text-text-muted">×{count}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}
