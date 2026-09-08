<script lang="ts">
	import { CONNECTOR_ATLAS, CONNECTOR_TILE, drawAtlas, connAtlasImg } from './atreeCanvas';

	let { type, highlight }: { type: string; highlight: string } = $props();

	let canvasEl: HTMLCanvasElement | undefined;

	$effect(() => {
		if (!canvasEl) return;
		const atlas = CONNECTOR_ATLAS[type];
		if (!atlas) return;
		const pos = atlas[highlight] ?? atlas['0000'];
		if (!pos) return;
		drawAtlas(canvasEl, connAtlasImg, pos, CONNECTOR_TILE);
	});
</script>

<canvas
	bind:this={canvasEl}
	width={CONNECTOR_TILE}
	height={CONNECTOR_TILE}
	style="width: 112.5%; height: 112.5%; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); image-rendering: pixelated; pointer-events: none;"
></canvas>
