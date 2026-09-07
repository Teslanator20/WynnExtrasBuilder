// Svelte 5 rune store for auth/profile state (ported from Zustand profileStore)

import type { Session } from '@supabase/supabase-js';
import { supabase, fetchProfile, upsertProfile } from '../supabase';
import { favoritesStore } from './favoritesStore.svelte';
import { persisted } from './persisted.svelte';

interface PersistedProfileState {
	userId: string | null;
	username: string | null;
	avatarUrl: string | null;
	isLoggedIn: boolean;
	provider: string | null;
	providers: string[];
	minecraftUsername: string | null;
	libraryPublic: boolean;
	shareAspects: boolean;
}

class ProfileStore {
	userId = $state<string | null>(null);
	username = $state<string | null>(null);
	avatarUrl = $state<string | null>(null);
	isLoggedIn = $state(false);
	provider = $state<string | null>(null);
	providers = $state<string[]>([]);
	minecraftUsername = $state<string | null>(null);
	libraryPublic = $state(false);
	shareAspects = $state(true);

	constructor() {
		persisted<PersistedProfileState>(
			'wynnextras-profile',
			2,
			() => ({
				userId: this.userId,
				username: this.username,
				avatarUrl: this.avatarUrl,
				isLoggedIn: this.isLoggedIn,
				provider: this.provider,
				providers: this.providers,
				minecraftUsername: this.minecraftUsername,
				libraryPublic: this.libraryPublic,
				shareAspects: this.shareAspects
			}),
			(state) => {
				this.userId = state.userId;
				this.username = state.username;
				this.avatarUrl = state.avatarUrl;
				this.isLoggedIn = state.isLoggedIn;
				this.provider = state.provider;
				this.providers = state.providers;
				this.minecraftUsername = state.minecraftUsername;
				this.libraryPublic = state.libraryPublic;
				this.shareAspects = state.shareAspects;
			},
			(state) =>
				({
					...state,
					providers: state.providers ?? (state.provider ? [state.provider] : [])
				}) as PersistedProfileState
		);
	}

	async setFromSession(session: Session) {
		const user = session.user;
		const meta = user.user_metadata ?? {};
		const appProviders = user.app_metadata?.providers as string[] | undefined;
		const primary = (user.app_metadata?.provider as string | undefined) ?? null;

		this.userId = user.id;
		this.username =
			(meta.full_name as string | undefined) ??
			(meta.name as string | undefined) ??
			(meta.email as string | undefined) ??
			null;
		this.avatarUrl = (meta.avatar_url as string | undefined) ?? null;
		this.isLoggedIn = true;
		this.provider = primary;
		this.providers = appProviders?.length ? [...new Set(appProviders)] : primary ? [primary] : [];

		let profile = await fetchProfile(user.id);
		if (!profile) {
			await upsertProfile(user.id, {
				display_name: (meta.full_name as string | undefined) ?? null,
				library_public: false,
				share_aspects: true
			});
			profile = await fetchProfile(user.id);
		}
		if (profile) {
			this.minecraftUsername = profile.minecraft_username;
			this.libraryPublic = profile.library_public;
			this.shareAspects = profile.share_aspects;
		}

		await favoritesStore.syncFromSupabase(user.id);
	}

	logout() {
		supabase.auth.signOut();
		this.userId = null;
		this.username = null;
		this.avatarUrl = null;
		this.isLoggedIn = false;
		this.provider = null;
		this.providers = [];
		this.minecraftUsername = null;
		this.libraryPublic = false;
		this.shareAspects = true;
	}

	async syncMinecraftUsername(mc: string | null) {
		this.minecraftUsername = mc;
		if (this.userId) await upsertProfile(this.userId, { minecraft_username: mc });
	}

	setLibraryPublic(v: boolean) {
		this.libraryPublic = v;
		if (this.userId) upsertProfile(this.userId, { library_public: v });
	}

	setShareAspects(v: boolean) {
		this.shareAspects = v;
		if (this.userId) upsertProfile(this.userId, { share_aspects: v });
	}
}

export const profileStore = new ProfileStore();
