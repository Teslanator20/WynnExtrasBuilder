<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { fetchGambits, type Gambit } from '$lib/api/wynnExtrasApi';
	import { getNextDailyResetMs, formatCountdown } from '$lib/calc/aspectScoring';

	let gambits = $state<Gambit[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let countdown = $state(getNextDailyResetMs());

	$effect(() => {
		const id = setInterval(() => (countdown = getNextDailyResetMs()), 1000);
		return () => clearInterval(id);
	});

	$effect(() => {
		fetchGambits()
			.then((data) => (gambits = data))
			.catch((e) => (error = e.message))
			.finally(() => (loading = false));
	});
</script>

<div class="mx-auto max-w-2xl px-4 py-10">
	<!-- Page header -->
	<div in:fly={{ y: 20, duration: 450 }} class="mb-8">
		<h1 class="mb-3 text-3xl font-bold text-text-primary">Daily Gambits</h1>

		<!-- Countdown card -->
		<div
			class="inline-flex items-center gap-3 rounded-lg border border-white/10 px-4 py-2.5"
			style="background: rgba(52, 211, 153,0.08);"
		>
			<span class="h-2 w-2 shrink-0 animate-pulse rounded-full bg-yellow-400"></span>
			<span class="text-sm text-text-muted">Resets in</span>
			<span class="font-bold text-text-primary tabular-nums">{formatCountdown(countdown)}</span>
			<span class="text-xs text-text-dim">19:00 CET</span>
		</div>
	</div>

	<!-- Error -->
	{#if error}
		<div in:fly={{ y: 8, duration: 300 }} out:fade>
			<Panel class="mb-6 border border-red-500/20">
				<div class="flex items-start gap-3">
					<svg
						width="16"
						height="16"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						class="mt-0.5 shrink-0 text-red-400"
						><path
							d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
						/><line x1="12" y1="9" x2="12" y2="13" /><line
							x1="12"
							y1="17"
							x2="12.01"
							y2="17"
						/></svg
					>
					<div>
						<p class="text-sm font-medium text-red-400">{error}</p>
						<p class="mt-1 text-xs text-text-muted">Failed to load gambit data. Try refreshing.</p>
					</div>
				</div>
			</Panel>
		</div>
	{/if}

	<!-- Skeleton loading -->
	{#if loading}
		<div class="space-y-3">
			{#each Array(5) as _, i (i)}
				<div class="panel animate-pulse rounded-lg p-5">
					<div class="flex items-start gap-4">
						<div class="h-8 w-8 shrink-0 rounded-lg bg-white/8"></div>
						<div class="flex-1 space-y-2.5">
							<div class="h-4 w-2/5 rounded-md bg-white/10"></div>
							<div class="h-3 w-full rounded bg-white/6"></div>
							<div class="h-3 w-3/4 rounded bg-white/6"></div>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<!-- Empty -->
	{#if !loading && !error && gambits.length === 0}
		<Panel>
			<p class="py-4 text-center text-sm text-text-muted">No gambits available right now.</p>
		</Panel>
	{/if}

	<!-- Gambits list -->
	{#if !loading && !error && gambits.length > 0}
		<div class="space-y-3">
			{#each gambits as gambit, i (i)}
				<div in:fly={{ x: -12, duration: 350, delay: i * 60 }}>
					<Panel hoverable padding="md">
						<div class="flex items-start gap-4">
							<!-- Number badge -->
							<div
								class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
								style="background: rgba(52, 211, 153,0.15); color: #34D399; border: 1px solid rgba(52, 211, 153,0.3);"
							>
								{i + 1}
							</div>

							<div class="min-w-0 flex-1">
								<p class="mb-1.5 text-sm font-semibold text-text-primary">{gambit.name}</p>
								<p class="text-sm leading-relaxed text-text-muted">{gambit.description}</p>
							</div>
						</div>
					</Panel>
				</div>
			{/each}
		</div>
	{/if}
</div>
