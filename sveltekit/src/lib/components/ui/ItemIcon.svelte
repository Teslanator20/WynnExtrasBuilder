<script lang="ts">
	import type { Item, ItemType } from '$lib/data/items';
	import {
		getNavigatorConnection,
		resolveItemIconCandidates,
		shouldDisableRemoteItemIcons
	} from '$lib/utils/itemIcons';

	interface LoadedIcon {
		src: string;
		pixelated: boolean;
		index: number;
	}

	let {
		item = null,
		itemType,
		class: className = 'w-4 h-4',
		alt = '',
		title,
		includeFallback = true
	}: {
		item?: Pick<Item, 'type' | 'icon'> | null;
		itemType?: ItemType;
		class?: string;
		alt?: string;
		title?: string;
		includeFallback?: boolean;
	} = $props();

	const BROKEN_ICON_URLS = new Set<string>();

	const normalizedItem = $derived.by((): Pick<Item, 'type' | 'icon'> | null => {
		if (item) return item;
		if (!itemType) return null;
		return { type: itemType, icon: undefined };
	});

	const disableRemote = $derived(shouldDisableRemoteItemIcons(getNavigatorConnection()));

	const candidates = $derived.by(() => {
		if (!normalizedItem) return [];
		return resolveItemIconCandidates(normalizedItem, { disableRemote, includeFallback });
	});

	let candidateIndex = $state(0);
	let loaded = $state<LoadedIcon | null>(null);

	// Reset loading state whenever the candidate list itself changes
	$effect(() => {
		void candidates.map((c) => c.src).join('|');
		candidateIndex = 0;
		loaded = null;
	});

	$effect(() => {
		if (!candidates.length) return;
		if (loaded) return;

		let nextIndex = candidateIndex;
		while (nextIndex < candidates.length && BROKEN_ICON_URLS.has(candidates[nextIndex].src)) {
			nextIndex += 1;
		}

		if (nextIndex >= candidates.length) return;
		if (nextIndex !== candidateIndex) {
			queueMicrotask(() => (candidateIndex = nextIndex));
			return;
		}

		const candidate = candidates[nextIndex];
		const image = new Image();
		let canceled = false;

		const fail = () => {
			BROKEN_ICON_URLS.add(candidate.src);
			if (canceled) return;
			loaded = null;
			candidateIndex = nextIndex + 1;
		};

		image.onerror = fail;
		image.onload = () => {
			Promise.resolve(image.decode?.())
				.catch(() => undefined)
				.finally(() => {
					if (canceled) return;
					loaded = { src: candidate.src, pixelated: candidate.pixelated, index: nextIndex };
				});
		};
		image.src = candidate.src;

		return () => {
			canceled = true;
			image.onerror = null;
			image.onload = null;
		};
	});
</script>

{#if loaded}
	<img
		src={loaded.src}
		{alt}
		{title}
		loading="lazy"
		decoding="async"
		class="{className}{loaded.pixelated ? ' item-icon-pixel' : ''}"
		onerror={() => {
			if (!loaded) return;
			BROKEN_ICON_URLS.add(loaded.src);
			candidateIndex = loaded.index + 1;
			loaded = null;
		}}
	/>
{/if}
