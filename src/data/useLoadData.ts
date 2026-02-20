// Hook to load game data on app startup

import { useEffect } from 'react'
import { useDataStore } from '../store/dataStore'
import { fetchData } from './loader'
import { parseItemsData, parseTomesData, parseAspectsData, parseSetsData } from './parser'
import type { AbilityNode } from './atree'


export function useLoadData() {
  const { isLoaded, isLoading, setLoading, setError, setItems, setTomes, setAspects, setAtreeData, setSets } = useDataStore()

  useEffect(() => {
    if (isLoaded || isLoading) return

    async function load() {
      setLoading(true)
      try {
        // Load all data in parallel
        const [rawItems, rawTomes, rawAspects, rawAtree, rawSets] = await Promise.all([
          fetchData<{ items: never[] }>('/data/items.json', 'items'),
          fetchData<{ tomes: never[] }>('/data/tomes.json', 'tomes').catch(() => ({ tomes: [] })),
          fetchData<Record<string, never[]>>('/data/aspects.json', 'aspects').catch(() => ({})),
          fetchData<Record<string, AbilityNode[]>>('/data/atree.json', 'atree').catch(() => ({})),
          fetchData<Record<string, unknown>>('/data/sets.json', 'sets').catch(() => ({})),
        ])

        const items = parseItemsData(rawItems)
        setItems(items)

        const tomes = parseTomesData(rawTomes)
        setTomes(tomes)

        const aspects = parseAspectsData(rawAspects)
        setAspects(aspects)

        setAtreeData(rawAtree)

        const sets = parseSetsData(rawSets)
        setSets(sets)

        setLoading(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data')
        setLoading(false)
      }
    }

    load()
  }, [isLoaded, isLoading, setLoading, setError, setItems, setTomes, setAspects, setAtreeData, setSets])

  return { isLoaded, isLoading, error: useDataStore(s => s.error) }
}
