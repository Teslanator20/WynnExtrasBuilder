<script lang="ts">
	import { page } from '$app/stores';
	import { browser } from '$app/environment';
	import * as Sentry from '@sentry/sveltekit';
	import type { Session } from '@supabase/supabase-js';
	import './layout.css';
	import PageLayout from '$lib/components/layout/PageLayout.svelte';
	import ErrorFallback from '$lib/components/ui/ErrorFallback.svelte';
	import { supabase } from '$lib/supabase';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import { setDataSourceContext } from '$lib/stores/dataSourceContext.svelte';
	import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';

	let { children } = $props();

	const isLegacy = $derived($page.url.pathname.startsWith('/legacy'));
	const dataSourceBox = setDataSourceContext(isLegacy ? 'legacy' : 'production');
	$effect(() => {
		dataSourceBox.current = isLegacy ? 'legacy' : 'production';
	});

	function handleError(error: unknown) {
		Sentry.captureException(error);
		console.error('[ErrorBoundary]', error);
	}

	function notifyLogin(session: Session, isNewUser: boolean) {
		try {
			const user = session.user;
			const meta = user.user_metadata ?? {};
			const provider = (user.app_metadata?.provider as string) ?? 'unknown';
			const username =
				meta.full_name || meta.name || meta.preferred_username || user.email || 'Anonymous';
			fetch(`${PUBLIC_SUPABASE_URL}/functions/v1/notify-login`, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${session.access_token}`,
					apikey: PUBLIC_SUPABASE_ANON_KEY,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ username, provider, isNewUser, avatar: meta.avatar_url })
			}).catch(() => {});
		} catch {
			/* fire-and-forget */
		}
	}

	$effect(() => {
		if (!browser) return;

		const {
			data: { subscription }
		} = supabase.auth.onAuthStateChange((event, session) => {
			if (
				session &&
				(event === 'SIGNED_IN' ||
					event === 'TOKEN_REFRESHED' ||
					event === 'INITIAL_SESSION' ||
					event === 'USER_UPDATED')
			) {
				profileStore.setFromSession(session);
				if (event === 'SIGNED_IN') {
					const created = new Date(session.user.created_at).getTime();
					const isNewUser = Date.now() - created < 60_000;
					notifyLogin(session, isNewUser);
				}
			}
			if (event === 'SIGNED_OUT') {
				// Reset fields directly (not profileStore.logout(), which itself calls
				// supabase.auth.signOut() — that would be redundant/circular here).
				profileStore.userId = null;
				profileStore.username = null;
				profileStore.avatarUrl = null;
				profileStore.isLoggedIn = false;
				profileStore.provider = null;
				profileStore.providers = [];
				profileStore.minecraftUsername = null;
				profileStore.libraryPublic = false;
				profileStore.shareAspects = true;
			}
		});

		supabase.auth.getSession().then(({ data: { session } }) => {
			if (session) profileStore.setFromSession(session);
		});

		return () => subscription.unsubscribe();
	});

	// Auto-dismiss save errors after 5 seconds
	$effect(() => {
		if (!favoritesStore.saveError) return;
		const t = setTimeout(() => favoritesStore.clearSaveError(), 5000);
		return () => clearTimeout(t);
	});
</script>

<svelte:boundary onerror={handleError}>
	<PageLayout {isLegacy}>
		{#if favoritesStore.saveError}
			<div
				class="panel-overlay fixed bottom-6 left-1/2 z-50 -translate-x-1/2 cursor-pointer rounded-lg px-5 py-3 text-sm text-red-400 shadow-raised"
				onclick={() => favoritesStore.clearSaveError()}
				role="button"
				tabindex="0"
				onkeydown={(e) => {
					if (e.key === 'Enter' || e.key === ' ') favoritesStore.clearSaveError();
				}}
			>
				{favoritesStore.saveError}
			</div>
		{/if}
		{@render children()}
	</PageLayout>

	{#snippet failed(error, reset)}
		<ErrorFallback {error} {reset} />
	{/snippet}
</svelte:boundary>
