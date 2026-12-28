<script lang="ts">
	import { goto } from '$app/navigation';
	import Modal from '$lib/components/ui/Modal.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { supabase } from '$lib/supabase';
	import { CHANGELOG } from '$lib/data/changelog';

	type SettingsTab = 'account' | 'credits' | 'changelog';

	let { isOpen, onClose }: { isOpen: boolean; onClose: () => void } = $props();

	const PROVIDER_LABELS: Record<string, string> = {
		google: 'Google',
		discord: 'Discord'
	};

	const LINKABLE_PROVIDERS = ['google', 'discord'] as const;

	let activeTab = $state<SettingsTab>('account');
	let mcInput = $state('');
	let linkingProvider = $state<string | null>(null);

	async function handleLinkMinecraft() {
		const name = mcInput.trim();
		if (!name) return;
		try {
			await profileStore.syncMinecraftUsername(name);
			mcInput = '';
		} catch {
			/* profile store handles error */
		}
	}

	function handleLogout() {
		profileStore.logout();
		onClose();
		goto('/');
	}

	async function handleLinkProvider(provider: 'google' | 'discord') {
		linkingProvider = provider;
		try {
			await supabase.auth.linkIdentity({
				provider,
				options: { redirectTo: window.location.origin + window.location.pathname }
			});
		} catch {
			linkingProvider = null;
		}
	}

	const tabs: { key: SettingsTab; label: string }[] = [
		{ key: 'account', label: 'Account' },
		{ key: 'credits', label: 'Credits' },
		{ key: 'changelog', label: 'Changelog' }
	];

	const unlinkedProviders = $derived(
		LINKABLE_PROVIDERS.filter((p) => !profileStore.providers.includes(p))
	);
</script>

<Modal {isOpen} {onClose} title="Settings" size="md">
	<div class="flex flex-col gap-6">
		<!-- Tab bar -->
		<div class="flex gap-1 rounded-lg bg-surface/50 p-0.5">
			{#each tabs as tab (tab.key)}
				<button
					type="button"
					onclick={() => (activeTab = tab.key)}
					class="flex-1 cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors {activeTab ===
					tab.key
						? 'bg-surface text-text-primary shadow-sm'
						: 'text-text-muted hover:text-text-secondary'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>

		<!-- Account tab -->
		{#if activeTab === 'account'}
			{#if !profileStore.isLoggedIn}
				<section>
					<h3 class="mb-3 text-[10px] tracking-wider text-text-muted uppercase">Account</h3>
					<p class="mb-3 text-xs text-text-secondary">
						Sign in to sync builds, save favorites, and link your Minecraft account.
					</p>
					<button
						type="button"
						onclick={() => {
							onClose();
							goto('/login');
						}}
						class="cursor-pointer rounded-lg border-0 bg-accent px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/80"
					>
						Sign in
					</button>
				</section>
			{:else}
				<section>
					<h3 class="mb-3 text-[10px] tracking-wider text-text-muted uppercase">Account</h3>
					<div class="flex items-center justify-between gap-3">
						<div class="flex min-w-0 items-center gap-3">
							{#if profileStore.minecraftUsername}
								<img
									src={`https://crafthead.net/helm/${profileStore.minecraftUsername}/36`}
									alt={profileStore.minecraftUsername}
									width="36"
									height="36"
									class="h-9 w-9 shrink-0 rounded border border-border object-cover"
								/>
							{:else if profileStore.avatarUrl}
								<img
									src={profileStore.avatarUrl}
									alt={profileStore.username ?? 'avatar'}
									width="36"
									height="36"
									class="h-9 w-9 shrink-0 rounded-full border border-border object-cover"
								/>
							{:else}
								<div
									class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-sm font-bold text-text-muted"
								>
									{profileStore.username?.[0]?.toUpperCase() ?? '?'}
								</div>
							{/if}
							<div class="min-w-0">
								<div class="truncate text-sm font-semibold text-text-primary">
									{profileStore.username}
								</div>
								<div class="mt-1 flex items-center gap-1.5">
									{#each profileStore.providers as p (p)}
										<span
											class="rounded border border-accent/20 bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
										>
											{PROVIDER_LABELS[p] ?? p}
										</span>
									{/each}
								</div>
							</div>
						</div>
						<button
							type="button"
							onclick={handleLogout}
							class="shrink-0 cursor-pointer rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-text-muted transition-colors hover:border-red-400/30 hover:text-red-400"
						>
							Log out
						</button>
					</div>
				</section>

				{#if unlinkedProviders.length > 0}
					<section>
						<h3 class="mb-3 text-[10px] tracking-wider text-text-muted uppercase">Link Accounts</h3>
						<div class="flex gap-2">
							{#each unlinkedProviders as p (p)}
								<button
									type="button"
									onclick={() => handleLinkProvider(p)}
									disabled={linkingProvider === p}
									class="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-accent/40 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-50"
								>
									{linkingProvider === p ? 'Linking...' : `Link ${PROVIDER_LABELS[p]}`}
								</button>
							{/each}
						</div>
					</section>
				{/if}
			{/if}

			{#if profileStore.isLoggedIn}
				<section>
					<h3 class="mb-3 text-[10px] tracking-wider text-text-muted uppercase">
						Minecraft Account
					</h3>
					{#if profileStore.minecraftUsername}
						<div class="flex items-center justify-between">
							<div class="flex items-center gap-2.5">
								<img
									src={`https://crafthead.net/helm/${profileStore.minecraftUsername}/32`}
									alt={profileStore.minecraftUsername}
									width="32"
									height="32"
									class="h-8 w-8 shrink-0 rounded border border-border object-cover"
								/>
								<div>
									<div class="text-sm font-semibold text-text-primary">
										{profileStore.minecraftUsername}
									</div>
									<div class="mt-0.5 text-xs text-text-muted">Linked Minecraft account</div>
								</div>
							</div>
							<button
								type="button"
								onclick={() => profileStore.syncMinecraftUsername(null)}
								class="cursor-pointer text-xs text-text-muted transition-colors hover:text-red-400"
							>
								Unlink
							</button>
						</div>
					{:else}
						<div>
							<p class="mb-3 text-xs text-text-muted">
								Link your Minecraft account to enable loot pool tracking and aspect progression.
							</p>
							<div class="flex gap-2">
								<input
									type="text"
									bind:value={mcInput}
									onkeydown={(e) => {
										if (e.key === 'Enter') handleLinkMinecraft();
									}}
									placeholder="Minecraft username..."
									class="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
								/>
								<button
									type="button"
									onclick={handleLinkMinecraft}
									disabled={!mcInput.trim()}
									class="shrink-0 cursor-pointer rounded-lg border-0 bg-accent px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-40"
								>
									Link
								</button>
							</div>
						</div>
					{/if}
				</section>
			{/if}
		{/if}

		<!-- Credits tab -->
		{#if activeTab === 'credits'}
			<div class="flex flex-col gap-5">
				<section>
					<h3 class="mb-2 text-[10px] tracking-wider text-text-muted uppercase">Calculations</h3>
					<p class="text-xs leading-relaxed text-text-secondary">
						All damage, EHP, and stat calculations are based on <a
							href="https://wynnbuilder.github.io"
							target="_blank"
							rel="noopener noreferrer"
							class="text-accent hover:underline">WynnBuilder</a
						> by hppeng.
					</p>
				</section>

				<section>
					<h3 class="mb-2 text-[10px] tracking-wider text-text-muted uppercase">Contributors</h3>
					<div class="flex flex-col gap-3">
						<div>
							<a
								href="https://github.com/Teslanator20"
								target="_blank"
								rel="noopener noreferrer"
								class="text-sm font-semibold text-accent hover:underline"
							>
								Teslanator20
							</a>
							<p class="mt-0.5 text-xs leading-relaxed text-text-secondary">Core development.</p>
						</div>
						<div>
							<a
								href="https://github.com/OneNoted"
								target="_blank"
								rel="noopener noreferrer"
								class="text-sm font-semibold text-accent hover:underline"
							>
								OneNoted
							</a>
							<p class="mt-0.5 text-xs leading-relaxed text-text-secondary">
								Visual improvements and bug fixes.
							</p>
						</div>
						<div>
							<span class="text-sm font-semibold text-accent">pat_crafter07</span>
							<p class="mt-0.5 text-xs leading-relaxed text-text-secondary">
								Full SvelteKit rewrite, homepage redesign, player profile and skin renderer.
							</p>
						</div>
					</div>
				</section>
			</div>
		{/if}

		<!-- Changelog tab -->
		{#if activeTab === 'changelog'}
			<div class="flex max-h-[50vh] flex-col gap-4 overflow-y-auto pr-1">
				{#each CHANGELOG as entry (entry.version)}
					<div class="rounded-lg border border-border p-3">
						<div class="mb-2 flex items-baseline justify-between">
							<span class="text-xs font-semibold text-text-primary">v{entry.version}</span>
							<span class="text-[10px] text-text-muted">{entry.date}</span>
						</div>
						<ul class="flex flex-col gap-1">
							{#each entry.changes as change, i (i)}
								<li class="flex gap-1.5 text-xs text-text-secondary">
									<span class="shrink-0 text-text-muted">-</span>
									<span>{change}</span>
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</Modal>
