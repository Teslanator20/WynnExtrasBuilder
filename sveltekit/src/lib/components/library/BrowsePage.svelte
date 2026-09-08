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
	import {
		PREDEFINED_TAGS,
		TAG_COLORS,
		CLASS_ARCHETYPES,
		ARCHETYPE_COLORS
	} from '$lib/data/libraryConstants';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { detectHashDataSource } from '$lib/calc/encoding';
	import { toggleInSet } from '$lib/utils/set';
	import { timeAgo } from '$lib/utils/format';
	import type { ClassType } from '$lib/data/items';

	const CLASS_COLORS: Record<ClassType, string> = {
		warrior: '#FF5555',
		archer: '#55FF55',
		mage: '#55FFFF',
		assassin: '#FFFF55',
		shaman: '#FF55FF'
	};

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
		expandedBuilds = toggleInSet(expandedBuilds, id);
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
		filterTags = toggleInSet(filterTags, tag);
	}

	function toggleFilterArchetype(arch: string) {
		filterArchetypes = toggleInSet(filterArchetypes, arch);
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

<div class="mx-auto max-w-5xl px-4 py-8">
	<div class="mb-6 flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="mb-1 text-2xl font-bold text-text-primary">Browse Builds</h1>
			<p class="text-sm text-text-muted">Community builds shared by WynnExtras users</p>
		</div>
		<div class="flex items-center gap-2">
			<button
				onclick={load}
				disabled={loading}
				class="flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
			>
				<svg
					width="13"
					height="13"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					viewBox="0 0 24 24"
				>
					<polyline points="23 4 23 10 17 10" />
					<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
				</svg>
				Refresh
			</button>
			<button
				onclick={() => goto('/library')}
				class="flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
			>
				<svg
					width="14"
					height="14"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					viewBox="0 0 24 24"
				>
					<line x1="19" y1="12" x2="5" y2="12" />
					<polyline points="12 19 5 12 12 5" />
				</svg>
				My Library
			</button>
		</div>
	</div>

	<div class="mb-4 space-y-2">
		<div class="flex items-center gap-3">
			<div class="flex gap-1 rounded-full border border-border bg-surface p-1">
				{#each ['newest', 'popular'] as const as s (s)}
					<button
						onclick={() => (sort = s)}
						class="cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors {sort ===
						s
							? 'bg-accent/20 text-accent'
							: 'text-text-muted hover:text-text-primary'}"
					>
						{s === 'newest' ? 'Newest' : 'Most Popular'}
					</button>
				{/each}
			</div>
			<span class="text-xs text-text-dim">{filtered.length} builds</span>
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			{#each ['all', 'warrior', 'archer', 'mage', 'assassin', 'shaman'] as const as c (c)}
				<button
					onclick={() => {
						filterClass = filterClass === c ? 'all' : c;
						filterArchetypes = new Set();
					}}
					class="flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors {filterClass ===
					c
						? 'border-accent/40 bg-accent/20 text-accent'
						: 'border-border bg-surface text-text-muted hover:text-text-secondary'}"
				>
					{#if c !== 'all'}
						<ClassIcon classType={c} size={13} />
					{/if}
					{c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}
				</button>
			{/each}

			<div class="mx-0.5 h-4 w-px bg-border/60"></div>

			{#each PREDEFINED_TAGS as tag (tag)}
				<button
					onclick={() => toggleFilterTag(tag)}
					class="cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-bold transition-colors"
					style={filterTags.has(tag)
						? `background-color: ${TAG_COLORS[tag]}; border-color: ${TAG_COLORS[tag]}; color: white; box-shadow: 0 0 8px ${TAG_COLORS[tag]}55;`
						: `border-color: ${TAG_COLORS[tag]}55; color: ${TAG_COLORS[tag]}; background: ${TAG_COLORS[tag]}12;`}
				>
					{tag}
				</button>
			{/each}

			{#if profileStore.userId}
				<div class="mx-0.5 h-4 w-px bg-border/60"></div>
				<button
					onclick={() => (filterSaved = !filterSaved)}
					class="flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors {filterSaved
						? 'border-green-500/30 bg-green-500/15 text-green-400'
						: 'border-border bg-surface text-text-muted hover:text-text-secondary'}"
				>
					<svg
						width="13"
						height="13"
						fill={filterSaved ? 'currentColor' : 'none'}
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						viewBox="0 0 24 24"
					>
						<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
					</svg>
					Saved
				</button>
			{/if}

			{#if filterClass !== 'all' && CLASS_ARCHETYPES[filterClass]}
				<div class="mx-0.5 h-4 w-px bg-border/60"></div>
				{#each CLASS_ARCHETYPES[filterClass] as arch (arch)}
					{@const color = ARCHETYPE_COLORS[arch]}
					{@const active = filterArchetypes.has(arch)}
					<button
						onclick={() => toggleFilterArchetype(arch)}
						class="cursor-pointer rounded-full border px-2.5 py-0.5 text-xs transition-colors"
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
					class="cursor-pointer rounded-full border border-border/50 px-2 py-0.5 text-[11px] text-text-dim transition-colors hover:border-border hover:text-text-muted"
				>
					&times; Clear
				</button>
			{/if}
		</div>

		<div class="relative">
			<svg
				class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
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
				class="w-full rounded-lg border border-border bg-surface py-2 pr-4 pl-9 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
			/>
		</div>
	</div>

	{#if loading}
		<div class="flex items-center justify-center gap-2 py-20 text-sm text-text-muted">
			<svg
				class="h-4 w-4 animate-spin"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				viewBox="0 0 24 24"
			>
				<path d="M21 12a9 9 0 1 1-6.219-8.56" />
			</svg>
			Loading builds…
		</div>
	{/if}

	{#if error}
		<div class="py-12 text-center">
			<p class="mb-2 text-sm text-red-400">{error}</p>
			<p class="text-xs text-text-dim">
				Make sure the <code class="text-accent">published_builds</code> Supabase table has been created.
			</p>
		</div>
	{/if}

	{#if !loading && !error && filtered.length === 0}
		<div class="py-16 text-center text-sm text-text-muted">
			{builds.length === 0
				? 'No builds published yet. Be the first!'
				: 'No builds match your filters.'}
		</div>
	{/if}

	{#if !loading && !error && filtered.length > 0}
		<div class="space-y-3">
			{#each filtered as build (build.id)}
				{@const cc = CLASS_COLORS[build.classType] ?? '#AAAAAA'}
				{@const copied = copiedId === build.id}
				<div>
					<Panel padding="sm" hoverable>
						<div
							class="flex cursor-pointer items-start gap-3"
							onclick={() => toggleExpand(build.id)}
							role="button"
							tabindex="0"
							onkeydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') toggleExpand(build.id);
							}}
						>
							<div
								class="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
								style="background: {cc}18; color: {cc}; border: 1px solid {cc}33;"
							>
								<ClassIcon classType={build.classType} size={38} />
							</div>

							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-start justify-between gap-2">
									<div class="min-w-0">
										<div class="flex items-center gap-1.5">
											<span class="truncate text-sm font-semibold text-text-primary"
												>{build.name}</span
											>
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
										<div class="mt-0.5 text-xs text-text-muted">
											Lv.&nbsp;{build.level}
											{' · '}{build.classType[0].toUpperCase() + build.classType.slice(1)}
											{#if build.weaponName}
												{' · '}<span class="text-text-secondary">{build.weaponName}</span>
											{/if}
											{#each build.archetypes ?? [] as arch (arch)}
												{@const color = ARCHETYPE_COLORS[arch] ?? cc}
												<span
													class="ml-1.5 rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
													style="color: {color}; border-color: {color}44; background: {color}12;"
												>
													{arch}
												</span>
											{/each}
										</div>
									</div>

									<div
										class="flex shrink-0 items-center gap-1.5"
										onclick={(e) => e.stopPropagation()}
										role="presentation"
									>
										{#if profileStore.userId && build.authorId === profileStore.userId}
											<button
												onclick={() => handleDelist(build)}
												class="flex cursor-pointer items-center gap-1 rounded-full border border-red-500/25 px-2.5 py-1.5 text-xs font-medium text-red-400/70 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
											>
												Delist
											</button>
										{/if}
										<button
											onclick={() => handleShare(build)}
											class="flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors {copied
												? 'border-green-500/25 bg-green-500/15 text-green-400'
												: 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
										>
											{#if copied}
												<svg
													width="12"
													height="12"
													fill="none"
													stroke="currentColor"
													stroke-width="2.5"
													viewBox="0 0 24 24"
												>
													<polyline points="20 6 9 17 4 12" />
												</svg>
												Copied
											{:else}
												<svg
													width="13"
													height="13"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													viewBox="0 0 24 24"
												>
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
													class="group flex cursor-pointer items-center gap-1 rounded-full border border-green-500/20 bg-green-500/10 px-2.5 py-1.5 text-xs font-medium text-green-400 transition-colors hover:border-red-500/20 hover:bg-red-500/10 hover:text-red-400"
												>
													<span class="flex items-center gap-1 group-hover:hidden">
														<svg
															width="13"
															height="13"
															fill="currentColor"
															stroke="currentColor"
															stroke-width="2"
															stroke-linecap="round"
															stroke-linejoin="round"
															viewBox="0 0 24 24"
															><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg
														>
														Saved
													</span>
													<span class="hidden items-center gap-1 group-hover:flex">
														<svg
															width="13"
															height="13"
															fill="none"
															stroke="currentColor"
															stroke-width="2"
															stroke-linecap="round"
															stroke-linejoin="round"
															viewBox="0 0 24 24"
															><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg
														>
														Unsave
													</span>
												</button>
											{:else}
												<button
													onclick={() => handleSave(build)}
													disabled={atLimit}
													title={atLimit ? 'Build limit reached (200/200)' : 'Save to library'}
													class="flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors {atLimit
														? 'cursor-not-allowed border-border/50 bg-surface/50 text-text-muted/50'
														: 'cursor-pointer border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
												>
													<svg
														width="13"
														height="13"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														stroke-linecap="round"
														stroke-linejoin="round"
														viewBox="0 0 24 24"
														><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg
													>
													{atLimit ? 'Limit' : 'Save'}
												</button>
											{/if}
										{/if}
										<button
											onclick={() =>
												goto(
													`/${detectHashDataSource(build.hash) === 'legacy' ? 'legacy' : 'builder'}#${build.hash}`
												)}
											class="cursor-pointer rounded-full border border-accent/30 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/25"
										>
											Open
										</button>
									</div>
								</div>

								{#if build.tags.length > 0}
									<div class="mt-1.5 flex flex-wrap gap-1">
										{#each build.tags as tag (tag)}
											<span
												class="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
												style="background-color: {TAG_COLORS[tag] ?? '#666'}22; color: {TAG_COLORS[
													tag
												] ?? '#AAA'}; border: 1px solid {TAG_COLORS[tag] ?? '#666'}44;"
											>
												{tag}
											</span>
										{/each}
									</div>
								{/if}

								{#if build.description && expandedBuilds.has(build.id)}
									<p class="mt-1.5 text-xs leading-relaxed text-text-secondary">
										{build.description}
									</p>
								{/if}

								<div class="mt-2 flex items-center gap-3 text-[11px] text-text-dim">
									<span>by <span class="text-text-muted">{build.authorName}</span></span>
									<span>{timeAgo(build.publishedAt)}</span>
									<span class="flex items-center gap-1 text-text-dim">
										<svg
											width="13"
											height="13"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											viewBox="0 0 24 24"
											><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg
										>
										{build.saves}
										{build.saves === 1 ? 'save' : 'saves'}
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
