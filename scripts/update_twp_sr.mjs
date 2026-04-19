#!/usr/bin/env node
/**
 * Regenerate public/data/twp_sr_results.json.
 *
 * Fetches members of all GUILD_PREFIXES (same list as api/twp/guilds.js),
 * appends STAFF_NAMES, then queries /v3/player/{name} for each and keeps
 * anyone with a NASrPlayers ranking. Sorted ascending by NASrPlayers.
 *
 * Usage:  node scripts/update_twp_sr.mjs
 */

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT_PATH = resolve(__dirname, '../public/data/twp_sr_results.json')

const API_BASE = 'https://api.wynncraft.com/v3'
const UA = 'WynnExtrasBuilder-TWPUpdater/1.0'
// Wynncraft v3 player endpoint rate-limits aggressively. 500ms spacing = 2 req/s = 120/min.
// Serial (concurrency 1) to avoid bursts that trip the limiter. On 429 we back off 30s and retry once.
const REQUEST_SPACING_MS = 500
const RATE_LIMIT_BACKOFF_MS = 30_000

const GUILD_PREFIXES = [
  'Zamn', 'SEQ', 'Aeq', 'HSP', 'ETKW', 'ANO',
  'AVO', 'ESI', 'Nia', 'Ico', 'Eden',
  'SOVR', 'PUN', 'BFS', 'TAq', 'PROF',
  'Frmr', 'Maya',
]

const STAFF_NAMES = [
  'Salted', 'Grian', 'Jumla', 'clx_', 'Crunkle', 'HeyZeer0',
  'Nepmia', 'MowerOfSocks', 'Terminated', 'Michael', 'Imaxe', 'Irony',
  'lexnt', 'Tealycraft', 'Lumia', 'Hams', 'birb', 'LegendMC119',
  'RandomDuckNerd', 'KeytarAshes', 'Ph8enix', 'Deusphage', 'keplyr',
  'daeja_vu', 'Texilated', 'Snerp', 'AfroSnail', 'FireHeart27',
  'LuxioCat', 'KingEggplant', 'Plasmatic', 'Dragunovi', 'LadyNebula',
  'EmeraldsEmerald', '_qe', 'Magicmakerman', 'Daisukekage',
  'Star__Bright', 'That1Strange1Guy', '9o62', 'LuCoolUs', 'SirRoboB0b',
  'AJlovesgaming19', 'LeoCTW', 'xSuper_Jx', 'Mardeknius', 'nicktree',
  'olinus10', 'AngieTape', 'Greyborne', 'wisedrag', 'touhoku',
  'DrBracewell', 'altamoth', 'HarryOtterTM', 'Wetherspoon', 'Zetrokzebro',
  'Peakerchu', 'GamerHD0106', 'Samsam101', 'zenythia', 'SugVon',
  'RealUnicornKitty', 'fishcute', 'TarotVTuber', 'Monkeyhue', 'kyrkis',
  'Hypochloride', 'HalfCat', 'Rythew', 'Toy', 'Chigo',
  'NagisaStreams', 'EchoingWinds', 'Jbip', 'Emil', 'PeterMarius',
  'Pianoplayer1', 'andreasmachtdas', 'Monkeykapaa', 'block36_', 'Winteria',
  'JerryStuffRo', 'ElectricCurrent', 'Selvut283', 'Morange', 'Autosmord',
  'btdmaster', 'Lemon', 'astralproject', 'Cal_and_Ben', 'linnyflower',
  'FriesBeforeGuyz', 'ImNotYourAEB', 'Vaky', 'CattenXP', 'Unbeatable',
  'Ezoey_c', 'Fiqshy', 'asinasura', 'Steamed_Kalamari', 'punscake',
  'Enderclaw', 'cal_and_ben', '_juliqn', 'AmbassadorDazz', 'BoltyBlud',
  'Dream', 'Fiery_Mystery', 'Fowlgorithm', 'Hansby', 'ItzAzura',
  'JohnBleu', 'JokeOfJoke', 'Julinho', 'LesbianDream', 'Lunatic_Lady',
  'QwertyKat14', 'RafaelGomes', 'Rexshell', 'SixL__', 'Soulbound',
  'Volkzz101', 'yuliqn', 'Naraka00', 'MilkeeW', 'Jekie',
  'caelxsti', '1n_L', 'lucyfall',
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchJson(url, timeoutMs = 10000) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!r.ok) return { ok: false, status: r.status }
    return { ok: true, data: await r.json() }
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 120) }
  }
}

// Rate-limited serial fetch with single retry on 429 / transient errors.
let lastRequestAt = 0
async function serialFetchJson(url, timeoutMs = 10000) {
  const spaceNeeded = REQUEST_SPACING_MS - (Date.now() - lastRequestAt)
  if (spaceNeeded > 0) await sleep(spaceNeeded)
  lastRequestAt = Date.now()

  let r = await fetchJson(url, timeoutMs)
  if (!r.ok && (r.status === 429 || r.status === 503)) {
    await sleep(RATE_LIMIT_BACKOFF_MS)
    lastRequestAt = Date.now()
    r = await fetchJson(url, timeoutMs)
  }
  return r
}

async function fetchGuildMembers(prefix) {
  const r = await serialFetchJson(`${API_BASE}/guild/prefix/${encodeURIComponent(prefix)}`)
  if (!r.ok) return null
  const data = r.data
  const name = data?.name ?? prefix
  const pfx = data?.prefix ?? prefix
  const memberData = data?.members ?? {}
  const members = [] // { name, uuid }
  for (const rank of ['owner', 'chief', 'strategist', 'captain', 'recruiter', 'recruit']) {
    const rankMembers = memberData[rank]
    if (rankMembers && typeof rankMembers === 'object') {
      for (const [mname, info] of Object.entries(rankMembers)) {
        members.push({ name: mname, uuid: info?.uuid ?? null })
      }
    }
  }
  return { prefix: pfx, name, members }
}

async function fetchPlayer(username, uuid) {
  let r = await serialFetchJson(`${API_BASE}/player/${encodeURIComponent(username)}`, 8000)
  // Guild roster returns Minecraft IGNs which may differ from Wynncraft usernames — retry with UUID
  if (!r.ok && r.status === 404 && uuid) {
    r = await serialFetchJson(`${API_BASE}/player/${encodeURIComponent(uuid)}`, 8000)
  }
  if (!r.ok) return { name: username, ok: false, code: r.status ?? 0, detail: r.error ?? '' }
  const data = r.data
  const naSr = data?.ranking?.NASrPlayers
  if (naSr == null) return { name: username, ok: true, ranked: false }
  const guild = data?.guild
  const pfx = guild ? (guild.prefix ?? '?') : 'N/A'
  const raids = data?.globalData?.raids ?? {}
  const unknownRaids = raids?.list?.unknown ?? 0
  const totalRaids = raids?.total ?? 0
  return {
    name: data.username ?? username,
    ok: true,
    ranked: true,
    entry: {
      name: data.username ?? username,
      guild: pfx,
      NASrPlayers: naSr,
      unknownRaids,
      totalRaids,
    },
  }
}

function timestampNow() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
}

async function main() {
  const start = Date.now()
  console.log(`[twp] Fetching members from ${GUILD_PREFIXES.length} guilds...`)

  const guildResults = []
  for (const p of GUILD_PREFIXES) {
    const r = await fetchGuildMembers(p)
    if (r) console.log(`  ${p.padEnd(6)} -> ${r.members.length} members (${r.name})`)
    else console.log(`  ${p.padEnd(6)} -> FAILED`)
    guildResults.push(r)
  }

  const allNamesLower = new Set()
  const allEntries = [] // { name, uuid }
  const guildsCheckedPrefixes = []
  for (const gr of guildResults) {
    if (!gr) continue
    guildsCheckedPrefixes.push(gr.prefix)
    for (const m of gr.members) {
      if (!allNamesLower.has(m.name.toLowerCase())) {
        allNamesLower.add(m.name.toLowerCase())
        allEntries.push(m)
      }
    }
  }
  for (const s of STAFF_NAMES) {
    if (!allNamesLower.has(s.toLowerCase())) { allNamesLower.add(s.toLowerCase()); allEntries.push({ name: s, uuid: null }) }
  }
  console.log(`[twp] ${allEntries.length} unique names to check (${guildsCheckedPrefixes.length} guilds + ${STAFF_NAMES.length} staff)`)

  const playerResults = []
  for (let i = 0; i < allEntries.length; i++) {
    const r = await fetchPlayer(allEntries[i].name, allEntries[i].uuid)
    playerResults.push(r)
    const done = i + 1
    if (done % 50 === 0 || done === allEntries.length) {
      const elapsed = ((Date.now() - start) / 1000).toFixed(0)
      const rankedSoFar = playerResults.filter(p => p?.ok && p?.ranked).length
      console.log(`  ${done}/${allEntries.length} (${elapsed}s, ${rankedSoFar} ranked)`)
    }
  }

  const results = []
  const errors = []
  for (const r of playerResults) {
    if (!r) continue
    if (!r.ok) {
      errors.push({ name: r.name, code: r.code, detail: r.detail })
      continue
    }
    if (r.ranked && r.entry) results.push(r.entry)
  }
  // Deduplicate by name (API returns canonical casing regardless of input)
  const seen = new Set()
  const deduped = results.filter(r => { const k = r.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
  deduped.sort((a, b) => a.NASrPlayers - b.NASrPlayers)

  const out = {
    timestamp: timestampNow(),
    guilds_checked: guildsCheckedPrefixes,
    staff_checked: STAFF_NAMES.length,
    ranked_players: deduped.length,
    results: deduped,
  }
  writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + '\n', 'utf8')

  const elapsed = ((Date.now() - start) / 1000).toFixed(0)
  console.log(`[twp] Wrote ${deduped.length} ranked players to ${OUT_PATH} (${elapsed}s, ${errors.length} errors)`)
  if (errors.length > 0 && errors.length <= 10) {
    console.log('[twp] Errors:', errors)
  } else if (errors.length > 10) {
    console.log('[twp] First 10 errors:', errors.slice(0, 10))
  }
}

main().catch((e) => {
  console.error('[twp] Fatal:', e)
  process.exit(1)
})
