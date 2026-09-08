<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import FeatureSection from '$lib/components/landing/FeatureSection.svelte';
	import AnimatedBackground from '$lib/components/landing/AnimatedBackground.svelte';
	import GlowOrb from '$lib/components/landing/GlowOrb.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import { revealOnView } from '$lib/actions/revealOnView';
	import { fetchRaidPool, type RaidType, type RaidAspect } from '$lib/api/wynnExtrasApi';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { ClassType } from '$lib/data/items';

	// ── Hero scroll parallax (replaces Framer's useScroll/useTransform) ──
	let heroEl: HTMLElement | undefined;
	let scrollProgress = $state(0);

	function updateScrollProgress() {
		if (!heroEl) return;
		const rect = heroEl.getBoundingClientRect();
		scrollProgress = Math.min(1, Math.max(0, -rect.top / rect.height));
	}

	$effect(() => {
		updateScrollProgress();
		window.addEventListener('scroll', updateScrollProgress, { passive: true });
		window.addEventListener('resize', updateScrollProgress);
		return () => {
			window.removeEventListener('scroll', updateScrollProgress);
			window.removeEventListener('resize', updateScrollProgress);
		};
	});

	const videoY = $derived(`${scrollProgress * -25}%`);
	const heroContentY = $derived(`${scrollProgress * -12}%`);
	const heroOpacity = $derived(Math.max(0, 1 - scrollProgress / 0.55));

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

{#snippet bentoCell(to: string, title: string, desc: string, wide: boolean, media: Snippet)}
	<div
		class="bento-cell {wide ? 'lg:col-span-2' : ''}"
		use:revealOnView={{ y: 24, duration: 550, margin: '-60px' }}
		style="border-radius: 16px;"
	>
		<a
			href={to}
			class="group flex h-full flex-col overflow-hidden no-underline"
			style="border-radius: 16px; background: var(--color-surface); border: 1px solid var(--color-border);"
		>
			<div style="height: 280px; overflow: hidden;">{@render media()}</div>
			<div class="flex items-center justify-between gap-4 px-5 py-4">
				<div>
					<div class="text-base font-semibold text-text-primary">{title}</div>
					<div class="mt-0.5 text-sm text-text-secondary">{desc}</div>
				</div>
				<svg
					class="shrink-0 text-text-muted transition-transform duration-200 group-hover:translate-x-1"
					width="16"
					height="16"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<polyline points="9 18 15 12 9 6" />
				</svg>
			</div>
		</a>
	</div>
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
	<section bind:this={heroEl} class="landing-hero-bg relative -mt-16 min-h-screen overflow-hidden">
		<!-- Hearth atmosphere: slow drifting light field with scroll parallax -->
		<div class="pointer-events-none absolute inset-0 z-0" style="translate: 0 {videoY};">
			<div class="hero-glow hero-glow-a"></div>
			<div class="hero-glow hero-glow-b"></div>
			<div class="hero-glow hero-glow-c"></div>
		</div>
		<!-- Fine grain against gradient banding -->
		<div class="hero-noise pointer-events-none absolute inset-0 z-[1]"></div>
		<!-- Fade into the page background -->
		<div
			class="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-48"
			style="background: linear-gradient(to bottom, transparent, #131110);"
		></div>

		<!-- Hero Content — left-aligned split over the video, fades out on scroll -->
		<div
			class="relative z-10 flex min-h-[100dvh] items-center"
			style="translate: 0 {heroContentY}; opacity: {heroOpacity};"
		>
			<div
				class="mx-auto grid w-full max-w-[1600px] grid-cols-1 items-center gap-14 px-6 pt-24 pb-16 md:px-12 lg:grid-cols-[1fr_1.15fr] lg:py-0"
			>
				<div class="max-w-2xl">
					<h1
						in:fly={{ y: 24, duration: 600, delay: 100, easing: cubicOut }}
						class="hero-headline font-pixel text-5xl leading-[1.02] font-bold md:text-6xl lg:text-7xl"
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
						<div class="cta-lift" style="border-radius: 8px;">
							<a
								href="/builder"
								class="inline-flex items-center gap-2 rounded-lg px-8 py-3.5 text-base font-semibold no-underline select-none"
								style="background: var(--color-accent); color: var(--color-on-accent);"
							>
								Open Builder
								<svg
									width="15"
									height="15"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<polyline points="9 18 15 12 9 6" />
								</svg>
							</a>
						</div>
						<div class="cta-lift-plain" style="border-radius: 8px;">
							<a
								href="https://modrinth.com/mod/wynnextras"
								target="_blank"
								rel="noopener noreferrer"
								class="inline-flex items-center gap-2 rounded-lg px-8 py-3.5 text-base font-semibold no-underline backdrop-blur-md select-none"
								style="background: rgba(19, 17, 16, 0.5); border: 1px solid rgba(255, 255, 255, 0.25); color: #fff;"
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
							</a>
						</div>
					</div>
				</div>

				<!-- Product visual: the real builder, angled in a framed panel -->
				<div
					in:fly={{ y: 48, duration: 900, delay: 350, easing: cubicOut }}
					style="perspective: 1400px;"
				>
					<div class="hero-tilt rounded-2xl">
						<div
							class="overflow-hidden rounded-2xl"
							style="border: 1px solid rgba(237, 230, 220, 0.14); background: #181512; box-shadow: 0 30px 90px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);"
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
			</div>
		</div>
	</section>

	<!-- ── Feature Sections ── -->
	<div class="features-section-bg">
		<AnimatedBackground />

		<div style="position: relative;">
			<GlowOrb x="80%" y="10%" size={700} color="rgba(5, 150, 105, 0.08)" />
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
			dimBg
			mockup={crafterMockup}
		/>

		<section class="relative z-[1] mx-auto max-w-[1600px] px-4 py-20 md:px-8 md:py-32">
			<GlowOrb x="-10%" y="30%" size={600} color="rgba(5, 150, 105, 0.07)" />
			<h2
				use:revealOnView={{ y: 20, duration: 550 }}
				class="feature-heading font-pixel leading-tight font-semibold text-balance"
				style="font-size: clamp(2rem, 3.5vw, 3rem); margin-bottom: 12px; position: relative;"
			>
				More than a builder.
			</h2>
			<p
				use:revealOnView={{ y: 20, duration: 550, delay: 100 }}
				class="feature-body leading-relaxed"
				style="font-size: 1.05rem; margin-bottom: 40px; max-width: 58ch; position: relative;"
			>
				Everything around your build lives here too.
			</p>
			<div class="grid grid-cols-1 gap-5 lg:grid-cols-3" style="position: relative;">
				{@render bentoCell(
					'/library',
					'Library',
					'Save builds, items, and recipes. Load or share them in one click.',
					true,
					libraryMedia
				)}
				{@render bentoCell(
					'/atlas',
					'Item Database',
					'5,000+ items, filterable by stat, rarity, class, and level.',
					false,
					atlasMockup
				)}
				{@render bentoCell(
					'/lootpool',
					'Loot Pool',
					'Weekly raid and lootrun pools with personal aspect tracking.',
					false,
					lootPoolMockup
				)}
				{@render bentoCell(
					'/browse',
					'Browse',
					'Community builds and crafts, filterable by class and archetype.',
					true,
					browseMedia
				)}
			</div>
		</section>

		<section class="relative z-[1] mx-auto max-w-[1200px] px-4 py-20 md:px-8 md:py-32">
			<h2
				use:revealOnView={{ y: 20, duration: 550 }}
				class="feature-heading font-pixel leading-tight font-semibold text-balance"
				style="font-size: clamp(2rem, 3.5vw, 3rem); margin-bottom: 12px;"
			>
				Look up any player.
			</h2>
			<p
				use:revealOnView={{ y: 20, duration: 550, delay: 100 }}
				class="feature-body leading-relaxed"
				style="font-size: 1.05rem; margin-bottom: 36px; max-width: 58ch;"
			>
				Stats, raid completions, professions and aspects across 9 tabs. Same data as the in-game /pv
				command, accessible from anywhere.
			</p>
			<div
				use:revealOnView={{ y: 32, duration: 700 }}
				class="feature-mockup-card"
				style="border-radius: 16px; overflow: hidden; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);"
			>
				{@render profileMockup()}
			</div>
			<div use:revealOnView={{ y: 16, duration: 500, delay: 150 }} style="margin-top: 28px;">
				<a
					href="/profile"
					style="display: inline-flex; align-items: center; gap: 8px; background: var(--color-accent); color: var(--color-on-accent); font-weight: 600; font-size: 0.9rem; border-radius: 8px; padding: 12px 28px; text-decoration: none;"
				>
					View Profile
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
						<polyline points="9 18 15 12 9 6" />
					</svg>
				</a>
			</div>
		</section>

		<section
			style="position: relative; z-index: 1; padding: 160px 32px; text-align: center; overflow: hidden;"
		>
			<!-- Radial glow -->
			<div
				class="final-cta-glow"
				style="position: absolute; inset: 0; background: radial-gradient(ellipse 60% 50% at 50% 50%, rgba(5, 150, 105, 0.13) 0%, transparent 70%); pointer-events: none;"
			></div>
			<div style="position: relative; z-index: 1; max-width: 680px; margin: 0 auto;">
				<p
					use:revealOnView={{ y: 20, duration: 500 }}
					style="font-size: 0.75rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--color-accent); margin-bottom: 16px;"
				>
					The mod
				</p>

				<h2
					use:revealOnView={{ y: 30, duration: 650, delay: 50 }}
					class="final-cta-heading font-pixel font-semibold text-balance"
					style="font-size: clamp(2rem, 5vw, 3.5rem); line-height: 1.15; margin-bottom: 20px;"
				>
					Everything you love, <span style="color: var(--color-accent); font-style: italic;"
						>now in-game.</span
					>
				</h2>

				<p
					use:revealOnView={{ y: 20, duration: 550, delay: 150 }}
					class="final-cta-body"
					style="font-size: 1rem; line-height: 1.75; margin-bottom: 48px; color: var(--color-text-secondary);"
				>
					The WynnExtras mod brings this entire site into the game, plus a bank overlay, raid tools,
					waypoints, and plenty of quality-of-life features.
				</p>

				<div
					use:revealOnView={{ y: 16, duration: 500, delay: 250 }}
					style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;"
				>
					<div class="cta-lift" style="border-radius: 8px;">
						<a
							href="https://modrinth.com/mod/wynnextras"
							target="_blank"
							rel="noopener noreferrer"
							style="display: inline-flex; align-items: center; gap: 8px; background: var(--color-accent); color: var(--color-on-accent); font-weight: 600; font-size: 0.9rem; border-radius: 8px; padding: 13px 28px; text-decoration: none;"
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
						</a>
					</div>

					<div class="cta-lift-plain" style="border-radius: 8px;">
						<a
							href="https://discord.gg/jfe2c8S9z8"
							target="_blank"
							rel="noopener noreferrer"
							style="display: inline-flex; align-items: center; gap: 8px; background: transparent; border: 1px solid var(--color-border-strong); color: var(--color-text-primary); font-weight: 600; font-size: 0.9rem; border-radius: 8px; padding: 13px 28px; text-decoration: none;"
						>
							Join the Discord
						</a>
					</div>
				</div>
			</div>
		</section>
	</div>
</div>

<style>
	.cta-lift {
		display: inline-block;
		transition:
			translate 0.2s,
			box-shadow 0.2s;
	}
	.cta-lift:hover {
		translate: 0 -3px;
		box-shadow: 0 14px 36px rgba(0, 0, 0, 0.4);
	}
	.cta-lift-plain {
		display: inline-block;
		transition: translate 0.2s;
	}
	.cta-lift-plain:hover {
		translate: 0 -3px;
	}
	.bento-cell {
		transition: translate 0.2s;
	}
	.bento-cell:hover {
		translate: 0 -6px;
	}
	.hero-tilt {
		transform-style: preserve-3d;
		transform: rotateY(-7deg) rotateX(3deg);
		transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.hero-tilt:hover {
		transform: rotateY(-2deg) rotateX(1deg) translateY(-6px);
	}
</style>
