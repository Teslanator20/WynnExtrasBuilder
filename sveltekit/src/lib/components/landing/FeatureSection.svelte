<script lang="ts">
	import type { Snippet } from 'svelte';
	import { revealOnView } from '$lib/actions/revealOnView';
	import Button from '$lib/components/ui/Button.svelte';

	let {
		kicker,
		title,
		subtitle,
		ctaText,
		ctaLink,
		secondCtaText,
		secondCtaHref,
		reverse = false,
		mockup,
		dimBg = false
	}: {
		kicker?: string;
		title: string;
		subtitle: string;
		ctaText: string;
		ctaLink: string;
		secondCtaText?: string;
		secondCtaHref?: string;
		reverse?: boolean;
		mockup: Snippet;
		dimBg?: boolean;
	} = $props();
</script>

<section
	class={dimBg ? 'feature-dim-bg' : undefined}
	style="position: relative; z-index: 1; background: {dimBg
		? 'var(--color-surface)'
		: 'transparent'};"
>
	<div
		class="mx-auto grid max-w-[1600px] grid-cols-1 items-center gap-12 px-4 py-20 md:px-8 md:py-36 lg:gap-24 {reverse
			? 'lg:grid-cols-[1.5fr_1fr]'
			: 'lg:grid-cols-[1fr_1.5fr]'}"
	>
		<!-- Text column -->
		<div class={reverse ? 'lg:order-2' : 'lg:order-1'}>
			{#if kicker}
				<span use:revealOnView={{ y: 14, duration: 450, delay: 40 }} class="section-kicker">{kicker}</span>
			{/if}
			<h2
				use:revealOnView={{ y: 20, duration: 550, delay: 100 }}
				class="feature-heading font-pixel leading-tight font-semibold"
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
				<Button as="a" href={ctaLink} size="lg" class="cta-lift">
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
				</Button>
				{#if secondCtaText && secondCtaHref}
					<Button
						as="a"
						href={secondCtaHref}
						target="_blank"
						rel="noopener noreferrer"
						size="lg"
						variant="secondary"
						class="cta-lift-plain"
					>
						{secondCtaText}
					</Button>
				{/if}
			</div>
		</div>

		<!-- Mockup column -->
		<div class={reverse ? 'lg:order-1' : 'lg:order-2'}>
			<div
				use:revealOnView={{ y: 24, duration: 750, margin: '-80px' }}
				class="feature-mockup-card feature-mockup-hover"
				style="border-radius: 16px; overflow: hidden;"
			>
				{@render mockup()}
			</div>
		</div>
	</div>
</section>

<style>
	.feature-mockup-hover {
		transition: translate var(--dur-slow) var(--ease-out-soft);
	}
	.feature-mockup-hover:hover {
		translate: 0 -6px;
	}
</style>
