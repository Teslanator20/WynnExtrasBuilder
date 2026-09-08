<script lang="ts">
	import { LineChart, Tooltip } from 'layerchart';
	import Modal from '$lib/components/ui/Modal.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { formatCompactNumber } from '$lib/utils/format';
	import { toggleInSet } from '$lib/utils/set';

	interface SnapshotData {
		[username: string]: {
			t: number;
			r: [number, number, number, number];
			g: string;
			gn: string;
		};
	}

	interface AllEntry {
		username: string;
		guild: string;
		guild_prefix: string;
		total: number;
		TCC: number;
		NOL: number;
		NOTG: number;
		TNA: number;
	}

	interface ChartPoint {
		time: number;
		label: string;
		Total: number | null;
		TCC: number | null;
		NOL: number | null;
		NOTG: number | null;
		TNA: number | null;
	}

	let {
		username,
		snapshots,
		snapshotCache,
		currentData,
		onClose
	}: {
		username: string;
		snapshots: string[];
		/** Mutable, non-reactive cache shared across chart opens — matches the source's `useRef` cache. */
		snapshotCache: Map<string, SnapshotData>;
		currentData: AllEntry | undefined;
		onClose: () => void;
	} = $props();

	const RAID_LINES = [
		{ key: 'Total', color: '#34D399' },
		{ key: 'TCC', color: '#FF5555' },
		{ key: 'NOL', color: '#FFAA00' },
		{ key: 'NOTG', color: '#55FF55' },
		{ key: 'TNA', color: '#55AAFF' }
	] as const;

	type RaidKey = (typeof RAID_LINES)[number]['key'];

	const TIME_RANGES = [
		{ label: 'All', hours: 0 },
		{ label: '2h', hours: 2 },
		{ label: '6h', hours: 6 },
		{ label: '1d', hours: 24 },
		{ label: '7d', hours: 168 },
		{ label: '30d', hours: 720 }
	];

	/** Parse a snapshot filename like "2026-03-14_06" to a Date (UTC). */
	function parseSnapshotDate(name: string): Date {
		if (name.length === 13 && name[10] === '_') {
			const [datePart, hourPart] = name.split('_');
			return new Date(`${datePart}T${hourPart.padStart(2, '0')}:00:00Z`);
		}
		return new Date(`${name}T00:00:00Z`);
	}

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

	let rangeHours = $state(0); // 0 = all
	let chartMode = $state<'totals' | 'since' | 'gains'>('totals');
	let hiddenLines = $state<Set<RaidKey>>(new Set());
	let loadedData = $state<Map<string, SnapshotData>>(new Map());
	let loadProgress = $state({ done: 0, total: 0 });
	let loading = $state(true);

	// Filter snapshots by time range (relative to latest snapshot, not wall clock)
	const latestSnapshotTime = $derived(
		snapshots.reduce((max, s) => Math.max(max, parseSnapshotDate(s).getTime()), 0)
	);

	const filteredSnapshots = $derived.by(() => {
		if (rangeHours === 0) return snapshots;
		const cutoff = latestSnapshotTime - rangeHours * 3_600_000;
		return snapshots.filter((s) => parseSnapshotDate(s).getTime() >= cutoff);
	});

	async function fetchSnapshots(filtered: string[]) {
		const toFetch = filtered.filter((s) => !snapshotCache.has(s));
		const alreadyCached = new Map<string, SnapshotData>();
		for (const s of filtered) {
			const cached = snapshotCache.get(s);
			if (cached) alreadyCached.set(s, cached);
		}

		if (toFetch.length === 0) {
			loadedData = alreadyCached;
			loading = false;
			return;
		}

		loading = true;
		loadProgress = { done: 0, total: toFetch.length };

		const BATCH_SIZE = 6;
		const results = new Map(alreadyCached);

		for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
			const batch = toFetch.slice(i, i + BATCH_SIZE);
			const fetched = await Promise.all(
				batch.map(async (name) => {
					try {
						const res = await fetch(`/data/leaderboard_history/${name}.json`);
						if (!res.ok) return { name, data: null };
						const data: SnapshotData = await res.json();
						snapshotCache.set(name, data);
						return { name, data };
					} catch {
						return { name, data: null };
					}
				})
			);
			for (const { name, data } of fetched) {
				if (data) results.set(name, data);
			}
			loadProgress = { done: Math.min(i + BATCH_SIZE, toFetch.length), total: toFetch.length };
		}

		loadedData = results;
		loading = false;
	}

	$effect(() => {
		fetchSnapshots(filteredSnapshots);
	});

	// Build chart data
	const chartData = $derived.by((): ChartPoint[] => {
		const points: ChartPoint[] = [];
		const sortedNames = filteredSnapshots
			.filter((s) => loadedData.has(s))
			.sort((a, b) => parseSnapshotDate(a).getTime() - parseSnapshotDate(b).getTime());

		for (const name of sortedNames) {
			const snap = loadedData.get(name);
			if (!snap) continue;
			const playerData = snap[username];
			if (!playerData) continue;
			const time = parseSnapshotDate(name).getTime();
			points.push({
				time,
				label: formatTimestamp(time),
				Total: playerData.t,
				TCC: playerData.r[0],
				NOL: playerData.r[1],
				NOTG: playerData.r[2],
				TNA: playerData.r[3]
			});
		}

		if (currentData) {
			const nowTime = Math.max(latestSnapshotTime + 1, points.at(-1)?.time ?? 0);
			points.push({
				time: nowTime,
				label: 'Now',
				Total: currentData.total,
				TCC: currentData.TCC,
				NOL: currentData.NOL,
				NOTG: currentData.NOTG,
				TNA: currentData.TNA
			});
		}

		return points;
	});

	// Compute "since" data — rebase to start from 0 (cumulative gains since first point)
	const sinceData = $derived.by(() => {
		if (chartData.length < 2) return chartData;
		const base = chartData[0];
		return chartData.map((point) => ({
			...point,
			Total: point.Total !== null && base.Total !== null ? point.Total - base.Total : null,
			TCC: point.TCC !== null && base.TCC !== null ? point.TCC - base.TCC : null,
			NOL: point.NOL !== null && base.NOL !== null ? point.NOL - base.NOL : null,
			NOTG: point.NOTG !== null && base.NOTG !== null ? point.NOTG - base.NOTG : null,
			TNA: point.TNA !== null && base.TNA !== null ? point.TNA - base.TNA : null
		}));
	});

	// Compute gains (deltas between consecutive points)
	const gainsData = $derived.by(() => {
		if (chartData.length < 2) return [];
		return chartData.slice(1).map((point, i) => {
			const prev = chartData[i];
			return {
				time: point.time,
				label: point.label,
				Total: point.Total !== null && prev.Total !== null ? point.Total - prev.Total : null,
				TCC: point.TCC !== null && prev.TCC !== null ? point.TCC - prev.TCC : null,
				NOL: point.NOL !== null && prev.NOL !== null ? point.NOL - prev.NOL : null,
				NOTG: point.NOTG !== null && prev.NOTG !== null ? point.NOTG - prev.NOTG : null,
				TNA: point.TNA !== null && prev.TNA !== null ? point.TNA - prev.TNA : null
			};
		});
	});

	const displayData = $derived(
		chartMode === 'gains' ? gainsData : chartMode === 'since' ? sinceData : chartData
	);

	function toggleLine(key: RaidKey) {
		hiddenLines = toggleInSet(hiddenLines, key);
	}

	const hasData = $derived(displayData.length >= 2);

	const series = $derived(
		RAID_LINES.filter(({ key }) => !hiddenLines.has(key)).map(({ key, color }) => ({ key, color }))
	);
</script>

<Modal isOpen {onClose} title={`${username}: Raid History`} size="xl">
	<!-- Controls -->
	<div class="mb-4 flex flex-wrap items-center gap-3">
		<!-- Time range -->
		<div class="flex items-center gap-1">
			{#each TIME_RANGES as tr (tr.hours)}
				<button
					type="button"
					onclick={() => (rangeHours = tr.hours)}
					class="cursor-pointer rounded-md px-2.5 py-1 text-xs transition-colors {rangeHours ===
					tr.hours
						? 'border border-accent/40 bg-accent/20 text-accent'
						: 'border border-white/8 text-text-muted hover:border-white/15 hover:text-text-secondary'}"
				>
					{tr.label}
				</button>
			{/each}
		</div>

		<!-- Mode toggle -->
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
				variant={chartMode === 'gains' ? 'primary' : 'ghost'}
				size="sm"
				onclick={() => (chartMode = 'gains')}>Gains</Button
			>
		</div>
	</div>

	<!-- Raid line toggles -->
	<div class="mb-4 flex flex-wrap items-center gap-2">
		{#each RAID_LINES as { key, color } (key)}
			<button
				type="button"
				onclick={() => toggleLine(key)}
				class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors {hiddenLines.has(
					key
				)
					? 'border-white/8 text-text-muted opacity-40'
					: 'border-white/15 text-text-primary'}"
			>
				<span
					class="h-2.5 w-2.5 rounded-full"
					style="background-color: {hiddenLines.has(key) ? '#555' : color};"
				></span>
				{key}
			</button>
		{/each}
	</div>

	<!-- Loading -->
	{#if loading}
		<div class="mb-4">
			<div class="mb-1 flex items-center gap-2 text-sm text-text-muted">
				<div
					class="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent"
				></div>
				Loading snapshots... {loadProgress.done}/{loadProgress.total}
			</div>
			<div class="h-1.5 w-full rounded-full bg-white/5">
				<div
					class="h-1.5 rounded-full bg-accent transition-colors"
					style="width: {loadProgress.total ? (loadProgress.done / loadProgress.total) * 100 : 0}%;"
				></div>
			</div>
		</div>
	{/if}

	<!-- Chart -->
	{#if !loading && !hasData}
		<p class="py-12 text-center text-sm text-text-muted">
			Not enough data points to display a chart. {chartMode === 'gains'
				? 'Need at least 3 snapshots for gains view.'
				: 'Need at least 2 snapshots.'}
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
					yAxis: { format: formatCompactNumber }
				}}
			>
				{#snippet tooltip({ context })}
					<Tooltip.Root {context}>
						{#snippet children({ data })}
							<Tooltip.Header value={data.time} format={formatTimestamp} />
							<Tooltip.List>
								{#each [...context.series.visibleSeries]
									.map( (s: { key: string; color?: string }) => ({ ...s, value: (data as ChartPoint)[s.key as RaidKey] }) )
									.filter((s) => s.value != null) as s (s.key)}
									<Tooltip.Item
										label={s.key}
										value={s.value}
										color={s.color}
										format={(v: number) =>
											`${chartMode !== 'totals' && v > 0 ? '+' : ''}${v.toLocaleString()}`}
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
