<script lang="ts">
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';
	import { IDENTIFICATION_NAMES, getItemCategory } from '$lib/data/items';
	import type { Item, ItemType, Rarity, AttackSpeed, Element, ClassType } from '$lib/data/items';
	import { RARITY_COLORS, RARITY_TEXT_COLORS } from '$lib/theme/colors';

	const ITEM_TYPES: { value: ItemType; label: string; category: string }[] = [
		{ value: 'helmet', label: 'Helmet', category: 'Armor' },
		{ value: 'chestplate', label: 'Chestplate', category: 'Armor' },
		{ value: 'leggings', label: 'Leggings', category: 'Armor' },
		{ value: 'boots', label: 'Boots', category: 'Armor' },
		{ value: 'spear', label: 'Spear', category: 'Weapon' },
		{ value: 'bow', label: 'Bow', category: 'Weapon' },
		{ value: 'wand', label: 'Wand', category: 'Weapon' },
		{ value: 'dagger', label: 'Dagger', category: 'Weapon' },
		{ value: 'relik', label: 'Relik', category: 'Weapon' },
		{ value: 'ring', label: 'Ring', category: 'Accessory' },
		{ value: 'bracelet', label: 'Bracelet', category: 'Accessory' },
		{ value: 'necklace', label: 'Necklace', category: 'Accessory' }
	];

	const RARITIES: { value: Rarity; label: string }[] = [
		{ value: 'mythic', label: 'Mythic' },
		{ value: 'fabled', label: 'Fabled' },
		{ value: 'legendary', label: 'Legendary' },
		{ value: 'rare', label: 'Rare' },
		{ value: 'unique', label: 'Unique' },
		{ value: 'set', label: 'Set' },
		{ value: 'normal', label: 'Normal' },
		{ value: 'crafted', label: 'Crafted' }
	];

	const WEAPON_CLASSES: Record<string, ClassType> = {
		spear: 'warrior',
		bow: 'archer',
		wand: 'mage',
		dagger: 'assassin',
		relik: 'shaman'
	};

	const ATTACK_SPEEDS: AttackSpeed[] = [
		'super_slow',
		'very_slow',
		'slow',
		'normal',
		'fast',
		'very_fast',
		'super_fast'
	];

	const ELEMENTS: { key: Element; label: string; color: string }[] = [
		{ key: 'earth', label: 'Earth', color: '#00AA00' },
		{ key: 'thunder', label: 'Thunder', color: '#FFAA00' },
		{ key: 'water', label: 'Water', color: '#55AAFF' },
		{ key: 'fire', label: 'Fire', color: '#FF5555' },
		{ key: 'air', label: 'Air', color: '#EEEEEE' }
	];

	interface SkillEntry {
		strength: string;
		dexterity: string;
		intelligence: string;
		defense: string;
		agility: string;
	}

	const SKILLS: { key: keyof SkillEntry; label: string }[] = [
		{ key: 'strength', label: 'Strength' },
		{ key: 'dexterity', label: 'Dexterity' },
		{ key: 'intelligence', label: 'Intelligence' },
		{ key: 'defense', label: 'Defense' },
		{ key: 'agility', label: 'Agility' }
	];

	interface IdentEntry {
		name: string;
		min: string;
		max: string;
	}

	interface DamageEntry {
		min: string;
		max: string;
		enabled: boolean;
	}

	const ID_LABELS: Partial<Record<string, string>> = {
		rawStrength: 'Strength',
		rawDexterity: 'Dexterity',
		rawIntelligence: 'Intelligence',
		rawDefence: 'Defense',
		rawAgility: 'Agility',
		healthRegen: 'Health Regen %',
		rawHealthRegen: 'Health Regen Raw',
		manaRegen: 'Mana Regen',
		manaSteal: 'Mana Steal',
		lifeSteal: 'Life Steal',
		rawLifeSteal: 'Life Steal Raw',
		walkSpeed: 'Walk Speed',
		sprint: 'Sprint',
		exploding: 'Exploding',
		poison: 'Poison',
		thorns: 'Thorns',
		reflection: 'Reflection',
		stealing: 'Stealing',
		xpBonus: 'XP Bonus',
		lootBonus: 'Loot Bonus',
		rawHealth: 'Bonus HP',
		earthDamage: 'Earth Damage %',
		thunderDamage: 'Thunder Damage %',
		waterDamage: 'Water Damage %',
		fireDamage: 'Fire Damage %',
		airDamage: 'Air Damage %',
		earthDefence: 'Earth Defense',
		thunderDefence: 'Thunder Defense',
		waterDefence: 'Water Defense',
		fireDefence: 'Fire Defense',
		airDefence: 'Air Defense',
		spellDamage: 'Spell Damage %',
		rawSpellDamage: 'Spell Damage Raw',
		mainAttackDamage: 'Main Attack %',
		rawMainAttackDamage: 'Main Attack Raw',
		spellCostPct1: 'Spell Cost 1 %',
		spellCostRaw1: 'Spell Cost 1 Raw',
		spellCostPct2: 'Spell Cost 2 %',
		spellCostRaw2: 'Spell Cost 2 Raw',
		spellCostPct3: 'Spell Cost 3 %',
		spellCostRaw3: 'Spell Cost 3 Raw',
		spellCostPct4: 'Spell Cost 4 %',
		spellCostRaw4: 'Spell Cost 4 Raw',
		attackSpeed: 'Attack Speed %',
		rawAttackSpeed: 'Attack Speed Raw',
		jumpHeight: 'Jump Height',
		soulPointRegen: 'Soul Pt Regen',
		knockback: 'Knockback',
		slowEnemy: 'Slow Enemy',
		weakenEnemy: 'Weaken Enemy'
	};

	type EquipmentSlot =
		| 'helmet'
		| 'chestplate'
		| 'leggings'
		| 'boots'
		| 'weapon'
		| 'ring1'
		| 'ring2'
		| 'bracelet'
		| 'necklace';

	const SLOT_FOR_TYPE: Record<ItemType, EquipmentSlot> = {
		helmet: 'helmet',
		chestplate: 'chestplate',
		leggings: 'leggings',
		boots: 'boots',
		spear: 'weapon',
		bow: 'weapon',
		wand: 'weapon',
		dagger: 'weapon',
		relik: 'weapon',
		ring: 'ring1',
		bracelet: 'bracelet',
		necklace: 'necklace'
	};

	function emptySkills(): SkillEntry {
		return { strength: '', dexterity: '', intelligence: '', defense: '', agility: '' };
	}

	function parseSkillEntry(e: SkillEntry) {
		return {
			strength: parseInt(e.strength) || 0,
			dexterity: parseInt(e.dexterity) || 0,
			intelligence: parseInt(e.intelligence) || 0,
			defense: parseInt(e.defense) || 0,
			agility: parseInt(e.agility) || 0
		};
	}

	// Metadata
	let name = $state('Custom Item');
	let type = $state<ItemType>('helmet');
	let level = $state('100');
	let rarity = $state<Rarity>('crafted');
	let attackSpeed = $state<AttackSpeed>('normal');
	let powderSlots = $state('0');

	// Skill reqs / bonuses
	let skillReqs = $state<SkillEntry>(emptySkills());
	let skillBonuses = $state<SkillEntry>(emptySkills());

	// Base stats
	let health = $state('');
	let neutralDmg = $state<{ min: string; max: string }>({ min: '', max: '' });
	let elemDmg = $state<Record<Element, DamageEntry>>({
		earth: { min: '', max: '', enabled: false },
		thunder: { min: '', max: '', enabled: false },
		water: { min: '', max: '', enabled: false },
		fire: { min: '', max: '', enabled: false },
		air: { min: '', max: '', enabled: false }
	});
	let elemDef = $state<Record<Element, string>>({
		earth: '',
		thunder: '',
		water: '',
		fire: '',
		air: ''
	});

	// Identifications
	let idents = $state<IdentEntry[]>([]);

	// Status
	let addedTo = $state<string | null>(null);

	const isWeapon = $derived(['spear', 'bow', 'wand', 'dagger', 'relik'].includes(type));
	const isArmor = $derived(['helmet', 'chestplate', 'leggings', 'boots'].includes(type));

	function buildItem(): Item {
		const reqs = parseSkillEntry(skillReqs);
		const bonuses = parseSkillEntry(skillBonuses);
		const lvl = parseInt(level) || 1;

		const damage = isWeapon
			? {
					...(neutralDmg.min || neutralDmg.max
						? {
								neutral: { min: parseInt(neutralDmg.min) || 0, max: parseInt(neutralDmg.max) || 0 }
							}
						: {}),
					...Object.fromEntries(
						ELEMENTS.filter((e) => elemDmg[e.key].enabled).map((e) => [
							e.key,
							{ min: parseInt(elemDmg[e.key].min) || 0, max: parseInt(elemDmg[e.key].max) || 0 }
						])
					)
				}
			: undefined;

		return {
			name,
			type,
			category: getItemCategory(type),
			rarity,
			level: lvl,
			levelRange: { min: Math.max(1, lvl - 10), max: lvl },
			classReq: isWeapon ? WEAPON_CLASSES[type] : undefined,
			skillReqs: reqs,
			skillBonuses: bonuses,
			health: isArmor && health ? parseInt(health) : undefined,
			damage,
			attackSpeed: isWeapon ? attackSpeed : undefined,
			earthDefense: isArmor && elemDef.earth ? parseInt(elemDef.earth) : undefined,
			thunderDefense: isArmor && elemDef.thunder ? parseInt(elemDef.thunder) : undefined,
			waterDefense: isArmor && elemDef.water ? parseInt(elemDef.water) : undefined,
			fireDefense: isArmor && elemDef.fire ? parseInt(elemDef.fire) : undefined,
			airDefense: isArmor && elemDef.air ? parseInt(elemDef.air) : undefined,
			identifications: idents
				.filter((i) => i.name)
				.map((i) => {
					const min = parseInt(i.min);
					const max = parseInt(i.max);
					return {
						name: i.name,
						min: isNaN(min) ? 0 : min,
						max: isNaN(max) ? (isNaN(min) ? 0 : min) : max
					};
				}),
			powderSlots: parseInt(powderSlots) || 0,
			id: -1,
			isCrafted: true
		};
	}

	function handleAddToBuild() {
		const item = buildItem();
		buildStore.saveCraftedItem(item);
		const slot = SLOT_FOR_TYPE[type];
		let targetSlot: EquipmentSlot = slot;
		if (type === 'ring' && buildStore.equipment.ring1 !== null) {
			targetSlot = 'ring2';
		}
		buildStore.setEquipment(targetSlot, item);
		addedTo = targetSlot;
		setTimeout(() => (addedTo = null), 2000);
		goto('/builder');
	}

	function handleSaveOnly() {
		const item = buildItem();
		buildStore.saveCraftedItem(item);
		addedTo = 'saved';
		setTimeout(() => (addedTo = null), 2000);
	}

	function addIdent() {
		idents = [...idents, { name: '', min: '', max: '' }];
	}

	function updateIdent(idx: number, field: keyof IdentEntry, value: string) {
		idents = idents.map((e, i) => (i === idx ? { ...e, [field]: value } : e));
	}

	function removeIdent(idx: number) {
		idents = idents.filter((_, i) => i !== idx);
	}

	const inputCls =
		'bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] transition-colors w-full';
</script>

<div class="mx-auto max-w-4xl px-4 py-8">
	<div in:fly={{ y: 20, duration: 450 }} class="mb-6">
		<h1 class="mb-1 text-2xl font-bold text-white">Custom Item Creator</h1>
		<p class="text-sm text-text-muted">Build theorycrafting items with custom stats</p>
	</div>

	<div in:fly={{ y: 16, duration: 400, delay: 120 }} class="grid grid-cols-1 gap-5 lg:grid-cols-2">
		<!-- Left column -->
		<div class="flex flex-col gap-5">
			<!-- Metadata -->
			<Panel padding="sm">
				<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Item Info</h2>
				<div class="flex flex-col gap-3">
					<div>
						<label class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase"
							>Name</label
						>
						<input type="text" bind:value={name} class={inputCls} />
					</div>
					<div class="grid grid-cols-2 gap-3">
						<div>
							<label class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase"
								>Type</label
							>
							<DarkSelect
								value={type}
								onChange={(v) => (type = v as ItemType)}
								groups={['Armor', 'Weapon', 'Accessory'].map((cat) => ({
									label: cat,
									options: ITEM_TYPES.filter((t) => t.category === cat).map((t) => ({
										value: t.value,
										label: t.label
									}))
								}))}
							/>
						</div>
						<div>
							<label class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase"
								>Level</label
							>
							<input
								type="number"
								min="1"
								max="121"
								bind:value={level}
								class="{inputCls} text-center"
							/>
						</div>
					</div>
					<div>
						<label class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase"
							>Rarity</label
						>
						<DarkSelect
							value={rarity}
							onChange={(v) => (rarity = v as Rarity)}
							options={RARITIES.map((r) => ({
								value: r.value,
								label: r.label,
								color: RARITY_COLORS[r.value]
							}))}
							triggerStyle="color: {RARITY_TEXT_COLORS[rarity]};"
						/>
					</div>
					<div class="grid grid-cols-2 gap-3">
						<div>
							<label class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase"
								>Powder Slots</label
							>
							<DarkSelect
								value={powderSlots}
								onChange={(v) => (powderSlots = v)}
								options={[0, 1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))}
							/>
						</div>
						{#if isWeapon}
							<div>
								<label class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase"
									>Attack Speed</label
								>
								<DarkSelect
									value={attackSpeed}
									onChange={(v) => (attackSpeed = v as AttackSpeed)}
									options={ATTACK_SPEEDS.map((s) => ({
										value: s,
										label: s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
									}))}
								/>
							</div>
						{/if}
					</div>
				</div>
			</Panel>

			<!-- Skill Reqs & Bonuses -->
			<Panel padding="sm">
				<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Skills</h2>
				<div class="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-2">
					<div></div>
					<span class="text-center text-[10px] tracking-wider text-text-muted uppercase">Req</span>
					<span class="text-center text-[10px] tracking-wider text-text-muted uppercase">Bonus</span
					>
					{#each SKILLS as sk (sk.key)}
						<span class="text-xs text-text-secondary">{sk.label}</span>
						<input
							type="number"
							min="0"
							max="200"
							bind:value={skillReqs[sk.key]}
							placeholder="0"
							class="w-16 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
						<input
							type="number"
							min="-200"
							max="200"
							bind:value={skillBonuses[sk.key]}
							placeholder="0"
							class="w-16 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
					{/each}
				</div>
			</Panel>

			<!-- Base Stats -->
			{#if isArmor || isWeapon}
				<Panel padding="sm">
					<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Base Stats</h2>
					{#if isArmor}
						<div class="mb-3 flex items-center gap-3">
							<span class="w-20 text-xs text-text-secondary">Health</span>
							<input
								type="number"
								bind:value={health}
								placeholder="0"
								class="w-24 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
							/>
						</div>
					{/if}
					{#if isWeapon}
						<div class="flex flex-col gap-2">
							<div class="flex items-center gap-2">
								<span class="w-16 text-xs text-text-secondary">Neutral</span>
								<input
									type="number"
									bind:value={neutralDmg.min}
									placeholder="min"
									class="w-16 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
								/>
								<span class="text-xs text-text-muted">–</span>
								<input
									type="number"
									bind:value={neutralDmg.max}
									placeholder="max"
									class="w-16 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
								/>
							</div>
							{#each ELEMENTS as elem (elem.key)}
								<div class="flex items-center gap-2">
									<button
										onclick={() => (elemDmg[elem.key].enabled = !elemDmg[elem.key].enabled)}
										class="w-16 cursor-pointer text-left text-xs transition-opacity"
										style="color: {elemDmg[elem.key].enabled
											? elem.color
											: 'var(--color-text-dim)'};"
									>
										{elem.label}
									</button>
									{#if elemDmg[elem.key].enabled}
										<input
											type="number"
											bind:value={elemDmg[elem.key].min}
											placeholder="min"
											class="w-16 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
										/>
										<span class="text-xs text-text-muted">–</span>
										<input
											type="number"
											bind:value={elemDmg[elem.key].max}
											placeholder="max"
											class="w-16 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
										/>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</Panel>
			{/if}

			<!-- Element Defenses (armor) -->
			{#if isArmor}
				<Panel padding="sm">
					<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Element Defenses</h2>
					<div class="grid grid-cols-2 gap-2">
						{#each ELEMENTS as elem (elem.key)}
							<div class="flex items-center gap-2">
								<span class="w-16 text-xs" style="color: {elem.color};">{elem.label}</span>
								<input
									type="number"
									bind:value={elemDef[elem.key]}
									placeholder="0"
									class="w-20 rounded border border-border bg-surface px-2 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
								/>
							</div>
						{/each}
					</div>
				</Panel>
			{/if}
		</div>

		<!-- Right column -->
		<div class="flex flex-col gap-5">
			<!-- Identifications -->
			<Panel padding="sm">
				<div class="mb-3 flex items-center justify-between">
					<h2 class="text-xs tracking-wider text-text-muted uppercase">Identifications</h2>
					<button
						onclick={addIdent}
						class="cursor-pointer rounded border border-accent/30 bg-accent/10 px-2 py-1 text-xs text-accent transition-colors hover:bg-accent/20"
					>
						+ Add
					</button>
				</div>
				{#if idents.length === 0}
					<p class="py-2 text-xs text-text-muted">No identifications. Click + Add to begin.</p>
				{/if}
				<div class="flex flex-col gap-2">
					{#each idents as ident, idx (idx)}
						<div class="flex items-center gap-2">
							<DarkSelect
								value={ident.name}
								onChange={(v) => updateIdent(idx, 'name', v)}
								placeholder="Select stat..."
								options={IDENTIFICATION_NAMES.map((n) => ({ value: n, label: ID_LABELS[n] || n }))}
								class="flex-1"
							/>
							<input
								type="number"
								value={ident.min}
								oninput={(e) => {
									const v = e.currentTarget.value;
									updateIdent(idx, 'min', v);
									if (!ident.max) updateIdent(idx, 'max', v);
								}}
								placeholder="min"
								class="w-16 rounded border border-border bg-surface px-1.5 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
							/>
							<span class="text-xs text-text-muted">–</span>
							<input
								type="number"
								value={ident.max}
								oninput={(e) => updateIdent(idx, 'max', e.currentTarget.value)}
								placeholder="max"
								class="w-16 rounded border border-border bg-surface px-1.5 py-1 text-center text-xs text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
							/>
							<button
								onclick={() => removeIdent(idx)}
								class="cursor-pointer text-sm leading-none text-text-muted transition-colors hover:text-red-400"
							>
								×
							</button>
						</div>
					{/each}
				</div>
			</Panel>

			<!-- Preview -->
			<Panel padding="sm">
				<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Preview</h2>
				<div class="rounded-lg bg-surface/50 p-3 font-mono text-xs leading-relaxed">
					<div class="mb-1 font-semibold" style="color: {RARITY_TEXT_COLORS[rarity]};">
						{name || 'Unnamed'}
					</div>
					<div class="text-gray-400">
						{type.charAt(0).toUpperCase() + type.slice(1)} · Level {level} · {RARITIES.find(
							(r) => r.value === rarity
						)?.label}
					</div>
					{#if isWeapon}
						<div class="text-gray-400">
							{attackSpeed.replace(/_/g, ' ')} · {powderSlots} powder slots
						</div>
					{/if}
					{#if isArmor && health}
						<div class="text-red-300">❤ {health} HP</div>
					{/if}
					{#if isWeapon && (neutralDmg.min || neutralDmg.max)}
						<div class="text-gray-200">Neutral: {neutralDmg.min}–{neutralDmg.max}</div>
					{/if}
					{#each ELEMENTS.filter((e) => elemDmg[e.key].enabled) as e (e.key)}
						<div style="color: {e.color};">
							{e.label}: {elemDmg[e.key].min}–{elemDmg[e.key].max}
						</div>
					{/each}
					{#each SKILLS.filter((sk) => parseInt(skillReqs[sk.key]) > 0) as sk (sk.key)}
						<div class="text-yellow-200">Req {sk.label}: {skillReqs[sk.key]}</div>
					{/each}
					{#each SKILLS.filter((sk) => parseInt(skillBonuses[sk.key]) !== 0 && skillBonuses[sk.key] !== '') as sk (sk.key)}
						<div class="text-green-300">+{skillBonuses[sk.key]} {sk.label}</div>
					{/each}
					{#each idents.filter((i) => i.name) as i, idx (idx)}
						<div class="text-green-300">+{i.max || i.min} {ID_LABELS[i.name] || i.name}</div>
					{/each}
				</div>
			</Panel>

			<!-- Add to Build -->
			<Panel padding="sm">
				<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Actions</h2>
				<p class="mb-3 text-xs text-text-muted">
					Item will be added to the <span class="text-text-secondary capitalize"
						>{SLOT_FOR_TYPE[type]}</span
					> slot in the builder. Saved items are also searchable from any equipment slot.
				</p>
				<div class="flex flex-col gap-2">
					<button
						onclick={handleAddToBuild}
						class="w-full cursor-pointer rounded-lg py-2.5 text-sm font-medium transition-colors {addedTo &&
						addedTo !== 'saved'
							? 'border border-green-500/30 bg-green-500/20 text-green-400'
							: 'border border-accent/30 bg-accent/20 text-accent hover:bg-accent/30'}"
					>
						{addedTo && addedTo !== 'saved'
							? `Added to ${addedTo}! Redirecting...`
							: 'Save & Add to Builder'}
					</button>
					<button
						onclick={handleSaveOnly}
						class="w-full cursor-pointer rounded-lg py-2 text-sm font-medium transition-colors {addedTo ===
						'saved'
							? 'border border-green-500/30 bg-green-500/20 text-green-400'
							: 'border border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
					>
						{addedTo === 'saved' ? 'Saved' : 'Save to Library'}
					</button>
				</div>
			</Panel>
		</div>
	</div>
</div>
