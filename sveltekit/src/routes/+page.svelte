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
	import { fetchModrinthProject, type ModrinthProject } from '$lib/api/modrinthApi';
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

	// ── Mod section: loader, game version and download count from Modrinth ──
	let modProject = $state<ModrinthProject | null>(null);
	onMount(() => {
		fetchModrinthProject().then((p) => (modProject = p));
	});

	function fmtDownloads(n: number) {
		if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`;
		return String(n);
	}

	const modMeta = $derived(
		modProject
			? [
					modProject.loader,
					modProject.gameVersion,
					modProject.downloads !== null ? `${fmtDownloads(modProject.downloads)} downloads` : null
				]
					.filter(Boolean)
					.join(' · ')
			: ''
	);
</script>

{#snippet themedScreenshot(name: string, alt: string)}
	{#each ['dark', 'light'] as theme (theme)}
		<img
			src={theme === 'dark' ? `/${name}.png` : `/${name}-light.png`}
			{alt}
			width="1600"
			height="936"
			loading="lazy"
			class="themed-screenshot theme-{theme}-only"
		/>
	{/each}
{/snippet}

{#snippet builderMockup()}
	{@render themedScreenshot('screenshot-builder', 'WynnExtras Builder')}
{/snippet}

{#snippet crafterMockup()}
	{@render themedScreenshot('screenshot-crafter', 'WynnExtras Crafter')}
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

{#snippet featureCard(to: string, title: string, desc: string, media: Snippet, cta: string)}
	<a href={to} class="feature-card panel group no-underline" use:revealOnView={{ y: 20, duration: 550, margin: '-60px' }}>
		<div class="feature-card-media">
			{@render media()}
		</div>
		<div class="feature-card-body">
			<div class="feature-card-title">{title}</div>
			<p class="feature-card-desc">{desc}</p>
			<span class="feature-card-cta">{cta} <span aria-hidden="true">→</span></span>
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
	<section class="landing-hero-bg relative isolate -mt-16 min-h-screen overflow-hidden">
		<!-- The photo (one per theme) + a light halo under the copy in light mode -->
		<div class="hero-photo-wrap pointer-events-none absolute inset-0 z-0">
			<div class="hero-photo"></div>
			<div class="hero-photo-halo"></div>
		</div>
		<!-- Fine grain against gradient banding -->
		<div class="hero-noise pointer-events-none absolute inset-0 z-[1]"></div>
		<!-- Fade into the page background -->
		<div
			class="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-48"
			style="background: linear-gradient(to bottom, transparent, var(--color-bg-base));"
		></div>

		<!-- Hero Content — centred over the photo -->
		<div class="relative z-10 flex min-h-[100dvh] items-center">
			<div class="mx-auto w-full max-w-3xl px-6 pt-24 pb-16 text-center md:px-12 lg:py-0">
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
					class="hero-subtitle mx-auto mt-6 max-w-xl text-lg leading-relaxed md:text-xl"
				>
					Put a build together, see what it actually hits for, and check this week's raid loot
					before you queue.
				</p>

				<div
					in:fly={{ y: 16, duration: 500, delay: 300, easing: cubicOut }}
					class="mt-10 flex flex-wrap items-center justify-center gap-3"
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
		</div>
	</section>

	<!-- ── Feature Sections ── -->
	<div class="features-section-bg">
		<div style="position: relative;">
			<FeatureSection
				title="Try a build before you spend a single emerald."
				subtitle="Drop items into the slots and damage, EHP and spell costs update as you go. Skill point requirements are checked for you, and auto-assign sorts them out when a piece won't equip. Got a WynnBuilder link? Paste it in and pick up where you left off."
				ctaText="Open Builder"
				ctaLink="/builder"
				mockup={builderMockup}
			/>
		</div>

		<FeatureSection
			title="Craft it on paper first."
			subtitle="Pick a recipe, choose your ingredients and material tiers, and see exactly what comes out, without burning a single material. If you like it, send it to the builder and see how it fits with the rest of your gear."
			ctaText="Open Crafter"
			ctaLink="/crafter"
			reverse
			mockup={crafterMockup}
		/>

		<!-- ── The rest of the toolkit — a denser module, deliberately not another kicker+H2+mockup row ── -->
		<section class="relative z-[1] mx-auto max-w-[1160px] px-4 py-16 md:px-8 md:py-24">
			<div class="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border)] pb-5">
				<h2 use:revealOnView={{ y: 16, duration: 500 }} class="toolkit-heading font-pixel font-semibold" style="font-size: clamp(1.5rem, 2.2vw, 1.9rem);">
					Also on the site
				</h2>
			</div>
			<div class="feature-card-grid">
				{@render featureCard(
					'/library',
					'Library',
					"Save builds, items and recipes into folders. They sync to your account, so they're there on any device.",
					libraryMedia,
					'Open library'
				)}
				{@render featureCard(
					'/atlas',
					'Item Database',
					'Every item in the game. Filter by class, rarity, level or any stat you care about.',
					atlasMockup,
					'Search items'
				)}
				{@render featureCard(
					'/lootpool',
					'Loot Pool',
					"This week's raid and lootrun pools. Link your character and each pool gets scored against the aspects you already have.",
					lootPoolMockup,
					'See this week'
				)}
				{@render featureCard(
					'/browse',
					'Browse',
					'Builds other players have published, filtered by class and archetype. Open any of them straight in the builder.',
					browseMedia,
					'Browse builds'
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
						Raids, rankings, professions, aspects and the rest, laid out like /pv in the mod. If
						you've used that in-game, you already know your way around.
					</p>
					<div use:revealOnView={{ y: 16, duration: 500, delay: 150 }}>
						<Button as="a" href="/profile" class="cta-lift">Look someone up</Button>
					</div>
				</div>
				<div use:revealOnView={{ y: 28, duration: 700, margin: '-60px' }}>
					<div class="feature-mockup-card" style="border-radius: 16px; overflow: hidden;">
						{@render profileMockup()}
					</div>
					<div class="mt-3 flex gap-1.5" role="group" aria-label="Which profile viewer to show">
						{#each PROFILE_VIEWS as v (v)}
							<button
								type="button"
								class="pv-toggle"
								aria-pressed={profileView === v}
								onclick={() => (profileView = v)}
							>
								{v === 'ingame' ? 'In the mod' : 'On the site'}
							</button>
						{/each}
					</div>
				</div>
			</div>
		</section>

		<!-- ── The mod — same two-column rhythm as the sections above, just a divider
		     to mark the shift from "the site" to "the mod", not a boxed-off card ── -->
		<section class="relative z-[1] mx-auto max-w-[1160px] px-4 py-16 md:px-8 md:py-24">
			<div class="divider-accent mb-14 md:mb-20"></div>
			<div class="grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
				<div>
					<h2
						use:revealOnView={{ y: 20, duration: 550 }}
						class="feature-heading font-pixel leading-tight font-semibold text-balance"
						style="font-size: clamp(1.9rem, 3vw, 2.4rem); margin-bottom: 14px;"
					>
						There's a mod, too.
					</h2>
					<p
						use:revealOnView={{ y: 20, duration: 550, delay: 80 }}
						class="mod-body"
						style="max-width: 46ch;"
					>
						WynnExtras is a client-side Fabric mod for Wynncraft, made by the same people as this
						site. It takes care of the small annoyances you run into every session, starting with a
						bank you can actually search.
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
						{#if modMeta}
							<span class="mod-meta">{modMeta}</span>
						{/if}
					</div>
				</div>
				<figure class="m-0" use:revealOnView={{ y: 28, duration: 700, margin: '-60px' }}>
					<div class="feature-mockup-card" style="border-radius: 16px; overflow: hidden;">
						<img
							src="/mod-bank-overlay.webp"
							alt="The WynnExtras bank overlay in all characters mode, with nine bank pages laid out in a grid"
							width="1320"
							height="990"
							loading="lazy"
							style="width: 100%; height: auto; display: block;"
						/>
					</div>
					<figcaption class="mod-caption">Bank overlay, all characters mode</figcaption>
				</figure>
			</div>

			<dl class="mod-features">
				<div>
					<dt>Bank overlay</dt>
					<dd>Search every bank page on every character at once.</dd>
				</div>
				<div>
					<dt><code>/pv</code> and <code>/gv</code></dt>
					<dd>Player and guild stats in a proper menu. Click a guild member to open their profile.</dd>
				</div>
				<div>
					<dt>Crafting helper</dt>
					<dd>Click a recipe and the materials load in. It also shows where prof bombs are running.</dd>
				</div>
				<div>
					<dt>Lootpools</dt>
					<dd><code>/we lootpool</code> in-game, with a personal score once you've scanned your aspects.</dd>
				</div>
				<div>
					<dt>Skill points</dt>
					<dd>See your armour in the compass menu and auto-assign from there.</dd>
				</div>
				<div>
					<dt>Raid list</dt>
					<dd>Every raid you've done, filterable and sortable by completion time.</dd>
				</div>
				<div>
					<dt>Waypoints</dt>
					<dd>Categories with their own colours, plus name and distance labels you toggle per waypoint.</dd>
				</div>
				<div>
					<dt>Chat</dt>
					<dd>Switch between channels without losing messages, and get pinged when a keyword shows up.</dd>
				</div>
			</dl>
			<p class="mod-more">
				Trade market comparisons, mythic scales, an ability tree loader and more are on the
				<a href="https://modrinth.com/mod/wynnextras" target="_blank" rel="noopener noreferrer">Modrinth page</a>.
			</p>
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
	/* Not inline: the global .theme-*-only rule has to be able to override display. */
	.themed-screenshot {
		display: block;
		width: 100%;
		object-fit: cover;
		object-position: top left;
	}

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

	.pv-toggle {
		padding: 4px 10px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		background: transparent;
		font-size: 0.75rem;
		color: var(--color-text-muted);
		cursor: pointer;
		transition:
			color var(--dur-base) var(--ease-out-soft),
			background-color var(--dur-base) var(--ease-out-soft),
			border-color var(--dur-base) var(--ease-out-soft);
	}
	.pv-toggle:hover {
		color: var(--color-text-primary);
	}
	.pv-toggle[aria-pressed='true'] {
		border-color: color-mix(in srgb, var(--color-accent) 45%, transparent);
		background: color-mix(in srgb, var(--color-accent) 14%, transparent);
		color: var(--color-text-primary);
	}

	.mod-body {
		color: var(--color-text-secondary);
		line-height: 1.7;
		font-size: 1rem;
	}
	.mod-meta {
		font-family: var(--font-mono);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-muted);
	}
	.mod-caption {
		margin-top: 10px;
		font-size: 0.8rem;
		color: var(--color-text-muted);
	}
	.mod-features {
		display: grid;
		grid-template-columns: 1fr;
		gap: 22px 48px;
		margin: 56px 0 0;
		padding-top: 32px;
		border-top: 1px solid var(--color-border);
	}
	@media (min-width: 768px) {
		.mod-features {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	.mod-features dt {
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--color-text-primary);
	}
	.mod-features dd {
		margin: 3px 0 0;
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--color-text-secondary);
	}
	.mod-features code {
		font-family: var(--font-mono);
		font-size: 0.88em;
	}
	.mod-more {
		margin: 28px 0 0;
		font-size: 0.85rem;
		color: var(--color-text-muted);
	}
	.mod-more a {
		color: var(--color-text-secondary);
		text-decoration: underline;
		text-underline-offset: 3px;
		transition: color var(--dur-base) var(--ease-out-soft);
	}
	.mod-more a:hover {
		color: var(--color-accent);
	}
</style>
