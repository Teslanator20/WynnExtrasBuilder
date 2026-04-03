// Solver Web Worker — runs the search loop in a background thread
// Supports work-stealing: after completing a partition, requests more work from main thread

import { solverSearchLoop } from '../calc/solverEngine'
import type { SolverConfig, SolverResult, SerializedItem, SearchProgress } from '../calc/solverEngine'
import type { Item } from '../data/items'
import type { ItemSet } from '../data/sets'
import type { DataSource } from '../store/dataStore'

interface InitMessage {
  type: 'init'
  config: SolverConfig
  itemPools: Record<string, SerializedItem[]>
  sets: ItemSet[]
  source: DataSource
  partitionStart: number
  partitionEnd: number
  partitionSlot: string
  workerIndex: number
}

// Lightweight message for work-stealing — reuses stored config/pools
interface RunMessage {
  type: 'run'
  partitionStart: number
  partitionEnd: number
  partitionId: number
}

interface CancelMessage {
  type: 'cancel'
}

type IncomingMessage = InitMessage | RunMessage | CancelMessage

interface ProgressMessage {
  type: 'progress'
  checked: number
  feasible: number
  top5: SolverResult[]
  workerIndex: number
}

interface DoneMessage {
  type: 'done'
  checked: number
  feasible: number
  top5: SolverResult[]
  workerIndex: number
  partitionId?: number
}


let cancelled = false
// Stored state for work-stealing (set on 'init', reused on 'run')
let storedConfig: SolverConfig | null = null
let storedPools: Map<string, Item[]> | null = null
let storedSets: ItemSet[] = []
let storedSource: DataSource = 'production'
let storedPartitionSlot = 'helmet'
let storedWorkerIndex = 0

function runPartition(partitionStart: number, partitionEnd: number, partitionId?: number) {
  if (!storedConfig || !storedPools) return

  let lastProgress: SearchProgress = { checked: 0, feasible: 0, top5: [] }

  const onProgress = (progress: SearchProgress) => {
    if (cancelled) throw new Error('cancelled')
    lastProgress = progress

    const progressMsg: ProgressMessage = {
      type: 'progress',
      checked: progress.checked,
      feasible: progress.feasible,
      top5: progress.top5,
      workerIndex: storedWorkerIndex,
    }
    self.postMessage(progressMsg)
  }

  try {
    const results = solverSearchLoop(
      storedConfig,
      storedPools,
      storedSets,
      storedSource,
      partitionStart,
      partitionEnd,
      storedPartitionSlot,
      onProgress,
    )

    const doneMsg: DoneMessage = {
      type: 'done',
      checked: lastProgress.checked,
      feasible: lastProgress.feasible,
      top5: results,
      workerIndex: storedWorkerIndex,
      partitionId,
    }
    self.postMessage(doneMsg)
  } catch (err) {
    if (cancelled || (err instanceof Error && err.message === 'cancelled')) {
      return
    }
    console.error('[solver worker] error in partition:', err)
    self.postMessage({
      type: 'done',
      checked: lastProgress.checked,
      feasible: lastProgress.feasible,
      top5: lastProgress.top5,
      workerIndex: storedWorkerIndex,
      partitionId,
      error: String(err),
    })
  }
}

self.onmessage = (e: MessageEvent<IncomingMessage>) => {
  const msg = e.data

  if (msg.type === 'cancel') {
    cancelled = true
    return
  }

  if (msg.type === 'init') {
    cancelled = false
    const { config, itemPools, sets, source, partitionStart, partitionEnd, partitionSlot, workerIndex } = msg

    // Store for work-stealing reuse
    storedConfig = config
    storedSets = sets
    storedSource = source
    storedPartitionSlot = partitionSlot
    storedWorkerIndex = workerIndex

    // Reconstruct Item[] pools from serialized data
    storedPools = new Map<string, Item[]>()
    for (const [slot, serializedItems] of Object.entries(itemPools)) {
      storedPools.set(slot, serializedItems.map(si => si.item))
    }

    runPartition(partitionStart, partitionEnd)
  }

  if (msg.type === 'run') {
    cancelled = false
    runPartition(msg.partitionStart, msg.partitionEnd, msg.partitionId)
  }
}
