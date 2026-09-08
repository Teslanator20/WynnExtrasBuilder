<script lang="ts">
	import { LineChart, Tooltip } from 'layerchart';
	import Modal from '$lib/components/ui/Modal.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import {
		loadTwpHistory,
		loadTwpPresenceHistory,
		TWP_PRESENCE_MAX_GAP_MIN,
		type TwpHistoryRow,
		type TwpPresenceRow
	} from '$lib/supabase';
	import { formatCompactNumber } from '$lib/utils/format';
	import { toggleInSet } from '$lib/utils/set';

	let {
		usernames: rawUsernames,
		currentRaids,
		onClose
	}: { usernames: string[]; currentRaids: Map<string, number>; onClose: () => void } = $props();

	/** Drop usernames whose max raid count (current + history) is 0 — flat-zero lines clutter the graph. */
	function filterNonZero(
		usernames: string[],
		rows: TwpHistoryRow[],
		currentRaids: Map<string, number>
	): string[] {
		const maxByName = new Map<string, number>();
		for (const name of usernames) maxByName.set(name, currentRaids.get(name) ?? 0);
		for (const r of rows) {
			const prev = maxByName.get(r.name) ?? 0;
			if (r.unknown_raids > prev) maxByName.set(r.name, r.unknown_raids);
		}
		return usernames.filter((n) => (maxByName.get(n) ?? 0) > 0);
	}

	const PALETTE = [
		'#34D399',
		'#FF5555',
		'#FFAA00',
		'#55FF55',
		'#55AAFF',
		'#FF55AA',
		'#AAFFEE',
		'#FFEE55',
		'#AA55FF',
		'#55FFAA',
		'#FF8844',
		'#88CCFF'
	];

	const TIME_RANGES = [
		{ label: 'All', hours: 0 },
		{ label: '1d', hours: 24 },
		{ label: '7d', hours: 168 },
		{ label: '30d', hours: 720 }
	] as const;

	type ChartMode = 'totals' | 'since' | 'online';

	interface ChartPoint {
		time: number;
		[username: string]: number | null;
	}

	let rangeHours = $state(0);
	let chartMode = $state<ChartMode>('since');
	let rows = $state<TwpHistoryRow[]>([]);
	let presenceRows = $state<TwpPresenceRow[]>([]);
	let loading = $state(true);
	let hiddenLines = $state<Set<string>>(new Set());
	let customVal = $state('');
	let customUnit = $state<'h' | 'd'>('d');

	$effect(() => {
		if (chartMode === 'online') return;
		let cancelled = false;
		loading = true;
		loadTwpHistory(rawUsernames).then((r) => {
			if (!cancelled) {
				rows = r;
				loading = false;
			}
		});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		if (chartMode !== 'online') return;
		let cancelled = false;
		loading = true;
		// "All" falls back to 7 days for the online view — presence is 10-min-resolution, 30 days = lots of points.
		const windowHours = rangeHours > 0 ? rangeHours : 24 * 7;
		const cutoff = new Date(Date.now() - windowHours * 3_600_000).toISOString();
		loadTwpPresenceHistory(rawUsernames, cutoff).then((r) => {
			if (!cancelled) {
				presenceRows = r;
				loading = false;
			}
		});
		return () => {
			cancelled = true;
		};
	});

	const usernames = $derived(
		chartMode === 'online' ? rawUsernames : filterNonZero(rawUsernames, rows, currentRaids)
	);
	const skippedCount = $derived(rawUsernames.length - usernames.length);

	const colorByName = $derived.by(() => {
		const map = new Map<string, string>();
		usernames.forEach((n, i) => map.set(n, PALETTE[i % PALETTE.length]));
		return map;
	});

	// Build raw time series per player, plus append current value as "Now"
	const rawData = $derived.by((): ChartPoint[] => {
		const byTime = new Map<number, ChartPoint>();
		for (const r of rows) {
			const t = new Date(r.recorded_at).getTime();
			let p = byTime.get(t);
			if (!p) {
				p = { time: t };
				byTime.set(t, p);
			}
			p[r.name] = r.unknown_raids;
		}
		const sorted = [...byTime.values()].sort((a, b) => a.time - b.time);

		if (currentRaids.size > 0) {
			const lastTime = sorted.length > 0 ? sorted[sorted.length - 1].time : Date.now() - 1;
			const nowTime = Math.max(Date.now(), lastTime + 1);
			const nowPoint: ChartPoint = { time: nowTime };
			for (const name of usernames) {
				const v = currentRaids.get(name);
				if (v != null) nowPoint[name] = v;
			}
			sorted.push(nowPoint);
		}

		return sorted;
	});

	const filtered = $derived.by(() => {
		if (rangeHours === 0 || rawData.length === 0) return rawData;
		const cutoff = rawData[rawData.length - 1].time - rangeHours * 3_600_000;
		return rawData.filter((p) => p.time >= cutoff);
	});

	// "Since": rebase each series to 0 at first non-null point
	const sinceData = $derived.by((): ChartPoint[] => {
		if (filtered.length < 2) return filtered;
		const base = new Map<string, number>();
		for (const name of usernames) {
			for (const p of filtered) {
				const v = p[name];
				if (typeof v === 'number') {
					base.set(name, v);
					break;
				}
			}
		}
		return filtered.map((p) => {
			const out: ChartPoint = { time: p.time };
			for (const name of usernames) {
				const v = p[name];
				const b = base.get(name);
				out[name] = typeof v === 'number' && typeof b === 'number' ? v - b : null;
			}
			return out;
		});
	});

	// Online mode: cumulative minutes-online per UTC day, resetting at each UTC midnight.
	const onlineData = $derived.by((): ChartPoint[] => {
		if (presenceRows.length === 0) return [];
		const byName = new Map<string, TwpPresenceRow[]>();
		for (const r of presenceRows) {
			const arr = byName.get(r.name) ?? [];
			arr.push(r);
			byName.set(r.name, arr);
		}

		const allTimes = new Set<number>();
		const series = new Map<string, Map<number, number>>();

		for (const [name, nameRows] of byName) {
			nameRows.sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at));
			const perTime = new Map<number, number>();
			let running = 0;
			let prevDay: number | null = null;
			for (let i = 0; i < nameRows.length; i++) {
				const t = Date.parse(nameRows[i].recorded_at);
				const utcDay = Math.floor(t / 86_400_000);
				if (prevDay !== null && utcDay !== prevDay) running = 0;
				if (i > 0) {
					const prev = nameRows[i - 1];
					if (prev.online && nameRows[i].online) {
						const gap = (t - Date.parse(prev.recorded_at)) / 60_000;
						if (gap > 0 && gap <= TWP_PRESENCE_MAX_GAP_MIN) running += gap;
					}
				}
				perTime.set(t, Math.round(running));
				allTimes.add(t);
				prevDay = utcDay;
			}
			series.set(name, perTime);
		}

		const sortedTimes = [...allTimes].sort((a, b) => a - b);
		return sortedTimes.map((t) => {
			const point: ChartPoint = { time: t };
			for (const [name, perTime] of series) {
				const v = perTime.get(t);
				if (v != null) point[name] = v;
			}
			return point;
		});
	});

	const displayData = $derived(
		chartMode === 'online' ? onlineData : chartMode === 'since' ? sinceData : filtered
	);

	function toggleLine(name: string) {
		hiddenLines = toggleInSet(hiddenLines, name);
	}

	const hasData = $derived(displayData.length >= 2);
	const customActive = $derived(
		customVal !== '' && Number.isFinite(parseInt(customVal, 10)) && parseInt(customVal, 10) > 0
	);

	function formatTimestamp(ts: number): string {
		const d = new Date(ts);
		return (
			d.toLocaleDateString('en-US', {
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit',
				hour12: false,
				timeZone: 'UTC'
			}) + ' UTC'
		);
	}

	function formatTickLabel(ts: number): string {
		const d = new Date(ts);
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
	}

	function formatMinutes(n: number): string {
		if (n >= 60) {
			const h = Math.floor(n / 60);
			const m = n % 60;
			return m === 0 ? `${h}h` : `${h}h${m}m`;
		}
		return `${n}m`;
	}

	const series = $derived(
		usernames
			.filter((name) => !hiddenLines.has(name))
			.map((name) => ({ key: name, color: colorByName.get(name) ?? '#888' }))
	);

	const modalTitle = $derived(
		`${chartMode === 'online' ? 'Online Time' : 'Raid History'}: ${usernames.length} ${usernames.length === 1 ? 'player' : 'players'}${
			chartMode !== 'online' && skippedCount > 0 ? ` (${skippedCount} skipped, 0 raids)` : ''
		}`
	);
</script>

<Modal isOpen {onClose} title={modalTitle} size="xl">
	<!-- Controls -->
	<div class="mb-4 flex flex-wrap items-center gap-3">
		<div class="flex items-center gap-1">
			{#each TIME_RANGES as tr (tr.hours)}
				{@const active = rangeHours === tr.hours && !customActive}
				<button
					type="button"
					onclick={() => {
						rangeHours = tr.hours;
						customVal = '';
					}}
					class="cursor-pointer rounded-md px-2.5 py-1 text-xs transition-colors {active
						? 'border border-accent/40 bg-accent/20 text-accent'
						: 'border border-white/8 text-text-muted hover:border-white/15 hover:text-text-secondary'}"
				>
					{tr.label}
				</button>
			{/each}

			<!-- Custom range: number input + unit select -->
			<div
				class="ml-1 flex items-center gap-1 border-l border-white/10 pl-2 {customActive
					? 'text-accent'
					: 'text-text-muted'}"
			>
				<input
					type="text"
					inputmode="numeric"
					pattern="[0-9]*"
					value={customVal}
					oninput={(e) => {
						const v = e.currentTarget.value.replace(/[^0-9]/g, '');
						customVal = v;
						const n = parseInt(v, 10);
						if (Number.isFinite(n) && n > 0) rangeHours = n * (customUnit === 'd' ? 24 : 1);
					}}
					placeholder="5"
					class="w-12 rounded-md border bg-surface px-1.5 py-0.5 text-xs tabular-nums outline-none focus:shadow-[var(--shadow-focus)] {customActive
						? 'border-accent/40 text-accent'
						: 'border-white/10 text-text-secondary focus:border-accent/60'}"
				/>
				<select
					value={customUnit}
					onchange={(e) => {
						const unit = e.currentTarget.value as 'h' | 'd';
						customUnit = unit;
						const n = parseInt(customVal, 10);
						if (Number.isFinite(n) && n > 0) rangeHours = n * (unit === 'd' ? 24 : 1);
					}}
					class="cursor-pointer rounded-md border border-white/10 bg-surface px-1.5 py-0.5 text-xs text-text-secondary outline-none focus:border-accent/60 focus:shadow-[var(--shadow-focus)]"
				>
					<option value="h">hours</option>
					<option value="d">days</option>
				</select>
			</div>
		</div>

		<div class="ml-auto flex items-center gap-1">
			<Button
				variant={chartMode === 'totals' ? 'primary' : 'ghost'}
				size="sm"
				onclick={() => (chartMode = 'totals')}>Totals</Button
			>
			<Button
				variant={chartMode === 'since' ? 'primary' : 'ghost'}
				size="sm"
				onclick={() => (chartMode = 'since')}>Since</Button
			>
			<Button
				variant={chartMode === 'online' ? 'primary' : 'ghost'}
				size="sm"
				onclick={() => (chartMode = 'online')}>Online</Button
			>
		</div>
	</div>

	<!-- Player line toggles -->
	<div class="mb-4 flex flex-wrap items-center gap-2">
		{#each usernames as name (name)}
			{@const hidden = hiddenLines.has(name)}
			{@const color = colorByName.get(name) ?? '#888'}
			<button
				type="button"
				onclick={() => toggleLine(name)}
				class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors {hidden
					? 'border-white/8 text-text-muted opacity-40'
					: 'border-white/15 text-text-primary'}"
			>
				<span class="h-2.5 w-2.5 rounded-full" style="background-color: {hidden ? '#555' : color};"
				></span>
				{name}
			</button>
		{/each}
	</div>

	{#if loading}
		<div class="flex items-center justify-center gap-2 py-8 text-sm text-text-muted">
			<div
				class="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent"
			></div>
			Loading history...
		</div>
	{/if}

	{#if !loading && !hasData}
		<p class="py-12 text-center text-sm text-text-muted">
			Not enough data points yet. History is recorded each time you scan or refresh players. Come
			back after a few refreshes.
		</p>
	{/if}

	{#if !loading && hasData}
		<div class="h-[350px] sm:h-[400px]">
			<LineChart
				data={displayData}
				x="time"
				{series}
				props={{
					xAxis: { format: formatTickLabel, ticks: 6 },
					yAxis: { format: chartMode === 'online' ? formatMinutes : formatCompactNumber }
				}}
			>
				{#snippet tooltip({ context })}
					<Tooltip.Root {context}>
						{#snippet children({ data })}
							<Tooltip.Header value={data.time} format={formatTimestamp} />
							<Tooltip.List>
								{#each [...context.series.visibleSeries]
									.map( (s: { key: string; color?: string }) => ({ ...s, value: (data as ChartPoint)[s.key] }) )
									.filter((s) => s.value != null)
									.sort((a, b) => (b.value ?? 0) - (a.value ?? 0)) as s (s.key)}
									<Tooltip.Item
										label={s.key}
										value={s.value}
										color={s.color}
										format={(v: number) =>
											`${chartMode === 'since' && v > 0 ? '+' : ''}${v.toLocaleString()}${chartMode === 'online' ? 'm' : ''}`}
									/>
								{/each}
							</Tooltip.List>
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</LineChart>
		</div>
	{/if}
</Modal>
