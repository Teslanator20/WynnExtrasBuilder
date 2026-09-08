<script lang="ts">
	import { NODE_TIER_COLORS, ARCHETYPE_COLORS, processDescHtml } from './atreeCanvas';
	import type { AbilityNode } from '$lib/data/atree';

	let {
		node,
		mousePos,
		reqs,
		activeIds
	}: {
		node: AbilityNode;
		mousePos: { x: number; y: number };
		reqs: {
			canAfford: boolean;
			remainingAP: number;
			archReqMet: boolean;
			archReqText: string;
			deps: { name: string; met: boolean }[];
			blockers: string[];
		} | null;
		activeIds: Set<number>;
	} = $props();

	const icon = $derived(node.display.icon || 'node_0');
	const tierColor = $derived(NODE_TIER_COLORS[icon] || '#FFFFFF');
	const descHtml = $derived(processDescHtml(node.desc));
	const isActive = $derived(activeIds.has(node.id));

	// Position tooltip to the right and below cursor, clamped to viewport
	const left = $derived(Math.min(mousePos.x + 15, window.innerWidth - 360));
	const top = $derived(Math.min(mousePos.y + 15, window.innerHeight - 200));
</script>

<div
	style="position: fixed; top: {top}px; left: {left}px; width: 340px; max-height: 80vh; overflow-y: auto; z-index: var(--z-tooltip); padding: 10px 14px; background: var(--tooltip-bg); border: 1px solid var(--tooltip-border); border-radius: 8px; pointer-events: none;"
>
	<div class="font-semibold text-sm mb-1" style="color: {tierColor};">{node.display_name}</div>

	{#if node.archetype}
		<span
			class="inline-block text-[10px] px-1.5 py-0.5 rounded mb-1.5"
			style="color: {ARCHETYPE_COLORS[node.archetype] || '#AAA'}; background: var(--color-surface-light); border: 1px solid {ARCHETYPE_COLORS[
				node.archetype
			] || '#AAA'}40;"
		>
			{node.archetype} Archetype
		</span>
	{/if}

	<!-- Requirements section -->
	{#if reqs && !isActive}
		<div class="mt-1.5 mb-1.5 space-y-0.5">
			<!-- AP cost -->
			<div class="text-[11px]">
				<span style="color: {reqs.canAfford ? '#55FF55' : '#FF5555'};">{reqs.canAfford ? '✓' : '✗'}</span>
				<span class="text-text-dim">Ability Points:</span>
				<span class="text-text-secondary">{reqs.remainingAP}/{node.cost}</span>
			</div>

			<!-- Archetype requirement -->
			{#if reqs.archReqText}
				<div class="text-[11px]">
					<span style="color: {reqs.archReqMet ? '#55FF55' : '#FF5555'};">{reqs.archReqMet ? '✓' : '✗'}</span>
					<span class="text-text-dim">{reqs.archReqText}</span>
				</div>
			{/if}

			<!-- Dependencies -->
			{#each reqs.deps as dep (dep.name)}
				<div class="text-[11px]">
					<span style="color: {dep.met ? '#55FF55' : '#FF5555'};">{dep.met ? '✓' : '✗'}</span>
					<span class="text-text-dim">Required Ability:</span>
					<span class="text-text-secondary">{dep.name}</span>
				</div>
			{/each}

			<!-- Blockers -->
			{#if reqs.blockers.length > 0}
				<div class="text-[11px]">
					<span style="color: #FF5555;">✗</span>
					<span class="text-text-dim">Blocked by:</span>
					<span class="text-text-secondary">{reqs.blockers.join(', ')}</span>
				</div>
			{/if}
		</div>
	{/if}

	<div class="text-[11px] text-text-muted mb-1.5">Cost: <span class="text-text-primary">{node.cost} AP</span></div>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<div class="text-[11px] text-text-secondary leading-relaxed">{@html descHtml}</div>
</div>
