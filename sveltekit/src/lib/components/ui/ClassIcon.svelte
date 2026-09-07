<script lang="ts">
	import type { ClassType } from '$lib/data/items';

	const CLASS_IMAGES: Record<ClassType, string> = {
		warrior: '/media/classes/class_warrior.png',
		archer: '/media/classes/class_archer.png',
		mage: '/media/classes/class_mage.png',
		assassin: '/media/classes/class_assassin.png',
		shaman: '/media/classes/class_shaman.png'
	};

	let {
		classType,
		size = 20,
		class: className = ''
	}: { classType: ClassType; size?: number; class?: string } = $props();

	// PNGs have ~22% transparent padding at the top; crop it by rendering the image
	// taller inside an overflow:hidden container aligned to the bottom.
	const imgHeight = $derived(Math.round(size * 1.28));
</script>

<div
	class={className}
	style="width: {size}px; height: {size}px; overflow: hidden; display: flex; align-items: flex-end; flex-shrink: 0;"
>
	<img
		src={CLASS_IMAGES[classType]}
		alt={classType}
		width={size}
		height={imgHeight}
		style="image-rendering: pixelated; object-fit: contain; object-position: bottom; flex-shrink: 0;"
	/>
</div>
