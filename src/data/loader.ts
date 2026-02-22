// Data loading with IndexedDB caching

import { openDB, type IDBPDatabase } from 'idb'

const DB_NAME = 'wynnextras'
const DB_VERSION = 1
const STORE_NAME = 'data'
const CACHE_DURATION = 1 * 60 * 60 * 1000 // 1 hour (shorter for dev)

interface CachedData {
  key: string
  data: unknown
  timestamp: number
}

let dbPromise: Promise<IDBPDatabase> | null = null

function getDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' })
        }
      },
    })
  }
  return dbPromise
}

async function getCached<T>(key: string): Promise<T | null> {
  try {
    const db = await getDB()
    const cached = await db.get(STORE_NAME, key) as CachedData | undefined
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return cached.data as T
    }
  } catch {
    // IndexedDB not available, skip cache
  }
  return null
}

async function setCache(key: string, data: unknown): Promise<void> {
  try {
    const db = await getDB()
    await db.put(STORE_NAME, { key, data, timestamp: Date.now() })
  } catch {
    // IndexedDB not available, skip cache
  }
}

// Fetch JSON with caching
export async function fetchData<T>(url: string, cacheKey?: string): Promise<T> {
  const key = cacheKey || url

  // Try cache first
  const cached = await getCached<T>(key)
  if (cached) return cached

  // Fetch fresh
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`)
  }

  const data = await response.json() as T
  await setCache(key, data)
  return data
}

// Load all game data files
export interface GameData {
  items: Record<string, unknown>[]
  sets: Record<string, unknown>
  tomes: Record<string, unknown>[]
  aspects: Record<string, unknown>[]
}

const DATA_BASE_URL = '/data'

export async function loadAllGameData(): Promise<GameData> {
  const [items, sets, tomes, aspects] = await Promise.all([
    fetchData<Record<string, unknown>[]>(`${DATA_BASE_URL}/items.json`, 'items'),
    fetchData<Record<string, unknown>>(`${DATA_BASE_URL}/sets.json`, 'sets'),
    fetchData<Record<string, unknown>[]>(`${DATA_BASE_URL}/tomes.json`, 'tomes').catch(() => []),
    fetchData<Record<string, unknown>[]>(`${DATA_BASE_URL}/aspects.json`, 'aspects').catch(() => []),
  ])

  return { items, sets, tomes, aspects }
}

// Clear all cached data
export async function clearCache(): Promise<void> {
  try {
    const db = await getDB()
    await db.clear(STORE_NAME)
  } catch {
    // ignore
  }
}
