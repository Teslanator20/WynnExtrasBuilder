<script lang="ts">
	import { goto } from '$app/navigation';
	import Panel from '$lib/components/ui/Panel.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import {
		fetchPublishedBuilds,
		incrementBuildSaves,
		decrementBuildSaves,
		unpublishBuild,
		type PublishedBuild
	} from '$lib/supabase';
	import { PREDEFINED_TAGS, TAG_COLORS, CLASS_ARCHETYPES, ARCHETYPE_COLORS } from '$lib/data/libraryConstants';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { detectHashDataSource } from '$lib/calc/encoding';
	import type { ClassType } from '$lib/data/items';

	const CLASS_COLORS: Record<ClassType, string> = {
		warrior: '#FF5555',
		archer: '#55FF55',
		mage: '#55FFFF',
		assassin: '#FFFF55',
		shaman: '#FF55FF'
	};

	function timeAgo(ts: number): string {
		const d = Date.now() - ts;
		if (d < 60_000) return 'just now';
		if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
		if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
		return `${Math.floor(d / 86_400_000)}d ago`;
	}

	let builds = $state<PublishedBuild[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let query = $state('');
	let filterClass = $state<ClassType | 'all'>('all');
	let filterTags = $state<Set<string>>(new Set());
	let filterArchetypes = $state<Set<string>>(new Set());
	let sort = $state<'newest' | 'popular'>('popular');
	let filterSaved = $state(false);
	let copiedId = $state<string | null>(null);
	let expandedBuilds = $state<Set<string>>(new Set());

	function toggleExpand(id: string) {
		const next = new Set(expandedBuilds);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		expandedBuilds = next;
	}

	async function load() {
		loading = true;
		error = null;
		try {
			builds = await fetchPublishedBuilds();
		} catch (err) {
			error =
				err instanceof Error
					? err.message
					: 'Failed to load builds. The published_builds table may not exist yet.';
		} finally {
			loading = false;
		}
	}

	load();

	function toggleFilterTag(tag: string) {
		const next = new Set(filterTags);
		if (next.has(tag)) next.delete(tag);
		else next.add(tag);
		filterTags = next;
	}

	function toggleFilterArchetype(arch: string) {
		const next = new Set(filterArchetypes);
		if (next.has(arch)) next.delete(arch);
		else next.add(arch);
		filterArchetypes = next;
	}

	function resetFilters() {
		filterClass = 'all';
		filterTags = new Set();
		filterArchetypes = new Set();
		filterSaved = false;
	}

	async function handleShare(build: PublishedBuild) {
		const url = `${window.location.origin}/builder#${build.hash}`;
		try {
			await navigator.clipboard.writeText(url);
		} catch {
			const inp = document.createElement('input');
			inp.value = url;
			document.body.appendChild(inp);
			inp.select();
			document.execCommand('copy');
			document.body.removeChild(inp);
		}
		copiedId = build.id;
		setTimeout(() => (copiedId = null), 2000);
	}

	const q = $derived(query.toLowerCase());
	const hasActiveFilters = $derived(
		filterClass !== 'all' || filterTags.size > 0 || filterArchetypes.size > 0 || filterSaved
	);

	const filtered = $derived.by(() => {
		let result = builds;
		if (filterClass !== 'all') result = result.filter((b) => b.classType === filterClass);
		if (filterTags.size > 0) result = result.filter((b) => b.tags.some((t) => filterTags.has(t)));
		if (filterArchetypes.size > 0)
			result = result.filter((b) => (b.archetypes ?? []).some((a) => filterArchetypes.has(a)));
		if (filterSaved) result = result.filter((b) => favoritesStore.hasBuild(b.hash));
		if (q)
			result = result.filter(
				(b) =>
					b.name.toLowerCase().includes(q) ||
					b.description.toLowerCase().includes(q) ||
					b.authorName.toLowerCase().includes(q) ||
					(b.weaponName ?? '').toLowerCase().includes(q)
			);
		if (sort === 'popular') return [...result].sort((a, b) => b.saves - a.saves);
		return result;
	});

	async function handleUnsave(hash: string) {
		const found = favoritesStore.builds.find((b) => b.hash === hash);
		if (found) favoritesStore.removeBuild(found.id, profileStore.userId);
		const published = builds.find((b) => b.hash === hash);
		if (published) {
			try {
				await decrementBuildSaves(published.id);
				builds = builds.map((b) =>
					b.id === published.id ? { ...b, saves: Math.max(0, b.saves - 1) } : b
				);
			} catch {
				// Local unsave already succeeded; server decrement failed silently
			}
		}
	}

	async function handleDelist(build: PublishedBuild) {
		if (!profileStore.userId) return;
		try {
			await unpublishBuild(profileStore.userId, build.id);
			builds = builds.filter((b) => b.id !== build.id);
		} catch {
			/* supabase helper handles error logging */
		}
	}

	const atLimit = $derived(favoritesStore.builds.length >= 200);

	async function handleSave(build: PublishedBuild) {
		if (atLimit) return;
		favoritesStore.addBuild(
			{
				hash: build.hash,
				name: build.name,
				classType: build.classType,
				level: build.level,
				tags: build.tags,
				archetypes: build.archetypes,
				description: build.description,
				weaponName: build.weaponName,
				dataSource: detectHashDataSource(build.hash)
			},
			profileStore.userId
		);
		try {
			await incrementBuildSaves(build.id);
			builds = builds.map((b) => (b.id === build.id ? { ...b, saves: b.saves + 1 } : b));
		} catch {
			/* local save still succeeds even if server increment fails */
		}
	}
</script>

<div class="max-w-5xl mx-auto px-4 py-8">
	<div class="mb-6 flex items-start justify-between gap-4 flex-wrap">
		<div>
			<h1 class="text-2xl font-bold text-text-primary mb-1">Browse Builds</h1>
			<p class="text-sm text-text-muted">Community builds shared by WynnExtras users</p>
		</div>
		<div class="flex items-center gap-2">
			<button
				onclick={load}
				disabled={loading}
				class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer disabled:opacity-50"
			>
				<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
					<polyline points="23 4 23 10 17 10" />
					<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
				</svg>
				Refresh
			</button>
			<button
				onclick={() => goto('/library')}
				class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer"
			>
				<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
					<line x1="19" y1="12" x2="5" y2="12" />
					<polyline points="12 19 5 12 12 5" />
				</svg>
				My Library
			</button>
		</div>
	</div>

	<div class="mb-4 space-y-2">
		<div class="flex items-center gap-3">
			<div class="flex gap-1 bg-surface border border-border rounded-full p-1">
				{#each ['newest', 'popular'] as const as s (s)}
					<button
						onclick={() => (sort = s)}
						class="px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer {sort === s
							? 'bg-accent/20 text-accent'
							: 'text-text-muted hover:text-text-primary'}"
					>
						{s === 'newest' ? 'Newest' : 'Most Popular'}
					</button>
				{/each}
			</div>
			<span class="text-xs text-text-dim">{filtered.length} builds</span>
		</div>

		<div class="flex flex-wrap gap-1.5 items-center">
			{#each ['all', 'warrior', 'archer', 'mage', 'assassin', 'shaman'] as const as c (c)}
				<button
					onclick={() => {
						filterClass = filterClass === c ? 'all' : c;
						filterArchetypes = new Set();
					}}
					class="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer {filterClass ===
					c
						? 'bg-accent/20 border-accent/40 text-accent'
						: 'bg-surface border-border text-text-muted hover:text-text-secondary'}"
				>
					{#if c !== 'all'}
						<ClassIcon classType={c} size={13} />
					{/if}
					{c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}
				</button>
			{/each}

			<div class="w-px h-4 bg-border/60 mx-0.5"></div>

			{#each PREDEFINED_TAGS as tag (tag)}
				<button
					onclick={() => toggleFilterTag(tag)}
					class="px-2 py-0.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer"
					style={filterTags.has(tag)
						? `background-color: ${TAG_COLORS[tag]}; border-color: ${TAG_COLORS[tag]}; color: white; box-shadow: 0 0 8px ${TAG_COLORS[tag]}55;`
						: `border-color: ${TAG_COLORS[tag]}55; color: ${TAG_COLORS[tag]}; background: ${TAG_COLORS[tag]}12;`}
				>
					{tag}
				</button>
			{/each}

			{#if profileStore.userId}
				<div class="w-px h-4 bg-border/60 mx-0.5"></div>
				<button
					onclick={() => (filterSaved = !filterSaved)}
					class="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer {filterSaved
						? 'bg-green-500/15 border-green-500/30 text-green-400'
						: 'bg-surface border-border text-text-muted hover:text-text-secondary'}"
				>
					<svg width="13" height="13" fill={filterSaved ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
						<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
					</svg>
					Saved
				</button>
			{/if}

			{#if filterClass !== 'all' && CLASS_ARCHETYPES[filterClass]}
				<div class="w-px h-4 bg-border/60 mx-0.5"></div>
				{#each CLASS_ARCHETYPES[filterClass] as arch (arch)}
					{@const color = ARCHETYPE_COLORS[arch]}
					{@const active = filterArchetypes.has(arch)}
					<button
						onclick={() => toggleFilterArchetype(arch)}
						class="px-2.5 py-0.5 rounded-full text-xs border transition-all cursor-pointer"
						style={active
							? `background-color: ${color}33; border-color: ${color}77; color: ${color};`
							: `border-color: ${color}33; color: ${color}99; background: transparent;`}
					>
						{arch}
					</button>
				{/each}
			{/if}

			{#if hasActiveFilters}
				<button
					onclick={resetFilters}
					class="px-2 py-0.5 rounded-full text-[11px] text-text-dim border border-border/50 hover:border-border hover:text-text-muted cursor-pointer transition-all"
				>
					&times; Clear
				</button>
			{/if}
		</div>

		<div class="relative">
			<svg
				class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				viewBox="0 0 24 24"
			>
				<circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
			</svg>
			<input
				bind:value={query}
				placeholder="Search by name, weapon, author, or description…"
				class="w-full bg-surface border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-accent/50 transition-colors"
			/>
		</div>
	</div>

	{#if loading}
		<div class="flex items-center justify-center py-20 text-text-muted text-sm gap-2">
			<svg class="animate-spin w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
				<path d="M21 12a9 9 0 1 1-6.219-8.56" />
			</svg>
			Loading builds…
		</div>
	{/if}

	{#if error}
		<div class="py-12 text-center">
			<p class="text-red-400 text-sm mb-2">{error}</p>
			<p class="text-text-dim text-xs">
				Make sure the <code class="text-accent">published_builds</code> Supabase table has been created.
			</p>
		</div>
	{/if}

	{#if !loading && !error && filtered.length === 0}
		<div class="text-center py-16 text-text-muted text-sm">
			{builds.length === 0 ? 'No builds published yet. Be the first!' : 'No builds match your filters.'}
		</div>
	{/if}

	{#if !loading && !error && filtered.length > 0}
		<div class="space-y-3">
			{#each filtered as build (build.id)}
				{@const cc = CLASS_COLORS[build.classType] ?? '#AAAAAA'}
				{@const copied = copiedId === build.id}
				<div>
					<Panel padding="sm" hoverable>
						<div class="flex items-start gap-3 cursor-pointer" onclick={() => toggleExpand(build.id)} role="button" tabindex="0" onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') toggleExpand(build.id); }}>
							<div
								class="w-11 h-11 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
								style="background: {cc}18; color: {cc}; border: 1px solid {cc}33;"
							>
								<ClassIcon classType={build.classType} size={38} />
							</div>

							<div class="flex-1 min-w-0">
								<div class="flex items-start justify-between gap-2 flex-wrap">
									<div class="min-w-0">
										<div class="flex items-center gap-1.5">
											<span class="text-sm font-semibold text-text-primary truncate">{build.name}</span>
											{#if build.description}
												<svg
													width="12"
													height="12"
													fill="none"
													stroke="currentColor"
													stroke-width="2.5"
													stroke-linecap="round"
													stroke-linejoin="round"
													viewBox="0 0 24 24"
													class="shrink-0 text-text-dim transition-transform duration-200 {expandedBuilds.has(
														build.id
													)
														? 'rotate-180'
														: ''}"
												>
													<polyline points="6 9 12 15 18 9" />
												</svg>
											{/if}
										</div>
										<div class="text-xs text-text-muted mt-0.5">
											Lv.&nbsp;{build.level}
											{' · '}{build.classType[0].toUpperCase() + build.classType.slice(1)}
											{#if build.weaponName}
												{' · '}<span class="text-text-secondary">{build.weaponName}</span>
											{/if}
											{#each build.archetypes ?? [] as arch (arch)}
												{@const color = ARCHETYPE_COLORS[arch] ?? cc}
												<span
													class="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium border"
													style="color: {color}; border-color: {color}44; background: {color}12;"
												>
													{arch}
												</span>
											{/each}
										</div>
									</div>

									<div class="flex items-center gap-1.5 shrink-0" onclick={(e) => e.stopPropagation()} role="presentation">
										{#if profileStore.userId && build.authorId === profileStore.userId}
											<button
												onclick={() => handleDelist(build)}
												class="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border border-red-500/25 text-red-400/70 hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-400 transition-all cursor-pointer"
											>
												Delist
											</button>
										{/if}
										<button
											onclick={() => handleShare(build)}
											class="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer {copied
												? 'bg-green-500/15 text-green-400 border-green-500/25'
												: 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'}"
										>
											{#if copied}
												<svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
													<polyline points="20 6 9 17 4 12" />
												</svg>
												Copied
											{:else}
												<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
													<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
													<polyline points="16 6 12 2 8 6" />
													<line x1="12" y1="2" x2="12" y2="15" />
												</svg>
												Share
											{/if}
										</button>
										{#if profileStore.userId}
											{#if favoritesStore.hasBuild(build.hash)}
												<button
													onclick={() => handleUnsave(build.hash)}
													class="group flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer bg-green-500/10 border-green-500/20 text-green-400 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400"
												>
													<span class="group-hover:hidden flex items-center gap-1">
														<svg width="13" height="13" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
														Saved
													</span>
													<span class="hidden group-hover:flex items-center gap-1">
														<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
														Unsave
													</span>
												</button>
											{:else}
												<button
													onclick={() => handleSave(build)}
													disabled={atLimit}
													title={atLimit ? 'Build limit reached (200/200)' : 'Save to library'}
													class="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all {atLimit
														? 'bg-surface/50 border-border/50 text-text-muted/50 cursor-not-allowed'
														: 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover cursor-pointer'}"
												>
													<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
													{atLimit ? 'Limit' : 'Save'}
												</button>
											{/if}
										{/if}
										<button
											onclick={() =>
												goto(
													`/${detectHashDataSource(build.hash) === 'legacy' ? 'legacy' : 'builder'}#${build.hash}`
												)}
											class="px-3 py-1.5 rounded-full text-xs font-medium bg-accent/15 border border-accent/30 text-accent hover:bg-accent/25 transition-all cursor-pointer"
										>
											Open
										</button>
									</div>
								</div>

								{#if build.tags.length > 0}
									<div class="flex flex-wrap gap-1 mt-1.5">
										{#each build.tags as tag (tag)}
											<span
												class="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
												style="background-color: {TAG_COLORS[tag] ?? '#666'}22; color: {TAG_COLORS[tag] ??
													'#AAA'}; border: 1px solid {TAG_COLORS[tag] ?? '#666'}44;"
											>
												{tag}
											</span>
										{/each}
									</div>
								{/if}

								{#if build.description && expandedBuilds.has(build.id)}
									<p class="text-xs text-text-secondary mt-1.5 leading-relaxed">{build.description}</p>
								{/if}

								<div class="flex items-center gap-3 mt-2 text-[11px] text-text-dim">
									<span>by <span class="text-text-muted">{build.authorName}</span></span>
									<span>{timeAgo(build.publishedAt)}</span>
									<span class="flex items-center gap-1 text-text-dim">
										<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
										{build.saves} {build.saves === 1 ? 'save' : 'saves'}
									</span>
								</div>
							</div>
						</div>
					</Panel>
				</div>
			{/each}
		</div>
	{/if}
</div>
