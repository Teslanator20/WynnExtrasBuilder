<script lang="ts">
	import Panel from '$lib/components/ui/Panel.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import {
		loadTwpPlayers,
		saveTwpPlayers,
		recordTwpHistory,
		loadTwpBaselineSince,
		loadTwpPresenceSince,
		type TwpPlayerRow,
		type TwpPresenceSnapshot
	} from '$lib/supabase';
	import TwpHistoryChart from './TwpHistoryChart.svelte';
	import { toggleInSet } from '$lib/utils/set';

	interface PlayerEntry {
		name: string;
		guild: string;
		NASrPlayers: number;
		unknownRaids?: number;
		totalRaids?: number;
	}

	interface CheckResponse {
		results: PlayerEntry[];
		checked?: number;
		total?: number;
		elapsed?: number;
		errors?: { name: string; code: number; detail: string }[];
	}

	type Tab = 'players' | 'guilds';

	async function checkBatch(names: string[]): Promise<CheckResponse> {
		const resp = await fetch('/api/twp/check', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ names })
		});
		return resp.json();
	}

	let allData = $state<PlayerEntry[]>([]);
	let timestamp = $state('Loading...');
	let tab = $state<Tab>('players');
	let search = $state('');
	let activeGuild = $state<string | null>(null);
	let expandedGuilds = $state<Set<string>>(new Set());

	let isRunning = $state(false);
	let progress = $state({ pct: 0, msg: '' });
	let showStatus = $state(false);
	let statusBorderColor = $state('#d97706');

	let playerInput = $state('');
	let refreshCount = $state('50');

	let selected = $state<Set<string>>(new Set());
	let chartOpen = $state(false);
	let anchorIndex = $state<number | null>(null);
	let dragging: false | 'add' | 'remove' = false;

	let gainsHoursInput = $state('24');
	let gainsHours = $state(24);
	let baselineMap = $state<Map<string, number>>(new Map());
	let loadingGains = $state(false);
	let sortBy = $state<'rank' | 'gains'>('rank');

	let presenceMap = $state<Map<string, TwpPresenceSnapshot>>(new Map());

	function rowToEntry(row: TwpPlayerRow): PlayerEntry {
		return {
			name: row.name,
			guild: row.guild,
			NASrPlayers: row.na_sr_players,
			unknownRaids: row.unknown_raids,
			totalRaids: row.total_raids
		};
	}

	function entryToRow(e: PlayerEntry): TwpPlayerRow {
		return {
			name: e.name,
			guild: e.guild,
			na_sr_players: e.NASrPlayers,
			unknown_raids: e.unknownRaids ?? 0,
			total_raids: e.totalRaids ?? 0
		};
	}

	async function loadData() {
		const byName = new Map<string, PlayerEntry>();
		let staticTs = '';

		try {
			const resp = await fetch('/data/twp_sr_results.json?t=' + Date.now());
			const data = await resp.json();
			staticTs = data.timestamp || 'never';
			for (const r of (data.results || []) as PlayerEntry[]) {
				byName.set(r.name, r);
			}
		} catch {
			/* ignore */
		}

		try {
			const rows = await loadTwpPlayers();
			for (const row of rows) {
				byName.set(row.name, rowToEntry(row));
			}
		} catch {
			/* ignore */
		}

		const sorted = [...byName.values()].sort((a, b) => a.NASrPlayers - b.NASrPlayers);
		allData = sorted;
		timestamp = staticTs ? 'Last updated: ' + staticTs : '';
	}

	$effect(() => {
		void loadData();
	});

	// ─── Gains (raids gained in last N hours) ───
	$effect(() => {
		const hours = gainsHours;
		if (hours <= 0) {
			baselineMap = new Map();
			return;
		}
		let cancelled = false;
		loadingGains = true;
		const cutoff = new Date(Date.now() - hours * 3_600_000).toISOString();
		loadTwpBaselineSince(cutoff).then((m) => {
			if (!cancelled) {
				baselineMap = m;
				loadingGains = false;
			}
		});
		return () => {
			cancelled = true;
		};
	});

	// ─── Presence (online-now dot + "min online in last 24h") ───
	$effect(() => {
		if (allData.length === 0) return;
		const cutoff = new Date(Date.now() - 24 * 3_600_000).toISOString();
		let cancelled = false;
		loadTwpPresenceSince(cutoff).then((m) => {
			if (!cancelled) presenceMap = m;
		});
		return () => {
			cancelled = true;
		};
	});

	const gainsByName = $derived.by(() => {
		const m = new Map<string, number>();
		for (const r of allData) {
			const base = baselineMap.get(r.name);
			const current = r.unknownRaids ?? 0;
			if (base == null) m.set(r.name, 0);
			else m.set(r.name, Math.max(0, current - base));
		}
		return m;
	});

	function applyGainsHours() {
		const n = parseInt(gainsHoursInput, 10);
		if (!Number.isFinite(n) || n <= 0) return;
		if (n !== gainsHours) gainsHours = n;
	}

	const filteredRaw = $derived.by(() => {
		const q = search.toLowerCase();
		return allData.filter((r) => {
			if (q && !r.name.toLowerCase().includes(q) && !r.guild.toLowerCase().includes(q))
				return false;
			if (activeGuild && r.guild !== activeGuild) return false;
			return true;
		});
	});

	const filtered = $derived.by(() => {
		if (sortBy === 'rank') return filteredRaw;
		return [...filteredRaw].sort((a, b) => {
			const ga = gainsByName.get(a.name) ?? 0;
			const gb = gainsByName.get(b.name) ?? 0;
			if (gb !== ga) return gb - ga;
			return a.NASrPlayers - b.NASrPlayers;
		});
	});

	const guildCounts = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const r of allData) counts[r.guild] = (counts[r.guild] || 0) + 1;
		return Object.entries(counts).sort((a, b) => b[1] - a[1]);
	});

	const guildLeaderboard = $derived.by(() => {
		const guilds: Record<string, { guild: string; unknownRaids: number; members: PlayerEntry[] }> =
			{};
		for (const r of allData) {
			if (!guilds[r.guild]) guilds[r.guild] = { guild: r.guild, unknownRaids: 0, members: [] };
			guilds[r.guild].unknownRaids += r.unknownRaids ?? 0;
			guilds[r.guild].members.push(r);
		}
		return Object.values(guilds).sort((a, b) => b.unknownRaids - a.unknownRaids);
	});

	function setStatus(msg: string, pct: number, borderColor = '#d97706') {
		progress = { pct, msg };
		statusBorderColor = borderColor;
		showStatus = true;
	}

	function finishRunning() {
		isRunning = false;
		setTimeout(() => (showStatus = false), 3000);
	}

	async function scanPlayer() {
		const name = playerInput.trim();
		if (!name || isRunning) return;
		isRunning = true;
		showStatus = true;
		setStatus(`Looking up ${name}...`, 0);

		try {
			const data = await checkBatch([name]);
			if (data.results.length > 0) {
				const r = data.results[0];
				setStatus(`${r.name} (${r.guild}), TWP SR #${r.NASrPlayers}`, 100, '#059669');
				const next = [...allData];
				const idx = next.findIndex((x) => x.name === r.name);
				if (idx >= 0) next[idx] = r;
				else next.push(r);
				next.sort((a, b) => a.NASrPlayers - b.NASrPlayers);
				allData = next;
				timestamp = '';
				void saveTwpPlayers([entryToRow(r)]);
				void recordTwpHistory([{ name: r.name, unknown_raids: r.unknownRaids ?? 0 }]);
			} else if (data.errors && data.errors.length > 0) {
				setStatus(`Player "${name}" not found or error: ${data.errors[0].detail}`, 0, '#dc2626');
			} else {
				setStatus(`${name} is not ranked on TWP SR`, 0, '#6b7280');
			}
		} catch (e) {
			setStatus('Error: ' + String(e).slice(0, 100), 0, '#dc2626');
		}

		playerInput = '';
		finishRunning();
	}

	async function refreshTopN() {
		const n = parseInt(refreshCount, 10);
		if (!Number.isFinite(n) || n <= 0 || isRunning) return;

		const sorted = [...allData].sort((a, b) => a.NASrPlayers - b.NASrPlayers);
		const targets = sorted.slice(0, n).map((r) => r.name);
		if (targets.length === 0) return;

		isRunning = true;
		showStatus = true;
		setStatus(`Refreshing top ${targets.length}...`, 0);

		const BATCH_SIZE = 10;
		const updated: PlayerEntry[] = [];
		const erroredNames = new Set<string>();

		let index = 0;
		while (index < targets.length) {
			const batch = targets.slice(index, index + BATCH_SIZE);
			try {
				const data = await checkBatch(batch);
				updated.push(...data.results);
				if (data.errors) for (const e of data.errors) erroredNames.add(e.name);
				const processed = data.checked ?? batch.length;
				if (processed <= 0) {
					for (const bn of batch) erroredNames.add(bn);
					index += batch.length;
				} else {
					index += processed;
				}
			} catch (e) {
				for (const bn of batch) erroredNames.add(bn);
				index += batch.length;
				setStatus(
					`Network error: ${String(e).slice(0, 80)}`,
					Math.round((index / targets.length) * 100),
					'#dc2626'
				);
				continue;
			}
			const done = Math.min(index, targets.length);
			const pct = Math.round((done / targets.length) * 100);
			setStatus(`Refreshed ${done}/${targets.length} (${updated.length} still ranked)`, pct);
		}

		const updatedMap = new Map(updated.map((r) => [r.name, r]));
		const targetSet = new Set(targets);
		const next: PlayerEntry[] = [];
		for (const r of allData) {
			if (!targetSet.has(r.name)) {
				next.push(r);
				continue;
			}
			const u = updatedMap.get(r.name);
			next.push(u ?? r);
		}
		next.sort((a, b) => a.NASrPlayers - b.NASrPlayers);

		allData = next;
		timestamp = '';

		void saveTwpPlayers(updated.map(entryToRow));
		void recordTwpHistory(
			updated.map((r) => ({ name: r.name, unknown_raids: r.unknownRaids ?? 0 }))
		);

		const dropped = targets.length - updated.length - erroredNames.size;
		const color = erroredNames.size > 0 ? '#d97706' : '#059669';
		setStatus(
			`Done: ${updated.length} updated, ${dropped} dropped, ${erroredNames.size} errors`,
			100,
			color
		);
		finishRunning();
	}

	function toggleGuild(guild: string) {
		expandedGuilds = toggleInSet(expandedGuilds, guild);
	}

	function toggleSelected(name: string) {
		selected = toggleInSet(selected, name);
	}

	function applyRange(fromIdx: number, toIdx: number, mode: 'add' | 'remove') {
		const [lo, hi] = fromIdx <= toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx];
		const next = new Set(selected);
		for (let i = lo; i <= hi && i < filtered.length; i++) {
			if (mode === 'add') next.add(filtered[i].name);
			else next.delete(filtered[i].name);
		}
		selected = next;
	}

	function handleRowMouseDown(e: MouseEvent, index: number) {
		if (!e.shiftKey) return;
		e.preventDefault();
		const startName = filtered[index].name;
		const mode: 'add' | 'remove' = selected.has(startName) ? 'remove' : 'add';
		dragging = mode;
		if (anchorIndex != null) applyRange(anchorIndex, index, mode);
		else {
			const next = new Set(selected);
			if (mode === 'add') next.add(startName);
			else next.delete(startName);
			selected = next;
			anchorIndex = index;
		}
	}

	function handleRowMouseEnter(index: number) {
		if (!dragging || anchorIndex == null) return;
		applyRange(anchorIndex, index, dragging);
	}

	$effect(() => {
		const onUp = () => {
			dragging = false;
		};
		window.addEventListener('mouseup', onUp);
		return () => window.removeEventListener('mouseup', onUp);
	});

	const currentRaidsMap = $derived.by(() => {
		const m = new Map<string, number>();
		for (const r of allData) m.set(r.name, r.unknownRaids ?? 0);
		return m;
	});
</script>

{#snippet searchIcon()}
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
	>
		<circle cx="11" cy="11" r="8" />
		<path d="m21 21-4.35-4.35" />
	</svg>
{/snippet}

{#snippet scanIcon()}
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
		<circle cx="12" cy="7" r="4" />
	</svg>
{/snippet}

<div class="mx-auto max-w-3xl px-4 py-8">
	<!-- Header -->
	<div class="mb-6 flex items-center gap-3">
		<span
			class="inline-flex items-center rounded-full px-3 py-1 text-xs font-bold tracking-wide"
			style="background: rgba(52, 211, 153,0.15); border: 1px solid rgba(52, 211, 153,0.35); color: var(--color-accent);"
		>
			TWP
		</span>
		<h1 class="text-2xl font-bold text-text-primary">Seasonal Rating</h1>
	</div>
	<p class="mb-5 text-xs text-text-muted">{timestamp}</p>

	<!-- Tabs -->
	<div class="mb-4 flex gap-2">
		<Button
			variant={tab === 'players' ? 'primary' : 'ghost'}
			size="sm"
			onclick={() => (tab = 'players')}>Player SR</Button
		>
		<Button
			variant={tab === 'guilds' ? 'primary' : 'ghost'}
			size="sm"
			onclick={() => (tab = 'guilds')}>Guild SR</Button
		>
	</div>

	{#if tab === 'players'}
		<!-- Scan controls -->
		<Panel padding="sm" class="mb-3">
			<div class="flex flex-wrap items-center gap-2">
				<div class="flex min-w-[200px] flex-1 items-center gap-2">
					<Input
						bind:value={playerInput}
						onkeydown={(e) => {
							if (e.key === 'Enter') void scanPlayer();
						}}
						placeholder="Scan a specific player..."
						class="flex-1"
						icon={scanIcon}
					/>
					<Button
						variant="secondary"
						size="sm"
						onclick={scanPlayer}
						disabled={isRunning || !playerInput.trim()}>Scan</Button
					>
				</div>
				<div class="flex items-center gap-2">
					<span class="text-xs text-text-muted">Refresh top</span>
					<input
						type="text"
						inputmode="numeric"
						pattern="[0-9]*"
						value={refreshCount}
						oninput={(e) => (refreshCount = e.currentTarget.value.replace(/[^0-9]/g, ''))}
						onkeydown={(e) => {
							if (e.key === 'Enter') void refreshTopN();
						}}
						class="w-16 rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-text-primary tabular-nums focus:border-accent/60 focus:outline-none"
					/>
					<Button
						variant="secondary"
						size="sm"
						onclick={refreshTopN}
						disabled={isRunning || allData.length === 0}>Refresh</Button
					>
				</div>
			</div>
		</Panel>

		<!-- Filter + gains window + count -->
		<div class="mb-3 flex items-center gap-2">
			<div class="flex-1">
				<Input
					bind:value={search}
					placeholder="Filter players or guilds..."
					icon={searchIcon}
					onClear={search ? () => (search = '') : undefined}
				/>
			</div>
			<div
				class="flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface px-2 py-1"
			>
				<span class="text-[11px] text-text-muted">Gains</span>
				<input
					type="text"
					inputmode="numeric"
					pattern="[0-9]*"
					value={gainsHoursInput}
					oninput={(e) => (gainsHoursInput = e.currentTarget.value.replace(/[^0-9]/g, ''))}
					onkeydown={(e) => {
						if (e.key === 'Enter') applyGainsHours();
					}}
					onblur={applyGainsHours}
					class="w-10 rounded bg-transparent px-1 py-0.5 text-center text-xs text-text-primary tabular-nums outline-none focus:shadow-[var(--shadow-focus)]"
					title="Window in hours for the Gains column"
				/>
				<span class="pr-1 text-[11px] text-text-muted">h</span>
			</div>
			<span
				class="shrink-0 rounded-full border border-border bg-surface px-3 py-2 text-xs text-text-muted tabular-nums"
			>
				{filtered.length}
				{filtered.length === 1 ? 'player' : 'players'}
			</span>
		</div>

		<!-- Progress bar -->
		{#if showStatus}
			<div class="mb-2 h-0.5 overflow-hidden rounded-full bg-surface">
				<div
					class="h-full bg-accent transition-colors duration-300"
					style="width: {progress.pct}%;"
				></div>
			</div>
		{/if}

		<!-- Status -->
		{#if showStatus}
			<div
				class="mb-3 rounded-lg bg-surface px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-text-muted"
				style="border: 1px solid {statusBorderColor};"
			>
				{progress.msg}
			</div>
		{/if}

		<!-- Guild filter tags -->
		{#if guildCounts.length > 0}
			<div class="mb-3 flex flex-wrap gap-1">
				{#each guildCounts as [g, c] (g)}
					<button
						type="button"
						onclick={() => (activeGuild = activeGuild === g ? null : g)}
						class="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors {activeGuild ===
						g
							? 'border-accent/40 bg-accent/20 text-accent'
							: 'border-border bg-surface text-text-secondary hover:border-accent/40 hover:text-accent'}"
					>
						{g} ({c})
					</button>
				{/each}
			</div>
		{/if}

		<!-- Player table -->
		<Panel padding="sm">
			<div class="overflow-x-auto">
				<table class="w-full">
					<thead>
						<tr
							class="border-b border-white/[0.08] text-left text-[11px] tracking-wider text-text-muted uppercase"
						>
							<th class="w-10 px-3 py-2">#</th>
							<th class="px-3 py-2">
								<button
									type="button"
									onclick={() => (sortBy = 'rank')}
									class="inline-flex cursor-pointer items-center gap-1 tracking-wider uppercase transition-colors {sortBy ===
									'rank'
										? 'text-accent'
										: 'hover:text-text-primary'}"
									title="Sort by SR rank"
								>
									Rank {#if sortBy === 'rank'}<span aria-hidden="true">↑</span>{/if}
								</button>
							</th>
							<th class="px-3 py-2">Player</th>
							<th class="px-3 py-2">Guild</th>
							<th class="px-3 py-2 text-right">TWP Raids</th>
							<th class="px-3 py-2 text-right">
								<button
									type="button"
									onclick={() => (sortBy = 'gains')}
									class="inline-flex cursor-pointer items-center gap-1 tracking-wider uppercase transition-colors {sortBy ===
									'gains'
										? 'text-accent'
										: 'hover:text-text-primary'}"
									title={`Raids gained in the last ${gainsHours}h. Click to sort.`}
								>
									Gains {loadingGains ? '…' : `${gainsHours}h`}
									{#if sortBy === 'gains'}<span aria-hidden="true">↓</span>{/if}
								</button>
							</th>
							<th class="w-10 px-3 py-2"></th>
						</tr>
					</thead>
					<tbody>
						{#each filtered as r, i (r.name)}
							{@const rankColor =
								r.NASrPlayers === 1
									? 'text-yellow-300'
									: r.NASrPlayers === 2
										? 'text-gray-300'
										: r.NASrPlayers === 3
											? 'text-amber-600'
											: 'text-amber-500'}
							{@const isSelected = selected.has(r.name)}
							{@const snap = presenceMap.get(r.name)}
							{@const tooltip = snap
								? `${snap.minutesOnline} min online in last 24h` +
									(snap.currentlyOnline && snap.server ? ` • ${snap.server}` : '')
								: 'No presence data yet'}
							{@const base = baselineMap.get(r.name)}
							{@const g = gainsByName.get(r.name) ?? 0}
							<tr
								onmousedown={(e) => handleRowMouseDown(e, i)}
								onmouseenter={() => handleRowMouseEnter(i)}
								class="border-b border-white/[0.04] transition-colors select-none hover:bg-white/[0.03]"
							>
								<td class="px-3 py-1.5 text-xs text-text-dim tabular-nums">{i + 1}</td>
								<td class="px-3 py-1.5 text-sm font-semibold tabular-nums {rankColor}"
									>#{r.NASrPlayers}</td
								>
								<td class="px-3 py-1.5 text-sm font-medium text-text-primary">
									<span
										class="mr-1.5 inline-block h-2 w-2 rounded-full align-middle {snap?.currentlyOnline
											? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
											: 'border border-white/20'}"
										title={tooltip}
									></span>
									{r.name}
								</td>
								<td class="px-3 py-1.5 text-sm font-medium text-accent">{r.guild}</td>
								<td class="px-3 py-1.5 text-right text-sm text-text-secondary tabular-nums"
									>{r.unknownRaids ?? '—'}</td
								>
								<td class="px-3 py-1.5 text-right text-sm tabular-nums">
									{#if base == null}
										<span class="text-text-dim">—</span>
									{:else}
										{#if g <= 0}
											<span class="text-text-dim">0</span>
										{:else}
											<span class="font-semibold text-green-400">+{g}</span>
										{/if}
									{/if}
								</td>
								<td class="px-3 py-1.5 text-right">
									<button
										type="button"
										onclick={(e) => {
											if (e.shiftKey && anchorIndex != null) {
												const mode: 'add' | 'remove' = isSelected ? 'remove' : 'add';
												applyRange(anchorIndex, i, mode);
											} else {
												toggleSelected(r.name);
												anchorIndex = i;
											}
										}}
										title={isSelected
											? 'Remove from chart (shift+click for range)'
											: 'Add to chart (shift+click for range)'}
										class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border transition-colors {isSelected
											? 'border-accent/50 bg-accent/20 text-accent'
											: 'border-white/10 text-text-muted hover:border-accent/40 hover:text-accent'}"
									>
										<svg
											width="12"
											height="12"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2.2"
											stroke-linecap="round"
											stroke-linejoin="round"
										>
											<path d="M3 3v18h18" />
											<path d="m7 14 4-4 4 4 5-6" />
										</svg>
									</button>
								</td>
							</tr>
						{/each}
						{#if filtered.length === 0}
							<tr>
								<td colspan="7" class="py-8 text-center text-sm text-text-muted"
									>No players to display.</td
								>
							</tr>
						{/if}
					</tbody>
				</table>
			</div>
		</Panel>
	{/if}

	<!-- Floating compare bar -->
	{#if selected.size > 0}
		<div class="fixed bottom-4 left-1/2 z-40 -translate-x-1/2">
			<Panel
				padding="sm"
				class="flex items-center gap-2 shadow-lg"
				style="background: var(--tooltip-bg);"
			>
				<span class="px-2 text-xs text-text-secondary">{selected.size} selected</span>
				<Button variant="primary" size="sm" onclick={() => (chartOpen = true)}>Graph</Button>
				<Button variant="ghost" size="sm" onclick={() => (selected = new Set())}>Clear</Button>
			</Panel>
		</div>
	{/if}

	{#if chartOpen && selected.size > 0}
		<TwpHistoryChart
			usernames={[...selected]}
			currentRaids={currentRaidsMap}
			onClose={() => (chartOpen = false)}
		/>
	{/if}

	{#if tab === 'guilds'}
		<Panel padding="sm">
			<div class="overflow-x-auto">
				<table class="w-full">
					<thead>
						<tr
							class="border-b border-white/[0.08] text-left text-[11px] tracking-wider text-text-muted uppercase"
						>
							<th class="w-10 px-3 py-2">#</th>
							<th class="px-3 py-2">Guild</th>
							<th class="px-3 py-2 text-right">TWP SR</th>
							<th class="px-3 py-2 text-right">TWP Raids</th>
							<th class="px-3 py-2 text-right">Members</th>
						</tr>
					</thead>
					<tbody>
						{#each guildLeaderboard as g, i (g.guild)}
							{@const rank = i + 1}
							{@const sr = (g.unknownRaids * 110).toLocaleString()}
							{@const rankColor =
								rank === 1
									? 'text-yellow-300'
									: rank === 2
										? 'text-gray-300'
										: rank === 3
											? 'text-amber-600'
											: 'text-amber-500'}
							{@const expanded = expandedGuilds.has(g.guild)}
							<tr
								class="cursor-pointer border-b border-white/[0.04] transition-colors hover:bg-white/[0.04]"
								onclick={() => toggleGuild(g.guild)}
							>
								<td class="px-3 py-2 text-sm font-semibold tabular-nums {rankColor}">{rank}</td>
								<td class="px-3 py-2 text-sm font-medium text-accent">
									<span class="mr-1">{expanded ? '▾' : '▸'}</span>
									{g.guild}
								</td>
								<td class="px-3 py-2 text-right text-sm font-semibold text-amber-400 tabular-nums"
									>{sr}</td
								>
								<td class="px-3 py-2 text-right text-sm text-text-secondary tabular-nums"
									>{g.unknownRaids.toLocaleString()}</td
								>
								<td class="px-3 py-2 text-right text-sm text-text-muted tabular-nums"
									>{g.members.length}</td
								>
							</tr>
							{#if expanded}
								{#each [...g.members].sort((a, b) => (b.unknownRaids ?? 0) - (a.unknownRaids ?? 0)) as m (m.name)}
									<tr class="border-b border-white/[0.03] bg-white/[0.02]">
										<td></td>
										<td class="px-3 py-1 text-xs text-text-secondary">{m.name}</td>
										<td class="px-3 py-1 text-right text-xs text-amber-400 tabular-nums"
											>{((m.unknownRaids ?? 0) * 110).toLocaleString()}</td
										>
										<td class="px-3 py-1 text-right text-xs text-text-muted tabular-nums"
											>{(m.unknownRaids ?? 0).toLocaleString()}</td
										>
										<td></td>
									</tr>
								{/each}
							{/if}
						{/each}
						{#if guildLeaderboard.length === 0}
							<tr>
								<td colspan="5" class="py-8 text-center text-sm text-text-muted"
									>No guilds to display.</td
								>
							</tr>
						{/if}
					</tbody>
				</table>
			</div>
		</Panel>
	{/if}
</div>
