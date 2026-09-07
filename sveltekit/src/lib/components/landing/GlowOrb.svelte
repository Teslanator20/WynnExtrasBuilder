<script lang="ts">
	let {
		x,
		y,
		size = 600,
		color = 'rgba(5, 150, 105, 0.08)',
		opacity = 1
	}: { x: string; y: string; size?: number; color?: string; opacity?: number } = $props();
</script>

<div
	style="position: absolute; left: {x}; top: {y}; width: {size}px; height: {size}px; border-radius: 50%; background: radial-gradient(circle, {color} 0%, transparent 70%); filter: blur(80px); opacity: {opacity}; pointer-events: none; z-index: 0;"
></div>
