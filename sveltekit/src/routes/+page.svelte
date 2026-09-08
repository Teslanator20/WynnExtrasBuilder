<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { onMount } from 'svelte';
	import FeatureSection from '$lib/components/landing/FeatureSection.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { revealOnView } from '$lib/actions/revealOnView';
	import { fetchRaidPool, type RaidType, type RaidAspect } from '$lib/api/wynnExtrasApi';
	import { fetchModrinthDownloads } from '$lib/api/modrinthApi';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { ClassType } from '$lib/data/items';

	// ── Atlas mockup (static demo data) ──
	const ATLAS_ITEMS = [
		{ name: 'Convergence', level: 104, rarity: 'Mythic', type: 'Spear', color: '#AA00AA' },
		{ name: 'Labyrinth', level: 104, rarity: 'Mythic', type: 'Bow', color: '#AA00AA' },
		{ name: 'Blunt Force', level: 105, rarity: 'Fabled', type: 'Spear', color: '#FF5555' },
		{ name: 'Breakthrough', level: 105, rarity: 'Fabled', type: 'Bracelet', color: '#FF5555' },
		{ name: 'Adherence', level: 105, rarity: 'Legendary', type: 'Chestplate', color: '#55FFFF' }
	];

	// ── Profile mockup ──
	let profileView = $state<'ingame' | 'web'>('ingame');
	const PROFILE_VIEWS: ('ingame' | 'web')[] = ['ingame', 'web'];

	// ── Loot pool mockup ──
	const RAID_TABS: { id: RaidType; label: string }[] = [
		{ id: 'NOTG', label: 'NOTG' },
		{ id: 'NOL', label: 'NOL' },
		{ id: 'TCC', label: 'TCC' },
		{ id: 'TNA', label: 'TNA' }
	];
	const RARITY_COLORS: Record<string, string> = {
		Mythic: '#AA00AA',
		Fabled: '#FF5555',
		Legendary: '#55FFFF'
	};
	const RARITY_ORDER = ['Mythic', 'Fabled', 'Legendary'];

	let activeRaid = $state<RaidType>('NOTG');
	let raidAspects = $state<RaidAspect[]>([]);
	let raidLoading = $state(true);
	let raidError = $state(false);

	const aspectClassByName = $derived.by(() => {
		const map = new Map<string, string>();
		for (const aspect of dataStore.aspects) {
			map.set(aspect.name, aspect.class);
			map.set(aspect.name.toLowerCase(), aspect.class);
		}
		return map;
	});

	function loadRaidPool(raid: RaidType) {
		raidLoading = true;
		raidError = false;
		fetchRaidPool(raid)
			.then((data) => {
				const sorted = [...(data.aspects ?? [])].sort(
					(a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity)
				);
				raidAspects = sorted;
			})
			.catch(() => (raidError = true))
			.finally(() => (raidLoading = false));
	}

	$effect(() => {
		const raid = activeRaid;
		queueMicrotask(() => loadRaidPool(raid));
	});

	// ── Mod section: live download count from Modrinth ──
	let modDownloads = $state<number | null>(null);
	onMount(() => {
		fetchModrinthDownloads().then((n) => (modDownloads = n));
	});

	function fmtDownloads(n: number) {
		if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`;
		return String(n);
	}
</script>

{#snippet builderMockup()}
	<img
		src="/screenshot-builder.png"
		alt="WynnExtras Builder"
		width="1600"
		height="936"
		style="width: 100%; display: block; object-fit: cover; object-position: top left;"
	/>
{/snippet}

{#snippet crafterMockup()}
	<img
		src="/screenshot-crafter.png"
		alt="WynnExtras Crafter"
		width="1600"
		height="936"
		style="width: 100%; display: block; object-fit: cover; object-position: top left;"
	/>
{/snippet}

{#snippet atlasMockup()}
	<div style="padding: 28px 24px; min-height: 320px;">
		<div style="display: flex; gap: 8px; margin-bottom: 16px;">
			<div
				style="flex: 1; background: var(--color-surface-light); border: 1px solid var(--color-surface-hover); border-radius: 8px; padding: 8px 12px; color: var(--color-text-muted); font-size: 12px;"
			>
				Search items...
			</div>
			<div
				style="background: var(--color-surface-light); border: 1px solid var(--color-border); border-radius: 8px; padding: 8px 12px; color: var(--color-text-secondary); font-size: 12px;"
			>
				Filter
			</div>
		</div>
		<div style="display: flex; flex-direction: column; gap: 6px;">
			{#each ATLAS_ITEMS as item (item.name)}
				<div
					style="display: flex; align-items: center; gap: 12px; background: var(--color-surface); border-radius: 8px; padding: 10px 12px; border: 1px solid {item.color}33;"
				>
					<div style="flex: 1;">
						<div style="color: {item.color}; font-size: 12px; font-weight: 600;">{item.name}</div>
						<div style="color: var(--color-text-muted); font-size: 10px; margin-top: 1px;">
							Lv {item.level} · {item.type} · {item.rarity}
						</div>
					</div>
					<svg
						width="12"
						height="12"
						viewBox="0 0 24 24"
						fill="none"
						stroke="var(--color-text-dim)"
						stroke-width="2"><polyline points="9 18 15 12 9 6" /></svg
					>
				</div>
			{/each}
		</div>
	</div>
{/snippet}

{#snippet profileMockup()}
	<div style="position: relative;">
		<div style="position: absolute; top: 8px; right: 8px; z-index: 10; display: flex; gap: 4px;">
			{#each PROFILE_VIEWS as v (v)}
				<button
					onclick={() => (profileView = v)}
					style="padding: 3px 8px; font-size: 10px; border-radius: 6px; cursor: pointer; background: {profileView ===
					v
						? 'rgba(52, 211, 153, 0.18)'
						: 'rgba(0,0,0,0.5)'}; border: 1px solid {profileView === v
						? 'rgba(52, 211, 153, 0.45)'
						: 'var(--color-border)'}; color: {profileView === v
						? '#6EE7B7'
						: 'var(--color-text-muted)'};"
				>
					{v === 'ingame' ? 'In-Game' : 'Web'}
				</button>
			{/each}
		</div>
		{#if profileView === 'ingame'}
			<img
				src="/profileviewer.png"
				alt="WynnExtras Profile Viewer"
				width="1922"
				height="910"
				style="width: 100%; display: block; object-fit: cover; object-position: top left;"
			/>
		{:else}
			<div style="width: 100%; overflow: hidden;">
				<img
					src="/profileviewerweb.png"
					alt="WynnExtras Profile Viewer Web"
					width="3200"
					height="1872"
					style="width: 200%; display: block; zoom: 0.5;"
				/>
			</div>
		{/if}
	</div>
{/snippet}

{#snippet lootPoolMockup()}
	<div style="padding: 24px; min-height: 360px;">
		<!-- Raid tabs -->
		<div style="display: flex; gap: 6px; margin-bottom: 16px;">
			{#each RAID_TABS as r (r.id)}
				<button
					onclick={() => (activeRaid = r.id)}
					style="padding: 5px 12px; border-radius: 8px; font-size: 11px; font-weight: 600; cursor: pointer; border: none; transition: background 0.15s, color 0.15s, outline-color 0.15s; {activeRaid ===
					r.id
						? 'background: rgba(52, 211, 153, 0.18); color: var(--color-text-primary); outline: 1px solid rgba(52, 211, 153, 0.5);'
						: 'background: var(--color-surface); color: var(--color-text-muted);'}"
				>
					{r.label}
				</button>
			{/each}
		</div>

		<!-- Aspect list -->
		<div
			style="display: flex; flex-direction: column; gap: 6px; max-height: 280px; overflow-y: auto;"
		>
			{#if raidLoading}
				{#each Array(6) as _, i (i)}
					<div
						style="height: 36px; background: var(--color-surface); border-radius: 8px; animation: pulse 1.5s ease-in-out infinite;"
					></div>
				{/each}
			{/if}

			{#if raidError}
				<div
					style="color: var(--color-text-muted); font-size: 12px; text-align: center; padding: 24px 0;"
				>
					Could not load pool data
				</div>
			{/if}

			{#if !raidLoading && !raidError}
				{#each raidAspects as asp (asp.name)}
					{@const color = RARITY_COLORS[asp.rarity] ?? '#AAAAAA'}
					{@const classKey = (
						aspectClassByName.get(asp.name) ?? aspectClassByName.get(asp.name.toLowerCase())
					)?.toLowerCase() as ClassType | undefined}
					<div
						style="display: flex; align-items: center; gap: 10px; background: var(--color-surface); border-radius: 8px; padding: 8px 10px; border: 1px solid {color}30;"
					>
						{#if classKey}
							<ClassIcon classType={classKey} size={16} />
						{/if}
						<span
							style="flex: 1; color: var(--color-text-primary); font-size: 11px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"
						>
							{asp.name}
						</span>
						<span
							style="color: {color}; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; flex-shrink: 0;"
						>
							{asp.rarity}
						</span>
					</div>
				{/each}
			{/if}
		</div>
	</div>
{/snippet}

{#snippet folderIcon()}
	<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
	</svg>
{/snippet}

{#snippet databaseIcon()}
	<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<ellipse cx="12" cy="5" rx="9" ry="3" />
		<path d="M3 5v14a9 3 0 0 0 18 0V5" />
		<path d="M3 12a9 3 0 0 0 18 0" />
	</svg>
{/snippet}

{#snippet chestIcon()}
	<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
		<path d="m3.3 7 8.7 5 8.7-5" />
		<path d="M12 22V12" />
	</svg>
{/snippet}

{#snippet usersIcon()}
	<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
		<circle cx="9" cy="7" r="4" />
		<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
		<path d="M16 3.13a4 4 0 0 1 0 7.75" />
	</svg>
{/snippet}

{#snippet bankIcon()}
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M3 21h18M4 10h16M4 10 12 3l8 7M6 10v9M10 10v9M14 10v9M18 10v9" />
	</svg>
{/snippet}

{#snippet compassIcon()}
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<circle cx="12" cy="12" r="10" />
		<polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
	</svg>
{/snippet}

{#snippet mapPinIcon()}
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
		<circle cx="12" cy="10" r="3" />
	</svg>
{/snippet}

{#snippet swordsIcon()}
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="m14.5 17.5 3-3M3 21l7.5-7.5M18.5 2.5 21 5l-3.5 3.5-2.5-.5-.5-2.5 3.5-3.5Z" />
		<path d="m6 6 3 3M3 3l6 6M14.5 17.5 21 21M9 12.5l2.5 2.5" />
	</svg>
{/snippet}

{#snippet chatIcon()}
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
	</svg>
{/snippet}

{#snippet featureCard(to: string, title: string, desc: string, media: Snippet, icon: Snippet)}
	<a href={to} class="feature-card panel group no-underline" use:revealOnView={{ y: 20, duration: 550, margin: '-60px' }}>
		<span class="feature-card-rule"></span>
		<div class="feature-card-media">
			{@render media()}
		</div>
		<div class="feature-card-body">
			<div class="feature-card-icon">{@render icon()}</div>
			<div class="feature-card-title">{title}</div>
			<p class="feature-card-desc">{desc}</p>
			<span class="feature-card-cta">View</span>
		</div>
	</a>
{/snippet}

{#snippet libraryMedia()}
	<img
		src="/library.png"
		alt="WynnExtras Library"
		width="2036"
		height="1390"
		style="width: 100%; height: 100%; object-fit: cover; object-position: top left; display: block;"
	/>
{/snippet}

{#snippet browseMedia()}
	<img
		src="/browser.png"
		alt="WynnExtras Browse"
		width="1600"
		height="936"
		style="width: 100%; height: 100%; object-fit: cover; object-position: top left; display: block;"
	/>
{/snippet}

<div class="landing-bg">
	<!-- ── Hero Section ── -->
	<section class="landing-hero-bg relative -mt-16 min-h-screen overflow-hidden">
		<!-- Hearth atmosphere: one faint, near-still emerald ember (see DESIGN.md) -->
		<div class="pointer-events-none absolute inset-0 z-0">
			<div class="hero-glow"></div>
		</div>
		<!-- Fine grain against gradient banding -->
		<div class="hero-noise pointer-events-none absolute inset-0 z-[1]"></div>
		<!-- Fade into the page background -->
		<div
			class="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-48"
			style="background: linear-gradient(to bottom, transparent, var(--color-bg-base));"
		></div>

		<!-- Hero Content — left-aligned split over the product shot -->
		<div class="relative z-10 flex min-h-[100dvh] items-center">
			<div
				class="mx-auto grid w-full max-w-[1600px] grid-cols-1 items-center gap-14 px-6 pt-24 pb-16 md:px-12 lg:grid-cols-[1fr_1.15fr] lg:py-0"
			>
				<div class="max-w-2xl">
					<h1
						in:fly={{ y: 24, duration: 600, delay: 100, easing: cubicOut }}
						class="hero-headline font-pixel text-5xl leading-[1.08] font-semibold md:text-6xl lg:text-[4.25rem]"
					>
						The key to
						<br />
						<span style="color: var(--color-accent); font-style: italic;">Wynning.</span>
					</h1>

					<p
						in:fly={{ y: 20, duration: 550, delay: 200, easing: cubicOut }}
						class="hero-subtitle mt-6 max-w-xl text-lg leading-relaxed md:text-xl"
					>
						Build planner, damage calculator, crafting simulator and weekly loot pools for
						Wynncraft. Free, in your browser.
					</p>

					<div
						in:fly={{ y: 16, duration: 500, delay: 300, easing: cubicOut }}
						class="mt-10 flex flex-wrap items-center gap-3"
					>
						<Button as="a" href="/builder" size="lg" class="cta-lift">Open Builder</Button>
						<Button
							as="a"
							href="https://modrinth.com/mod/wynnextras"
							target="_blank"
							rel="noopener noreferrer"
							size="lg"
							variant="secondary"
							class="cta-lift-plain"
						>
							<svg
								width="14"
								height="14"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
								<polyline points="7 10 12 15 17 10" />
								<line x1="12" y1="15" x2="12" y2="3" />
							</svg>
							Download the mod
						</Button>
					</div>
				</div>

				<!-- Product visual: the real builder, presented flat in a framed panel -->
				<div
					in:fly={{ y: 24, duration: 700, delay: 350, easing: cubicOut }}
					class="overflow-hidden rounded-2xl"
					style="border: 1px solid rgba(237, 230, 220, 0.14); background: #181512; box-shadow: var(--shadow-raised-lg), inset 0 1px 0 rgba(255, 255, 255, 0.06);"
				>
					<img
						src="/screenshot-builder.png"
						alt="The WynnExtras build planner"
						width="1600"
						height="936"
						style="width: 100%; display: block;"
						loading="eager"
					/>
				</div>
			</div>
		</div>
	</section>

	<!-- ── Feature Sections ── -->
	<div class="features-section-bg">
		<div style="position: relative;">
			<FeatureSection
				title="Plan builds in your browser."
				subtitle="Fill the equipment slots to get real-time damage, EHP and spell cost calculations. Automatically evaluates skill point requirements and allows for quick Auto-assigns. Supports importing WynnBuilder builds with a single click."
				ctaText="Open Builder"
				ctaLink="/builder"
				mockup={builderMockup}
			/>
		</div>

		<FeatureSection
			title="Simulate crafted items."
			subtitle="Pick ingredients, set tiers, and see the result without needing to spend any materials. Copy the simulated item directly into the builder to see how it interacts with the rest of your build."
			ctaText="Open Crafter"
			ctaLink="/crafter"
			reverse
			mockup={crafterMockup}
		/>

		<!-- ── The rest of the toolkit — a denser module, deliberately not another kicker+H2+mockup row ── -->
		<section class="relative z-[1] mx-auto max-w-[1160px] px-4 py-16 md:px-8 md:py-24">
			<div class="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border)] pb-5">
				<h2 use:revealOnView={{ y: 16, duration: 500 }} class="toolkit-heading font-pixel font-semibold" style="font-size: clamp(1.5rem, 2.2vw, 1.9rem);">
					More than a builder
				</h2>
				<p use:revealOnView={{ y: 16, duration: 500, delay: 60 }} class="feature-body text-sm" style="max-width: 32ch;">
					Everything around your build lives here too.
				</p>
			</div>
			<div class="feature-card-grid">
				{@render featureCard(
					'/library',
					'Library',
					'Save builds, items, and recipes. Load or share them in one click.',
					libraryMedia,
					folderIcon
				)}
				{@render featureCard(
					'/atlas',
					'Item Database',
					'Every item in the game, filterable by stat, rarity, class, and level.',
					atlasMockup,
					databaseIcon
				)}
				{@render featureCard(
					'/lootpool',
					'Loot Pool',
					'Weekly raid and lootrun pools with personal aspect tracking.',
					lootPoolMockup,
					chestIcon
				)}
				{@render featureCard(
					'/browse',
					'Browse',
					'Community builds and crafts, filterable by class and archetype.',
					browseMedia,
					usersIcon
				)}
			</div>
		</section>

		<!-- ── Player lookup — text and mockup side by side, breaking from the full-width stack above ── -->
		<section class="relative z-[1] mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-24">
			<div class="grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
				<div>
					<h2
						use:revealOnView={{ y: 20, duration: 550 }}
						class="feature-heading font-pixel leading-tight font-semibold text-balance"
						style="font-size: clamp(1.8rem, 3vw, 2.4rem); margin-bottom: 14px;"
					>
						Look up any player.
					</h2>
					<p
						use:revealOnView={{ y: 20, duration: 550, delay: 80 }}
						class="feature-body leading-relaxed"
						style="font-size: 1rem; margin-bottom: 28px; max-width: 42ch;"
					>
						Stats, raid completions, professions and aspects across 9 tabs. Same data as the
						in-game /pv command, accessible from anywhere.
					</p>
					<div use:revealOnView={{ y: 16, duration: 500, delay: 150 }}>
						<Button as="a" href="/profile" class="cta-lift">View a Profile</Button>
					</div>
				</div>
				<div
					use:revealOnView={{ y: 28, duration: 700, margin: '-60px' }}
					class="feature-mockup-card"
					style="border-radius: 16px; overflow: hidden;"
				>
					{@render profileMockup()}
				</div>
			</div>
		</section>

		<!-- ── The mod — same two-column rhythm as the sections above, just a divider
		     to mark the shift from "the site" to "the mod", not a boxed-off card ── -->
		<section class="relative z-[1] mx-auto max-w-[1160px] px-4 py-16 md:px-8 md:py-24">
			<div class="divider-accent mb-14 md:mb-20"></div>
			<div class="grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
				<div>
					<span class="mod-eyebrow">The WynnExtras mod</span>
					<h2 class="font-pixel font-semibold text-balance" style="font-size: clamp(1.9rem, 3vw, 2.4rem); margin: 10px 0 14px;">
						Everything you love, <span style="color: var(--color-accent); font-style: italic;">now in-game.</span>
					</h2>
					<p class="mod-body" style="max-width: 46ch;">
						Same toolkit, built right into Minecraft: bank search, profile and guild lookups, a
						crafting helper, waypoints, and raid tools. Built by people who still run these raids
						themselves.
					</p>
					<div class="mt-8 flex flex-wrap items-center gap-4">
						<Button
							as="a"
							href="https://modrinth.com/mod/wynnextras"
							target="_blank"
							rel="noopener noreferrer"
							size="lg"
							class="cta-lift"
						>
							<svg
								width="14"
								height="14"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
								<polyline points="7 10 12 15 17 10" />
								<line x1="12" y1="15" x2="12" y2="3" />
							</svg>
							Download on Modrinth
						</Button>
						{#if modDownloads}
							<span class="mod-download-count">{fmtDownloads(modDownloads)} downloads</span>
						{/if}
					</div>
				</div>
				<ul class="mod-feature-list">
					<li>{@render bankIcon()}<span>Bank overlay with search and multi-character browsing</span></li>
					<li>{@render usersIcon()}<span>Profile and guild lookups with <code>/pv</code> and <code>/gv</code></span></li>
					<li>{@render chestIcon()}<span>Crafting helper that auto-loads recipe materials</span></li>
					<li>{@render compassIcon()}<span>Skillpoint helper with auto-assign</span></li>
					<li>{@render mapPinIcon()}<span>Custom waypoints with distance and visibility toggles</span></li>
					<li>{@render swordsIcon()}<span>Raid list, sortable by completion time</span></li>
					<li>{@render chatIcon()}<span>Chat channels, filters, and keyword alerts</span></li>
				</ul>
			</div>
		</section>

		<section style="position: relative; z-index: 1; padding: 72px 32px 120px; text-align: center;">
			<div style="max-width: 640px; margin: 0 auto;">
				<h2
					use:revealOnView={{ y: 24, duration: 600 }}
					class="final-cta-heading font-pixel font-semibold text-balance"
					style="font-size: clamp(1.8rem, 4vw, 2.75rem); line-height: 1.2; margin-bottom: 16px;"
				>
					Come say hi on Discord.
				</h2>

				<p
					use:revealOnView={{ y: 18, duration: 500, delay: 100 }}
					class="final-cta-body"
					style="font-size: 1rem; line-height: 1.75; margin-bottom: 36px; color: var(--color-text-secondary);"
				>
					New data and fixes land there first, and it's the fastest way to reach us if something
					breaks.
				</p>

				<div
					use:revealOnView={{ y: 14, duration: 450, delay: 180 }}
					style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;"
				>
					<Button
						as="a"
						href="https://discord.gg/jfe2c8S9z8"
						target="_blank"
						rel="noopener noreferrer"
						size="lg"
						class="cta-lift"
					>
						Join the Discord
					</Button>
				</div>
			</div>
		</section>
	</div>
</div>

<style>
	.feature-card-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
		gap: 20px;
	}
	.feature-card {
		position: relative;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: 14px;
		text-decoration: none;
		transition:
			translate var(--dur-slow) var(--ease-out-soft),
			box-shadow var(--dur-slow) var(--ease-out-soft),
			border-color var(--dur-slow) var(--ease-out-soft);
	}
	.feature-card-rule {
		position: absolute;
		top: 0;
		right: 0;
		left: 0;
		height: 1px;
		opacity: 0.5;
		background: linear-gradient(to right, transparent, var(--color-accent), transparent);
	}
	.feature-card:hover {
		translate: 0 -4px;
		box-shadow: var(--shadow-raised-lg);
		border-color: color-mix(in srgb, var(--color-gold) 45%, transparent);
	}
	.feature-card-media {
		height: 150px;
		overflow: hidden;
		border-bottom: 1px solid var(--color-border);
	}
	.feature-card-body {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 4px;
		padding: 18px 18px 20px;
	}
	.feature-card-icon {
		display: flex;
		width: 30px;
		height: 30px;
		align-items: center;
		justify-content: center;
		margin-bottom: 6px;
		border-radius: 8px;
		background: var(--color-surface-hover);
		color: var(--color-accent);
	}
	.feature-card-title {
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-text-primary);
	}
	.feature-card-desc {
		flex: 1;
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.55;
		color: var(--color-text-secondary);
	}
	.feature-card-cta {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 10px;
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.03em;
		color: var(--color-text-muted);
		transition: color var(--dur-base) var(--ease-out-soft);
	}
	.feature-card:hover .feature-card-cta {
		color: var(--color-gold);
	}
	@media (prefers-reduced-motion: reduce) {
		.feature-card,
		.feature-card-cta {
			transition: none;
		}
	}

	.toolkit-heading {
		color: var(--color-text-primary);
	}

	.mod-eyebrow {
		display: inline-block;
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--color-gold);
	}
	.mod-body {
		color: var(--color-text-secondary);
		line-height: 1.7;
		font-size: 1rem;
	}
	.mod-download-count {
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--color-text-muted);
	}
	.mod-feature-list {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.mod-feature-list li {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 0.92rem;
		color: var(--color-text-secondary);
		line-height: 1.4;
	}
	.mod-feature-list li :global(svg) {
		flex-shrink: 0;
		color: var(--color-accent-soft);
	}
	.mod-feature-list code {
		font-family: var(--font-mono);
		font-size: 0.85em;
		color: var(--color-text-primary);
	}
</style>
