<script lang="ts">
	import { fly } from 'svelte/transition';
	import Panel from '$lib/components/ui/Panel.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import RaidPoolView from '$lib/components/lootpool/RaidPoolView.svelte';
	import LootrunPoolView from '$lib/components/lootpool/LootrunPoolView.svelte';
	import { linkedPlayerStore } from '$lib/data/linkedPlayer.svelte';
	import { fetchPlayer } from '$lib/api/wynnApi';
	import { fetchPlayerAspects, type PlayerAspect } from '$lib/api/wynnExtrasApi';
	import { getNextWeeklyResetMs, formatCountdown } from '$lib/calc/aspectScoring';

	type View = 'raids' | 'lootruns';

	let view = $state<View>('raids');
	let inputName = $state('');
	let linkLoading = $state(false);
	let linkError = $state<string | null>(null);
	let playerAspects = $state<PlayerAspect[] | null>(null);
	let countdown = $state(getNextWeeklyResetMs());

	$effect(() => {
		const id = setInterval(() => (countdown = getNextWeeklyResetMs()), 1000);
		return () => clearInterval(id);
	});

	$effect(() => {
		const linked = linkedPlayerStore.linked;
		if (!linked) {
			playerAspects = null;
			return;
		}
		let cancelled = false;
		fetchPlayer(linked)
			.then((player) => {
				if (cancelled) return;
				return fetchPlayerAspects(player.uuid);
			})
			.then((data) => {
				if (!cancelled && data) playerAspects = data.aspects ?? [];
			})
			.catch(() => {
				if (!cancelled) playerAspects = [];
			});
		return () => {
			cancelled = true;
		};
	});

	async function handleLink() {
		const name = inputName.trim();
		if (!name) return;
		linkLoading = true;
		linkError = null;
		try {
			const player = await fetchPlayer(name);
			linkedPlayerStore.link(player.username);
			inputName = '';
		} catch (e: unknown) {
			linkError = e instanceof Error ? e.message : 'Player not found';
		} finally {
			linkLoading = false;
		}
	}

	const VIEWS: View[] = ['raids', 'lootruns'];
</script>

<div class="mx-auto max-w-3xl px-4 py-10">
	<!-- Header -->
	<div in:fly={{ y: 20, duration: 450 }} class="mb-8">
		<h1 class="mb-3 text-3xl font-bold text-text-primary">Loot Pool</h1>
		<div
			class="flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-white/10 px-4 py-2.5"
			style="background: rgba(52, 211, 153,0.08);"
		>
			<span class="h-2 w-2 shrink-0 animate-pulse rounded-full bg-teal-400"></span>
			<span class="text-sm text-text-muted">Weekly reset in</span>
			<span class="font-bold text-text-primary tabular-nums">{formatCountdown(countdown)}</span>
			<span class="hidden text-xs text-text-dim sm:inline">Friday 19:00 CET</span>
		</div>
	</div>

	<!-- Linked player -->
	<div in:fly={{ y: 16, duration: 400, delay: 100 }}>
		<Panel class="mb-6">
			<div class="flex flex-wrap items-center gap-4">
				<!-- Label -->
				<div class="flex shrink-0 items-center gap-2">
					<div
						class="flex h-7 w-7 items-center justify-center rounded-lg text-sm"
						style="background: rgba(52, 211, 153,0.15); border: 1px solid rgba(52, 211, 153,0.3);"
					>
						<svg
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle
								cx="12"
								cy="7"
								r="4"
							/></svg
						>
					</div>
					<span class="text-sm font-medium text-text-secondary">Linked Player</span>
				</div>

				{#if linkedPlayerStore.linked}
					<span class="flex-1 font-bold text-text-primary">{linkedPlayerStore.linked}</span>
					<button
						onclick={() => linkedPlayerStore.unlink()}
						class="cursor-pointer text-xs text-text-dim transition-colors hover:text-red-400"
					>
						Unlink
					</button>
				{:else}
					<div class="flex min-w-0 flex-1 items-center gap-2">
						<Input bind:value={inputName} placeholder="Enter username..." class="min-w-0 flex-1" />
						<Button
							variant="primary"
							size="sm"
							onclick={handleLink}
							disabled={linkLoading || !inputName.trim()}
						>
							{linkLoading ? '...' : 'Link'}
						</Button>
					</div>
				{/if}
			</div>

			{#if linkError}
				<p class="mt-3 ml-9 text-xs text-red-400">{linkError}</p>
			{/if}

			{#if linkedPlayerStore.linked && playerAspects === null}
				<div class="mt-2 ml-9 flex items-center gap-2">
					<div class="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-400"></div>
					<span class="text-xs text-text-dim">Loading aspect data…</span>
				</div>
			{/if}
		</Panel>
	</div>

	<!-- View toggle -->
	<div in:fly={{ y: 12, duration: 400, delay: 180 }} class="mb-6 flex gap-2">
		{#each VIEWS as v (v)}
			<Button variant={view === v ? 'primary' : 'ghost'} size="md" onclick={() => (view = v)}>
				{v === 'raids' ? 'Raids' : 'Lootruns'}
			</Button>
		{/each}
	</div>

	<!-- Content — both always mounted so state/data survives tab switches -->
	<Panel>
		<div style="display: {view === 'raids' ? 'block' : 'none'};">
			<RaidPoolView {playerAspects} />
		</div>
		<div style="display: {view === 'lootruns' ? 'block' : 'none'};">
			<LootrunPoolView />
		</div>
	</Panel>
</div>
