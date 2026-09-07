<script lang="ts">
	import type { Snippet } from 'svelte';
	import { revealOnView } from '$lib/actions/revealOnView';

	let {
		label,
		title,
		subtitle,
		ctaText,
		ctaLink,
		secondCtaText,
		secondCtaHref,
		reverse = false,
		accentColor = '#34D399',
		mockup,
		dimBg = false
	}: {
		label?: string;
		title: string;
		subtitle: string;
		ctaText: string;
		ctaLink: string;
		secondCtaText?: string;
		secondCtaHref?: string;
		reverse?: boolean;
		accentColor?: string;
		mockup: Snippet;
		dimBg?: boolean;
	} = $props();
</script>

<section
	class={dimBg ? 'feature-dim-bg' : undefined}
	style="position: relative; z-index: 1; background: {dimBg ? 'var(--color-surface)' : 'transparent'};"
>
	<div
		class="max-w-[1600px] mx-auto px-4 md:px-8 py-20 md:py-36 grid grid-cols-1 items-center gap-12 lg:gap-24 {reverse
			? 'lg:grid-cols-[1.5fr_1fr]'
			: 'lg:grid-cols-[1fr_1.5fr]'}"
	>
		<!-- Text column -->
		<div class={reverse ? 'lg:order-2' : 'lg:order-1'}>
			{#if label}
				<div
					use:revealOnView={{ y: 20, duration: 550 }}
					style="font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: {accentColor}; border: 1px solid {accentColor}33; border-radius: 9999px; padding: 4px 12px; display: inline-block; margin-bottom: 20px;"
				>
					{label}
				</div>
			{/if}

			<h2
				use:revealOnView={{ y: 20, duration: 550, delay: 100 }}
				class="feature-heading font-pixel font-semibold leading-tight"
				style="font-size: clamp(2rem, 3.5vw, 3rem); margin-bottom: 20px;"
			>
				{title}
			</h2>

			<p
				use:revealOnView={{ y: 20, duration: 550, delay: 200 }}
				class="feature-body leading-relaxed"
				style="font-size: 1.05rem; margin-bottom: 36px; max-width: 58ch;"
			>
				{subtitle}
			</p>

			<div
				use:revealOnView={{ y: 20, duration: 550, delay: 300 }}
				style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;"
			>
				<div class="cta-lift" style="display: inline-block; border-radius: 8px;">
					<a
						href={ctaLink}
						style="display: inline-flex; align-items: center; gap: 8px; background: var(--color-accent); color: var(--color-on-accent); font-weight: 600; font-size: 0.9rem; border-radius: 8px; padding: 12px 28px; text-decoration: none;"
					>
						{ctaText}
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
				{#if secondCtaText && secondCtaHref}
					<div class="cta-lift-plain" style="display: inline-block; border-radius: 8px;">
						<a
							href={secondCtaHref}
							target="_blank"
							rel="noopener noreferrer"
							style="display: inline-flex; align-items: center; gap: 8px; background: transparent; border: 1px solid var(--color-border-strong); color: var(--color-text-primary); font-weight: 600; font-size: 0.9rem; border-radius: 8px; padding: 12px 28px; text-decoration: none;"
						>
							{secondCtaText}
						</a>
					</div>
				{/if}
			</div>
		</div>

		<!-- Mockup column -->
		<div class={reverse ? 'lg:order-1' : 'lg:order-2'}>
			<div
				use:revealOnView={{ y: 24, duration: 750, margin: '-80px' }}
				class="feature-mockup-card feature-mockup-hover"
				style="border-radius: 16px; overflow: hidden; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35); transform-origin: center; rotate: 2deg;"
			>
				{@render mockup()}
			</div>
		</div>
	</div>
</section>

<style>
	.cta-lift {
		transition:
			transform 0.2s,
			box-shadow 0.2s;
	}
	.cta-lift:hover {
		transform: translateY(-3px);
		box-shadow: 0 14px 36px rgba(0, 0, 0, 0.4);
	}
	.cta-lift-plain {
		transition: transform 0.2s;
	}
	.cta-lift-plain:hover {
		transform: translateY(-3px);
	}
	.feature-mockup-hover {
		transition: transform 0.45s cubic-bezier(0.25, 0.1, 0.25, 1);
	}
	.feature-mockup-hover:hover {
		rotate: 0deg;
		transform: translateY(-8px) scale(1.015);
	}
</style>
