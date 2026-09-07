<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { Snippet } from 'svelte';
	import { portal } from '$lib/actions/portal';
	import { escapeKey } from '$lib/actions/escapeKey';
	import { modalPanel } from '$lib/actions/transitions';

	type Size = 'sm' | 'md' | 'lg' | 'xl';

	const sizeClasses: Record<Size, string> = {
		sm: 'max-w-md',
		md: 'max-w-lg',
		lg: 'max-w-2xl',
		xl: 'max-w-4xl'
	};

	let {
		isOpen,
		onClose,
		children,
		title,
		size = 'md'
	}: {
		isOpen: boolean;
		onClose: () => void;
		children: Snippet;
		title?: string;
		size?: Size;
	} = $props();
</script>

{#if isOpen}
	<!-- Portalled to document.body so the modal escapes any transform-based stacking
	     context created by parent Panels / transitioned wrappers. -->
	<div
		use:portal
		class="fixed inset-0 flex items-center justify-center p-4"
		style="z-index: var(--z-modal);"
		transition:fade={{ duration: 200 }}
		use:escapeKey={onClose}
	>
		<!-- Backdrop -->
		<div
			class="absolute inset-0 bg-black/60 backdrop-blur-sm"
			onclick={onClose}
			role="presentation"
			transition:fade
		></div>

		<!-- Modal -->
		<div
			class="relative panel-overlay rounded-xl w-full {sizeClasses[size]} max-h-[85vh] overflow-y-auto"
			transition:modalPanel
			onclick={(e) => e.stopPropagation()}
			role="dialog"
			aria-modal="true"
			tabindex="-1"
		>
			{#if title}
				<div class="flex items-center justify-between px-6 py-4 border-b border-border">
					<h2 class="text-lg font-semibold text-text-primary">{title}</h2>
					<button
						type="button"
						onclick={onClose}
						class="text-text-muted hover:text-text-primary transition-colors duration-150 cursor-pointer p-1 -mr-1"
						aria-label="Close"
					>
						<svg
							width="18"
							height="18"
							viewBox="0 0 18 18"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
						>
							<line x1="4" y1="4" x2="14" y2="14" />
							<line x1="14" y1="4" x2="4" y2="14" />
						</svg>
					</button>
				</div>
			{:else}
				<button
					type="button"
					onclick={onClose}
					class="absolute top-4 right-4 text-text-muted hover:text-text-primary transition-colors duration-150 cursor-pointer p-1 z-10"
					aria-label="Close"
				>
					<svg
						width="18"
						height="18"
						viewBox="0 0 18 18"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
					>
						<line x1="4" y1="4" x2="14" y2="14" />
						<line x1="14" y1="4" x2="4" y2="14" />
					</svg>
				</button>
			{/if}

			<div class="p-6">
				{@render children()}
			</div>
		</div>
	</div>
{/if}
