// Shared canvas-atlas drawing helpers + constants for AbilityTree.svelte,
// NodeIcon.svelte, and ConnectorTile.svelte. Ported verbatim from AbilityTree.tsx's
// module-level helpers (image cache, atlas position tables, connector routing).

import type { AbilityNode } from '$lib/data/atree';
import { sanitizeGameHtml } from '$lib/utils/sanitize';

export const COLS = 9;
export const NODE_TILE = 32;
export const CONNECTOR_TILE = 18;

export const ATLAS_COLS: Record<string, number> = {
	node_0: 0,
	node_1: 1,
	node_2: 2,
	node_3: 4,
	node_4: 3,
	node_archer: 5,
	node_warrior: 6,
	node_mage: 7,
	node_assassin: 8,
	node_shaman: 9
};

export const NODE_TIER_COLORS: Record<string, string> = {
	node_0: '#FFFFFF',
	node_1: '#FFAA00',
	node_2: '#FF55FF',
	node_3: '#FF5555',
	node_4: '#55FFFF',
	node_archer: '#55FF55',
	node_warrior: '#55FF55',
	node_mage: '#55FF55',
	node_assassin: '#55FF55',
	node_shaman: '#55FF55'
};

// Tier sort priority: red (node_3) first, then purple (node_2), yellow (node_1), white (node_0), class nodes last.
export const TIER_ORDER: Record<string, number> = {
	node_3: 0,
	node_2: 1,
	node_1: 2,
	node_0: 3,
	node_archer: 4,
	node_warrior: 4,
	node_mage: 4,
	node_assassin: 4,
	node_shaman: 4,
	node_4: 5
};

// WynnBuilder archetype colors (from atree.js switch + wynnstyles.css mc-* classes)
export const ARCHETYPE_COLORS: Record<string, string> = {
	Boltslinger: '#FFFF55',
	Sharpshooter: '#FF55FF',
	Trapper: '#00AA00',
	'Battle Monk': '#FFFF55',
	Fallen: '#FF5555',
	Paladin: '#55FFFF',
	Riftwalker: '#55FFFF',
	'Light Bender': '#FFFFFF',
	Arcanist: '#AA00AA',
	Shadestepper: '#AA0000',
	Trickster: '#FF55FF',
	Acrobat: '#FFFFFF',
	Summoner: '#FFFFFF',
	Acolyte: '#FFFFFF',
	Ritualist: '#FFFFFF'
};

// Connector atlas positions from WynnBuilder atree.js
// Keys: connector type "LRUD" (left,right,up,down), values: highlight state -> [col, row] in atlas
export const CONNECTOR_ATLAS: Record<string, Record<string, [number, number]>> = {
	'1100': { '0000': [0, 0], '1100': [1, 0] },
	'1010': { '0000': [2, 0], '1010': [3, 0] },
	'0110': { '0000': [4, 0], '0110': [5, 0] },
	'1001': { '0000': [6, 0], '1001': [7, 0] },
	'0101': { '0000': [8, 0], '0101': [9, 0] },
	'0011': { '0000': [10, 0], '0011': [11, 0] },
	'1101': { '0000': [0, 1], '1101': [1, 1], '1100': [2, 1], '1001': [3, 1], '0101': [4, 1] },
	'0111': { '0000': [5, 1], '0111': [6, 1], '0110': [7, 1], '0101': [8, 1], '0011': [9, 1] },
	'1110': { '0000': [0, 2], '1110': [1, 2], '1100': [2, 2], '1010': [3, 2], '0110': [4, 2] },
	'1011': { '0000': [5, 2], '1011': [6, 2], '1010': [7, 2], '1001': [8, 2], '0011': [9, 2] },
	'1111': {
		'0000': [0, 3],
		'1111': [1, 3],
		'1110': [2, 3],
		'1101': [3, 3],
		'1100': [4, 3],
		'1011': [5, 3],
		'1010': [6, 3],
		'1001': [7, 3],
		'0111': [8, 3],
		'0110': [9, 3],
		'0101': [10, 3],
		'0011': [11, 3]
	}
};

export type NodeStatus = 'active' | 'available' | 'locked';

// Shared image cache with load-complete promise for reliable multi-consumer drawing
export const nodeAtlasImg =
	typeof window !== 'undefined'
		? (() => {
				const i = new Image();
				i.src = '/media/atree/icons.png';
				return i;
			})()
		: null;
export const connAtlasImg =
	typeof window !== 'undefined'
		? (() => {
				const i = new Image();
				i.src = '/media/atree/connectors.png';
				return i;
			})()
		: null;

// Queues of pending draw calls per image (solves onload race condition)
const pendingDraws = new Map<HTMLImageElement, Array<() => void>>();

function onImgReady(img: HTMLImageElement, cb: () => void) {
	if (img.complete && img.naturalWidth > 0) {
		cb();
		return;
	}
	let queue = pendingDraws.get(img);
	if (!queue) {
		queue = [];
		pendingDraws.set(img, queue);
		img.addEventListener(
			'load',
			() => {
				const q = pendingDraws.get(img);
				if (q) {
					for (const fn of q) fn();
					pendingDraws.delete(img);
				}
			},
			{ once: true }
		);
	}
	queue.push(cb);
}

export function drawAtlas(canvas: HTMLCanvasElement, img: HTMLImageElement | null, pos: [number, number], tileSize: number) {
	if (!img) return;
	const draw = () => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.clearRect(0, 0, tileSize, tileSize);
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(img, tileSize * pos[0], tileSize * pos[1], tileSize, tileSize, 0, 0, tileSize, tileSize);
	};
	onImgReady(img, draw);
}

// Build connector map from nodes (WynnBuilder L-shaped routing)
export interface ConnectorInfo {
	type: string; // "LRUD" bits
	connections: number[]; // [left, right, up, down] counts
	highlight: number[]; // [left, right, up, down] highlight counts (or [0] for simple)
}

export function buildConnectors(nodes: AbilityNode[], nodeById: Map<number, AbilityNode>): Map<string, ConnectorInfo> {
	const map = new Map<string, ConnectorInfo>();

	function resolve(coord: string, connections: number[]) {
		if (!map.has(coord)) {
			map.set(coord, { type: '', connections: [...connections], highlight: [0, 0, 0, 0] });
			return;
		}
		const existing = map.get(coord)!;
		for (let i = 0; i < 4; i++) existing.connections[i] += connections[i];
	}

	for (const node of nodes) {
		for (const pid of node.parents) {
			const parent = nodeById.get(pid);
			if (!parent) continue;
			// Connect up: from child row-1 to parent row+1
			for (let r = node.display.row - 1; r > parent.display.row; r--) {
				resolve(`${r},${node.display.col}`, [0, 0, 1, 1]);
			}
			// Connect horizontally at parent's row
			const minC = Math.min(parent.display.col, node.display.col);
			const maxC = Math.max(parent.display.col, node.display.col);
			for (let c = minC + 1; c < maxC; c++) {
				resolve(`${parent.display.row},${c}`, [1, 1, 0, 0]);
			}
			// Corner: where vertical meets horizontal
			if (parent.display.row !== node.display.row && parent.display.col !== node.display.col) {
				const connections = [0, 0, 0, 1];
				if (parent.display.col > node.display.col) {
					connections[1] = 1;
				} else {
					connections[0] = 1;
				}
				resolve(`${parent.display.row},${node.display.col}`, connections);
			}
		}
	}

	// Compute type strings
	for (const info of map.values()) {
		info.type = info.connections.map((c) => (c === 0 ? '0' : '1')).join('');
	}
	return map;
}

// Compute connector highlights based on active nodes
// Matches WynnBuilder's atree_set_edge logic exactly:
// For each connector in an active edge, check its row/col against parent/child positions
export function computeHighlights(
	connMap: Map<string, ConnectorInfo>,
	nodes: AbilityNode[],
	nodeById: Map<number, AbilityNode>,
	activeIds: Set<number>
) {
	// Reset highlights
	for (const info of connMap.values()) info.highlight = [0, 0, 0, 0];

	for (const node of nodes) {
		if (!activeIds.has(node.id)) continue;
		for (const pid of node.parents) {
			if (!activeIds.has(pid)) continue;
			const parent = nodeById.get(pid);
			if (!parent) continue;

			const parentRow = parent.display.row;
			const parentCol = parent.display.col;
			const childCol = node.display.col;
			const childSideIdx = parentCol > childCol ? 0 : 1;
			const parentSideIdx = 1 - childSideIdx;

			// Collect all connector labels for this edge (same L-path as buildConnectors)
			const edgeLabels: string[] = [];
			for (let r = node.display.row - 1; r > parentRow; r--) {
				edgeLabels.push(`${r},${childCol}`);
			}
			const minC = Math.min(parentCol, childCol);
			const maxC = Math.max(parentCol, childCol);
			for (let c = minC + 1; c < maxC; c++) {
				edgeLabels.push(`${parentRow},${c}`);
			}
			if (parentRow !== node.display.row && parentCol !== childCol) {
				edgeLabels.push(`${parentRow},${childCol}`);
			}

			// Apply WynnBuilder's per-connector position check (atree_set_edge)
			for (const label of edgeLabels) {
				const info = connMap.get(label);
				if (!info) continue;
				let numOnes = 0;
				for (let i = 0; i < 4; i++) if (info.type.charAt(i) === '1') numOnes++;

				if (numOnes > 2) {
					// T-branch or 4-way: highlight individual arms based on position
					const [connRow, connCol] = label.split(',').map(Number);
					if (connRow === parentRow) {
						info.highlight[parentSideIdx] += 1;
					} else {
						info.highlight[2] += 1; // up
					}
					if (connCol === childCol) {
						info.highlight[3] += 1; // down
					} else {
						info.highlight[childSideIdx] += 1;
					}
				} else {
					// Simple 2-way connector: highlight[0] is the whole state
					info.highlight[0] += 1;
				}
			}
		}
	}
}

export function getHighlightString(info: ConnectorInfo): string {
	const numOnes = info.type.split('').filter((c) => c === '1').length;
	if (numOnes > 2) {
		return info.highlight.map((h) => (h === 0 ? '0' : '1')).join('');
	}
	return info.highlight[0] > 0 ? info.type : '0000';
}

// Desc HTML processor
export function processDescHtml(desc: string): string {
	// Fix malformed break tags, then sanitize FIRST
	const clean = sanitizeGameHtml(desc.replace(/<\/br>/g, '<br/>'));
	// Apply Minecraft color classes on already-safe output
	return clean
		.replace(/class='nDam'/g, "style='color:#FFFFFF'")
		.replace(/class='eDam'/g, "style='color:#00AA00'")
		.replace(/class='tDam'/g, "style='color:#FFAA00'")
		.replace(/class='wDam'/g, "style='color:#55AAFF'")
		.replace(/class='fDam'/g, "style='color:#FF5555'")
		.replace(/class='aDam'/g, "style='color:#EEEEEE'")
		.replace(/class='mc-white'/g, "style='color:#FFFFFF;font-weight:600'")
		.replace(/class='mc-green'/g, "style='color:#55FF55'")
		.replace(/class='mc-red'/g, "style='color:#FF5555'")
		.replace(/class='mc-aqua'/g, "style='color:#55FFFF'")
		.replace(/class='mc-yellow'/g, "style='color:#FFFF55'")
		.replace(/class='mc-gold'/g, "style='color:#FFAA00'")
		.replace(/class='mc-gray'/g, "style='color:#AAAAAA'")
		.replace(/class='mc-dark-gray'/g, "style='color:#555555'");
}
