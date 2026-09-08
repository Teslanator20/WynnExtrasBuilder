<script lang="ts">
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { fetchPlayer, type WynnPlayer } from '$lib/api/wynnApi';
	import { linkedPlayerStore } from '$lib/data/linkedPlayer.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import GeneralTab from './tabs/GeneralTab.svelte';
	import RaidsTab from './tabs/RaidsTab.svelte';
	import RankingsTab from './tabs/RankingsTab.svelte';
	import DungeonsTab from './tabs/DungeonsTab.svelte';
	import ProfsTab from './tabs/ProfsTab.svelte';
	import AspectsTab from './tabs/AspectsTab.svelte';
	import MiscTab from './tabs/MiscTab.svelte';

	type Tab = 'general' | 'raids' | 'rankings' | 'dungeons' | 'professions' | 'aspects' | 'misc';

	const TABS: { id: Tab; label: string }[] = [
		{ id: 'general', label: 'General' },
		{ id: 'raids', label: 'Raids' },
		{ id: 'rankings', label: 'Rankings' },
		{ id: 'dungeons', label: 'Dungeons' },
		{ id: 'professions', label: 'Professions' },
		{ id: 'aspects', label: 'Aspects' },
		{ id: 'misc', label: 'Misc' }
	];

	const RANK_COLORS: Record<string, string> = {
		administrator: '#FF5555',
		moderator: '#FFAA00',
		champion: '#FFFF55',
		hero: '#FFAA00',
		vipplus: '#55FFFF',
		vip: '#55FF55'
	};

	const GUILD_STARS: Record<string, number> = {
		owner: 5,
		chief: 4,
		strategist: 3,
		captain: 2,
		recruiter: 1,
		recruit: 0
	};

	function getRankColor(rank?: string) {
		return RANK_COLORS[rank?.toLowerCase() ?? ''] ?? '#AAAAAA';
	}

	function formatRank(rank?: string) {
		if (!rank) return '';
		const lower = rank.toLowerCase();
		if (lower === 'vipplus') return 'VIP+';
		if (lower === 'administrator') return 'ADMIN';
		if (lower === 'moderator') return 'MOD';
		return rank.toUpperCase();
	}

	function formatJoinDate(iso: string) {
		const d = new Date(iso);
		if (isNaN(d.getTime())) return iso;
		const dd = String(d.getDate()).padStart(2, '0');
		const mm = String(d.getMonth() + 1).padStart(2, '0');
		return `${dd}.${mm}.${d.getFullYear()}`;
	}

	let { paramUsername }: { paramUsername: string | undefined } = $props();

	let query = $state('');
	let player = $state<WynnPlayer | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let activeTab = $state<Tab>('general');
	let skinSrc = $state<'crafatar' | 'mcheads' | 'letter'>('crafatar');

	let searchingName: string | null = null;
	let didAutoLoad = false;

	async function search(nameOrUuid: string) {
		const name = nameOrUuid.trim();
		if (!name) return;
		if (searchingName === name.toLowerCase()) return;
		searchingName = name.toLowerCase();
		loading = true;
		error = null;
		query = name;
		try {
			const p = await fetchPlayer(name);
			player = p;
			activeTab = 'general';
			skinSrc = 'crafatar';
			searchingName = p.username.toLowerCase();
			await goto(`/profile/${p.username}`, { replaceState: true });
		} catch (e: unknown) {
			error = e instanceof Error ? e.message : 'Failed to fetch player';
			player = null;
			searchingName = null;
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (didAutoLoad) return;
		didAutoLoad = true;
		if (paramUsername) {
			search(paramUsername);
		} else if (linkedPlayerStore.linked) {
			search(linkedPlayerStore.linked);
		} else if (profileStore.minecraftUsername) {
			search(profileStore.minecraftUsername);
		}
	});

	$effect(() => {
		const name = paramUsername;
		if (!name) return;
		if (searchingName === name.toLowerCase()) return;
		search(name);
	});

	const rankKey = $derived(player?.supportRank ?? player?.rank);
	const rankColor = $derived(getRankColor(rankKey));
	const rankLabel = $derived(rankKey ? formatRank(rankKey) : null);

	const guildStars = $derived(
		player?.guild?.rank ? '★'.repeat(GUILD_STARS[player.guild.rank.toLowerCase()] ?? 0) : ''
	);
</script>

<div class="pv-ingame pv-scene min-h-[calc(100vh-4rem)]">
	<div class="mx-auto max-w-6xl px-4 py-5">
		<div class="mb-3 flex flex-wrap gap-2.5">
			{#each TABS as tab (tab.id)}
				<button
					onclick={() => player && (activeTab = tab.id)}
					disabled={!player}
					class="pv-tab {player && activeTab === tab.id ? 'pv-tab-active' : ''}"
				>
					{tab.label}
				</button>
			{/each}
		</div>

		<div class="flex flex-col items-stretch gap-4 md:flex-row">
			<div class="flex w-full shrink-0 flex-col md:w-[290px]">
				<div class="pv-panel flex min-h-[46px] items-center gap-2 px-3 py-2">
					{#if rankLabel}
						<span
							class="pv-rank"
							style="color: {rankColor}; border-color: {rankColor}; background: color-mix(in srgb, {rankColor} 20%, #141414);"
						>
							{rankLabel}
						</span>
					{/if}
					<span class="truncate text-xl">{player?.username ?? '...'}</span>
				</div>

				<div class="mt-3 mb-2 flex items-center gap-2.5 px-1">
					<span
						class="h-4 w-4 shrink-0 rounded-full border-2 border-black/70"
						style="background: {player?.online ? '#55FF55' : '#555555'};"
					></span>
					<span class="text-xl">
						{player ? (player.online ? (player.server ?? 'Online') : 'Offline') : '—'}
					</span>
				</div>

				<div
					class="pv-panel-dark flex min-h-[360px] flex-1 items-center justify-center overflow-hidden py-4"
				>
					{#if player && skinSrc !== 'letter'}
						{#key `${player.uuid}-${skinSrc}`}
							<img
								src={skinSrc === 'crafatar'
									? `https://crafatar.com/renders/body/${player.uuid}?scale=10&overlay=true`
									: `https://mc-heads.net/body/${player.uuid}/right`}
								alt={player.username}
								width="300"
								height="600"
								class="item-icon-pixel max-h-full object-contain"
								style="max-height: 380px;"
								onerror={() => (skinSrc = skinSrc === 'crafatar' ? 'mcheads' : 'letter')}
							/>
						{/key}
					{:else if player}
						<span class="text-7xl" style="color: {rankColor};">
							{player.username.charAt(0).toUpperCase()}
						</span>
					{:else}
						<span class="text-lg text-[#7E7E7E]">No player loaded</span>
					{/if}
				</div>

				<div class="mt-3 space-y-0.5 text-center text-[17px] leading-6">
					{#if player?.guild}
						<div style="color: #55FFFF;">
							{#if guildStars}<span>{guildStars} </span>{/if}
							{(player.guild.rank ?? 'Member').toUpperCase()} of
							{#if guildStars}<span> {guildStars}</span>{/if}
						</div>
						<div style="color: #55FFFF;">[{player.guild.prefix}] {player.guild.name}</div>
					{/if}
					{#if player}
						<div>First Joined: {formatJoinDate(player.firstJoin)}</div>
						<div>Total Playtime: {Math.round(player.playtime)}h</div>
						<div>
							Total Level: <span style="color: #FFFF55;">{player.globalData.totalLevel}</span>
						</div>
					{/if}
				</div>
			</div>

			<div class="min-w-0 flex-1 pr-1 md:max-h-[calc(100vh-14rem)] md:overflow-y-auto">
				{#if loading}
					<div class="animate-pulse py-20 text-center text-lg text-[#C6C6C6]">
						Loading player data...
					</div>
				{/if}

				{#if error && !loading}
					<div class="py-20 text-center text-lg" style="color: #FF5555;">
						{error}
					</div>
				{/if}

				{#if !player && !loading && !error}
					<div class="py-20 text-center text-lg text-[#A0A0A0]">
						Enter a player name below to view their profile.
					</div>
				{/if}

				{#if player && !loading}
					{#key activeTab}
						<div in:fly={{ y: 8, duration: 200 }} out:fly={{ y: -4, duration: 200 }}>
							{#if activeTab === 'general'}
								<GeneralTab {player} />
							{:else if activeTab === 'raids'}
								<RaidsTab {player} />
							{:else if activeTab === 'rankings'}
								<RankingsTab {player} />
							{:else if activeTab === 'dungeons'}
								<DungeonsTab {player} />
							{:else if activeTab === 'professions'}
								<ProfsTab {player} />
							{:else if activeTab === 'aspects'}
								<AspectsTab {player} />
							{:else if activeTab === 'misc'}
								<MiscTab {player} />
							{/if}
						</div>
					{/key}
				{/if}
			</div>
		</div>

		<div class="mt-3 flex flex-wrap items-center gap-2.5">
			{#if player?.publicProfile}
				<button class="pv-btn" onclick={() => (activeTab = 'aspects')}>Show Tree</button>
			{/if}
			{#if player && linkedPlayerStore.linked !== player.username}
				<button class="pv-btn" onclick={() => linkedPlayerStore.link(player!.username)}>
					Link as mine
				</button>
			{/if}
			<input
				class="pv-input w-64 px-3 py-2 text-lg"
				bind:value={query}
				onkeydown={(e) => e.key === 'Enter' && search(query)}
				placeholder="Player name or UUID..."
				spellcheck="false"
			/>
			<button class="pv-btn" onclick={() => search(query)} disabled={loading || !query.trim()}>
				{loading ? '...' : 'Search'}
			</button>
			{#if linkedPlayerStore.linked && !loading && linkedPlayerStore.linked !== player?.username}
				<button class="pv-btn" onclick={() => search(linkedPlayerStore.linked!)}>
					Linked: {linkedPlayerStore.linked}
				</button>
			{/if}
		</div>
	</div>
</div>
