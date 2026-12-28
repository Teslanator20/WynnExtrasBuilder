<script lang="ts">
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import type { ComboRow } from '$lib/calc/solverEngine';
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';

	/** Serialize combo rows to WynnBuilder pipe-delimited text format. */
	function comboToText(combo: ComboRow[]): string {
		return combo
			.map((r) => {
				const qty = r.qty ?? 1;
				let line = `${qty} | ${r.spellName} |`;
				const manaExcl = r.manaExcl ? '1' : '0';
				const dmgExcl = r.dmgExcl ? '1' : '0';
				const hasExtras =
					r.manaExcl || r.dmgExcl || r.dpsHitsOverride !== undefined || r.castTime !== undefined;
				if (hasExtras) {
					line += ` | ${manaExcl} | ${dmgExcl}`;
					if (r.dpsHitsOverride !== undefined || r.castTime !== undefined) {
						line += ` | ${r.dpsHitsOverride ?? ''}`;
					}
					if (r.castTime !== undefined || r.delay !== undefined) {
						line += ` | ${r.castTime ?? ''} | ${r.delay ?? ''}`;
					}
				}
				return line;
			})
			.join('\n');
	}

	/** Parse WynnBuilder pipe-delimited text to combo rows. */
	function textToCombo(text: string, spellOptions: { value: string; label: string }[]): ComboRow[] {
		const result: ComboRow[] = [];
		for (const raw of text.split('\n')) {
			const line = raw.trim();
			if (!line || line.startsWith('#')) continue;
			const parts = line.split('|');
			const qty = parseFloat(parts[0]?.trim()) || 1;
			const spellName = (parts[1] ?? '').trim();
			if (!spellName) continue;
			const manaExcl = (parts[3] ?? '').trim() === '1';
			const dmgExcl = (parts[4] ?? '').trim() === '1';
			const hitsStr = (parts[5] ?? '').trim();
			const hits = hitsStr ? parseFloat(hitsStr) : undefined;
			const ctStr = (parts[6] ?? '').trim();
			const dlStr = (parts[7] ?? '').trim();
			const castTime = ctStr ? parseFloat(ctStr) : undefined;
			const delay = dlStr ? parseFloat(dlStr) : undefined;

			const opt = spellOptions.find((o) => o.label.toLowerCase() === spellName.toLowerCase());
			if (opt) {
				result.push({
					id: `text_${Date.now()}_${result.length}`,
					spellIndex: Number(opt.value),
					spellName: opt.label,
					qty,
					manaExcl: manaExcl || undefined,
					dmgExcl: dmgExcl || undefined,
					dpsHitsOverride: hits != null && !isNaN(hits) ? hits : undefined,
					castTime: castTime != null && !isNaN(castTime) ? castTime : undefined,
					delay: delay != null && !isNaN(delay) ? delay : undefined
				});
			}
		}
		return result;
	}

	let nextId = Date.now();

	let pasteInput = $state('');
	let copied = $state(false);

	const spellOptions = $derived.by(() => {
		const opts = [{ value: '0', label: 'Melee' }];
		for (const spell of solverStore.spells) {
			opts.push({ value: String(spell.base_spell), label: spell.name });
		}
		return opts;
	});

	function handleAdd() {
		const defaultSpell = spellOptions[0];
		const row: ComboRow = {
			id: `combo_${nextId++}`,
			spellIndex: Number(defaultSpell.value),
			spellName: defaultSpell.label,
			qty: 1
		};
		solverStore.addComboRow(row);
	}

	function handleChange(id: string, value: string) {
		const opt = spellOptions.find((o) => o.value === value);
		if (!opt) return;
		solverStore.setCombo(
			solverStore.combo.map((r) =>
				r.id === id ? { ...r, spellIndex: Number(value), spellName: opt.label } : r
			)
		);
	}

	function handleQtyChange(id: string, value: string) {
		const num = parseFloat(value);
		if (isNaN(num) || num < 0) return;
		solverStore.setCombo(solverStore.combo.map((r) => (r.id === id ? { ...r, qty: num } : r)));
	}

	function handlePasteCombo() {
		if (!pasteInput.trim()) return;
		if (pasteInput.includes('|')) {
			const parsed = textToCombo(pasteInput, spellOptions);
			if (parsed.length > 0) {
				solverStore.setCombo(parsed);
				pasteInput = '';
				return;
			}
		}
		const parts = pasteInput
			.split(/[,\n]+/)
			.map((s) => s.trim())
			.filter(Boolean);
		const newCombo: ComboRow[] = [];
		for (const part of parts) {
			const qtyMatch = part.match(/^(.+?)\s*[x×]\s*(\d+\.?\d*)\s*$/i);
			const name = qtyMatch ? qtyMatch[1].trim() : part;
			const qty = qtyMatch ? parseFloat(qtyMatch[2]) : 1;

			const opt = spellOptions.find((o) => o.label.toLowerCase() === name.toLowerCase());
			if (opt) {
				newCombo.push({
					id: `paste_${nextId++}`,
					spellIndex: Number(opt.value),
					spellName: opt.label,
					qty
				});
			}
		}
		if (newCombo.length > 0) {
			solverStore.setCombo(newCombo);
			pasteInput = '';
		}
	}

	function handleMoveUp(index: number) {
		if (index === 0) return;
		const newCombo = [...solverStore.combo];
		[newCombo[index - 1], newCombo[index]] = [newCombo[index], newCombo[index - 1]];
		solverStore.setCombo(newCombo);
	}

	function handleMoveDown(index: number) {
		if (index >= solverStore.combo.length - 1) return;
		const newCombo = [...solverStore.combo];
		[newCombo[index], newCombo[index + 1]] = [newCombo[index + 1], newCombo[index]];
		solverStore.setCombo(newCombo);
	}

	function flashCopied() {
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<Panel padding="sm">
	<h3 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Combo Rotation</h3>

	<div class="flex flex-col gap-1.5">
		{#each solverStore.combo as row, i (row.id)}
			<div class="flex items-center gap-1.5">
				<span class="w-4 shrink-0 text-right text-[10px] text-text-dim">{i + 1}.</span>
				<div class="flex-1">
					<DarkSelect
						value={String(row.spellIndex)}
						onChange={(v) => handleChange(row.id, v)}
						options={spellOptions}
					/>
				</div>
				<input
					type="number"
					min="0"
					step="1"
					value={row.qty ?? 1}
					oninput={(e) => handleQtyChange(row.id, e.currentTarget.value)}
					class="bg-bg-secondary w-10 rounded border border-border px-1 py-0.5 text-center text-[11px] text-text-primary focus:border-accent/40 focus:shadow-[var(--shadow-focus)] focus:outline-none"
					title="Cast count"
				/>
				<div class="flex shrink-0 gap-0.5">
					<button
						type="button"
						onclick={() => handleMoveUp(i)}
						class="cursor-pointer px-1 text-[10px] text-text-dim hover:text-text-primary"
						title="Move up"
					>
						▲
					</button>
					<button
						type="button"
						onclick={() => handleMoveDown(i)}
						class="cursor-pointer px-1 text-[10px] text-text-dim hover:text-text-primary"
						title="Move down"
					>
						▼
					</button>
					<button
						type="button"
						onclick={() => solverStore.removeComboRow(row.id)}
						class="cursor-pointer px-1 text-[10px] text-red-400/70 hover:text-red-400"
						title="Remove"
					>
						×
					</button>
				</div>
			</div>
		{/each}
	</div>

	<div class="mt-2 flex gap-1.5">
		<button
			type="button"
			onclick={handleAdd}
			class="flex-1 cursor-pointer rounded-lg border border-dashed border-border py-1.5 text-center text-[11px] text-text-muted transition-colors hover:border-accent/40 hover:text-accent"
		>
			+ Add Row
		</button>
		{#if solverStore.combo.length > 0}
			<button
				type="button"
				onclick={() => {
					const text = solverStore.combo
						.map((r) => {
							const qty = r.qty ?? 1;
							return qty !== 1 ? `${r.spellName} x${qty}` : r.spellName;
						})
						.join(', ');
					navigator.clipboard.writeText(text);
					flashCopied();
				}}
				class="cursor-pointer rounded-lg border border-border px-2 py-1 text-[10px] text-text-dim transition-colors hover:text-text-muted"
				title="Copy combo to clipboard"
			>
				{copied ? 'Copied' : 'Copy'}
			</button>
		{/if}
	</div>

	<!-- Paste combo input -->
	<div class="mt-1.5">
		<div class="flex gap-1">
			<input
				type="text"
				bind:value={pasteInput}
				onkeydown={(e) => {
					if (e.key === 'Enter') handlePasteCombo();
				}}
				placeholder="Paste: War Scream, Uppercut x3, Melee..."
				class="bg-bg-secondary flex-1 rounded border border-border px-2 py-1 text-[10px] text-text-primary placeholder-text-dim/50 focus:border-accent/40 focus:shadow-[var(--shadow-focus)] focus:outline-none"
			/>
			<button
				type="button"
				onclick={handlePasteCombo}
				disabled={!pasteInput.trim()}
				class="cursor-pointer rounded border border-border px-2 py-1 text-[10px] text-text-dim transition-colors hover:text-text-muted disabled:opacity-30"
			>
				Load
			</button>
		</div>
	</div>

	<!-- Pipe-format export (WynnBuilder compatible) -->
	{#if solverStore.combo.length > 0}
		<div class="mt-1.5">
			<button
				type="button"
				onclick={() => {
					navigator.clipboard.writeText(comboToText(solverStore.combo));
					flashCopied();
				}}
				class="cursor-pointer text-[10px] text-text-dim hover:text-text-muted"
			>
				Copy as pipe format (WB compatible)
			</button>
		</div>
	{/if}

	{#if solverStore.combo.length === 0}
		<div class="mt-2 text-center text-[10px] text-text-dim">
			Add spells/melee to define your damage rotation
		</div>
	{/if}
</Panel>
