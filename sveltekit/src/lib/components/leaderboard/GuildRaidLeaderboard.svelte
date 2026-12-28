<script lang="ts">
	import { fade } from 'svelte/transition';
	import Panel from '$lib/components/ui/Panel.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import PlayerHistoryChart from './PlayerHistoryChart.svelte';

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

	interface RaidEntry {
		username: string;
		guild_prefix: string;
		count: number;
	}

	interface GuildEntry {
		name: string;
		prefix: string;
		members: number;
		total: number;
	}

	interface SnapshotData {
		[username: string]: {
			t: number;
			r: [number, number, number, number];
			g: string;
			gn: string;
		};
	}

	interface LeaderboardData {
		generated_at: string;
		guilds_scanned: number;
		total_players: number;
		active_players: number;
		leaderboards: {
			ALL: AllEntry[];
			TCC: RaidEntry[];
			NOL: RaidEntry[];
			NOTG: RaidEntry[];
			TNA: RaidEntry[];
		};
		snapshots?: string[];
		guild_totals: GuildEntry[];
	}

	type Tab = 'ALL' | 'TCC' | 'NOL' | 'NOTG' | 'TNA' | 'GUILDS';
	type SortKey = 'total' | 'TCC' | 'NOL' | 'NOTG' | 'TNA';

	const QUICK_PERIODS = [
		{ label: 'All Time', hours: 0 },
		{ label: '2h', hours: 2 },
		{ label: '6h', hours: 6 },
		{ label: '1d', hours: 24 },
		{ label: '7d', hours: 168 },
		{ label: '30d', hours: 720 }
	];

	const WYNN_GUILD = '/api/wynn-guild';

	interface FreshRaidData {
		total: number;
		TCC: number;
		NOL: number;
		NOTG: number;
		TNA: number;
	}

	async function fetchPlayerGuildRaids(
		guildName: string,
		username: string
	): Promise<FreshRaidData | null> {
		const res = await fetch(`${WYNN_GUILD}/${encodeURIComponent(guildName)}`, {
			signal: AbortSignal.timeout(10_000)
		});
		if (!res.ok) return null;
		const data = await res.json();
		const members = data?.members ?? {};
		for (const role of ['owner', 'chief', 'strategist', 'captain', 'recruiter', 'recruit']) {
			const roleMembers = members[role];
			if (!roleMembers || typeof roleMembers !== 'object') continue;
			for (const [name, info] of Object.entries(roleMembers)) {
				if (name.toLowerCase() !== username.toLowerCase()) continue;
				const gr = (info as Record<string, unknown>)?.guildRaids as
					Record<string, unknown> | undefined;
				if (!gr) return { total: 0, TCC: 0, NOL: 0, NOTG: 0, TNA: 0 };
				const raidList = (gr.list ?? {}) as Record<string, number>;
				return {
					total: (gr.total as number) ?? 0,
					TCC: raidList['The Canyon Colossus'] ?? 0,
					NOL: raidList["Orphion's Nexus of Light"] ?? 0,
					NOTG: raidList['Nest of the Grootslangs'] ?? 0,
					TNA: raidList['The Nameless Anomaly'] ?? 0
				};
			}
		}
		return null;
	}

	const TABS: { key: Tab; label: string }[] = [
		{ key: 'ALL', label: 'All Raids' },
		{ key: 'TCC', label: 'TCC' },
		{ key: 'NOL', label: 'NOL' },
		{ key: 'NOTG', label: 'NOTG' },
		{ key: 'TNA', label: 'TNA' },
		{ key: 'GUILDS', label: 'Guilds' }
	];

	const RAID_FULL_NAMES: Record<string, string> = {
		TCC: 'The Canyon Colossus',
		NOL: "Orphion's Nexus of Light",
		NOTG: 'Nest of the Grootslangs',
		TNA: 'The Nameless Anomaly'
	};

	function medalFor(rank: number) {
		if (rank === 1) return { emoji: '\u{1F947}', color: '#FFD700' };
		if (rank === 2) return { emoji: '\u{1F948}', color: '#C0C0C0' };
		if (rank === 3) return { emoji: '\u{1F949}', color: '#CD7F32' };
		if (rank <= 100) return { emoji: '\u{1F3C5}', color: '#FFAA00' };
		return null;
	}

	function timeAgo(isoStr: string): string {
		const diff = Date.now() - new Date(isoStr).getTime();
		const hours = Math.floor(diff / 3_600_000);
		if (hours < 1) return 'less than an hour ago';
		if (hours === 1) return '1 hour ago';
		if (hours < 24) return `${hours} hours ago`;
		const days = Math.floor(hours / 24);
		if (days === 1) return '1 day ago';
		return `${days} days ago`;
	}

	/** Parse a snapshot filename like "2026-03-14_06" to a Date (UTC). */
	function parseSnapshotDate(name: string): Date {
		if (name.length === 13 && name[10] === '_') {
			const [datePart, hourPart] = name.split('_');
			return new Date(`${datePart}T${hourPart.padStart(2, '0')}:00:00Z`);
		}
		return new Date(`${name}T00:00:00Z`);
	}

	/** Parse user input like "12h", "7d", "365d" to hours. Returns 0 for invalid input. */
	function parseTimeframeToHours(input: string): number {
		const trimmed = input.trim().toLowerCase();
		const match = trimmed.match(/^(\d+)\s*(h|d)$/);
		if (!match) return 0;
		const value = parseInt(match[1], 10);
		if (isNaN(value) || value <= 0) return 0;
		return match[2] === 'd' ? value * 24 : value;
	}

	/** Find the closest snapshot that is at least `hours` old from the snapshots list. */
	function findClosestSnapshot(snapshots: string[], hours: number): string | null {
		if (!snapshots.length || hours <= 0) return null;
		const targetTime = Date.now() - hours * 3_600_000;
		let best: string | null = null;
		let bestDiff = Infinity;
		for (const name of snapshots) {
			const snapTime = parseSnapshotDate(name).getTime();
			if (snapTime <= targetTime) {
				const diff = targetTime - snapTime;
				if (diff < bestDiff) {
					bestDiff = diff;
					best = name;
				}
			}
		}
		return best;
	}

	/** Compute delta entries from current data vs a historical snapshot. */
	function computeDeltas(currentEntries: AllEntry[], snapshot: SnapshotData): AllEntry[] {
		const deltas: AllEntry[] = [];
		for (const entry of currentEntries) {
			const old = snapshot[entry.username];
			if (!old) continue;
			const dt = entry.total - old.t;
			const dTCC = entry.TCC - old.r[0];
			const dNOL = entry.NOL - old.r[1];
			const dNOTG = entry.NOTG - old.r[2];
			const dTNA = entry.TNA - old.r[3];
			if (dt > 0) {
				deltas.push({
					username: entry.username,
					guild: entry.guild,
					guild_prefix: entry.guild_prefix,
					total: dt,
					TCC: dTCC,
					NOL: dNOL,
					NOTG: dNOTG,
					TNA: dTNA
				});
			}
		}
		deltas.sort((a, b) => b.total - a.total);
		return deltas;
	}

	let data = $state<LeaderboardData | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let tab = $state<Tab>('ALL');
	let selectedHours = $state(0); // 0 = all time
	let customInput = $state('');
	let search = $state('');
	let sortBy = $state<SortKey>('total');
	let refreshing = $state<Set<string>>(new Set());
	let graphPlayer = $state<string | null>(null);

	// Snapshot cache: filename -> data (plain, non-reactive — matches source's useRef cache)
	const snapshotCache = new Map<string, SnapshotData>();
	let activeSnapshot = $state<SnapshotData | null>(null);
	let snapshotLoading = $state(false);
	let snapshotLabel = $state<string | null>(null);

	$effect(() => {
		fetch('/data/guild_raid_leaderboard.json')
			.then((r) => {
				if (!r.ok) throw new Error(`HTTP ${r.status}`);
				return r.json();
			})
			.then((d) => (data = d as LeaderboardData))
			.catch((e) => (error = e.message))
			.finally(() => (loading = false));
	});

	async function loadSnapshot(hours: number) {
		if (hours === 0 || !data?.snapshots?.length) {
			activeSnapshot = null;
			snapshotLabel = null;
			return;
		}

		const snapshotName = findClosestSnapshot(data.snapshots, hours);
		if (!snapshotName) {
			activeSnapshot = null;
			snapshotLabel = 'no data';
			return;
		}

		const cached = snapshotCache.get(snapshotName);
		if (cached) {
			activeSnapshot = cached;
			snapshotLabel = snapshotName;
			return;
		}

		snapshotLoading = true;
		try {
			const res = await fetch(`/data/leaderboard_history/${snapshotName}.json`);
			if (!res.ok) {
				activeSnapshot = null;
				snapshotLabel = 'fetch error';
				return;
			}
			const snapData: SnapshotData = await res.json();
			snapshotCache.set(snapshotName, snapData);
			activeSnapshot = snapData;
			snapshotLabel = snapshotName;
		} catch {
			activeSnapshot = null;
			snapshotLabel = 'fetch error';
		} finally {
			snapshotLoading = false;
		}
	}

	$effect(() => {
		void loadSnapshot(selectedHours);
	});

	// Lookup: guild_prefix → guild name (from ALL entries)
	const guildNameByPrefix = $derived.by(() => {
		const map = new Map<string, string>();
		if (!data) return map;
		for (const e of data.leaderboards.ALL) {
			if (!map.has(e.guild_prefix)) map.set(e.guild_prefix, e.guild);
		}
		return map;
	});

	async function handleRefreshAll(username: string, guildName: string) {
		if (refreshing.has(username) || !data) return;
		refreshing = new Set(refreshing).add(username);
		try {
			const fresh = await fetchPlayerGuildRaids(guildName, username);
			if (!fresh || !data) return;
			const allEntries = data.leaderboards.ALL.map((e) =>
				e.username.toLowerCase() === username.toLowerCase()
					? {
							...e,
							total: fresh.total,
							TCC: fresh.TCC,
							NOL: fresh.NOL,
							NOTG: fresh.NOTG,
							TNA: fresh.TNA
						}
					: e
			);
			const updateRaid = (entries: RaidEntry[], raid: keyof FreshRaidData) =>
				entries.map((e) =>
					e.username.toLowerCase() === username.toLowerCase()
						? { ...e, count: fresh[raid] as number }
						: e
				);
			data = {
				...data,
				leaderboards: {
					ALL: allEntries,
					TCC: updateRaid(data.leaderboards.TCC, 'TCC'),
					NOL: updateRaid(data.leaderboards.NOL, 'NOL'),
					NOTG: updateRaid(data.leaderboards.NOTG, 'NOTG'),
					TNA: updateRaid(data.leaderboards.TNA, 'TNA')
				}
			};
		} finally {
			const n = new Set(refreshing);
			n.delete(username);
			refreshing = n;
		}
	}

	function handleRefreshRaid(username: string, guildPrefix: string) {
		const guildName = guildNameByPrefix.get(guildPrefix);
		if (!guildName) return;
		handleRefreshAll(username, guildName);
	}

	// Get effective ALL entries based on time period
	const effectiveAllEntries = $derived.by(() => {
		if (!data) return [];
		if (selectedHours === 0) return data.leaderboards.ALL;
		if (!activeSnapshot) return [];
		return computeDeltas(data.leaderboards.ALL, activeSnapshot);
	});

	// Get effective per-raid entries from delta data
	function effectiveRaidEntries(raid: 'TCC' | 'NOL' | 'NOTG' | 'TNA'): RaidEntry[] {
		if (!data) return [];
		if (selectedHours === 0) return data.leaderboards[raid];
		if (!activeSnapshot) return [];
		const deltaEntries = computeDeltas(data.leaderboards.ALL, activeSnapshot);
		return deltaEntries
			.filter((e) => e[raid] > 0)
			.sort((a, b) => b[raid] - a[raid])
			.map((e) => ({ username: e.username, guild_prefix: e.guild_prefix, count: e[raid] }));
	}

	const hasSnapshots = $derived((data?.snapshots?.length ?? 0) > 0);

	function handleFilterGuild(prefix: string) {
		search = search === prefix ? '' : prefix;
	}

	function handleSort(key: SortKey) {
		sortBy = key === sortBy ? 'total' : key;
	}

	function handleQuickPeriod(hours: number) {
		selectedHours = hours;
		customInput = '';
	}

	function handleCustomSubmit() {
		const hours = parseTimeframeToHours(customInput);
		if (hours > 0) selectedHours = hours;
	}

	const currentGraphPlayerData = $derived(
		data?.leaderboards.ALL.find((e) => e.username === graphPlayer)
	);
</script>

{#snippet rankCell(rank: number)}
	{@const medal = medalFor(rank)}
	<div class="flex min-w-[3.5rem] items-center gap-1.5">
		{#if medal}<span class="text-sm leading-none">{medal.emoji}</span>{/if}
		<span class="text-sm font-bold tabular-nums" style="color: {medal ? medal.color : '#888888'};"
			>#{rank}</span
		>
	</div>
{/snippet}

{#snippet guildBadge(prefix: string, onClick: (() => void) | undefined)}
	<span
		class="rounded border border-white/8 bg-white/5 px-1.5 py-0.5 font-mono text-xs text-text-secondary {onClick
			? 'cursor-pointer transition-colors hover:border-white/15 hover:bg-white/10'
			: ''}"
		onclick={(e) => {
			e.stopPropagation();
			onClick?.();
		}}
		role="presentation"
	>
		{prefix}
	</span>
{/snippet}

{#snippet refreshButton(loading_: boolean, onClick: () => void)}
	<button
		type="button"
		onclick={(e) => {
			e.stopPropagation();
			onClick();
		}}
		disabled={loading_}
		class="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:text-text-primary disabled:cursor-default disabled:opacity-40"
		title="Refresh live data"
	>
		<svg
			width="12"
			height="12"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			class={loading_ ? 'animate-spin' : ''}
		>
			<polyline points="23 4 23 10 17 10" />
			<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
		</svg>
	</button>
{/snippet}

{#snippet sortIndicator(active: boolean)}
	{#if active}<span class="ml-0.5 text-accent">▼</span>{/if}
{/snippet}

{#snippet allTable(entries: AllEntry[])}
	{@const ranked = [...entries]
		.sort((a, b) => b[sortBy] - a[sortBy])
		.map((e, i) => ({ ...e, rank: i + 1 }))}
	{@const filtered = !search
		? ranked
		: ranked.filter(
				(e) =>
					e.username.toLowerCase().includes(search.toLowerCase()) ||
					e.guild.toLowerCase().includes(search.toLowerCase()) ||
					e.guild_prefix.toLowerCase().includes(search.toLowerCase())
			)}
	{#if filtered.length === 0}
		<p class="py-8 text-center text-sm text-text-muted">No players found.</p>
	{:else}
		<!-- Desktop table -->
		<div class="hidden overflow-x-auto md:block">
			<table class="w-full text-sm">
				<thead>
					<tr
						class="border-b border-white/8 text-left text-xs tracking-wider text-text-muted uppercase"
					>
						<th class="w-16 px-3 py-2.5">#</th>
						<th class="px-3 py-2.5">Player</th>
						<th class="w-16 px-3 py-2.5">Guild</th>
						<th
							class="w-20 cursor-pointer px-3 py-2.5 text-right transition-colors select-none hover:text-text-primary {sortBy ===
							'total'
								? 'text-text-primary'
								: ''}"
							onclick={() => handleSort('total')}
						>
							Total{@render sortIndicator(sortBy === 'total')}
						</th>
						{#each ['TCC', 'NOL', 'NOTG', 'TNA'] as const as k (k)}
							<th
								class="w-16 cursor-pointer px-3 py-2.5 text-right transition-colors select-none hover:text-text-primary {sortBy ===
								k
									? 'text-text-primary'
									: ''}"
								onclick={() => handleSort(k)}
							>
								{k}{@render sortIndicator(sortBy === k)}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each filtered as e (e.username)}
						{@const medal = medalFor(e.rank)}
						<tr
							class="cursor-pointer border-b border-white/5 transition-colors hover:bg-white/[0.03]"
							style={medal && e.rank <= 3 ? `border-left: 2px solid ${medal.color}44;` : ''}
							onclick={() => (graphPlayer = e.username)}
						>
							<td class="px-3 py-2">{@render rankCell(e.rank)}</td>
							<td class="px-3 py-2 font-medium text-text-primary">
								<span class="inline-flex items-center gap-1.5">
									{e.username}
									{@render refreshButton(refreshing.has(e.username), () =>
										handleRefreshAll(e.username, e.guild)
									)}
								</span>
							</td>
							<td class="px-3 py-2"
								>{@render guildBadge(e.guild_prefix, () => handleFilterGuild(e.guild_prefix))}</td
							>
							<td
								class="px-3 py-2 text-right font-bold tabular-nums {sortBy === 'total'
									? 'text-text-primary'
									: 'text-text-secondary'}">{e.total.toLocaleString()}</td
							>
							<td
								class="px-3 py-2 text-right tabular-nums {sortBy === 'TCC'
									? 'font-bold text-text-primary'
									: 'text-text-secondary'}">{e.TCC.toLocaleString()}</td
							>
							<td
								class="px-3 py-2 text-right tabular-nums {sortBy === 'NOL'
									? 'font-bold text-text-primary'
									: 'text-text-secondary'}">{e.NOL.toLocaleString()}</td
							>
							<td
								class="px-3 py-2 text-right tabular-nums {sortBy === 'NOTG'
									? 'font-bold text-text-primary'
									: 'text-text-secondary'}">{e.NOTG.toLocaleString()}</td
							>
							<td
								class="px-3 py-2 text-right tabular-nums {sortBy === 'TNA'
									? 'font-bold text-text-primary'
									: 'text-text-secondary'}">{e.TNA.toLocaleString()}</td
							>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<!-- Mobile cards -->
		<div class="space-y-2 md:hidden">
			{#each filtered as e (e.username)}
				{@const medal = medalFor(e.rank)}
				<div
					class="panel cursor-pointer rounded-lg px-3 py-2.5"
					style={medal && e.rank <= 3 ? `border-left: 2px solid ${medal.color}44;` : ''}
					onclick={() => (graphPlayer = e.username)}
					role="button"
					tabindex="0"
					onkeydown={(ev) => {
						if (ev.key === 'Enter' || ev.key === ' ') {
							ev.preventDefault();
							graphPlayer = e.username;
						}
					}}
				>
					<div class="mb-1.5 flex items-center justify-between">
						<div class="flex items-center gap-2">
							{@render rankCell(e.rank)}
							<span class="text-sm font-medium text-text-primary">{e.username}</span>
							{@render refreshButton(refreshing.has(e.username), () =>
								handleRefreshAll(e.username, e.guild)
							)}
						</div>
						{@render guildBadge(e.guild_prefix, () => handleFilterGuild(e.guild_prefix))}
					</div>
					<div class="grid grid-cols-5 gap-1 text-xs">
						{#each [['total', 'Total'], ['TCC', 'TCC'], ['NOL', 'NOL'], ['NOTG', 'NOTG'], ['TNA', 'TNA']] as const as [key, label] (key)}
							<div
								class="cursor-pointer text-center"
								onclick={(ev) => {
									ev.stopPropagation();
									handleSort(key as SortKey);
								}}
								role="button"
								tabindex="0"
								onkeydown={(ev) => {
									if (ev.key === 'Enter' || ev.key === ' ') {
										ev.preventDefault();
										ev.stopPropagation();
										handleSort(key as SortKey);
									}
								}}
							>
								<div class={sortBy === key ? 'text-text-primary' : 'text-text-muted'}>{label}</div>
								<div
									class="tabular-nums {sortBy === key
										? 'font-bold text-text-primary'
										: 'text-text-secondary'}"
								>
									{e[key as SortKey].toLocaleString()}
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet raidTable(entries: RaidEntry[], raid: string)}
	{@const filtered = !search
		? entries.map((e, i) => ({ ...e, rank: i + 1 }))
		: entries
				.map((e, i) => ({ ...e, rank: i + 1 }))
				.filter(
					(e) =>
						e.username.toLowerCase().includes(search.toLowerCase()) ||
						e.guild_prefix.toLowerCase().includes(search.toLowerCase())
				)}
	{#if filtered.length === 0}
		<p class="py-8 text-center text-sm text-text-muted">No players found.</p>
	{:else}
		<!-- Desktop -->
		<div class="hidden md:block">
			<table class="w-full text-sm">
				<thead>
					<tr
						class="border-b border-white/8 text-left text-xs tracking-wider text-text-muted uppercase"
					>
						<th class="w-16 px-3 py-2.5">#</th>
						<th class="px-3 py-2.5">Player</th>
						<th class="w-16 px-3 py-2.5">Guild</th>
						<th class="w-24 px-3 py-2.5 text-right">{raid} Raids</th>
					</tr>
				</thead>
				<tbody>
					{#each filtered as e (e.username)}
						{@const medal = medalFor(e.rank)}
						<tr
							class="cursor-pointer border-b border-white/5 transition-colors hover:bg-white/[0.03]"
							style={medal && e.rank <= 3 ? `border-left: 2px solid ${medal.color}44;` : ''}
							onclick={() => (graphPlayer = e.username)}
							tabindex="0"
							onkeydown={(ev) => {
								if (ev.key === 'Enter' || ev.key === ' ') {
									ev.preventDefault();
									graphPlayer = e.username;
								}
							}}
						>
							<td class="px-3 py-2">{@render rankCell(e.rank)}</td>
							<td class="px-3 py-2 font-medium text-text-primary">
								<span class="inline-flex items-center gap-1.5">
									{e.username}
									{@render refreshButton(refreshing.has(e.username), () =>
										handleRefreshRaid(e.username, e.guild_prefix)
									)}
								</span>
							</td>
							<td class="px-3 py-2"
								>{@render guildBadge(e.guild_prefix, () => handleFilterGuild(e.guild_prefix))}</td
							>
							<td class="px-3 py-2 text-right font-bold text-text-primary tabular-nums"
								>{e.count.toLocaleString()}</td
							>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<!-- Mobile -->
		<div class="space-y-2 md:hidden">
			{#each filtered as e (e.username)}
				{@const medal = medalFor(e.rank)}
				<div
					class="panel flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5"
					style={medal && e.rank <= 3 ? `border-left: 2px solid ${medal.color}44;` : ''}
					onclick={() => (graphPlayer = e.username)}
					role="button"
					tabindex="0"
					onkeydown={(ev) => {
						if (ev.key === 'Enter' || ev.key === ' ') {
							ev.preventDefault();
							graphPlayer = e.username;
						}
					}}
				>
					<div class="flex items-center gap-2">
						{@render rankCell(e.rank)}
						<span class="text-sm font-medium text-text-primary">{e.username}</span>
						{@render refreshButton(refreshing.has(e.username), () =>
							handleRefreshRaid(e.username, e.guild_prefix)
						)}
						{@render guildBadge(e.guild_prefix, () => handleFilterGuild(e.guild_prefix))}
					</div>
					<span class="text-sm font-bold text-text-primary tabular-nums"
						>{e.count.toLocaleString()}</span
					>
				</div>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet guildsTable(entries: GuildEntry[])}
	{@const filtered = !search
		? entries.map((e, i) => ({ ...e, rank: i + 1 }))
		: entries
				.map((e, i) => ({ ...e, rank: i + 1 }))
				.filter(
					(e) =>
						e.name.toLowerCase().includes(search.toLowerCase()) ||
						e.prefix.toLowerCase().includes(search.toLowerCase())
				)}
	{#if filtered.length === 0}
		<p class="py-8 text-center text-sm text-text-muted">No guilds found.</p>
	{:else}
		<!-- Desktop -->
		<div class="hidden md:block">
			<table class="w-full text-sm">
				<thead>
					<tr
						class="border-b border-white/8 text-left text-xs tracking-wider text-text-muted uppercase"
					>
						<th class="w-16 px-3 py-2.5">#</th>
						<th class="px-3 py-2.5">Guild</th>
						<th class="w-16 px-3 py-2.5">Tag</th>
						<th class="w-20 px-3 py-2.5 text-right">Members</th>
						<th class="w-24 px-3 py-2.5 text-right">Total Raids</th>
					</tr>
				</thead>
				<tbody>
					{#each filtered as e (e.name)}
						{@const medal = medalFor(e.rank)}
						<tr
							class="border-b border-white/5 transition-colors hover:bg-white/[0.03]"
							style={medal && e.rank <= 3 ? `border-left: 2px solid ${medal.color}44;` : ''}
						>
							<td class="px-3 py-2">{@render rankCell(e.rank)}</td>
							<td class="px-3 py-2 font-medium text-text-primary">{e.name}</td>
							<td class="px-3 py-2"
								>{@render guildBadge(e.prefix, () => handleFilterGuild(e.prefix))}</td
							>
							<td class="px-3 py-2 text-right text-text-secondary tabular-nums"
								>{e.members.toLocaleString()}</td
							>
							<td class="px-3 py-2 text-right font-bold text-text-primary tabular-nums"
								>{e.total.toLocaleString()}</td
							>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<!-- Mobile -->
		<div class="space-y-2 md:hidden">
			{#each filtered as e (e.name)}
				{@const medal = medalFor(e.rank)}
				<div
					class="panel rounded-lg px-3 py-2.5"
					style={medal && e.rank <= 3 ? `border-left: 2px solid ${medal.color}44;` : ''}
				>
					<div class="mb-1 flex items-center justify-between">
						<div class="flex items-center gap-2">
							{@render rankCell(e.rank)}
							<span class="text-sm font-medium text-text-primary">{e.name}</span>
							{@render guildBadge(e.prefix, () => handleFilterGuild(e.prefix))}
						</div>
					</div>
					<div class="flex justify-end gap-4 text-xs">
						<span class="text-text-muted">{e.members} members</span>
						<span class="font-bold text-text-primary tabular-nums"
							>{e.total.toLocaleString()} raids</span
						>
					</div>
				</div>
			{/each}
		</div>
	{/if}
{/snippet}

{#if loading}
	<div class="mx-auto max-w-5xl px-4 py-12">
		<div class="flex items-center justify-center gap-3 py-20">
			<div
				class="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent"
			></div>
			<span class="text-sm text-text-muted">Loading leaderboard...</span>
		</div>
	</div>
{:else if error || !data}
	<div class="mx-auto max-w-5xl px-4 py-12">
		<Panel>
			<p class="py-8 text-center text-sm text-red-400">
				Failed to load leaderboard data. {error ? `(${error})` : ''}
			</p>
		</Panel>
	</div>
{:else}
	<div class="mx-auto max-w-5xl px-4 py-8">
		<div in:fade={{ duration: 400 }}>
			<!-- Header -->
			<div class="mb-6">
				<h1 class="mb-1 text-2xl font-bold text-text-primary">Guild Raid Leaderboard</h1>
				<p class="text-sm text-text-muted">
					{data.active_players.toLocaleString()} active raiders &middot; Updated {timeAgo(
						data.generated_at
					)}
				</p>
			</div>

			<!-- Tabs -->
			<div class="mb-4 flex flex-wrap items-center gap-2">
				{#each TABS as t (t.key)}
					<Button
						variant={tab === t.key ? 'primary' : 'ghost'}
						size="sm"
						onclick={() => (tab = t.key)}>{t.label}</Button
					>
				{/each}
			</div>

			<!-- Time Period + Search -->
			<div class="mb-4 flex flex-wrap items-center gap-4">
				{#if hasSnapshots && tab !== 'GUILDS'}
					<div class="flex flex-wrap items-center gap-1.5">
						{#each QUICK_PERIODS as tp (tp.hours)}
							<button
								type="button"
								onclick={() => handleQuickPeriod(tp.hours)}
								class="cursor-pointer rounded-md px-2.5 py-1 text-xs transition-colors {selectedHours ===
									tp.hours && !customInput
									? 'border border-accent/40 bg-accent/20 text-accent'
									: 'border border-white/8 text-text-muted hover:border-white/15 hover:text-text-secondary'}"
							>
								{tp.label}
							</button>
						{/each}
						<form
							onsubmit={(e) => {
								e.preventDefault();
								handleCustomSubmit();
							}}
							class="flex items-center gap-1"
						>
							<input
								type="text"
								bind:value={customInput}
								placeholder="e.g. 12h, 5d"
								class="w-24 rounded-md border bg-white/5 px-2 py-1 text-xs transition-colors outline-none focus:shadow-[var(--shadow-focus)] {customInput &&
								selectedHours > 0 &&
								!QUICK_PERIODS.some((p) => p.hours === selectedHours)
									? 'border-accent/40 text-accent'
									: 'border-white/8 text-text-secondary focus:border-white/20'}"
							/>
						</form>
						{#if snapshotLoading}
							<div
								class="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent"
							></div>
						{/if}
					</div>
				{/if}
				<div class="max-w-xs flex-1">
					<Input
						bind:value={search}
						placeholder={tab === 'GUILDS' ? 'Search guilds...' : 'Search players...'}
					/>
				</div>
			</div>

			<!-- Subtitle for per-raid tabs -->
			{#if tab !== 'ALL' && tab !== 'GUILDS'}
				<p class="mb-3 text-xs text-text-muted">{RAID_FULL_NAMES[tab]}</p>
			{/if}

			<!-- Snapshot info -->
			{#if selectedHours > 0 && tab !== 'GUILDS' && snapshotLabel && snapshotLabel !== 'no data' && snapshotLabel !== 'fetch error'}
				<p class="mb-3 text-xs text-text-muted">
					Comparing against snapshot from {snapshotLabel.replace('_', ' at ')}:00 UTC
				</p>
			{/if}

			<!-- No data message for delta periods -->
			{#if selectedHours > 0 && tab !== 'GUILDS' && (snapshotLabel === 'no data' || snapshotLabel === 'fetch error')}
				<p class="mb-4 py-4 text-center text-sm text-text-muted">
					{snapshotLabel === 'no data'
						? 'No snapshot available for this time period yet. Data will accumulate over time.'
						: 'Failed to load snapshot data.'}
				</p>
			{/if}

			{#if selectedHours > 0 && tab !== 'GUILDS' && activeSnapshot && effectiveAllEntries.length === 0}
				<p class="mb-4 py-4 text-center text-sm text-text-muted">
					No activity detected in this time period.
				</p>
			{/if}

			<!-- Content -->
			<Panel padding="sm">
				{#if tab === 'ALL'}
					{@render allTable(effectiveAllEntries)}
				{:else if tab === 'TCC'}
					{@render raidTable(effectiveRaidEntries('TCC'), 'TCC')}
				{:else if tab === 'NOL'}
					{@render raidTable(effectiveRaidEntries('NOL'), 'NOL')}
				{:else if tab === 'NOTG'}
					{@render raidTable(effectiveRaidEntries('NOTG'), 'NOTG')}
				{:else if tab === 'TNA'}
					{@render raidTable(effectiveRaidEntries('TNA'), 'TNA')}
				{:else if tab === 'GUILDS'}
					{@render guildsTable(data.guild_totals)}
				{/if}
			</Panel>
		</div>

		<!-- Player history chart modal -->
		{#if graphPlayer && data.snapshots && data.snapshots.length > 0}
			<PlayerHistoryChart
				username={graphPlayer}
				snapshots={data.snapshots}
				{snapshotCache}
				currentData={currentGraphPlayerData}
				onClose={() => (graphPlayer = null)}
			/>
		{/if}
	</div>
{/if}
