<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import AbilityTree from '$lib/components/builder/AbilityTree.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { handleImportFromBuilder } from './solverImport';

	let expanded = $state(false);
	let prevNodes = buildStore.activeAbilityNodes;

	// When ability tree nodes change, re-import into solver
	$effect(() => {
		const current = buildStore.activeAbilityNodes;
		if (prevNodes !== current && prevNodes.length > 0) {
			const timer = setTimeout(() => {
				handleImportFromBuilder();
			}, 300);
			return () => clearTimeout(timer);
		}
		prevNodes = current;
	});

	// Close on Escape
	$effect(() => {
		if (!expanded) return;
		function onKey(e: KeyboardEvent) {
			if (e.key === 'Escape') expanded = false;
		}
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});
</script>

<Panel padding="sm">
	<button
		type="button"
		onclick={() => (expanded = !expanded)}
		class="flex w-full cursor-pointer items-center justify-between"
	>
		<h3 class="text-xs tracking-wider text-text-muted uppercase">
			Ability Tree
			<span class="ml-1 text-[9px] text-text-dim normal-case"
				>({buildStore.activeAbilityNodes.length} nodes)</span
			>
		</h3>
		<span class="text-[10px] text-accent/70">{expanded ? 'Close' : 'Edit Tree'}</span>
	</button>
</Panel>

<!-- Full-width overlay for the ability tree -->
{#if expanded}
	<div
		class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto pt-8 pb-8"
		style="background: rgba(0,0,0,0.8); backdrop-filter: blur(4px);"
		onclick={(e) => {
			if (e.target === e.currentTarget) expanded = false;
		}}
		role="presentation"
	>
		<div
			class="relative mx-4 w-full max-w-5xl rounded-2xl border border-white/10"
			style="background: var(--bg-primary, #0A0A0F);"
		>
			<!-- Header -->
			<div class="flex items-center justify-between border-b border-white/10 px-4 py-3">
				<h2 class="text-sm font-bold text-text-primary">
					Ability Tree: {solverStore.classType.charAt(0).toUpperCase() +
						solverStore.classType.slice(1)}
					<span class="ml-2 text-[10px] font-normal text-text-dim"
						>{buildStore.activeAbilityNodes.length} nodes active</span
					>
				</h2>
				<button
					type="button"
					onclick={() => (expanded = false)}
					class="cursor-pointer px-2 text-lg text-text-dim hover:text-text-primary">×</button
				>
			</div>

			<!-- Tree content — full width -->
			<div class="p-4">
				<AbilityTree classType={solverStore.classType} />
			</div>
		</div>
	</div>
{/if}
