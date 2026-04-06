// Hook to load game data on app startup

import { useEffect, useRef } from 'react'
import { useDataStore } from '../store/dataStore'
import type { DataSource } from '../store/dataStore'
import { fetchData } from './loader'
import { parseItemsData, parseTomesData, parseAspectsData, parseSetsData, parseRecipesData, parseIngredientsData } from './parser'
import type { AbilityNode } from './atree'


export function useLoadData(source: DataSource = 'production') {
  const {
    isLoaded, isLoading, dataSource,
    setLoading, setError, setDataSource,
    setItems, setTomes, setAspects, setAtreeData, setSets,
    setRecipes, setIngredients, setMajIds,
  } = useDataStore()

  // Track whether we triggered a source switch to avoid duplicate loads
  const switchingRef = useRef(false)

  // If data is loaded but for a different source, reset isLoaded to trigger a reload
  useEffect(() => {
    if (isLoaded && dataSource !== null && dataSource !== source && !isLoading && !switchingRef.current) {
      switchingRef.current = true
      useDataStore.setState({ isLoaded: false, dataSource: null })
    }
  }, [isLoaded, dataSource, source, isLoading])

  useEffect(() => {
    if (isLoaded || isLoading) return
    switchingRef.current = false

    const basePath = source === 'beta' ? '/data/beta'
                   : source === 'legacy' ? '/data/legacy'
                   : '/data'
    // Version suffix busts IndexedDB cache when data format changes
    const cachePrefix = source === 'beta' ? 'beta_v8_'
                      : source === 'legacy' ? 'legacy_v1_'
                      : 'prod_v2_'

    async function load() {
      setLoading(true)
      try {
        // Load all data in parallel
        const [rawItems, rawTomes, rawAspects, rawAtree, rawSets, rawRecipes, rawIngreds, rawMajIds] = await Promise.all([
          fetchData<{ items: never[] }>(`${basePath}/items.json`, `${cachePrefix}items`),
          fetchData<{ tomes: never[] }>(`${basePath}/tomes.json`, `${cachePrefix}tomes`).catch(() => ({ tomes: [] })),
          fetchData<Record<string, never[]>>(`${basePath}/aspects.json`, `${cachePrefix}aspects`).catch(() => ({})),
          fetchData<Record<string, AbilityNode[]>>(`${basePath}/atree.json`, `${cachePrefix}atree`).catch(() => ({})),
          fetchData<Record<string, unknown>>(`${basePath}/sets.json`, `${cachePrefix}sets`).catch(() => ({})),
          fetchData<{ recipes: never[] }>(`${basePath}/recipes.json`, `${cachePrefix}recipes`).catch(() => ({ recipes: [] })),
          fetchData<never[]>(`${basePath}/ingreds.json`, `${cachePrefix}ingreds`).catch(() => []),
          fetchData<Record<string, { displayName: string; description: string }>>(`${basePath}/majid.json`, `${cachePrefix}majids`).catch(() => ({})),
        ])

        const items = parseItemsData(rawItems)
        setItems(items)

        const tomes = parseTomesData(rawTomes)
        setTomes(tomes)

        const aspects = parseAspectsData(rawAspects)
        setAspects(aspects)

        setAtreeData(rawAtree)

        const sets = parseSetsData(rawSets)
        // Assign set membership to items (items.json doesn't have set fields)
        for (const itemSet of sets) {
          for (const itemName of itemSet.items) {
            const item = items.find(i => i.name === itemName)
            if (item) item.set = itemSet.name
          }
        }
        setSets(sets)

        const recipes = parseRecipesData(rawRecipes)
        setRecipes(recipes)

        const ingredients = parseIngredientsData(rawIngreds as never[])
        setIngredients(ingredients)

        setMajIds(rawMajIds)

        setDataSource(source)
        setLoading(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data')
        setLoading(false)
      }
    }

    load()
  }, [isLoaded, isLoading, source, setLoading, setError, setDataSource, setItems, setTomes, setAspects, setAtreeData, setSets, setRecipes, setIngredients, setMajIds])

  return { isLoaded, isLoading, error: useDataStore(s => s.error) }
}
