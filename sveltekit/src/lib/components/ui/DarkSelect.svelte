<script lang="ts">
	import { portal } from '$lib/actions/portal';

	export interface DarkSelectOption {
		value: string;
		label: string;
		color?: string;
	}

	export interface DarkSelectGroup {
		label: string;
		options: DarkSelectOption[];
	}

	let {
		value,
		onChange,
		options,
		groups,
		placeholder,
		class: className = '',
		triggerStyle = ''
	}: {
		value: string;
		onChange: (v: string) => void;
		options?: DarkSelectOption[];
		groups?: DarkSelectGroup[];
		placeholder?: string;
		class?: string;
		triggerStyle?: string;
	} = $props();

	let open = $state(false);
	let dropdownStyle = $state('');
	let rootEl: HTMLDivElement | undefined;
	let buttonEl: HTMLButtonElement | undefined;
	let dropdownEl: HTMLDivElement | undefined;

	const allOptions = $derived(options ?? groups?.flatMap((g) => g.options) ?? []);
	const selected = $derived(allOptions.find((o) => o.value === value));

	function handlePointerDown(e: PointerEvent) {
		const target = e.target as Node;
		if (rootEl && !rootEl.contains(target) && dropdownEl && !dropdownEl.contains(target)) {
			open = false;
		}
	}

	$effect(() => {
		if (!open) return;
		document.addEventListener('pointerdown', handlePointerDown);
		return () => document.removeEventListener('pointerdown', handlePointerDown);
	});

	function handleOpen() {
		if (!open && buttonEl) {
			const rect = buttonEl.getBoundingClientRect();
			const maxRight = window.innerWidth - 8;
			const left = Math.min(rect.left, maxRight - Math.max(rect.width, 180));
			dropdownStyle = `position: fixed; top: ${rect.bottom + 4}px; left: ${left}px; min-width: ${rect.width}px; max-width: ${Math.min(320, maxRight - left)}px; z-index: var(--z-dropdown);`;
		}
		open = !open;
	}

	function select(v: string) {
		onChange(v);
		open = false;
	}
</script>

<div bind:this={rootEl} class="relative {className}">
	<button
		bind:this={buttonEl}
		type="button"
		onclick={handleOpen}
		class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-surface px-2 py-1.5 text-xs transition-colors outline-none focus-visible:shadow-[var(--shadow-focus)] {open
			? 'border-accent/60'
			: 'border-border hover:border-accent/40'}"
		style={triggerStyle}
	>
		<span
			style="color: {selected?.color ??
				(selected ? 'var(--color-text-primary)' : 'var(--color-text-muted)')};"
		>
			{selected?.label ?? placeholder ?? ''}
		</span>
		<svg
			width="10"
			height="6"
			viewBox="0 0 10 6"
			fill="none"
			class="shrink-0 text-text-muted transition-transform duration-150 {open ? 'rotate-180' : ''}"
		>
			<path
				d="M1 1l4 4 4-4"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
	</button>

	{#if open}
		<div
			use:portal
			bind:this={dropdownEl}
			class="max-h-60 overflow-hidden overflow-y-auto rounded-lg border border-border shadow-xl"
			style="{dropdownStyle} background: var(--dropdown-bg);"
		>
			{#if placeholder !== undefined}
				<button
					type="button"
					onclick={() => select('')}
					class="w-full cursor-pointer px-3 py-1.5 text-left text-xs transition-colors {!value
						? 'bg-accent/20 text-accent'
						: 'text-text-muted hover:bg-white/5 hover:text-text-primary'}"
				>
					{placeholder}
				</button>
			{/if}
			{#if groups}
				{#each groups as group, gi (group.label)}
					<div>
						{#if gi > 0}
							<div class="my-0.5 border-t border-white/[0.06]"></div>
						{/if}
						<div class="px-3 py-1 text-[9px] tracking-wider text-text-dim uppercase">
							{group.label}
						</div>
						{#each group.options as o (o.value)}
							<button
								type="button"
								onclick={() => select(o.value)}
								class="w-full cursor-pointer px-3 py-1.5 text-left text-xs transition-colors {value ===
								o.value
									? 'bg-accent/20'
									: 'hover:bg-white/5'}"
								style="color: {value === o.value
									? 'var(--color-accent)'
									: (o.color ?? 'var(--color-text-secondary)')};"
							>
								{o.label}
							</button>
						{/each}
					</div>
				{/each}
			{:else}
				{#each options ?? [] as o (o.value)}
					<button
						type="button"
						onclick={() => select(o.value)}
						class="w-full cursor-pointer px-3 py-1.5 text-left text-xs transition-colors {value ===
						o.value
							? 'bg-accent/20'
							: 'hover:bg-white/5'}"
						style="color: {value === o.value
							? 'var(--color-accent)'
							: (o.color ?? 'var(--color-text-secondary)')};"
					>
						{o.label}
					</button>
				{/each}
			{/if}
		</div>
	{/if}
</div>
