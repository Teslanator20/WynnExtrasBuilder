// Svelte 5 rune store for solver state — config, worker lifecycle, progressive results
// (ported from Zustand solverStore)

import type { Item, ClassType, SkillPoints } from '../data/items';
import type { PowderAssignment, EquipmentSlot } from './buildStore.svelte';
import type {
	ComboRow,
	GuildTomeMode,
	SolverConfig,
	SolverResult,
	SerializedItem,
	StatThreshold,
	RollGroups,
	BuildScoreResult,
	BuildDirections
} from '../calc/solverEngine';
import {
	ROLL_GROUP_DEFAULTS,
	DEFAULT_BUILD_DIRECTIONS,
	computeBuildScore
} from '../calc/solverEngine';
import {
	computeSensitivityWeights,
	preparePools,
	filterItemsForSolver
} from '../calc/solverEngine';
import type { SpellDefinition } from '../calc/damage';
import type { ParsedComboRow } from '../calc/comboDamage';
import { computeComboCycleTime } from '../calc/gameRules';
import { buildStore } from './buildStore.svelte';
import type { ItemSet } from '../data/sets';
import type { DataSource } from './dataStore.svelte';
import type { BoostEntry } from '../calc/boostRegistry';
import type { HealthConfig } from '../calc/manaSimulation';

export type SolverStatus = 'idle' | 'preparing' | 'running' | 'done' | 'cancelled';

export type { SolverTarget } from '../calc/solverEngine';
export type OptimizationTarget = import('../calc/solverEngine').SolverTarget;

let comboIdCounter = 0;

const zeroSP = (): SkillPoints => ({
	strength: 0,
	dexterity: 0,
	intelligence: 0,
	defense: 0,
	agility: 0
});

interface ImportFromBuilderState {
	classType: ClassType;
	level: number;
	weapon: Item | null;
	weaponPowders: PowderAssignment[];
	buildName: string;
	radianceEnabled: boolean;
	divineHonorEnabled: boolean;
	warScreamEnabled: boolean;
	emboldCryEnabled: boolean;
	vengefulSpiritEnabled: boolean;
	fortitudeEnabled: boolean;
	eldritchCallEnabled: boolean;
	spells: SpellDefinition[];
	meleeSpell: SpellDefinition | null;
	extraIdentifications: Record<string, number>;
	damMult: Record<string, number>;
	defMult: Record<string, number>;
	healMult: Record<string, number>;
	atreeRawStatIds: Record<string, number>;
	tomeIdentifications: Record<string, number>;
	tomeSkillBonuses: SkillPoints;
	guildTomeMode: GuildTomeMode;
	boostRegistry?: BoostEntry[];
	healthConfig?: HealthConfig;
	atreeMerged?: Map<number, unknown>;
	activeMajorIDs?: Set<string>;
}

class SolverStore {
	imported = $state(false);
	classType = $state<ClassType>('warrior');
	level = $state(121);
	weapon = $state<Item | null>(null);
	weaponPowders = $state<PowderAssignment[]>([]);
	combo = $state<ComboRow[]>([]);
	radianceEnabled = $state(false);
	divineHonorEnabled = $state(false);
	warScreamEnabled = $state(false);
	emboldCryEnabled = $state(false);
	vengefulSpiritEnabled = $state(false);
	fortitudeEnabled = $state(false);
	eldritchCallEnabled = $state(false);
	shineEnabled = $state(false);
	guildTomeMode = $state<GuildTomeMode>('standard');
	minEHP = $state(0);
	minWalkSpeed = $state(0);
	thresholds = $state<StatThreshold[]>([]);
	lockedSlots = $state<Partial<Record<EquipmentSlot, Item>>>({});
	blacklist = $state<string[]>([]);
	rollGroups = $state<RollGroups>({ ...ROLL_GROUP_DEFAULTS });
	buildDirections = $state<BuildDirections>({ ...DEFAULT_BUILD_DIRECTIONS });
	levelMin = $state(1);
	levelMax = $state(121);
	noMajorIds = $state(false);
	manaEnabled = $state(false);
	allowDowntime = $state(false);
	target = $state<OptimizationTarget>('combo_damage');
	spells = $state<SpellDefinition[]>([]);
	meleeSpell = $state<SpellDefinition | null>(null);
	extraIdentifications = $state<Record<string, number>>({});
	damMult = $state<Record<string, number>>({});
	defMult = $state<Record<string, number>>({});
	healMult = $state<Record<string, number>>({});
	atreeRawStatIds = $state<Record<string, number>>({});
	tomeIdentifications = $state<Record<string, number>>({});
	tomeSkillBonuses = $state<SkillPoints>(zeroSP());
	buildName = $state('');

	_boostRegistry = $state<BoostEntry[]>([]);
	_healthConfig = $state<HealthConfig | null>(null);
	_atreeMerged = $state<Map<number, unknown> | null>(null);
	_activeMajorIDs = $state<Set<string> | null>(null);

	status = $state<SolverStatus>('idle');
	workers = $state<Worker[]>([]);
	totalChecked = $state(0);
	totalFeasible = $state(0);
	totalPossibilities = $state(0);
	results = $state<SolverResult[]>([]);
	currentBuildScore = $state<BuildScoreResult | null>(null);
	elapsedMs = $state(0);
	startTime = $state<number | null>(null);
	timerInterval = $state<ReturnType<typeof setInterval> | null>(null);

	setCombo(combo: ComboRow[]) {
		this.combo = combo;
	}

	addComboRow(row: ComboRow) {
		this.combo = [...this.combo, row];
	}

	removeComboRow(id: string) {
		this.combo = this.combo.filter((r) => r.id !== id);
	}

	setBoost(key: string, value: boolean) {
		(this as unknown as Record<string, unknown>)[key] = value;
	}

	setGuildTomeMode(mode: GuildTomeMode) {
		this.guildTomeMode = mode;
	}

	setMinEHP(value: number) {
		this.minEHP = Math.max(0, value);
	}

	setMinWalkSpeed(value: number) {
		this.minWalkSpeed = Math.max(0, value);
	}

	setBlacklist(blacklist: string[]) {
		this.blacklist = blacklist;
	}

	addBlacklistItem(name: string) {
		if (!this.blacklist.includes(name)) this.blacklist = [...this.blacklist, name];
	}

	removeBlacklistItem(name: string) {
		this.blacklist = this.blacklist.filter((n) => n !== name);
	}

	setTarget(target: OptimizationTarget) {
		this.target = target;
	}

	setThresholds(thresholds: StatThreshold[]) {
		this.thresholds = thresholds;
	}

	addThreshold(threshold: StatThreshold) {
		this.thresholds = [...this.thresholds, threshold];
	}

	removeThreshold(index: number) {
		this.thresholds = this.thresholds.filter((_, i) => i !== index);
	}

	updateThreshold(index: number, threshold: StatThreshold) {
		this.thresholds = this.thresholds.map((t, i) => (i === index ? threshold : t));
	}

	setRollGroups(rollGroups: RollGroups) {
		this.rollGroups = rollGroups;
	}

	setRollGroup(group: keyof RollGroups, value: number) {
		this.rollGroups = { ...this.rollGroups, [group]: Math.max(0, Math.min(100, value)) };
	}

	setBuildDirections(dirs: BuildDirections) {
		this.buildDirections = dirs;
	}

	toggleBuildDirection(dir: keyof BuildDirections) {
		this.buildDirections = { ...this.buildDirections, [dir]: !this.buildDirections[dir] };
	}

	setLevelMin(value: number) {
		this.levelMin = Math.max(1, Math.min(121, value));
	}

	setLevelMax(value: number) {
		this.levelMax = Math.max(1, Math.min(121, value));
	}

	setNoMajorIds(value: boolean) {
		this.noMajorIds = value;
	}

	setManaEnabled(value: boolean) {
		this.manaEnabled = value;
	}

	setAllowDowntime(value: boolean) {
		this.allowDowntime = value;
	}

	setLockedSlots(slots: Partial<Record<EquipmentSlot, Item>>) {
		this.lockedSlots = slots;
	}

	lockSlot(slot: EquipmentSlot, item: Item) {
		this.lockedSlots = { ...this.lockedSlots, [slot]: item };
	}

	unlockSlot(slot: EquipmentSlot) {
		const rest = { ...this.lockedSlots };
		delete rest[slot];
		this.lockedSlots = rest;
	}

	importFromBuilder(state: ImportFromBuilderState) {
		// Auto-generate a default combo: one of each spell
		const combo: ComboRow[] = [];
		for (const spell of state.spells) {
			combo.push({
				id: `import_${comboIdCounter++}`,
				spellIndex: spell.base_spell,
				spellName: spell.name
			});
		}
		// If no spells, add melee
		if (combo.length === 0) {
			combo.push({
				id: `import_${comboIdCounter++}`,
				spellIndex: 0,
				spellName: 'Melee'
			});
		}

		this.imported = true;
		this.classType = state.classType;
		this.level = state.level;
		this.weapon = state.weapon;
		this.weaponPowders = state.weaponPowders;
		this.buildName = state.buildName;
		this.radianceEnabled = state.radianceEnabled;
		this.divineHonorEnabled = state.divineHonorEnabled;
		this.warScreamEnabled = state.warScreamEnabled;
		this.emboldCryEnabled = state.emboldCryEnabled;
		this.vengefulSpiritEnabled = state.vengefulSpiritEnabled;
		this.fortitudeEnabled = state.fortitudeEnabled;
		this.eldritchCallEnabled = state.eldritchCallEnabled;
		this.spells = state.spells;
		this.meleeSpell = state.meleeSpell;
		this.extraIdentifications = state.extraIdentifications;
		this.damMult = state.damMult;
		this.defMult = state.defMult;
		this.healMult = state.healMult;
		this.atreeRawStatIds = state.atreeRawStatIds;
		this.tomeIdentifications = state.tomeIdentifications;
		this.tomeSkillBonuses = state.tomeSkillBonuses;
		this.guildTomeMode = state.guildTomeMode;
		this.combo = combo;
		this._boostRegistry = state.boostRegistry ?? [];
		this._healthConfig = state.healthConfig ?? null;
		this._atreeMerged = state.atreeMerged ?? null;
		this._activeMajorIDs = state.activeMajorIDs ?? null;
		this.status = 'idle';
		this.totalChecked = 0;
		this.totalFeasible = 0;
		this.totalPossibilities = 0;
		this.results = [];
		this.elapsedMs = 0;
	}

	startSolver(items: Item[], sets: ItemSet[], source: DataSource) {
		// Validate
		if (!this.weapon) return;
		if (this.combo.length === 0 && this.target === 'combo_damage') return;

		// Cancel any existing solver
		this.cancelSolver();

		this.status = 'preparing';
		this.totalChecked = 0;
		this.totalFeasible = 0;
		this.totalPossibilities = 0;
		this.results = [];
		this.currentBuildScore = null;

		// Build parsed combo rows with resolved spell definitions
		const parsedCombo: ParsedComboRow[] = this.combo.map((row) => {
			let spell: any = null;
			if (row.spellIndex === 0) {
				// Melee — use meleeSpell definition if available
				spell = this.meleeSpell
					? { ...this.meleeSpell, cost: null, base_spell: 0, scaling: 'melee' }
					: { name: 'Melee', base_spell: 0, cost: null, scaling: 'melee', parts: [] };
			} else {
				const spellDef = this.spells.find((s) => s.base_spell === row.spellIndex);
				if (spellDef) {
					spell = { ...spellDef, cost: spellDef.manaCost };
				}
			}
			return {
				qty: row.qty ?? 1,
				spell,
				boostTokens: row.boostTokens ?? [],
				dmgExcl: row.dmgExcl ?? false,
				manaExcl: row.manaExcl ?? false,
				pseudo: row.pseudo ?? null,
				isMeleeTime: row.isMeleeTime,
				castTime: row.castTime,
				delay: row.delay,
				dpsHitsOverride: row.dpsHitsOverride
			};
		});

		// Build a minimal weapon stat map for cycle time calculation
		const weaponStatMap = new Map<string, any>();
		if (this.weapon?.attackSpeed) {
			weaponStatMap.set('atkSpd', this.weapon.attackSpeed);
		}

		const config: SolverConfig = {
			classType: this.classType,
			level: this.level,
			weapon: this.weapon,
			weaponPowders: this.weaponPowders,
			combo: this.combo,
			radianceEnabled: this.radianceEnabled,
			divineHonorEnabled: this.divineHonorEnabled,
			warScreamEnabled: this.warScreamEnabled,
			emboldCryEnabled: this.emboldCryEnabled,
			vengefulSpiritEnabled: this.vengefulSpiritEnabled,
			fortitudeEnabled: this.fortitudeEnabled,
			eldritchCallEnabled: this.eldritchCallEnabled,
			shineEnabled: this.shineEnabled,
			guildTomeMode: this.guildTomeMode,
			minEHP: this.minEHP,
			minWalkSpeed: this.minWalkSpeed,
			thresholds: this.thresholds,
			rollGroups: this.rollGroups,
			buildDirections: this.buildDirections,
			levelMin: this.levelMin,
			levelMax: this.levelMax,
			noMajorIds: this.noMajorIds,
			manaEnabled: this.manaEnabled,
			lockedSlots: this.lockedSlots,
			blacklist: this.blacklist,
			target: this.target,
			spells: this.spells,
			meleeSpell: this.meleeSpell,
			extraIdentifications: this.extraIdentifications,
			damMult: this.damMult,
			defMult: this.defMult,
			healMult: this.healMult,
			atreeRawStatIds: this.atreeRawStatIds,
			tomeIdentifications: this.tomeIdentifications,
			tomeSkillBonuses: this.tomeSkillBonuses,
			// Combo engine fields
			parsedCombo,
			boostRegistry: this._boostRegistry,
			healthConfig: this._healthConfig,
			atreeMerged: this._atreeMerged,
			activeMajorIDs: this._activeMajorIDs,
			comboTime: this.manaEnabled ? computeComboCycleTime(parsedCombo, weaponStatMap) : 0,
			allowDowntime: this.allowDowntime
		};

		// Compute current build's score for comparison
		const currentScore = computeBuildScore(
			config,
			buildStore.equipment,
			buildStore.powders,
			buildStore.skillPoints,
			sets,
			source
		);
		this.currentBuildScore = currentScore;

		// Use requestAnimationFrame to let UI update before heavy computation
		requestAnimationFrame(() => {
			// Build disabled SP types from build directions
			const disabledSP = new Set<string>();
			const dirMap: Record<string, string> = {
				strength: 'strength',
				dexterity: 'dexterity',
				intelligence: 'intelligence',
				defense: 'defense',
				agility: 'agility'
			};
			for (const [dir, skill] of Object.entries(dirMap)) {
				if (!config.buildDirections[dir as keyof BuildDirections]) disabledSP.add(skill);
			}

			// Filter items first, then use pools for calibrated sensitivity weights
			const rawPools = filterItemsForSolver(
				items,
				config.levelMax,
				config.classType,
				new Set(config.blacklist),
				{
					minLevel: config.levelMin,
					excludeMajorIds: config.noMajorIds,
					disabledSPTypes: disabledSP.size > 0 ? disabledSP : undefined
				}
			);
			const weights = computeSensitivityWeights(config, sets, source, rawPools);

			// Prepare pools (pass rawPools to avoid re-filtering)
			const { pools, partitionSlot, partitionSize, totalPossibilities } = preparePools(
				items,
				config,
				weights,
				sets,
				rawPools
			);
			this.totalPossibilities = totalPossibilities;

			// Determine number of workers (reserve 2 threads for main thread + UI)
			const numWorkers = Math.max(
				1,
				Math.min((navigator.hardwareConcurrency || 4) - 2, partitionSize, 16)
			);

			// Work-stealing: create 4× more partitions than workers for load balancing.
			// When a worker finishes its partition, it gets the next queued one.
			const numPartitions = Math.max(numWorkers * 4, partitionSize);
			const partChunkSize = Math.max(1, Math.ceil(partitionSize / numPartitions));
			const partitionQueue: { start: number; end: number; id: number }[] = [];
			let nextPartitionId = 0;
			for (let s = 0; s < partitionSize; s += partChunkSize) {
				partitionQueue.push({
					start: s,
					end: Math.min(s + partChunkSize, partitionSize),
					id: nextPartitionId++
				});
			}

			// Convert pools to serializable format
			const serializedPools: Record<string, SerializedItem[]> = {};
			for (const [slot, pool] of pools) {
				serializedPools[slot] = pool;
			}

			// Spawn workers
			const workers: Worker[] = [];
			const workerChecked = new Array(numWorkers).fill(0);
			const workerFeasible = new Array(numWorkers).fill(0);
			const workerTop5: SolverResult[][] = new Array(numWorkers).fill(null).map(() => []);
			let activeWorkers = 0;
			let allDone = false;

			const startTime = Date.now();
			const timerInterval = setInterval(() => {
				this.elapsedMs = Date.now() - startTime;
			}, 200);

			this.startTime = startTime;
			this.timerInterval = timerInterval;

			// Dispatch next partition to a worker (work-stealing)
			const dispatchNext = (worker: Worker): boolean => {
				if (partitionQueue.length === 0) return false;
				const part = partitionQueue.shift()!;
				worker.postMessage({
					type: 'run',
					partitionStart: part.start,
					partitionEnd: part.end,
					partitionId: part.id
				});
				return true;
			};

			const mergeAndUpdateResults = () => {
				const allResults = workerTop5.flat();
				allResults.sort((a, b) => b.score - a.score);
				const merged = allResults.slice(0, 15);
				this.totalChecked = workerChecked.reduce((a: number, b: number) => a + b, 0);
				this.totalFeasible = workerFeasible.reduce((a: number, b: number) => a + b, 0);
				this.results = merged;
			};

			const checkAllDone = () => {
				if (allDone) return;
				if (activeWorkers <= 0 && partitionQueue.length === 0) {
					allDone = true;
					const allResults = workerTop5.flat();
					allResults.sort((a, b) => b.score - a.score);
					const merged = allResults.slice(0, 15);

					clearInterval(timerInterval);
					this.status = 'done';
					this.totalChecked = workerChecked.reduce((a: number, b: number) => a + b, 0);
					this.totalFeasible = workerFeasible.reduce((a: number, b: number) => a + b, 0);
					this.results = merged;
					this.elapsedMs = Date.now() - startTime;
					this.workers = [];
					this.timerInterval = null;

					for (const w of workers) w.terminate();
				}
			};

			for (let i = 0; i < numWorkers; i++) {
				if (partitionQueue.length === 0) break;
				const firstPart = partitionQueue.shift()!;

				const worker = new Worker(new URL('../workers/solver.worker.ts', import.meta.url), {
					type: 'module'
				});

				const wi = i;
				worker.onmessage = (e: MessageEvent) => {
					const msg = e.data;

					if (msg.type === 'progress') {
						workerChecked[wi] = msg.checked;
						workerFeasible[wi] = msg.feasible;
						workerTop5[wi] = msg.top5;
						mergeAndUpdateResults();
					}

					if (msg.type === 'done') {
						if (msg.error) console.error(`[solver] worker ${wi} error:`, msg.error);
						workerChecked[wi] = msg.checked >= 0 ? msg.checked : workerChecked[wi];
						workerFeasible[wi] = msg.feasible >= 0 ? msg.feasible : workerFeasible[wi];
						if (msg.top5.length > 0) workerTop5[wi] = msg.top5;

						if (!dispatchNext(worker)) {
							activeWorkers--;
							checkAllDone();
						}
					}
				};

				worker.postMessage({
					type: 'init',
					config,
					itemPools: serializedPools,
					sets,
					source,
					partitionStart: firstPart.start,
					partitionEnd: firstPart.end,
					partitionSlot,
					workerIndex: i
				});

				activeWorkers++;
				workers.push(worker);
			}

			this.status = 'running';
			this.workers = workers;
		});
	}

	cancelSolver() {
		for (const w of this.workers) {
			w.postMessage({ type: 'cancel' });
			w.terminate();
		}
		if (this.timerInterval) clearInterval(this.timerInterval);
		this.status = this.totalChecked > 0 ? 'cancelled' : 'idle';
		this.workers = [];
		const elapsed = this.startTime ? Date.now() - this.startTime : 0;
		this.timerInterval = null;
		this.elapsedMs = elapsed;
	}
}

export const solverStore = new SolverStore();
