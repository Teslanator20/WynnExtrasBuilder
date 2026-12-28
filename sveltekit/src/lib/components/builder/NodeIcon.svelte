<script lang="ts">
	import { ATLAS_COLS, NODE_TILE, drawAtlas, nodeAtlasImg, type NodeStatus } from './atreeCanvas';

	let { icon, status }: { icon: string; status: NodeStatus } = $props();

	let canvasEl: HTMLCanvasElement | undefined;

	$effect(() => {
		if (!canvasEl) return;
		const col = ATLAS_COLS[icon] ?? 0;
		const row = status === 'active' ? 2 : status === 'available' ? 1 : 0;
		drawAtlas(canvasEl, nodeAtlasImg, [col, row], NODE_TILE);
	});
</script>

<canvas
	bind:this={canvasEl}
	width={NODE_TILE}
	height={NODE_TILE}
	style="width: 200%; height: 200%; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); image-rendering: pixelated; z-index: 1; pointer-events: none;"
></canvas>
