<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { fly } from 'svelte/transition';
	import { themeStore } from '$lib/stores/themeStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import SettingsModal from '$lib/components/settings/SettingsModal.svelte';
	import NavDropdown from './NavDropdown.svelte';

	type NavChild = { to: string; label: string };
	type NavEntry =
		| { to: string; label: string; children?: undefined }
		| { label: string; children: readonly NavChild[]; to?: undefined };

	const NAV_ENTRIES: readonly NavEntry[] = [
		{ to: '/builder', label: 'Builder' },
		{
			label: 'Tools',
			children: [
				{ to: '/solver', label: 'Solver' },
				{ to: '/compare', label: 'Compare' },
				{ to: '/crafter', label: 'Crafter' },
				{ to: '/custom', label: 'Custom Items' }
			]
		},
		{ to: '/atlas', label: 'Items' },
		{
			label: 'Loot',
			children: [
				{ to: '/lootpool', label: 'Loot Pool' },
				{ to: '/gambits', label: 'Gambits' },
				{ to: '/leaderboard', label: 'Leaderboard' },
				{ to: '/twp', label: 'TWP' }
			]
		},
		{
			label: 'Community',
			children: [
				{ to: '/browse', label: 'Browse Builds' },
				{ to: '/library', label: 'My Library' }
			]
		},
		{ to: '/profile', label: 'Profile' }
	];

	let menuOpen = $state(false);
	let settingsOpen = $state(false);

	const pathname = $derived($page.url.pathname);
	const isLanding = $derived(pathname === '/');
	const displayAvatar = $derived(
		profileStore.minecraftUsername
			? `https://crafthead.net/helm/${profileStore.minecraftUsername}/32`
			: profileStore.avatarUrl
	);

	// showNavDownload: true when navbar download button should be visible
	// - non-landing pages: always true
	// - landing page: true only when hero badge has scrolled out of view
	let showNavDownload = $state(!isLanding);

	function isActive(to: string) {
		return pathname === to || pathname.startsWith(to + '/');
	}

	function handleNewBuild() {
		if (!isActive('/builder')) return;
		const hasItems = Object.values(buildStore.equipment).some(Boolean);
		if (hasItems) {
			const hash = window.location.hash.slice(1);
			if (hash) {
				favoritesStore.addRecentBuild({
					hash,
					name: buildStore.buildName,
					classType: buildStore.classType,
					level: buildStore.level
				});
			}
		}
		buildStore.resetBuild();
		goto('/builder');
	}

	$effect(() => {
		if (!isLanding) {
			showNavDownload = true;
			return;
		}
		showNavDownload = false;
		let obs: IntersectionObserver | undefined;
		queueMicrotask(() => {
			const badge = document.querySelector('.hero-dl-badge');
			if (!badge) {
				showNavDownload = true;
				return;
			}
			obs = new IntersectionObserver(([entry]) => (showNavDownload = !entry.isIntersecting), {
				threshold: 0,
				rootMargin: '-75px 0px 0px 0px'
			});
			obs.observe(badge);
		});
		return () => obs?.disconnect();
	});

	// Close mobile menu when route changes
	$effect(() => {
		void pathname;
		queueMicrotask(() => (menuOpen = false));
	});
</script>

<nav
	class="navbar-root fixed top-0 left-0 right-0 z-40 border-b border-border h-16 px-4 flex items-center gap-4"
>
	<!-- Logo + download -->
	<div class="flex items-center gap-3 shrink-0">
		<a
			href="/"
			class="flex items-center gap-2 no-underline shrink-0"
			onclick={(e) => {
				if (window.innerWidth < 768) {
					e.preventDefault();
					menuOpen = !menuOpen;
				}
			}}
		>
			<span class="w-2.5 h-2.5 rounded-full bg-accent shadow-[0_0_8px_rgba(52,211,153,0.6)]"
			></span>
			<span class="font-pixel text-lg font-bold text-text-primary tracking-wide">WynnExtras</span>
			<svg
				class="md:hidden w-3 h-3 text-text-muted transition-transform duration-200"
				style="transform: {menuOpen ? 'rotate(180deg)' : 'rotate(0deg)'};"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<polyline points="6 9 12 15 18 9" />
			</svg>
		</a>
		<a
			href="https://discord.gg/jfe2c8S9z8"
			target="_blank"
			rel="noopener noreferrer"
			title="Join our Discord"
			class="hidden sm:flex w-8 h-8 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary hover:text-[#5865F2] hover:border-[#5865F2]/40 hover:bg-surface-hover transition-all duration-200"
		>
			<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
				<path
					d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
				/>
			</svg>
		</a>
		{#if showNavDownload}
			<a
				href="https://modrinth.com/mod/wynnextras"
				target="_blank"
				rel="noopener noreferrer"
				transition:fly={{ y: 10, duration: 300 }}
				class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface text-text-secondary text-xs font-medium no-underline hover:text-text-primary hover:border-accent/40 hover:bg-surface-hover transition-colors duration-200"
			>
				<svg
					width="11"
					height="11"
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
				Download
			</a>
		{/if}
	</div>

	<!-- Nav pill -->
	<div class="hidden md:flex flex-1 justify-center min-w-0">
		<div class="flex items-center rounded-lg border border-border bg-surface p-1">
			{#each NAV_ENTRIES as entry (entry.label)}
				{#if entry.children}
					<NavDropdown {entry} {isActive} />
				{:else}
					<a
						href={entry.to}
						onclick={(e) => {
							if (entry.to === '/builder') {
								handleNewBuild();
								if (isActive(entry.to)) e.preventDefault();
							}
						}}
						class="font-pixel px-3 py-1.5 text-sm tracking-wide rounded-md transition-all duration-200 no-underline whitespace-nowrap {isActive(
							entry.to
						)
							? 'bg-surface-hover text-text-primary'
							: 'text-text-muted hover:text-text-primary'}"
					>
						{entry.label}
					</a>
				{/if}
			{/each}
		</div>
	</div>

	<!-- Right -->
	<div class="flex items-center gap-3 shrink-0">
		<button
			type="button"
			onclick={themeStore.toggle}
			class="w-9 h-9 rounded-lg flex items-center justify-center bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all duration-200 cursor-pointer"
			aria-label={`Switch to ${themeStore.theme === 'dark' ? 'light' : 'dark'} mode`}
		>
			{#if themeStore.theme === 'dark'}
				<svg
					width="16"
					height="16"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<circle cx="12" cy="12" r="5" />
					<line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
					<line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line
						x1="18.36"
						y1="18.36"
						x2="19.78"
						y2="19.78"
					/>
					<line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
					<line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line
						x1="18.36"
						y1="5.64"
						x2="19.78"
						y2="4.22"
					/>
				</svg>
			{:else}
				<svg
					width="16"
					height="16"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
				</svg>
			{/if}
		</button>

		<button
			type="button"
			onclick={() => (settingsOpen = true)}
			class="w-9 h-9 rounded-lg flex items-center justify-center bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all duration-200 cursor-pointer"
			aria-label="Info"
		>
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<circle cx="12" cy="12" r="10" />
				<line x1="12" y1="16" x2="12" y2="12" />
				<line x1="12" y1="8" x2="12.01" y2="8" />
			</svg>
		</button>

		{#if profileStore.isLoggedIn}
			<div class="hidden sm:flex items-center gap-2">
				<button
					type="button"
					onclick={() => (settingsOpen = true)}
					title="Open settings"
					class="inline-flex items-center gap-2 text-sm font-medium text-text-primary bg-surface border border-border rounded-lg pl-2 pr-4 py-1.5 hover:border-accent/30 hover:bg-surface-hover transition-all cursor-pointer"
				>
					{#if displayAvatar}
						<img
							src={displayAvatar}
							alt={profileStore.username ?? 'Account'}
							class="w-6 h-6 object-cover {profileStore.minecraftUsername
								? 'rounded'
								: 'rounded-full'}"
						/>
					{:else}
						<span
							class="w-6 h-6 rounded-full bg-accent/20 flex items-center justify-center text-xs font-bold text-accent"
						>
							{profileStore.username ? profileStore.username[0].toUpperCase() : '?'}
						</span>
					{/if}
					{profileStore.username ?? 'Account'}
				</button>
			</div>
		{:else}
			<a
				href={`/login?from=${encodeURIComponent(pathname)}`}
				class="hidden sm:inline-flex items-center justify-center gap-2 bg-surface border border-border text-text-primary rounded-lg px-5 py-2 text-sm font-medium no-underline transition-all duration-200 hover:bg-surface-hover hover:border-accent/40 cursor-pointer select-none"
			>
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
				Login
			</a>
		{/if}
	</div>
</nav>

<SettingsModal isOpen={settingsOpen} onClose={() => (settingsOpen = false)} />

<!-- Mobile dropdown -->
{#if menuOpen}
	<div
		class="fixed top-16 left-0 right-0 z-[35] md:hidden border-b border-border mobile-menu-bg max-h-[calc(100dvh-4rem)] overflow-y-auto"
	>
		<div class="px-4 py-3 flex flex-col gap-1">
			<a
				href="/"
				onclick={() => (menuOpen = false)}
				class="px-4 py-3 rounded-lg text-sm no-underline transition-colors {pathname === '/'
					? 'bg-surface-hover text-text-primary'
					: 'text-text-muted hover:text-text-primary hover:bg-surface'}"
			>
				Home
			</a>
			{#each NAV_ENTRIES as entry (entry.label)}
				{#if entry.children}
					<div>
						<div
							class="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-text-dim select-none"
						>
							{entry.label}
						</div>
						{#each entry.children as child (child.to)}
							<a
								href={child.to}
								onclick={() => (menuOpen = false)}
								class="block px-4 py-3 rounded-lg text-sm no-underline transition-colors {isActive(
									child.to
								)
									? 'bg-surface-hover text-text-primary'
									: 'text-text-muted hover:text-text-primary hover:bg-surface'}"
							>
								{child.label}
							</a>
						{/each}
					</div>
				{:else}
					<a
						href={entry.to}
						onclick={(e) => {
							menuOpen = false;
							if (entry.to === '/builder') {
								handleNewBuild();
								if (isActive(entry.to)) e.preventDefault();
							}
						}}
						class="px-4 py-3 rounded-lg text-sm no-underline transition-colors {isActive(entry.to)
							? 'bg-surface-hover text-text-primary'
							: 'text-text-muted hover:text-text-primary hover:bg-surface'}"
					>
						{entry.label}
					</a>
				{/if}
			{/each}
			<a
				href="https://discord.gg/jfe2c8S9z8"
				target="_blank"
				rel="noopener noreferrer"
				onclick={() => (menuOpen = false)}
				class="px-4 py-3 rounded-lg text-sm no-underline text-text-muted hover:text-[#5865F2] hover:bg-surface transition-colors flex items-center gap-2"
			>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
					<path
						d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
					/>
				</svg>
				Discord
			</a>
			<a
				href="https://modrinth.com/mod/wynnextras"
				target="_blank"
				rel="noopener noreferrer"
				onclick={() => (menuOpen = false)}
				class="px-4 py-3 rounded-lg text-sm no-underline text-text-muted hover:text-text-primary hover:bg-surface transition-colors flex items-center gap-2"
			>
				<svg
					width="13"
					height="13"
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
				Download WynnExtras
			</a>
			{#if profileStore.isLoggedIn}
				<button
					onclick={() => {
						settingsOpen = true;
						menuOpen = false;
					}}
					class="px-4 py-3 rounded-lg text-sm text-text-muted hover:text-text-primary hover:bg-surface transition-colors text-left cursor-pointer sm:hidden"
				>
					Settings ({profileStore.username ?? 'Account'})
				</button>
			{:else}
				<a
					href={`/login?from=${encodeURIComponent(pathname)}`}
					onclick={() => (menuOpen = false)}
					class="px-4 py-3 rounded-lg text-sm no-underline text-text-muted hover:text-text-primary hover:bg-surface transition-colors sm:hidden"
				>
					Login
				</a>
			{/if}
		</div>
	</div>
{/if}
