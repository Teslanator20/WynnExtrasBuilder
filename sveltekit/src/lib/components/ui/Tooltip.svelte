<script lang="ts">
	import { fly } from 'svelte/transition';
	import type { Snippet } from 'svelte';
	import { portal } from '$lib/actions/portal';

	type Position = 'top' | 'bottom' | 'left' | 'right';

	const OFFSET = 8;

	let {
		children,
		content,
		position = 'top',
		wrapperClassName = 'inline-flex'
	}: {
		children: Snippet;
		content: Snippet;
		position?: Position;
		wrapperClassName?: string;
	} = $props();

	let visible = $state(false);
	let coords = $state({ x: 0, y: 0 });
	let triggerEl: HTMLDivElement | undefined;
	let timeoutId: ReturnType<typeof setTimeout> | undefined;

	function updatePosition() {
		if (!triggerEl) return;
		const rect = triggerEl.getBoundingClientRect();
		const cx = rect.left + rect.width / 2;
		const cy = rect.top + rect.height / 2;

		switch (position) {
			case 'top':
				coords = { x: cx, y: rect.top - OFFSET };
				break;
			case 'bottom':
				coords = { x: cx, y: rect.bottom + OFFSET };
				break;
			case 'left':
				coords = { x: rect.left - OFFSET, y: cy };
				break;
			case 'right':
				coords = { x: rect.right + OFFSET, y: cy };
				break;
		}
	}

	function handleMouseEnter() {
		timeoutId = setTimeout(() => {
			updatePosition();
			visible = true;
		}, 200);
	}

	function handleMouseLeave() {
		if (timeoutId) clearTimeout(timeoutId);
		visible = false;
	}

	$effect(() => {
		return () => {
			if (timeoutId) clearTimeout(timeoutId);
		};
	});

	const flyOffset = $derived(
		{
			top: { x: 0, y: 4 },
			bottom: { x: 0, y: -4 },
			left: { x: 4, y: 0 },
			right: { x: -4, y: 0 }
		}[position]
	);

	const positionStyle = $derived.by(() => {
		switch (position) {
			case 'top':
				return `left: ${coords.x}px; top: ${coords.y}px; transform: translateX(-50%) translateY(-100%);`;
			case 'bottom':
				return `left: ${coords.x}px; top: ${coords.y}px; transform: translateX(-50%);`;
			case 'left':
				return `left: ${coords.x}px; top: ${coords.y}px; transform: translateX(-100%) translateY(-50%);`;
			case 'right':
				return `left: ${coords.x}px; top: ${coords.y}px; transform: translateY(-50%);`;
		}
	});

	const arrowStyle = $derived.by(() => {
		switch (position) {
			case 'top':
				return 'bottom: -4px; left: 50%; transform: translateX(-50%) rotate(45deg);';
			case 'bottom':
				return 'top: -4px; left: 50%; transform: translateX(-50%) rotate(45deg);';
			case 'left':
				return 'right: -4px; top: 50%; transform: translateY(-50%) rotate(45deg);';
			case 'right':
				return 'left: -4px; top: 50%; transform: translateY(-50%) rotate(45deg);';
		}
	});
</script>

<div
	bind:this={triggerEl}
	onmouseenter={handleMouseEnter}
	onmouseleave={handleMouseLeave}
	class={wrapperClassName}
>
	{@render children()}
</div>

{#if visible}
	<div use:portal style="position: fixed; z-index: var(--z-tooltip); {positionStyle}">
		<div transition:fly={{ ...flyOffset, duration: 150 }}>
			<div
				class="relative rounded-lg px-3 py-2 text-sm text-text-primary"
				style="background: var(--tooltip-bg); border: 1px solid var(--tooltip-border); box-shadow: var(--color-tooltip-shadow);"
			>
				{@render content()}
				<div
					style="position: absolute; width: 8px; height: 8px; background: var(--tooltip-bg); border: 1px solid var(--tooltip-border); {arrowStyle}"
				></div>
			</div>
		</div>
	</div>
{/if}
