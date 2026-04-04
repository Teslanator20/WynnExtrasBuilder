// Fetch all ingredients from the Wynncraft v3 API and convert to WB internal format.
// Usage: node scripts/generate-ingreds.js

const https = require('https')
const fs = require('fs')
const path = require('path')

// API stat name -> WB short key mapping
const API_TO_WB = {
  // Percentage damage
  airDamage: 'aDamPct',
  earthDamage: 'eDamPct',
  fireDamage: 'fDamPct',
  thunderDamage: 'tDamPct',
  waterDamage: 'wDamPct',
  neutralDamage: 'nDamPct',
  elementalDamage: 'rDamPct',
  damage: 'damPct',
  // Percentage defence
  airDefence: 'aDefPct',
  earthDefence: 'eDefPct',
  fireDefence: 'fDefPct',
  thunderDefence: 'tDefPct',
  waterDefence: 'wDefPct',
  elementalDefence: 'rDefPct',
  // Spell damage %
  spellDamage: 'sdPct',
  airSpellDamage: 'aSdPct',
  earthSpellDamage: 'eSdPct',
  fireSpellDamage: 'fSdPct',
  thunderSpellDamage: 'tSdPct',
  waterSpellDamage: 'wSdPct',
  elementalSpellDamage: 'rSdPct',
  // Main attack damage %
  mainAttackDamage: 'mdPct',
  airMainAttackDamage: 'aMdPct',
  earthMainAttackDamage: 'eMdPct',
  fireMainAttackDamage: 'fMdPct',
  thunderMainAttackDamage: 'tMdPct',
  waterMainAttackDamage: 'wMdPct',
  neutralMainAttackDamage: 'nMdPct',
  elementalMainAttackDamage: 'rMdPct',
  // Raw spell damage
  rawSpellDamage: 'sdRaw',
  rawAirSpellDamage: 'aSdRaw',
  rawEarthSpellDamage: 'eSdRaw',
  rawFireSpellDamage: 'fSdRaw',
  rawThunderSpellDamage: 'tSdRaw',
  rawWaterSpellDamage: 'wSdRaw',
  rawNeutralSpellDamage: 'nSdRaw',
  rawElementalSpellDamage: 'rSdRaw',
  // Raw main attack damage
  rawMainAttackDamage: 'mdRaw',
  rawAirMainAttackDamage: 'aMdRaw',
  rawEarthMainAttackDamage: 'eMdRaw',
  rawFireMainAttackDamage: 'fMdRaw',
  rawNeutralMainAttackDamage: 'nMdRaw',
  rawThunderMainAttackDamage: 'tMdRaw',
  rawWaterMainAttackDamage: 'wMdRaw',
  rawElementalMainAttackDamage: 'rMdRaw',
  // Raw elemental damage
  rawAirDamage: 'aDamRaw',
  rawEarthDamage: 'eDamRaw',
  rawFireDamage: 'fDamRaw',
  rawNeutralDamage: 'nDamRaw',
  rawThunderDamage: 'tDamRaw',
  rawWaterDamage: 'wDamRaw',
  rawElementalDamage: 'rDamRaw',
  // Skill points
  rawStrength: 'str',
  rawDexterity: 'dex',
  rawIntelligence: 'int',
  rawDefence: 'def',
  rawAgility: 'agi',
  // Health/regen
  rawHealth: 'hpBonus',
  healthRegen: 'hprPct',
  healthRegenRaw: 'hprRaw',
  // Combat
  poison: 'poison',
  thorns: 'thorns',
  reflection: 'ref',
  exploding: 'expd',
  lifeSteal: 'ls',
  manaRegen: 'mr',
  manaSteal: 'ms',
  walkSpeed: 'spd',
  jumpHeight: 'jh',
  sprint: 'sprint',
  sprintRegen: 'sprintReg',
  knockback: 'kb',
  slowEnemy: 'slowEnemy',
  weakenEnemy: 'weakenEnemy',
  rawAttackSpeed: 'atkTier',
  rawMaxMana: 'maxMana',
  criticalDamageBonus: 'critDamPct',
  mainAttackRange: 'mainAttackRange',
  // Loot/XP
  combatExperience: 'xpb',
  lootBonus: 'lb',
  lootQuality: 'lq',
  stealing: 'eSteal',
  // Gathering
  gatherSpeed: 'gSpd',
  gatherXpBonus: 'gXp',
  // Healing
  healingEfficiency: 'healPct',
  // Spell costs (% and raw)
  '1stSpellCost': 'spPct1',
  'raw1stSpellCost': 'spRaw1',
  '2ndSpellCost': 'spPct2',
  'raw2ndSpellCost': 'spRaw2',
  '3rdSpellCost': 'spPct3',
  'raw3rdSpellCost': 'spRaw3',
  '4thSpellCost': 'spPct4',
  'raw4thSpellCost': 'spRaw4',
}

function fetchApi() {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ type: 'ingredient' })
    const req = https.request(
      'https://api.wynncraft.com/v3/item/search?fullResult',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString()))
          } catch (e) {
            reject(e)
          }
        })
      },
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

function convertIngredient(apiName, apiIng, id) {
  // Convert identifications
  const ids = {}
  for (const [apiKey, range] of Object.entries(apiIng.identifications || {})) {
    const wbKey = API_TO_WB[apiKey]
    if (!wbKey) {
      console.warn(`  Unknown API stat: "${apiKey}" on ${apiName} — passing through as-is`)
      ids[apiKey] = { minimum: range.min, maximum: range.max }
      continue
    }
    ids[wbKey] = { minimum: range.min, maximum: range.max }
  }

  // base.baseDamage -> damPct
  if (apiIng.base?.baseDamage) {
    ids['damPct'] = { minimum: apiIng.base.baseDamage.min, maximum: apiIng.base.baseDamage.max }
  }

  // Convert tier: "TIER_X" -> X
  const tier = parseInt(apiIng.tier.replace('TIER_', ''))

  // Skills: lowercase -> uppercase
  const skills = (apiIng.requirements?.skills || []).map((s) => s.toUpperCase())

  // itemOnlyIDs: durabilityModifier is x1000 in API
  const apiItem = apiIng.itemOnlyIDs || {}
  const itemIDs = {
    dura: Math.round((apiItem.durabilityModifier || 0) / 1000),
    strReq: apiItem.strengthRequirement || 0,
    dexReq: apiItem.dexterityRequirement || 0,
    intReq: apiItem.intelligenceRequirement || 0,
    defReq: apiItem.defenceRequirement || 0,
    agiReq: apiItem.agilityRequirement || 0,
  }

  // consumableOnlyIDs: duration -> dura
  const apiCons = apiIng.consumableOnlyIDs || {}
  const consumableIDs = {
    dura: apiCons.duration || 0,
    charges: apiCons.charges || 0,
  }

  // Position modifiers: pass through
  const posMods = apiIng.ingredientPositionModifiers || {
    left: 0,
    right: 0,
    above: 0,
    under: 0,
    touching: 0,
    notTouching: 0,
  }

  // Icon: pass through (attribute + skin formats handled by itemIcons.ts)
  const icon = apiIng.icon || undefined

  return {
    name: apiName,
    type: 'ingredient',
    lvl: apiIng.requirements?.level || 0,
    skills,
    icon,
    ids,
    tier,
    consumableIDs,
    posMods,
    itemIDs,
    displayName: apiName,
    id,
  }
}

async function main() {
  const root = path.resolve(__dirname, '..')
  const prodPath = path.join(root, 'public/data/ingreds.json')
  const betaPath = path.join(root, 'public/data/beta/ingreds.json')

  // Load existing data to preserve IDs
  const existingProd = JSON.parse(fs.readFileSync(prodPath, 'utf-8'))
  const existingBeta = JSON.parse(fs.readFileSync(betaPath, 'utf-8'))

  // Build name -> id map (beta takes precedence for newer IDs)
  const nameToId = new Map()
  let maxId = 0
  for (const ing of existingProd) {
    nameToId.set(ing.name, ing.id)
    if (ing.id > maxId) maxId = ing.id
  }
  for (const ing of existingBeta) {
    nameToId.set(ing.name, ing.id)
    if (ing.id > maxId) maxId = ing.id
  }

  console.log(`Existing: ${existingProd.length} prod, ${existingBeta.length} beta, max ID: ${maxId}`)

  // Fetch from API
  console.log('Fetching from Wynncraft v3 API...')
  const apiData = await fetchApi()
  const apiNames = Object.keys(apiData)
  console.log(`API returned ${apiNames.length} ingredients`)

  // Convert all ingredients
  let nextId = maxId + 1
  const newIngredientNames = []
  const ingredients = []

  // Sort API names alphabetically for deterministic ID assignment
  apiNames.sort()

  for (const apiName of apiNames) {
    let id = nameToId.get(apiName)
    if (id === undefined) {
      id = nextId++
      newIngredientNames.push(apiName)
    }
    ingredients.push(convertIngredient(apiName, apiData[apiName], id))
  }

  // Sort by id for stable output
  ingredients.sort((a, b) => a.id - b.id)

  console.log(`\nConverted ${ingredients.length} ingredients`)
  console.log(`New ingredients (${newIngredientNames.length}): ${newIngredientNames.join(', ')}`)
  console.log(`ID range: ${ingredients[0].id} - ${ingredients[ingredients.length - 1].id}`)

  // Verify all IDs unique and < 4096
  const idSet = new Set()
  for (const ing of ingredients) {
    if (idSet.has(ing.id)) {
      console.error(`DUPLICATE ID ${ing.id} for ${ing.name}!`)
      process.exit(1)
    }
    if (ing.id >= 4096) {
      console.error(`ID ${ing.id} >= 4096 for ${ing.name}!`)
      process.exit(1)
    }
    idSet.add(ing.id)
  }

  // Spot check: verify known ingredient preserved
  const bb = ingredients.find((i) => i.name === 'Blueshift Beacon')
  if (bb) {
    const oldBb = existingProd.find((i) => i.name === 'Blueshift Beacon')
    if (oldBb && bb.id !== oldBb.id) {
      console.error(`ID mismatch for Blueshift Beacon: ${bb.id} vs ${oldBb.id}`)
      process.exit(1)
    }
    console.log(`\nSpot check - Blueshift Beacon (id=${bb.id}):`)
    console.log(`  hpBonus: ${JSON.stringify(bb.ids.hpBonus)}`)
    console.log(`  damPct: ${JSON.stringify(bb.ids.damPct)}`)
    console.log(`  dura: ${bb.itemIDs.dura}, strReq: ${bb.itemIDs.strReq}`)
  }

  // Collect all stat keys used
  const allStatKeys = new Set()
  for (const ing of ingredients) {
    for (const k of Object.keys(ing.ids)) allStatKeys.add(k)
  }
  console.log(`\nAll stat keys (${allStatKeys.size}): ${[...allStatKeys].sort().join(', ')}`)

  // Write output
  const json = JSON.stringify(ingredients, null, 2)
  fs.writeFileSync(prodPath, json + '\n')
  fs.writeFileSync(betaPath, json + '\n')
  console.log(`\nWritten to:\n  ${prodPath}\n  ${betaPath}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
