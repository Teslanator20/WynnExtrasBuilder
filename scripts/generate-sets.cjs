// Extract sets from WynnBuilder items.json and convert to our sets.json format.
// Usage: node scripts/generate-sets.cjs [path-to-wb-items.json]
// Default: ~/claude/reference/wynnbuilder-beta/data/2.2.0.20/items.json

const fs = require('fs')
const path = require('path')
const os = require('os')

// WB raw stat key -> human-readable name mapping
// Superset of RAW_ID_TO_NAME from parser.ts
const RAW_TO_HUMAN = {
  // Spell damage
  sdPct: 'spellDamage', sdRaw: 'rawSpellDamage',
  mdPct: 'mainAttackDamage', mdRaw: 'rawMainAttackDamage',
  damPct: 'damageBonus', damRaw: 'rawDamage',
  // Rainbow
  rSdPct: 'rainbowSpellDamage', rSdRaw: 'rainbowRawSpellDamage',
  rMdPct: 'rainbowMainAttackDamage', rMdRaw: 'rainbowRawMainAttackDamage',
  rDamPct: 'rainbowDamage', rDamRaw: 'rainbowRawDamage',
  // Regen/steal
  mr: 'manaRegen', ms: 'manaSteal', ls: 'lifeSteal',
  hprPct: 'healthRegen', hprRaw: 'rawHealthRegen',
  // Movement
  spd: 'walkSpeed', sprintReg: 'sprintRegen', jh: 'jumpHeight',
  // Element damage %
  eDamPct: 'earthDamage', tDamPct: 'thunderDamage', wDamPct: 'waterDamage',
  fDamPct: 'fireDamage', aDamPct: 'airDamage',
  // Element defence %
  eDefPct: 'earthDefence', tDefPct: 'thunderDefence', wDefPct: 'waterDefence',
  fDefPct: 'fireDefence', aDefPct: 'airDefence',
  // Rainbow defence
  rDefPct: 'rainbowDefence',
  // Spell costs
  spPct1: 'spellCostPct1', spRaw1: 'spellCostRaw1',
  spPct2: 'spellCostPct2', spRaw2: 'spellCostRaw2',
  spPct3: 'spellCostPct3', spRaw3: 'spellCostRaw3',
  spPct4: 'spellCostPct4', spRaw4: 'spellCostRaw4',
  // Loot/XP
  xpb: 'xpBonus', lb: 'lootBonus', lq: 'lootQuality',
  spRegen: 'soulPointRegen', eSteal: 'emeraldStealing',
  // Combat
  expd: 'exploding', ref: 'reflection',
  critDamPct: 'criticalDamageBonus', kb: 'knockback',
  healPct: 'healingBonus', hpBonus: 'healthBonus',
  atkTier: 'rawAttackSpeed',
  // Skill points
  str: 'rawStrength', dex: 'rawDexterity', int: 'rawIntelligence',
  def: 'rawDefence', agi: 'rawAgility',
  // Typo in WB data
  hpbonus: 'healthBonus',
}

// Keys that are NOT stats and should be skipped
const SKIP_KEYS = new Set(['illegal'])

function translateBonus(rawBonus) {
  const translated = {}
  for (const [key, value] of Object.entries(rawBonus)) {
    if (SKIP_KEYS.has(key)) continue
    const humanKey = RAW_TO_HUMAN[key] ?? key
    translated[humanKey] = value
  }
  return translated
}

function main() {
  const root = path.resolve(__dirname, '..')
  const defaultWbPath = path.join(
    os.homedir(), 'claude/reference/wynnbuilder-beta/data/2.2.0.20/items.json'
  )
  const wbPath = process.argv[2] || defaultWbPath

  console.log(`Reading WB data from: ${wbPath}`)
  const wbData = JSON.parse(fs.readFileSync(wbPath, 'utf-8'))

  if (!wbData.sets) {
    console.error('No .sets field found in items.json!')
    process.exit(1)
  }

  const wbSets = wbData.sets
  const setNames = Object.keys(wbSets).sort()
  console.log(`Found ${setNames.length} sets`)

  // Convert to our format
  const output = {}
  let totalBonusLevels = 0

  for (const name of setNames) {
    const setData = wbSets[name]
    const items = setData.items || []
    const rawBonuses = setData.bonuses || []

    // WB format: bonuses[i] = bonus for i items equipped (index 0 is typically empty)
    const bonuses = []
    for (let i = 0; i < rawBonuses.length; i++) {
      const rawBonus = rawBonuses[i]
      if (!rawBonus || Object.keys(rawBonus).length === 0) continue
      // Filter out non-stat keys
      const translated = translateBonus(rawBonus)
      if (Object.keys(translated).length === 0) continue
      bonuses.push({ count: i, bonus: translated })
      totalBonusLevels++
    }

    output[name] = { items, bonuses }
  }

  // Write output
  const prodPath = path.join(root, 'public/data/sets.json')
  const betaPath = path.join(root, 'public/data/beta/sets.json')

  const json = JSON.stringify(output, null, 2)
  fs.writeFileSync(prodPath, json + '\n')
  fs.writeFileSync(betaPath, json + '\n')

  console.log(`\nGenerated ${setNames.length} sets with ${totalBonusLevels} bonus levels`)
  console.log(`Written to:\n  ${prodPath}\n  ${betaPath}`)

  // Spot check: print Boundless set
  const boundless = output['Boundless']
  if (boundless) {
    console.log(`\nSpot check - Boundless (${boundless.items.length} items):`)
    for (const b of boundless.bonuses.slice(0, 2)) {
      console.log(`  ${b.count} items: ${JSON.stringify(b.bonus)}`)
    }
  }

  // Report any passthrough keys (not in RAW_TO_HUMAN)
  const passthroughKeys = new Set()
  for (const name of setNames) {
    for (const bonus of wbSets[name].bonuses || []) {
      for (const key of Object.keys(bonus)) {
        if (!RAW_TO_HUMAN[key] && !SKIP_KEYS.has(key)) {
          passthroughKeys.add(key)
        }
      }
    }
  }
  if (passthroughKeys.size > 0) {
    console.log(`\nPassthrough keys (no translation): ${[...passthroughKeys].sort().join(', ')}`)
  }
}

main()
