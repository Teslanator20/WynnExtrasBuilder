<script lang="ts">
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { getGameConstants } from '$lib/data/powders';
	import { portal } from '$lib/actions/portal';
	import Panel from '$lib/components/ui/Panel.svelte';
	import NodeIcon from './NodeIcon.svelte';
	import ConnectorTile from './ConnectorTile.svelte';
	import TreeTooltip from './TreeTooltip.svelte';
	import {
		COLS,
		NODE_TILE,
		ATLAS_COLS,
		NODE_TIER_COLORS,
		ARCHETYPE_COLORS,
		TIER_ORDER,
		buildConnectors,
		computeHighlights,
		getHighlightString,
		drawAtlas,
		nodeAtlasImg,
		type NodeStatus
	} from './atreeCanvas';
	import type { AbilityNode } from '$lib/data/atree';

	let { classType }: { classType: 'warrior' | 'archer' | 'mage' | 'assassin' | 'shaman' } =
		$props();

	const source = getDataSource();
	const maxAP = $derived(getGameConstants(source).maxAP);

	// Single source of truth: derive activeIds directly from store (no local state copy)
	const activeIds = $derived(new Set(buildStore.activeAbilityNodes));

	let hoveredNode = $state<AbilityNode | null>(null);
	let mousePos = $state<{ x: number; y: number } | null>(null);
	let copyFlash = $state(false);
	let pasteFlash = $state<string | null>(null);
	let treeScrollEl: HTMLDivElement | undefined;

	const classKey = $derived(classType.charAt(0).toUpperCase() + classType.slice(1));
	const nodes = $derived<AbilityNode[]>(dataStore.atreeData[classKey] || []);

	const nodeById = $derived.by(() => {
		const map = new Map<number, AbilityNode>();
		for (const node of nodes) map.set(node.id, node);
		return map;
	});

	const archetypeCounts = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const id of activeIds) {
			const node = nodeById.get(id);
			if (node?.archetype) counts[node.archetype] = (counts[node.archetype] || 0) + 1;
		}
		return counts;
	});

	const totalPointsUsed = $derived.by(() => {
		let total = 0;
		for (const id of activeIds) {
			const node = nodeById.get(id);
			if (node) total += node.cost;
		}
		return total;
	});

	function getNodeStatus(node: AbilityNode): NodeStatus {
		if (activeIds.has(node.id)) return 'active';
		if (totalPointsUsed + node.cost > maxAP) return 'locked';
		const hasActiveParent =
			node.parents.length === 0 || node.parents.some((pid) => activeIds.has(pid));
		if (!hasActiveParent) return 'locked';
		if (node.dependencies.length > 0 && !node.dependencies.every((did) => activeIds.has(did)))
			return 'locked';
		if (node.blockers.length > 0 && node.blockers.some((bid) => activeIds.has(bid)))
			return 'locked';
		if (node.archetype_req && node.archetype_req > 0 && node.archetype) {
			if ((archetypeCounts[node.archetype] || 0) < node.archetype_req) return 'locked';
		}
		return 'available';
	}

	function toggleNode(node: AbilityNode) {
		const status = getNodeStatus(node);
		if (status === 'active') {
			const toRemove = new Set<number>([node.id]);
			let changed = true;
			while (changed) {
				changed = false;
				for (const n of nodes) {
					if (toRemove.has(n.id) || !activeIds.has(n.id)) continue;
					const hasRemainingParent =
						n.parents.length === 0 ||
						n.parents.some((pid) => activeIds.has(pid) && !toRemove.has(pid));
					if (!hasRemainingParent) {
						toRemove.add(n.id);
						changed = true;
					}
				}
			}
			buildStore.setActiveAbilityNodes(
				buildStore.activeAbilityNodes.filter((id) => !toRemove.has(id))
			);
		} else if (status === 'available') {
			buildStore.setActiveAbilityNodes([...buildStore.activeAbilityNodes, node.id]);
		}
	}

	const maxRow = $derived(nodes.length === 0 ? 0 : Math.max(...nodes.map((n) => n.display.row)));

	// Build connector map with highlights computed synchronously
	const connectors = $derived.by(() => {
		const map = buildConnectors(nodes, nodeById);
		computeHighlights(map, nodes, nodeById, activeIds);
		return map;
	});

	// Node positions indexed for easy lookup
	const nodePositions = $derived.by(() => {
		const map = new Map<string, number>();
		for (const node of nodes) {
			map.set(`${node.display.row},${node.display.col}`, node.id);
		}
		return map;
	});

	// Center tree horizontally on mobile after render
	$effect(() => {
		if (!treeScrollEl || nodes.length === 0) return;
		const container = treeScrollEl;
		const scrollLeft = (container.scrollWidth - container.clientWidth) / 2;
		if (scrollLeft > 0) container.scrollLeft = scrollLeft;
	});

	const classArchetypes = $derived.by(() => {
		const archs = new Set<string>();
		for (const node of nodes) if (node.archetype) archs.add(node.archetype);
		return Array.from(archs).sort();
	});

	// Archetype filter for right panel
	let archFilter = $state<string | null>(null);

	// Active abilities for right panel
	const activeAbilities = $derived.by(() => {
		const abilities: AbilityNode[] = [];
		for (const id of activeIds) {
			const node = nodeById.get(id);
			if (node) abilities.push(node);
		}
		return abilities.sort((a, b) => {
			const ta = TIER_ORDER[a.display.icon || 'node_0'] ?? 3;
			const tb = TIER_ORDER[b.display.icon || 'node_0'] ?? 3;
			if (ta !== tb) return ta - tb;
			return a.display.row - b.display.row || a.display.col - b.display.col;
		});
	});

	const filteredAbilities = $derived(
		archFilter ? activeAbilities.filter((n) => n.archetype === archFilter) : activeAbilities
	);

	// Tooltip requirement checks
	const tooltipReqs = $derived.by(() => {
		if (!hoveredNode) return null;
		const node = hoveredNode;
		const remainingAP = maxAP - totalPointsUsed;
		const canAfford = remainingAP >= node.cost || activeIds.has(node.id);

		let archReqMet = true;
		let archReqText = '';
		if (node.archetype_req && node.archetype_req > 0 && node.archetype) {
			const count = archetypeCounts[node.archetype] || 0;
			archReqMet = count >= node.archetype_req;
			archReqText = `Min ${node.archetype} Archetype: ${count}/${node.archetype_req}`;
		}

		const deps: { name: string; met: boolean }[] = [];
		for (const did of node.dependencies) {
			const dep = nodeById.get(did);
			deps.push({ name: dep?.display_name || `#${did}`, met: activeIds.has(did) });
		}

		const blockers: string[] = [];
		for (const bid of node.blockers) {
			if (activeIds.has(bid)) {
				const blocker = nodeById.get(bid);
				blockers.push(blocker?.display_name || `#${bid}`);
			}
		}

		return { canAfford, remainingAP, archReqMet, archReqText, deps, blockers };
	});

	function handleNodeMouseEnter(node: AbilityNode, e: MouseEvent) {
		hoveredNode = node;
		mousePos = { x: e.clientX, y: e.clientY };
	}
	function handleNodeMouseMove(e: MouseEvent) {
		mousePos = { x: e.clientX, y: e.clientY };
	}
	function handleMouseLeave() {
		hoveredNode = null;
		mousePos = null;
	}

	// Draws the ability-list row icon once on mount (matches the source's callback-ref draw).
	function drawIconAction(node: HTMLCanvasElement, icon: string) {
		const col = ATLAS_COLS[icon] ?? 0;
		drawAtlas(node, nodeAtlasImg, [col, 2], NODE_TILE);
	}

	function handleCopy() {
		const data = JSON.stringify({ class: classType, nodes: buildStore.activeAbilityNodes });
		navigator.clipboard
			.writeText(data)
			.then(() => {
				copyFlash = true;
				setTimeout(() => (copyFlash = false), 1500);
			})
			.catch(() => {
				pasteFlash = 'Copy failed';
				setTimeout(() => (pasteFlash = null), 2000);
			});
	}

	function handlePaste() {
		navigator.clipboard
			.readText()
			.then((text) => {
				try {
					const data = JSON.parse(text);
					if (Array.isArray(data?.nodes)) {
						if (data.class && data.class !== classType) {
							pasteFlash = 'Wrong class';
							setTimeout(() => (pasteFlash = null), 2000);
							return;
						}
						buildStore.setActiveAbilityNodes(data.nodes);
						pasteFlash = 'Pasted!';
						setTimeout(() => (pasteFlash = null), 1500);
					}
				} catch {
					/* ignore invalid clipboard */
				}
			})
			.catch(() => {
				pasteFlash = 'Paste failed';
				setTimeout(() => (pasteFlash = null), 2000);
			});
	}
</script>

{#if nodes.length === 0}
	<Panel padding="sm">
		<p class="text-sm text-text-muted">No ability tree data available.</p>
	</Panel>
{:else}
	<div class="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_320px]">
		<!-- Left panel: Tree -->
		<Panel padding="sm" glow="subtle">
			<div class="mb-3 flex items-center justify-between">
				<h3 class="text-sm font-medium text-text-secondary">Ability Tree</h3>
				<div class="flex items-center gap-3">
					<button
						type="button"
						class="cursor-pointer rounded border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-text-muted transition-colors hover:border-white/20 hover:text-text-secondary"
						onclick={handleCopy}
					>
						{copyFlash ? 'Copied!' : 'Copy Tree'}
					</button>
					<button
						type="button"
						class="cursor-pointer rounded border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-text-muted transition-colors hover:border-white/20 hover:text-text-secondary"
						onclick={handlePaste}
					>
						{pasteFlash ?? 'Paste Tree'}
					</button>
					<span class="text-[11px] text-text-muted"
						>AP: <span class="font-medium text-text-primary">{totalPointsUsed}</span>/{maxAP}</span
					>
					<span class="text-[11px] text-text-muted capitalize">{classType}</span>
				</div>
			</div>

			{#if classArchetypes.length > 0}
				<div class="mb-3 flex flex-wrap gap-2">
					{#each classArchetypes as arch (arch)}
						<span
							class="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px]"
							style="color: {ARCHETYPE_COLORS[arch] || '#AAAAAA'};"
						>
							{arch}: {archetypeCounts[arch] || 0}
						</span>
					{/each}
				</div>
			{/if}

			<div
				bind:this={treeScrollEl}
				class="overflow-auto rounded-lg border border-white/[0.06] bg-white/[0.02]"
				style="max-height: 90vh; scrollbar-width: none;"
			>
				<!-- CSS grid: 9 columns, auto rows sized by aspect-ratio cells -->
				<div
					style="display: grid; grid-template-columns: repeat({COLS}, 1fr); width: min(100%, 450px); margin: 0 auto; padding-top: 2rem;"
				>
					{#each Array((maxRow + 1) * COLS) as _, idx (idx)}
						{@const row = Math.floor(idx / COLS)}
						{@const col = idx % COLS}
						{@const key = `${row},${col}`}
						{@const nodeId = nodePositions.get(key)}
						{@const node = nodeId !== undefined ? nodeById.get(nodeId) : undefined}
						{@const connInfo = connectors.get(key)}
						<div
							style="position: relative; aspect-ratio: 1/1; grid-row: {row + 1}; grid-column: {col +
								1};"
						>
							<!-- Connector tile -->
							{#if connInfo && !node}
								<ConnectorTile type={connInfo.type} highlight={getHighlightString(connInfo)} />
							{/if}

							<!-- Node -->
							{#if node}
								{@const status = getNodeStatus(node)}
								{@const icon = node.display.icon || 'node_0'}
								<NodeIcon {icon} {status} />
								<!-- Invisible hitbox for click/hover -->
								<div
									role="button"
									tabindex={status === 'locked' ? -1 : 0}
									aria-label={String(node.id)}
									style="position: absolute; left: 0; top: 0; width: 100%; height: 100%; cursor: {status ===
									'locked'
										? 'not-allowed'
										: 'pointer'}; z-index: 2; opacity: {status === 'locked' ? 0.45 : 1};"
									onclick={() => toggleNode(node)}
									onkeydown={(e) => {
										if (e.key === 'Enter' || e.key === ' ') {
											e.preventDefault();
											toggleNode(node);
										}
									}}
									onmouseenter={(e) => handleNodeMouseEnter(node, e)}
									onmousemove={handleNodeMouseMove}
									onmouseleave={handleMouseLeave}
								></div>
							{/if}
						</div>
					{/each}
				</div>
			</div>

			<!-- Tooltip following mouse via portal -->
			{#if hoveredNode && mousePos}
				<div use:portal>
					<TreeTooltip node={hoveredNode} {mousePos} reqs={tooltipReqs} {activeIds} />
				</div>
			{/if}
		</Panel>

		<!-- Right panel: Active abilities -->
		<Panel padding="sm" glow="subtle">
			<div class="mb-3 flex items-center justify-between">
				<h3 class="text-sm font-medium text-text-secondary">Active Abilities</h3>
				<span class="text-[11px] text-text-muted">{activeAbilities.length} selected</span>
			</div>

			{#if classArchetypes.length > 0}
				<div class="mb-3 flex flex-wrap gap-1.5 border-b border-white/[0.06] pb-2">
					{#each classArchetypes as arch (arch)}
						{@const count = archetypeCounts[arch] || 0}
						{@const isSelected = archFilter === arch}
						<button
							type="button"
							onclick={() => (archFilter = isSelected ? null : arch)}
							class="flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-[10px] transition-colors"
							style="background: {isSelected
								? `${ARCHETYPE_COLORS[arch] || '#AAA'}20`
								: 'var(--color-surface)'}; border: {isSelected
								? `1px solid ${ARCHETYPE_COLORS[arch] || '#AAA'}60`
								: '1px solid transparent'};"
						>
							<span
								class="h-1.5 w-1.5 rounded-full"
								style="background-color: {ARCHETYPE_COLORS[arch] || '#AAA'};"
							></span>
							<span style="color: {ARCHETYPE_COLORS[arch] || '#AAA'};">{arch}</span>
							<span class="text-text-muted">{count}</span>
						</button>
					{/each}
				</div>
			{/if}

			<div class="flex max-h-[80vh] flex-col gap-1 overflow-y-auto" style="scrollbar-width: thin;">
				{#if filteredAbilities.length === 0}
					<p class="py-4 text-center text-xs text-text-dim">
						{activeAbilities.length === 0
							? 'Click nodes in the tree to activate abilities'
							: 'No abilities match this filter'}
					</p>
				{:else}
					{#each filteredAbilities as node (node.id)}
						{@const icon = node.display.icon || 'node_0'}
						{@const tierColor = NODE_TIER_COLORS[icon] || '#FFFFFF'}
						<div
							class="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
							onclick={() => toggleNode(node)}
							onmouseenter={(e) => handleNodeMouseEnter(node, e)}
							onmousemove={handleNodeMouseMove}
							onmouseleave={handleMouseLeave}
							role="presentation"
						>
							<div class="mt-0.5 shrink-0">
								<canvas
									use:drawIconAction={icon}
									width={NODE_TILE}
									height={NODE_TILE}
									style="width: 18px; height: 18px; image-rendering: pixelated;"
								></canvas>
							</div>
							<div class="min-w-0 flex-1">
								<div class="flex items-center gap-1.5">
									<span class="truncate text-xs font-medium" style="color: {tierColor};"
										>{node.display_name}</span
									>
									<span class="shrink-0 text-[9px] text-text-dim">{node.cost} AP</span>
								</div>
								{#if node.archetype}
									<span
										class="text-[9px]"
										style="color: {ARCHETYPE_COLORS[node.archetype] || '#AAA'};"
										>{node.archetype}</span
									>
								{/if}
							</div>
						</div>
					{/each}
				{/if}
			</div>
		</Panel>
	</div>
{/if}
