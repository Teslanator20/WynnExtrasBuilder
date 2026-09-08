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

{#snippet reqIcon(met: boolean)}
	<svg
		width="10"
		height="10"
		viewBox="0 0 10 10"
		fill="none"
		aria-hidden="true"
		style="display: inline-block; vertical-align: -1px;"
	>
		{#if met}
			<path
				d="M1.5 5.5L4 8L8.5 2.5"
				stroke="#55FF55"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else}
			<path d="M2 2L8 8M8 2L2 8" stroke="#FF5555" stroke-width="1.5" stroke-linecap="round" />
		{/if}
	</svg>
{/snippet}

<div
	style="position: fixed; top: {top}px; left: {left}px; width: 340px; max-height: 80vh; overflow-y: auto; z-index: var(--z-tooltip); padding: 10px 14px; background: var(--tooltip-bg); border: 1px solid var(--tooltip-border); border-radius: 8px; pointer-events: none;"
>
	<div class="mb-1 text-sm font-semibold" style="color: {tierColor};">{node.display_name}</div>

	{#if node.archetype}
		<span
			class="mb-1.5 inline-block rounded px-1.5 py-0.5 text-[10px]"
			style="color: {ARCHETYPE_COLORS[node.archetype] ||
				'#AAA'}; background: var(--color-surface-light); border: 1px solid {ARCHETYPE_COLORS[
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
				{@render reqIcon(reqs.canAfford)}
				<span class="text-text-dim">Ability Points:</span>
				<span class="text-text-secondary">{reqs.remainingAP}/{node.cost}</span>
			</div>

			<!-- Archetype requirement -->
			{#if reqs.archReqText}
				<div class="text-[11px]">
					{@render reqIcon(reqs.archReqMet)}
					<span class="text-text-dim">{reqs.archReqText}</span>
				</div>
			{/if}

			<!-- Dependencies -->
			{#each reqs.deps as dep (dep.name)}
				<div class="text-[11px]">
					{@render reqIcon(dep.met)}
					<span class="text-text-dim">Required Ability:</span>
					<span class="text-text-secondary">{dep.name}</span>
				</div>
			{/each}

			<!-- Blockers -->
			{#if reqs.blockers.length > 0}
				<div class="text-[11px]">
					{@render reqIcon(false)}
					<span class="text-text-dim">Blocked by:</span>
					<span class="text-text-secondary">{reqs.blockers.join(', ')}</span>
				</div>
			{/if}
		</div>
	{/if}

	<div class="mb-1.5 text-[11px] text-text-muted">
		Cost: <span class="text-text-primary">{node.cost} AP</span>
	</div>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<div class="text-[11px] leading-relaxed text-text-secondary">{@html descHtml}</div>
</div>
