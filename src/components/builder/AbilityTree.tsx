import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useDataStore } from '../../store/dataStore'
import { useBuildStore } from '../../store/buildStore'
import { GlassCard } from '../ui/GlassCard'
import type { AbilityNode } from '../../data/atree'
import { getAtreeToggles, getAtreeSliders } from '../../calc/atreeEffects'

interface AbilityTreeProps {
  classType: 'warrior' | 'archer' | 'mage' | 'assassin' | 'shaman'
}

const COLS = 9
const NODE_TILE = 32
const CONNECTOR_TILE = 18

const ATLAS_COLS: Record<string, number> = {
  node_0: 0, node_1: 1, node_2: 2, node_3: 4, node_4: 3,
  node_archer: 5, node_warrior: 6, node_mage: 7, node_assassin: 8, node_shaman: 9,
}

const NODE_TIER_COLORS: Record<string, string> = {
  node_0: '#FFFFFF', node_1: '#FFAA00', node_2: '#FF55FF', node_3: '#FF5555', node_4: '#55FFFF',
  node_archer: '#55FF55', node_warrior: '#55FF55', node_mage: '#55FF55', node_assassin: '#55FF55', node_shaman: '#55FF55',
}

// WynnBuilder archetype colors (from atree.js switch + wynnstyles.css mc-* classes)
const ARCHETYPE_COLORS: Record<string, string> = {
  Boltslinger: '#FFFF55', Sharpshooter: '#FF55FF', Trapper: '#00AA00',
  'Battle Monk': '#FFFF55', Fallen: '#FF5555', Paladin: '#55FFFF',
  Riftwalker: '#55FFFF', 'Light Bender': '#FFFFFF', Arcanist: '#AA00AA',
  Shadestepper: '#AA0000', Trickster: '#FF55FF', Acrobat: '#FFFFFF',
  Summoner: '#FFFFFF', Acolyte: '#FFFFFF', Ritualist: '#FFFFFF',
}

// Connector atlas positions from WynnBuilder atree.js
// Keys: connector type "LRUD" (left,right,up,down), values: highlight state -> [col, row] in atlas
const CONNECTOR_ATLAS: Record<string, Record<string, [number, number]>> = {
  '1100': { '0000': [0, 0], '1100': [1, 0] },
  '1010': { '0000': [2, 0], '1010': [3, 0] },
  '0110': { '0000': [4, 0], '0110': [5, 0] },
  '1001': { '0000': [6, 0], '1001': [7, 0] },
  '0101': { '0000': [8, 0], '0101': [9, 0] },
  '0011': { '0000': [10, 0], '0011': [11, 0] },
  '1101': { '0000': [0, 1], '1101': [1, 1], '1100': [2, 1], '1001': [3, 1], '0101': [4, 1] },
  '0111': { '0000': [5, 1], '0111': [6, 1], '0110': [7, 1], '0101': [8, 1], '0011': [9, 1] },
  '1110': { '0000': [0, 2], '1110': [1, 2], '1100': [2, 2], '1010': [3, 2], '0110': [4, 2] },
  '1011': { '0000': [5, 2], '1011': [6, 2], '1010': [7, 2], '1001': [8, 2], '0011': [9, 2] },
  '1111': { '0000': [0, 3], '1111': [1, 3], '1110': [2, 3], '1101': [3, 3], '1100': [4, 3], '1011': [5, 3], '1010': [6, 3], '1001': [7, 3], '0111': [8, 3], '0110': [9, 3], '0101': [10, 3], '0011': [11, 3] },
}

type NodeStatus = 'active' | 'available' | 'locked'

// Shared image cache with load-complete promise for reliable multi-consumer drawing
const nodeAtlasImg = typeof window !== 'undefined' ? (() => { const i = new Image(); i.src = '/media/atree/icons.png'; return i })() : null
const connAtlasImg = typeof window !== 'undefined' ? (() => { const i = new Image(); i.src = '/media/atree/connectors.png'; return i })() : null

// Queues of pending draw calls per image (solves onload race condition)
const pendingDraws = new Map<HTMLImageElement, Array<() => void>>()

function onImgReady(img: HTMLImageElement, cb: () => void) {
  if (img.complete && img.naturalWidth > 0) { cb(); return }
  let queue = pendingDraws.get(img)
  if (!queue) {
    queue = []
    pendingDraws.set(img, queue)
    img.addEventListener('load', () => {
      const q = pendingDraws.get(img)
      if (q) { for (const fn of q) fn(); pendingDraws.delete(img) }
    }, { once: true })
  }
  queue.push(cb)
}

function drawAtlas(canvas: HTMLCanvasElement, img: HTMLImageElement | null, pos: [number, number], tileSize: number) {
  if (!img) return
  const draw = () => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, tileSize, tileSize)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img, tileSize * pos[0], tileSize * pos[1], tileSize, tileSize, 0, 0, tileSize, tileSize)
  }
  onImgReady(img, draw)
}

// B4: Node icon with 200% oversized canvas, centered via transform (same method as WynnBuilder)
function NodeIcon({ icon, status }: { icon: string; status: NodeStatus }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvasRef.current) return
    const col = ATLAS_COLS[icon] ?? 0
    const row = status === 'active' ? 2 : status === 'available' ? 1 : 0
    drawAtlas(canvasRef.current, nodeAtlasImg, [col, row], NODE_TILE)
  }, [icon, status])
  return (
    <canvas
      ref={canvasRef}
      width={NODE_TILE}
      height={NODE_TILE}
      style={{
        width: '200%', height: '200%',
        position: 'absolute', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        imageRendering: 'pixelated', zIndex: 1, pointerEvents: 'none',
      }}
    />
  )
}

// B2: Connector tile rendered from sprite atlas
function ConnectorTile({ type, highlight }: { type: string; highlight: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvasRef.current) return
    const atlas = CONNECTOR_ATLAS[type]
    if (!atlas) return
    const pos = atlas[highlight] ?? atlas['0000']
    if (!pos) return
    drawAtlas(canvasRef.current, connAtlasImg, pos, CONNECTOR_TILE)
  }, [type, highlight])
  return (
    <canvas
      ref={canvasRef}
      width={CONNECTOR_TILE}
      height={CONNECTOR_TILE}
      style={{
        width: '112.5%', height: '112.5%',
        position: 'absolute', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        imageRendering: 'pixelated', pointerEvents: 'none',
      }}
    />
  )
}

// Build connector map from nodes (WynnBuilder L-shaped routing)
interface ConnectorInfo {
  type: string           // "LRUD" bits
  connections: number[]  // [left, right, up, down] counts
  highlight: number[]    // [left, right, up, down] highlight counts (or [0] for simple)
}

function buildConnectors(
  nodes: AbilityNode[],
  nodeById: Map<number, AbilityNode>,
): Map<string, ConnectorInfo> {
  const map = new Map<string, ConnectorInfo>()

  function resolve(coord: string, connections: number[]) {
    if (!map.has(coord)) {
      map.set(coord, { type: '', connections: [...connections], highlight: [0, 0, 0, 0] })
      return
    }
    const existing = map.get(coord)!
    for (let i = 0; i < 4; i++) existing.connections[i] += connections[i]
  }

  for (const node of nodes) {
    for (const pid of node.parents) {
      const parent = nodeById.get(pid)
      if (!parent) continue
      // Connect up: from child row-1 to parent row+1
      for (let r = node.display.row - 1; r > parent.display.row; r--) {
        resolve(`${r},${node.display.col}`, [0, 0, 1, 1])
      }
      // Connect horizontally at parent's row
      const minC = Math.min(parent.display.col, node.display.col)
      const maxC = Math.max(parent.display.col, node.display.col)
      for (let c = minC + 1; c < maxC; c++) {
        resolve(`${parent.display.row},${c}`, [1, 1, 0, 0])
      }
      // Corner: where vertical meets horizontal
      if (parent.display.row !== node.display.row && parent.display.col !== node.display.col) {
        const connections = [0, 0, 0, 1]
        if (parent.display.col > node.display.col) {
          connections[1] = 1
        } else {
          connections[0] = 1
        }
        resolve(`${parent.display.row},${node.display.col}`, connections)
      }
    }
  }

  // Compute type strings
  for (const info of map.values()) {
    info.type = info.connections.map(c => c === 0 ? '0' : '1').join('')
  }
  return map
}

// Compute connector highlights based on active nodes
// Matches WynnBuilder's atree_set_edge logic exactly:
// For each connector in an active edge, check its row/col against parent/child positions
function computeHighlights(
  connMap: Map<string, ConnectorInfo>,
  nodes: AbilityNode[],
  nodeById: Map<number, AbilityNode>,
  activeIds: Set<number>,
) {
  // Reset highlights
  for (const info of connMap.values()) info.highlight = [0, 0, 0, 0]

  for (const node of nodes) {
    if (!activeIds.has(node.id)) continue
    for (const pid of node.parents) {
      if (!activeIds.has(pid)) continue
      const parent = nodeById.get(pid)
      if (!parent) continue

      const parentRow = parent.display.row
      const parentCol = parent.display.col
      const childCol = node.display.col
      const childSideIdx = parentCol > childCol ? 0 : 1
      const parentSideIdx = 1 - childSideIdx

      // Collect all connector labels for this edge (same L-path as buildConnectors)
      const edgeLabels: string[] = []
      for (let r = node.display.row - 1; r > parentRow; r--) {
        edgeLabels.push(`${r},${childCol}`)
      }
      const minC = Math.min(parentCol, childCol)
      const maxC = Math.max(parentCol, childCol)
      for (let c = minC + 1; c < maxC; c++) {
        edgeLabels.push(`${parentRow},${c}`)
      }
      if (parentRow !== node.display.row && parentCol !== childCol) {
        edgeLabels.push(`${parentRow},${childCol}`)
      }

      // Apply WynnBuilder's per-connector position check (atree_set_edge)
      for (const label of edgeLabels) {
        const info = connMap.get(label)
        if (!info) continue
        let numOnes = 0
        for (let i = 0; i < 4; i++) if (info.type.charAt(i) === '1') numOnes++

        if (numOnes > 2) {
          // T-branch or 4-way: highlight individual arms based on position
          const [connRow, connCol] = label.split(',').map(Number)
          if (connRow === parentRow) {
            info.highlight[parentSideIdx] += 1
          } else {
            info.highlight[2] += 1  // up
          }
          if (connCol === childCol) {
            info.highlight[3] += 1  // down
          } else {
            info.highlight[childSideIdx] += 1
          }
        } else {
          // Simple 2-way connector: highlight[0] is the whole state
          info.highlight[0] += 1
        }
      }
    }
  }
}

function getHighlightString(info: ConnectorInfo): string {
  const numOnes = info.type.split('').filter(c => c === '1').length
  if (numOnes > 2) {
    return info.highlight.map(h => h === 0 ? '0' : '1').join('')
  }
  return info.highlight[0] > 0 ? info.type : '0000'
}

// Desc HTML processor
function processDescHtml(desc: string): string {
  return desc
    .replace(/<\/br>/g, '<br/>')
    .replace(/class='nDam'/g, "style='color:#FFFFFF'")
    .replace(/class='eDam'/g, "style='color:#00AA00'")
    .replace(/class='tDam'/g, "style='color:#FFAA00'")
    .replace(/class='wDam'/g, "style='color:#55AAFF'")
    .replace(/class='fDam'/g, "style='color:#FF5555'")
    .replace(/class='aDam'/g, "style='color:#EEEEEE'")
    .replace(/class='mc-white'/g, "style='color:#FFFFFF;font-weight:600'")
    .replace(/class='mc-green'/g, "style='color:#55FF55'")
    .replace(/class='mc-red'/g, "style='color:#FF5555'")
    .replace(/class='mc-aqua'/g, "style='color:#55FFFF'")
    .replace(/class='mc-yellow'/g, "style='color:#FFFF55'")
    .replace(/class='mc-gold'/g, "style='color:#FFAA00'")
    .replace(/class='mc-gray'/g, "style='color:#AAAAAA'")
    .replace(/class='mc-dark-gray'/g, "style='color:#555555'")
}

export function AbilityTree({ classType }: AbilityTreeProps) {
  const atreeData = useDataStore((s) => s.atreeData)
  const setActiveAbilityNodes = useBuildStore((s) => s.setActiveAbilityNodes)
  const storeActiveNodes = useBuildStore((s) => s.activeAbilityNodes)
  const atreeToggles = useBuildStore((s) => s.atreeToggles)
  const setAtreeToggle = useBuildStore((s) => s.setAtreeToggle)
  const atreeSliders = useBuildStore((s) => s.atreeSliders)
  const setAtreeSlider = useBuildStore((s) => s.setAtreeSlider)
  const [activeIds, setActiveIds] = useState<Set<number>>(() => new Set(storeActiveNodes))
  const [hoveredNode, setHoveredNode] = useState<AbilityNode | null>(null)
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const treeScrollRef = useRef<HTMLDivElement>(null)
  const isLocalUpdate = useRef(false)
  const isFirstRender = useRef(true)

  // Sync store → local
  useEffect(() => {
    if (isLocalUpdate.current) { isLocalUpdate.current = false; return }
    setActiveIds(new Set(storeActiveNodes))
  }, [storeActiveNodes])

  // Sync local → store (skip first render to avoid clearing decoded tree state)
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return }
    isLocalUpdate.current = true
    setActiveAbilityNodes([...activeIds])
  }, [activeIds, setActiveAbilityNodes])

  const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
  const nodes: AbilityNode[] = useMemo(() => atreeData[classKey] || [], [atreeData, classKey])

  const nodeById = useMemo(() => {
    const map = new Map<number, AbilityNode>()
    for (const node of nodes) map.set(node.id, node)
    return map
  }, [nodes])

  const archetypeCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const id of activeIds) {
      const node = nodeById.get(id)
      if (node?.archetype) counts[node.archetype] = (counts[node.archetype] || 0) + 1
    }
    return counts
  }, [activeIds, nodeById])

  const totalPointsUsed = useMemo(() => {
    let total = 0
    for (const id of activeIds) { const node = nodeById.get(id); if (node) total += node.cost }
    return total
  }, [activeIds, nodeById])

  const getNodeStatus = useCallback((node: AbilityNode): NodeStatus => {
    if (activeIds.has(node.id)) return 'active'
    if (totalPointsUsed + node.cost > 45) return 'locked'
    const hasActiveParent = node.parents.length === 0 || node.parents.some((pid) => activeIds.has(pid))
    if (!hasActiveParent) return 'locked'
    if (node.dependencies.length > 0 && !node.dependencies.every((did) => activeIds.has(did))) return 'locked'
    if (node.blockers.length > 0 && node.blockers.some((bid) => activeIds.has(bid))) return 'locked'
    if (node.archetype_req && node.archetype_req > 0 && node.archetype) {
      if ((archetypeCounts[node.archetype] || 0) < node.archetype_req) return 'locked'
    }
    return 'available'
  }, [activeIds, archetypeCounts, totalPointsUsed])

  const toggleNode = useCallback((node: AbilityNode) => {
    const status = getNodeStatus(node)
    if (status === 'active') {
      const toRemove = new Set<number>([node.id])
      let changed = true
      while (changed) {
        changed = false
        for (const n of nodes) {
          if (toRemove.has(n.id) || !activeIds.has(n.id)) continue
          const hasRemainingParent = n.parents.length === 0 || n.parents.some((pid) => activeIds.has(pid) && !toRemove.has(pid))
          if (!hasRemainingParent) { toRemove.add(n.id); changed = true }
        }
      }
      setActiveIds((prev) => { const next = new Set(prev); for (const id of toRemove) next.delete(id); return next })
    } else if (status === 'available') {
      setActiveIds((prev) => new Set(prev).add(node.id))
    }
  }, [getNodeStatus, activeIds, nodes])

  const maxRow = useMemo(() => nodes.length === 0 ? 0 : Math.max(...nodes.map((n) => n.display.row)), [nodes])

  // B2: Build connector map
  const connectors = useMemo(() => buildConnectors(nodes, nodeById), [nodes, nodeById])

  // Compute highlights based on active state
  useMemo(() => {
    computeHighlights(connectors, nodes, nodeById, activeIds)
  }, [connectors, nodes, nodeById, activeIds])

  // Node positions indexed for easy lookup
  const nodePositions = useMemo(() => {
    const map = new Map<string, number>()
    for (const node of nodes) {
      map.set(`${node.display.row},${node.display.col}`, node.id)
    }
    return map
  }, [nodes])

  // Center tree horizontally on mobile after render
  useEffect(() => {
    if (!treeScrollRef.current || nodes.length === 0) return
    const container = treeScrollRef.current
    const scrollLeft = (container.scrollWidth - container.clientWidth) / 2
    if (scrollLeft > 0) container.scrollLeft = scrollLeft
  }, [nodes])

  const classArchetypes = useMemo(() => {
    const archs = new Set<string>()
    for (const node of nodes) if (node.archetype) archs.add(node.archetype)
    return Array.from(archs).sort()
  }, [nodes])

  // Archetype filter for right panel
  const [archFilter, setArchFilter] = useState<string | null>(null)

  // Tier sort priority: red (node_3) first, then purple (node_2), yellow (node_1), white (node_0), class nodes last
  const TIER_ORDER: Record<string, number> = { node_3: 0, node_2: 1, node_1: 2, node_0: 3, node_archer: 4, node_warrior: 4, node_mage: 4, node_assassin: 4, node_shaman: 4, node_4: 5 }

  // Active abilities for right panel (B3)
  const activeAbilities = useMemo(() => {
    const abilities: AbilityNode[] = []
    for (const id of activeIds) {
      const node = nodeById.get(id)
      if (node) abilities.push(node)
    }
    // Sort by tier (red first), then by row
    return abilities.sort((a, b) => {
      const ta = TIER_ORDER[a.display.icon || 'node_0'] ?? 3
      const tb = TIER_ORDER[b.display.icon || 'node_0'] ?? 3
      if (ta !== tb) return ta - tb
      return a.display.row - b.display.row || a.display.col - b.display.col
    })
  }, [activeIds, nodeById])

  // Filtered abilities based on archetype selection
  const filteredAbilities = useMemo(() => {
    if (!archFilter) return activeAbilities
    return activeAbilities.filter(n => n.archetype === archFilter)
  }, [activeAbilities, archFilter])

  // Discover available toggles and sliders from active ability nodes
  const availableToggles = useMemo(() => {
    return getAtreeToggles(activeAbilities)
  }, [activeAbilities])

  const availableSliders = useMemo(() => {
    return getAtreeSliders(activeAbilities)
  }, [activeAbilities])

  // B5: Tooltip requirement checks
  const tooltipReqs = useMemo(() => {
    if (!hoveredNode) return null
    const node = hoveredNode
    const remainingAP = 45 - totalPointsUsed // default max AP
    const canAfford = remainingAP >= node.cost || activeIds.has(node.id)

    // Archetype requirement
    let archReqMet = true
    let archReqText = ''
    if (node.archetype_req && node.archetype_req > 0 && node.archetype) {
      const count = archetypeCounts[node.archetype] || 0
      archReqMet = count >= node.archetype_req
      archReqText = `Min ${node.archetype} Archetype: ${count}/${node.archetype_req}`
    }

    // Dependencies
    const deps: { name: string; met: boolean }[] = []
    for (const did of node.dependencies) {
      const dep = nodeById.get(did)
      deps.push({ name: dep?.display_name || `#${did}`, met: activeIds.has(did) })
    }

    // Blockers
    const blockers: string[] = []
    for (const bid of node.blockers) {
      if (activeIds.has(bid)) {
        const blocker = nodeById.get(bid)
        blockers.push(blocker?.display_name || `#${bid}`)
      }
    }

    return { canAfford, remainingAP, archReqMet, archReqText, deps, blockers }
  }, [hoveredNode, totalPointsUsed, activeIds, archetypeCounts, nodeById])

  const handleNodeMouseEnter = useCallback((node: AbilityNode, e: React.MouseEvent) => {
    setHoveredNode(node)
    setMousePos({ x: e.clientX, y: e.clientY })
  }, [])

  const handleNodeMouseMove = useCallback((e: React.MouseEvent) => {
    setMousePos({ x: e.clientX, y: e.clientY })
  }, [])

  const handleMouseLeave = useCallback(() => {
    setHoveredNode(null)
    setMousePos(null)
  }, [])

  if (nodes.length === 0) {
    return <GlassCard padding="sm"><p className="text-text-muted text-sm">No ability tree data available.</p></GlassCard>
  }

  return (
    <div ref={containerRef} className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-3">
      {/* Left panel: Tree */}
      <GlassCard padding="sm" glow="subtle">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-text-secondary">Ability Tree</h3>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-text-muted">AP: <span className="text-text-primary font-medium">{totalPointsUsed}</span>/45</span>
            <span className="text-[11px] text-text-muted capitalize">{classType}</span>
          </div>
        </div>

        {classArchetypes.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {classArchetypes.map((arch) => (
              <span key={arch} className="text-[10px] px-2 py-0.5 rounded-full border border-white/10 bg-white/[0.03]" style={{ color: ARCHETYPE_COLORS[arch] || '#AAAAAA' }}>
                {arch}: {archetypeCounts[arch] || 0}
              </span>
            ))}
          </div>
        )}

        <div
          ref={treeScrollRef}
          className="overflow-auto rounded-lg border border-white/[0.06] bg-white/[0.02]"
          style={{ maxHeight: '90vh', scrollbarWidth: 'none' }}
        >
          {/* CSS grid: 9 columns, auto rows sized by aspect-ratio cells */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${COLS}, 1fr)`,
            width: 'min(100%, 450px)',
            margin: '0 auto',
            paddingTop: '2rem',
          }}>
            {Array.from({ length: (maxRow + 1) * COLS }, (_, idx) => {
              const row = Math.floor(idx / COLS)
              const col = idx % COLS
              const key = `${row},${col}`
              const nodeId = nodePositions.get(key)
              const node = nodeId !== undefined ? nodeById.get(nodeId) : undefined
              const connInfo = connectors.get(key)

              return (
                <div
                  key={key}
                  style={{
                    position: 'relative', aspectRatio: '1/1',
                    gridRow: row + 1, gridColumn: col + 1,
                  }}
                >
                  {/* Connector tile */}
                  {connInfo && !node && (
                    <ConnectorTile
                      type={connInfo.type}
                      highlight={getHighlightString(connInfo)}
                    />
                  )}

                  {/* Node */}
                  {node && (() => {
                    const status = getNodeStatus(node)
                    const icon = node.display.icon || 'node_0'
                    return (
                      <>
                        <NodeIcon icon={icon} status={status} />
                        {/* Invisible hitbox for click/hover */}
                        <div
                          style={{
                            position: 'absolute', left: 0, top: 0, width: '100%', height: '100%',
                            cursor: status === 'locked' ? 'not-allowed' : 'pointer',
                            zIndex: 2,
                            opacity: status === 'locked' ? 0.45 : 1,
                          }}
                          onClick={() => toggleNode(node)}
                          onMouseEnter={(e) => handleNodeMouseEnter(node, e)}
                          onMouseMove={handleNodeMouseMove}
                          onMouseLeave={handleMouseLeave}
                        />
                      </>
                    )
                  })()}
                </div>
              )
            })}
          </div>

        </div>

        {/* B5: Tooltip following mouse via portal */}
        {hoveredNode && mousePos && createPortal(
          <TreeTooltip
            node={hoveredNode}
            mousePos={mousePos}
            reqs={tooltipReqs}
            activeIds={activeIds}
          />,
          document.body
        )}
      </GlassCard>

      {/* Right panel: Active abilities (B3) */}
      <GlassCard padding="sm" glow="subtle">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-text-secondary">Active Abilities</h3>
          <span className="text-[11px] text-text-muted">{activeAbilities.length} selected</span>
        </div>

        {classArchetypes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3 pb-2 border-b border-white/[0.06]">
            {classArchetypes.map((arch) => {
              const count = archetypeCounts[arch] || 0
              const isSelected = archFilter === arch
              return (
                <button
                  key={arch}
                  type="button"
                  onClick={() => setArchFilter(isSelected ? null : arch)}
                  className="flex items-center gap-1.5 text-[10px] px-2 py-1 rounded cursor-pointer transition-all"
                  style={{
                    background: isSelected ? `${ARCHETYPE_COLORS[arch] || '#AAA'}20` : 'rgba(255,255,255,0.03)',
                    border: isSelected ? `1px solid ${ARCHETYPE_COLORS[arch] || '#AAA'}60` : '1px solid transparent',
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ARCHETYPE_COLORS[arch] || '#AAA' }} />
                  <span style={{ color: ARCHETYPE_COLORS[arch] || '#AAA' }}>{arch}</span>
                  <span className="text-text-muted">{count}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Toggle buttons and sliders for conditional stat effects */}
        {(availableToggles.size > 0 || availableSliders.size > 0) && (
          <div className="flex flex-col gap-2 mb-3 pb-2 border-b border-white/[0.06]">
            <span className="text-[10px] text-text-dim">Boosts</span>
            {availableToggles.size > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {[...availableToggles.entries()].map(([toggleName]) => {
                  const isOn = atreeToggles[toggleName] || false
                  return (
                    <button
                      key={toggleName}
                      type="button"
                      onClick={() => setAtreeToggle(toggleName, !isOn)}
                      className="text-[10px] px-2 py-1 rounded cursor-pointer transition-all"
                      style={{
                        background: isOn ? 'rgba(80,200,120,0.2)' : 'rgba(255,255,255,0.03)',
                        border: isOn ? '1px solid rgba(80,200,120,0.5)' : '1px solid rgba(255,255,255,0.1)',
                        color: isOn ? '#55FF55' : '#888',
                      }}
                    >
                      {toggleName}
                    </button>
                  )
                })}
              </div>
            )}
            {[...availableSliders.entries()].map(([sliderName, info]) => {
              const val = atreeSliders[sliderName] ?? info.defaultVal
              return (
                <div key={sliderName} className="flex items-center gap-2">
                  <span className="text-[10px] text-text-dim shrink-0 w-24 truncate" title={sliderName}>{sliderName}</span>
                  <input
                    type="range"
                    min={0}
                    max={info.max}
                    step={info.step || 1}
                    value={val}
                    onChange={(e) => setAtreeSlider(sliderName, Number(e.target.value))}
                    className="flex-1 h-1 accent-purple-500"
                  />
                  <span className="text-[10px] font-mono text-text-secondary w-8 text-right">{val}</span>
                </div>
              )
            })}
          </div>
        )}

        <div className="flex flex-col gap-1 max-h-[80vh] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          {filteredAbilities.length === 0 ? (
            <p className="text-xs text-text-dim py-4 text-center">
              {activeAbilities.length === 0 ? 'Click nodes in the tree to activate abilities' : 'No abilities match this filter'}
            </p>
          ) : filteredAbilities.map((node) => {
            const icon = node.display.icon || 'node_0'
            const tierColor = NODE_TIER_COLORS[icon] || '#FFFFFF'
            return (
              <div
                key={node.id}
                className="flex items-start gap-2 px-2 py-1.5 rounded hover:bg-white/[0.04] cursor-pointer transition-colors"
                onClick={() => toggleNode(node)}
                onMouseEnter={(e) => handleNodeMouseEnter(node, e)}
                onMouseMove={handleNodeMouseMove}
                onMouseLeave={handleMouseLeave}
              >
                <div className="shrink-0 mt-0.5">
                  <canvas
                    ref={(el) => {
                      if (!el) return
                      const col = ATLAS_COLS[icon] ?? 0
                      drawAtlas(el, nodeAtlasImg, [col, 2], NODE_TILE)
                    }}
                    width={NODE_TILE}
                    height={NODE_TILE}
                    style={{ width: 18, height: 18, imageRendering: 'pixelated' }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium truncate" style={{ color: tierColor }}>{node.display_name}</span>
                    <span className="text-[9px] text-text-dim shrink-0">{node.cost} AP</span>
                  </div>
                  {node.archetype && (
                    <span className="text-[9px]" style={{ color: ARCHETYPE_COLORS[node.archetype] || '#AAA' }}>
                      {node.archetype}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </GlassCard>
    </div>
  )
}

// B5: Tooltip that follows the mouse cursor via portal
function TreeTooltip({
  node,
  mousePos,
  reqs,
  activeIds,
}: {
  node: AbilityNode
  mousePos: { x: number; y: number }
  reqs: {
    canAfford: boolean
    remainingAP: number
    archReqMet: boolean
    archReqText: string
    deps: { name: string; met: boolean }[]
    blockers: string[]
  } | null
  activeIds: Set<number>
}) {
  const icon = node.display.icon || 'node_0'
  const tierColor = NODE_TIER_COLORS[icon] || '#FFFFFF'

  const descHtml = useMemo(() => processDescHtml(node.desc), [node.desc])

  const isActive = activeIds.has(node.id)

  // Position tooltip to the right and below cursor, clamped to viewport
  const left = Math.min(mousePos.x + 15, window.innerWidth - 360)
  const top = Math.min(mousePos.y + 15, window.innerHeight - 200)

  return (
    <div
      style={{
        position: 'fixed',
        top, left,
        width: 340,
        maxHeight: '80vh',
        overflowY: 'auto',
        zIndex: 9999,
        padding: '10px 14px',
        background: '#1a1025ee',
        border: '1px solid rgba(255,255,255,0.15)',
        borderRadius: 8,
        pointerEvents: 'none',
      }}
    >
      <div className="font-semibold text-sm mb-1" style={{ color: tierColor }}>{node.display_name}</div>

      {node.archetype && (
        <span className="inline-block text-[10px] px-1.5 py-0.5 rounded mb-1.5"
          style={{ color: ARCHETYPE_COLORS[node.archetype] || '#AAA', background: 'rgba(255,255,255,0.06)', border: `1px solid ${ARCHETYPE_COLORS[node.archetype] || '#AAA'}40` }}>
          {node.archetype} Archetype
        </span>
      )}

      {/* Requirements section (B5) */}
      {reqs && !isActive && (
        <div className="mt-1.5 mb-1.5 space-y-0.5">
          {/* AP cost */}
          <div className="text-[11px]">
            <span style={{ color: reqs.canAfford ? '#55FF55' : '#FF5555' }}>
              {reqs.canAfford ? '✓' : '✗'}
            </span>
            {' '}
            <span className="text-text-dim">Ability Points:</span>{' '}
            <span className="text-text-secondary">{reqs.remainingAP}/{node.cost}</span>
          </div>

          {/* Archetype requirement */}
          {reqs.archReqText && (
            <div className="text-[11px]">
              <span style={{ color: reqs.archReqMet ? '#55FF55' : '#FF5555' }}>
                {reqs.archReqMet ? '✓' : '✗'}
              </span>
              {' '}
              <span className="text-text-dim">{reqs.archReqText}</span>
            </div>
          )}

          {/* Dependencies */}
          {reqs.deps.map((dep) => (
            <div key={dep.name} className="text-[11px]">
              <span style={{ color: dep.met ? '#55FF55' : '#FF5555' }}>
                {dep.met ? '✓' : '✗'}
              </span>
              {' '}
              <span className="text-text-dim">Required Ability:</span>{' '}
              <span className="text-text-secondary">{dep.name}</span>
            </div>
          ))}

          {/* Blockers */}
          {reqs.blockers.length > 0 && (
            <div className="text-[11px]">
              <span style={{ color: '#FF5555' }}>✗</span>
              {' '}
              <span className="text-text-dim">Blocked by:</span>{' '}
              <span className="text-text-secondary">{reqs.blockers.join(', ')}</span>
            </div>
          )}
        </div>
      )}

      <div className="text-[11px] text-text-muted mb-1.5">Cost: <span className="text-text-primary">{node.cost} AP</span></div>
      <div className="text-[11px] text-text-secondary leading-relaxed" dangerouslySetInnerHTML={{ __html: descHtml }} />
    </div>
  )
}
