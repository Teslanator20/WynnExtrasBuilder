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
		<div class="flex gap-1 bg-surface/50 rounded-lg p-0.5">
			{#each tabs as tab (tab.key)}
				<button
					type="button"
					onclick={() => (activeTab = tab.key)}
					class="flex-1 text-xs font-medium py-1.5 rounded-md transition-all cursor-pointer {activeTab ===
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
					<h3 class="text-[10px] text-text-muted uppercase tracking-wider mb-3">Account</h3>
					<p class="text-xs text-text-secondary mb-3">
						Sign in to sync builds, save favorites, and link your Minecraft account.
					</p>
					<button
						type="button"
						onclick={() => {
							onClose();
							goto('/login');
						}}
						class="px-4 py-1.5 rounded-lg text-xs font-medium bg-accent border-0 text-white hover:bg-accent/80 transition-colors cursor-pointer"
					>
						Sign in
					</button>
				</section>
			{:else}
				<section>
					<h3 class="text-[10px] text-text-muted uppercase tracking-wider mb-3">Account</h3>
					<div class="flex items-center justify-between gap-3">
						<div class="flex items-center gap-3 min-w-0">
							{#if profileStore.minecraftUsername}
								<img
									src={`https://crafthead.net/helm/${profileStore.minecraftUsername}/36`}
									alt={profileStore.minecraftUsername}
									class="w-9 h-9 rounded object-cover shrink-0 border border-border"
								/>
							{:else if profileStore.avatarUrl}
								<img
									src={profileStore.avatarUrl}
									alt={profileStore.username ?? 'avatar'}
									class="w-9 h-9 rounded-full object-cover shrink-0 border border-border"
								/>
							{:else}
								<div
									class="w-9 h-9 rounded-full bg-surface border border-border flex items-center justify-center shrink-0 text-text-muted text-sm font-bold"
								>
									{profileStore.username?.[0]?.toUpperCase() ?? '?'}
								</div>
							{/if}
							<div class="min-w-0">
								<div class="text-sm font-semibold text-text-primary truncate">
									{profileStore.username}
								</div>
								<div class="flex items-center gap-1.5 mt-1">
									{#each profileStore.providers as p (p)}
										<span
											class="text-[10px] font-medium px-1.5 py-0.5 rounded bg-accent/15 text-accent border border-accent/20"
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
							class="text-xs text-text-muted hover:text-red-400 bg-surface border border-border hover:border-red-400/30 rounded-full px-3 py-1.5 transition-all cursor-pointer shrink-0"
						>
							Log out
						</button>
					</div>
				</section>

				{#if unlinkedProviders.length > 0}
					<section>
						<h3 class="text-[10px] text-text-muted uppercase tracking-wider mb-3">Link Accounts</h3>
						<div class="flex gap-2">
							{#each unlinkedProviders as p (p)}
								<button
									type="button"
									onclick={() => handleLinkProvider(p)}
									disabled={linkingProvider === p}
									class="text-xs font-medium px-3 py-1.5 rounded-lg bg-surface border border-border hover:border-accent/40 text-text-secondary hover:text-text-primary transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
					<h3 class="text-[10px] text-text-muted uppercase tracking-wider mb-3">
						Minecraft Account
					</h3>
					{#if profileStore.minecraftUsername}
						<div class="flex items-center justify-between">
							<div class="flex items-center gap-2.5">
								<img
									src={`https://crafthead.net/helm/${profileStore.minecraftUsername}/32`}
									alt={profileStore.minecraftUsername}
									class="w-8 h-8 rounded object-cover border border-border shrink-0"
								/>
								<div>
									<div class="text-sm font-semibold text-text-primary">
										{profileStore.minecraftUsername}
									</div>
									<div class="text-xs text-text-muted mt-0.5">Linked Minecraft account</div>
								</div>
							</div>
							<button
								type="button"
								onclick={() => profileStore.syncMinecraftUsername(null)}
								class="text-xs text-text-muted hover:text-red-400 transition-colors cursor-pointer"
							>
								Unlink
							</button>
						</div>
					{:else}
						<div>
							<p class="text-xs text-text-muted mb-3">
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
									class="flex-1 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] transition-all placeholder-text-muted"
								/>
								<button
									type="button"
									onclick={handleLinkMinecraft}
									disabled={!mcInput.trim()}
									class="px-4 py-1.5 rounded-lg text-xs font-medium bg-accent border-0 text-white hover:bg-accent/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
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
					<h3 class="text-[10px] text-text-muted uppercase tracking-wider mb-2">Calculations</h3>
					<p class="text-xs text-text-secondary leading-relaxed">
						All damage, EHP, and stat calculations are based on <a
							href="https://wynnbuilder.github.io"
							target="_blank"
							rel="noopener noreferrer"
							class="text-accent hover:underline">WynnBuilder</a
						> by hppeng.
					</p>
				</section>

				<section>
					<h3 class="text-[10px] text-text-muted uppercase tracking-wider mb-2">Contributors</h3>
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
							<p class="text-xs text-text-secondary mt-0.5 leading-relaxed">Core development.</p>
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
							<p class="text-xs text-text-secondary mt-0.5 leading-relaxed">
								Visual improvements and bug fixes.
							</p>
						</div>
					</div>
				</section>
			</div>
		{/if}

		<!-- Changelog tab -->
		{#if activeTab === 'changelog'}
			<div class="flex flex-col gap-4 max-h-[50vh] overflow-y-auto pr-1">
				{#each CHANGELOG as entry (entry.version)}
					<div class="border border-border rounded-lg p-3">
						<div class="flex items-baseline justify-between mb-2">
							<span class="text-xs font-semibold text-text-primary">v{entry.version}</span>
							<span class="text-[10px] text-text-muted">{entry.date}</span>
						</div>
						<ul class="flex flex-col gap-1">
							{#each entry.changes as change, i (i)}
								<li class="text-xs text-text-secondary flex gap-1.5">
									<span class="text-text-muted shrink-0">-</span>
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
