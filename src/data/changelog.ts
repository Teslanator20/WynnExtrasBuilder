export interface ChangelogEntry {
  version: string
  date: string
  changes: string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.10.0',
    date: '2026-03-04',
    changes: [
      'SEQ section: Discord role-gated build discussions for Sequoia guild members',
      'Thread creation, editing, and favorites for SEQ editors',
      'Build links in threads link directly to the builder with auto-naming (weapon prefix)',
      '200 saved builds limit with UI warnings across Builder, Library, and Browse pages',
      'Beta builder: fixed legacy v11 hash aspect gap and custom weapon class detection',
      'Unified class icons across aspects, profile, and landing page',
      'Moved set bonuses below requirements/identifications in builder layout',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-03-04',
    changes: [
      'Multi-provider account linking (Google + Discord)',
      'Credits and Changelog tabs in Settings',
      'Beta data source support with /beta route',
      'Human-readable stat names, sorted identifications, and custom unit suffixes (mana steal /3s, mana regen /5s)',
      'Renamed "Rainbow" stats to "Elemental" (e.g. Elemental Damage)',
      'Tooltip reorder: level and requirements shown first',
      'Fixed tooltip text visibility in light mode',
      'Set bonus stat names now display correctly',
      'Pre-release audit fixes and gradient polish',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-03-03',
    changes: [
      'Sets data integration and set bonus display',
      'Powder specials support',
      'Calc parity fixes for damage, EHP, and spell cost',
      'Loot pool class filter and compact card layout',
      'Class icon consolidation for aspects',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-03-02',
    changes: [
      'Item icons across builder and atlas',
      'Rarity-aware glow and hover tints on builder menus',
      'Equipment slot and card UI polish',
      'Crafted item icons with grid alignment',
      'Layout redesign: merged tabs into right column, single-grid layout',
      'Melee/spell damage calc aligned with WynnBuilder',
      'Vitest coverage for melee atree and crafted powders',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-03-01',
    changes: [
      'Raid loot pool class filter dropdown',
      'Data loading on all pages with bulk import guard',
      'Aura totem scaling fix',
      'URL hash sync uses replaceState to prevent scroll jump',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-02-24',
    changes: [
      'Compare page with item hover comparison',
      'Major IDs and set bonus tiers display',
      'Recipe folders with cloud sync and sharing',
      'Recipe drag-and-drop reordering',
      'WynnBuilder crafter URL import',
      'Crafter XP calculator and crafts-to-level',
      'Aspect page redesign',
      'Crafted item skill bonuses in optimizer',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-02-23',
    changes: [
      'Discord and email authentication (magic link + password)',
      'Profile viewer tabs and stat/spell display',
      'Loot pool tracking improvements',
      'Folders for build library with publish/browse',
      'Minecraft skin avatar in navbar and settings',
      'Build library import/export with clipboard support',
      'WPB1 share format so build name travels with link',
      'Landing page polish and video crossfade on theme switch',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-02-22',
    changes: [
      'Rebrand to WynnExtras with redesigned landing page',
      'Exact WynnBuilder calc parity for damage, EHP, and spells',
      'Ability tree redesign with atree property merging',
      'Tome multipliers and spell display',
      'Light mode support',
      'Skill point optimizer with per-skill cap',
      'Crafting calc rewrite to match WynnBuilder craft.js',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-02-21',
    changes: [
      'Full build sharing with tomes and ability tree',
      'SVG class icons and library Share button',
      'WynnBuilder aspect import',
      'EHP formula fixes for negative defense',
      'Entrance animations for Builder and Library',
      'Supabase Google Auth and cross-device sync',
      'Crafted item cross-compatibility and layout fixes',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-02-20',
    changes: [
      'Build names, WPB1 hash, and ability tree damage effects',
      'Atlas page with stat filters and Custom Item Creator',
      'Crafting simulator with aspects and mythic limit',
      'Rarity select and crafted item library',
      'Skill requirement warnings and effective SP tracking',
      'Powder specials display and powder tiers',
      'EHP, spell costs, and sets support',
    ],
  },
  {
    version: '0.0.1',
    date: '2026-02-19',
    changes: [
      'Initial commit',
      'Full build creator with all equipment slots',
      'Damage and stat calculations based on WynnBuilder',
      'Vercel deployment configuration',
    ],
  },
]
