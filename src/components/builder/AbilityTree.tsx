import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useDataStore } from '../../store/dataStore'
import { useBuildStore } from '../../store/buildStore'
import { GlassCard } from '../ui/GlassCard'
import type { AbilityNode } from '../../data/atree'

interface AbilityTreeProps {
  classType: 'warrior' | 'archer' | 'mage' | 'assassin' | 'shaman'
}

const COLS = 9
const NODE_SIZE = 48
const COL_GAP = 68
const ROW_GAP = 68
const GRID_PAD_X = 40
const GRID_PAD_Y = 40

const ATLAS_TILE = 32
const ATLAS_COLS: Record<string, number> = {
  node_0: 0, node_1: 1, node_2: 2, node_3: 4, node_4: 3,
  node_archer: 5, node_warrior: 6, node_mage: 7, node_assassin: 8, node_shaman: 9,
}

const NODE_TIER_COLORS: Record<string, string> = {
  node_0: '#FFFFFF', node_1: '#FFAA00', node_2: '#FF55FF', node_3: '#FF5555', node_4: '#55FFFF',
  node_archer: '#55FF55', node_warrior: '#55FF55', node_mage: '#55FF55', node_assassin: '#55FF55', node_shaman: '#55FF55',
}

const ARCHETYPE_COLORS: Record<string, string> = {
  Boltslinger: '#FFAA00', Sharpshooter: '#55FF55', Trapper: '#FF5555',
  'Battle Monk': '#FFAA00', Fallen: '#FF5555', Paladin: '#55FF55',
  Riftwalker: '#FF5555', 'Light Bender': '#55FF55', Arcanist: '#FFAA00',
  Shadestepper: '#FF5555', Trickster: '#55FF55', Acrobat: '#FFAA00',
  Summoner: '#55FF55', Acolyte: '#FFAA00', Ritualist: '#FF5555',
}

function nodeCenter(row: number, col: number): { x: number; y: number } {
  return { x: GRID_PAD_X + col * COL_GAP + NODE_SIZE / 2, y: GRID_PAD_Y + row * ROW_GAP + NODE_SIZE / 2 }
}

type NodeStatus = 'active' | 'available' | 'locked'

function NodeIcon({ icon, status, size }: { icon: string; status: NodeStatus; size: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.src = '/media/atree/icons.png'
    img.onload = () => {
      const col = ATLAS_COLS[icon] ?? 0
      const row = status === 'active' ? 2 : status === 'available' ? 1 : 0
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, col * ATLAS_TILE, row * ATLAS_TILE, ATLAS_TILE, ATLAS_TILE, 0, 0, canvas.width, canvas.height)
    }
  }, [icon, status])
  return <canvas ref={canvasRef} width={size} height={size} style={{ width: size, height: size, imageRendering: 'pixelated' }} />
}

export function AbilityTree({ classType }: AbilityTreeProps) {
  const atreeData = useDataStore((s) => s.atreeData)
  const setActiveAbilityNodes = useBuildStore((s) => s.setActiveAbilityNodes)
  const [activeIds, setActiveIds] = useState<Set<number>>(new Set())
  const [hoveredNode, setHoveredNode] = useState<AbilityNode | null>(null)
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const containerRef = useRef<HTMLDivElement>(null)

  // On class change: initialize from whatever the store has.
  // When triggered by an import, setClass + setActiveAbilityNodes fire in the same
  // batch, so the store already has the imported nodes by the time this effect runs.
  // When triggered by the user changing class manually, the store has [] (reset by setClass).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const stored = useBuildStore.getState().activeAbilityNodes
    setActiveIds(new Set(stored))
  }, [classType])

  // Sync active node IDs to store whenever they change (for SpellDisplay damage calc)
  useEffect(() => {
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
    const hasActiveParent = node.parents.length === 0 || node.parents.some((pid) => activeIds.has(pid))
    if (!hasActiveParent) return 'locked'
    if (node.dependencies.length > 0 && !node.dependencies.every((did) => activeIds.has(did))) return 'locked'
    if (node.blockers.length > 0 && node.blockers.some((bid) => activeIds.has(bid))) return 'locked'
    if (node.archetype_req && node.archetype_req > 0 && node.archetype) {
      if ((archetypeCounts[node.archetype] || 0) < node.archetype_req) return 'locked'
    }
    return 'available'
  }, [activeIds, archetypeCounts])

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
  const gridWidth = GRID_PAD_X * 2 + COLS * COL_GAP
  const gridHeight = GRID_PAD_Y * 2 + (maxRow + 1) * ROW_GAP

  // Center tree horizontally on mobile after render / class change
  useEffect(() => {
    if (!containerRef.current || nodes.length === 0) return
    const container = containerRef.current
    const scrollLeft = (gridWidth - container.clientWidth) / 2
    if (scrollLeft > 0) container.scrollLeft = scrollLeft
  }, [nodes, gridWidth])

  const connections = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; active: boolean }[] = []
    for (const node of nodes) {
      const childCenter = nodeCenter(node.display.row, node.display.col)
      for (const pid of node.parents) {
        const parent = nodeById.get(pid)
        if (!parent) continue
        const parentCenter = nodeCenter(parent.display.row, parent.display.col)
        lines.push({ x1: parentCenter.x, y1: parentCenter.y, x2: childCenter.x, y2: childCenter.y, active: activeIds.has(node.id) && activeIds.has(pid) })
      }
    }
    return lines
  }, [nodes, nodeById, activeIds])

  const handleMouseEnter = useCallback((node: AbilityNode, e: React.MouseEvent) => {
    setHoveredNode(node)
    setTooltipPos({ x: e.clientX + 16, y: e.clientY + 16 })
  }, [])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    setTooltipPos({ x: e.clientX + 16, y: e.clientY + 16 })
  }, [])

  const handleMouseLeave = useCallback(() => { setHoveredNode(null) }, [])

  const classArchetypes = useMemo(() => {
    const archs = new Set<string>()
    for (const node of nodes) if (node.archetype) archs.add(node.archetype)
    return Array.from(archs).sort()
  }, [nodes])

  if (nodes.length === 0) {
    return <GlassCard padding="sm"><p className="text-text-muted text-sm">No ability tree data available.</p></GlassCard>
  }

  return (
    <GlassCard padding="sm" glow="subtle">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-text-secondary">Ability Tree</h3>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-text-muted">AP: <span className="text-text-primary font-medium">{totalPointsUsed}</span></span>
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

      <div ref={containerRef} className="overflow-auto rounded-lg border border-white/[0.06] bg-white/[0.02]" style={{ maxHeight: '70vh' }}>
        <div style={{ width: gridWidth, height: gridHeight, position: 'relative', margin: '0 auto' }}>
          <svg width={gridWidth} height={gridHeight} style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}>
            {connections.map((conn, i) => (
              <g key={i}>
                <line x1={conn.x1} y1={conn.y1} x2={conn.x1} y2={conn.y2} stroke={conn.active ? '#55FFFF' : 'rgba(255,255,255,0.12)'} strokeWidth={conn.active ? 2.5 : 1} />
                <line x1={conn.x1} y1={conn.y2} x2={conn.x2} y2={conn.y2} stroke={conn.active ? '#55FFFF' : 'rgba(255,255,255,0.12)'} strokeWidth={conn.active ? 2.5 : 1} />
              </g>
            ))}
          </svg>

          {nodes.map((node) => {
            const status = getNodeStatus(node)
            const pos = nodeCenter(node.display.row, node.display.col)
            const icon = node.display.icon || 'node_0'
            const tierColor = NODE_TIER_COLORS[icon] || '#FFFFFF'
            return (
              <div
                key={node.id}
                style={{
                  position: 'absolute', left: pos.x - NODE_SIZE / 2, top: pos.y - NODE_SIZE / 2,
                  width: NODE_SIZE, height: NODE_SIZE,
                  cursor: status === 'locked' ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  opacity: status === 'locked' ? 0.45 : 1, transition: 'all 0.15s ease', zIndex: 1,
                  filter: status === 'active' ? `drop-shadow(0 0 8px ${tierColor}80)` : 'none',
                }}
                onClick={() => toggleNode(node)}
                onMouseEnter={(e) => handleMouseEnter(node, e)}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
              >
                <NodeIcon icon={icon} status={status} size={NODE_SIZE} />
              </div>
            )
          })}
        </div>
      </div>

      {hoveredNode && <AbilityTooltip node={hoveredNode} position={tooltipPos} />}
    </GlassCard>
  )
}

function AbilityTooltip({ node, position }: { node: AbilityNode; position: { x: number; y: number } }) {
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [adjustedPos, setAdjustedPos] = useState(position)

  useEffect(() => {
    if (!tooltipRef.current) { setAdjustedPos(position); return }
    const rect = tooltipRef.current.getBoundingClientRect()
    let { x, y } = position
    if (x + rect.width > window.innerWidth - 16) x = position.x - rect.width - 16
    if (y + rect.height > window.innerHeight - 16) y = window.innerHeight - rect.height - 16
    if (y < 8) y = 8
    setAdjustedPos({ x, y })
  }, [position])

  const icon = node.display.icon || 'node_0'
  const tierColor = NODE_TIER_COLORS[icon] || '#FFFFFF'

  const descHtml = useMemo(() => {
    return node.desc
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
  }, [node.desc])

  return createPortal(
    <div
      ref={tooltipRef}
      className="rounded-lg shadow-lg"
      style={{
        position: 'fixed', left: adjustedPos.x, top: adjustedPos.y,
        zIndex: 9999, maxWidth: 320, padding: '10px 14px', pointerEvents: 'none',
        background: '#1a1025', border: '1px solid rgba(255,255,255,0.12)',
      }}
    >
      <div className="font-semibold text-sm mb-1" style={{ color: tierColor }}>{node.display_name}</div>
      {node.archetype && (
        <span className="inline-block text-[10px] px-1.5 py-0.5 rounded mb-1.5"
          style={{ color: ARCHETYPE_COLORS[node.archetype] || '#AAAAAA', background: 'rgba(255,255,255,0.06)', border: `1px solid ${ARCHETYPE_COLORS[node.archetype] || '#AAAAAA'}40` }}>
          {node.archetype}{node.archetype_req ? ` (req: ${node.archetype_req})` : ''}
        </span>
      )}
      <div className="text-[11px] text-text-muted mb-1.5">Cost: <span className="text-text-primary">{node.cost} AP</span></div>
      <div className="text-[11px] text-text-secondary leading-relaxed" dangerouslySetInnerHTML={{ __html: descHtml }} />
    </div>,
    document.body
  )
}
