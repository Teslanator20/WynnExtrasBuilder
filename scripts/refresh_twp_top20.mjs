#!/usr/bin/env node
/**
 * Refresh the top N TWP SR players and record a presence sample for each.
 *
 * Loads the top N names (by na_sr_players asc) from Supabase, calls the
 * Wynncraft v3 player endpoint serially (500ms spacing), and writes:
 *   - twp_players          (upsert, ranked only)
 *   - twp_player_history   (insert, ranked only — monotonic raid count)
 *   - twp_player_presence  (insert, every fetched player — online/server)
 *
 * Intended to run from GitHub Actions every 10 minutes.
 *
 * Env:
 *   SUPABASE_URL              — same value as VITE_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY — service_role key (bypasses RLS)
 *   TOP_N                     — optional, defaults to 20
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const TOP_N = parseInt(process.env.TOP_N ?? '20', 10)

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[twp-top20] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const API_BASE = 'https://api.wynncraft.com/v3'
const UA = 'WynnExtrasBuilder-TWPUpdater/1.0'
const REQUEST_SPACING_MS = 500
const RATE_LIMIT_BACKOFF_MS = 30_000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchJson(url, timeoutMs = 10_000) {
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

let lastRequestAt = 0
async function serialFetchJson(url, timeoutMs = 10_000) {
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

async function fetchPlayer(username) {
  const r = await serialFetchJson(`${API_BASE}/player/${encodeURIComponent(username)}`, 8000)
  if (!r.ok) return { name: username, ok: false, code: r.status ?? 0 }
  const data = r.data
  const canonical = data?.username ?? username
  const online = Boolean(data?.online)
  const server = typeof data?.server === 'string' ? data.server : null
  const naSr = data?.ranking?.NASrPlayers
  if (naSr == null) {
    // Dropped off the SR board — still record presence so the UI stays truthful.
    return { name: canonical, ok: true, ranked: false, online, server }
  }
  const pfx = data?.guild ? (data.guild.prefix ?? '?') : 'N/A'
  const raids = data?.globalData?.raids ?? {}
  return {
    name: canonical,
    ok: true,
    ranked: true,
    online,
    server,
    entry: {
      name: canonical,
      guild: pfx,
      na_sr_players: naSr,
      unknown_raids: raids?.list?.unknown ?? 0,
      total_raids: raids?.total ?? 0,
    },
  }
}

async function main() {
  const start = Date.now()

  const { data: topRows, error: topErr } = await supa
    .from('twp_players')
    .select('name')
    .order('na_sr_players', { ascending: true })
    .limit(TOP_N)
  if (topErr) {
    console.error('[twp-top20] Failed to load top players:', topErr.message)
    process.exit(1)
  }
  if (!topRows || topRows.length === 0) {
    console.log('[twp-top20] twp_players is empty, skipping')
    return
  }

  const names = topRows.map((r) => r.name)
  console.log(`[twp-top20] Refreshing ${names.length} players...`)

  const results = []
  for (let i = 0; i < names.length; i++) {
    results.push(await fetchPlayer(names[i]))
  }

  const recordedAt = new Date().toISOString()
  const playersUpsert = []
  const historyInsert = []
  const presenceInsert = []
  let errors = 0

  for (const r of results) {
    if (!r.ok) { errors++; continue }
    presenceInsert.push({
      name: r.name,
      online: r.online,
      server: r.server,
      recorded_at: recordedAt,
    })
    if (r.ranked && r.entry) {
      playersUpsert.push({ ...r.entry, updated_at: recordedAt })
      historyInsert.push({
        name: r.entry.name,
        unknown_raids: r.entry.unknown_raids,
        recorded_at: recordedAt,
      })
    }
  }

  if (playersUpsert.length > 0) {
    const { error } = await supa.from('twp_players').upsert(playersUpsert, { onConflict: 'name' })
    if (error) { console.error('[twp-top20] twp_players upsert failed:', error.message); process.exit(1) }
  }
  if (historyInsert.length > 0) {
    const { error } = await supa.from('twp_player_history').insert(historyInsert)
    if (error) { console.error('[twp-top20] twp_player_history insert failed:', error.message); process.exit(1) }
  }
  if (presenceInsert.length > 0) {
    const { error } = await supa.from('twp_player_presence').insert(presenceInsert)
    if (error) { console.error('[twp-top20] twp_player_presence insert failed:', error.message); process.exit(1) }
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1)
  console.log(
    `[twp-top20] done in ${elapsed}s — fetched ${results.length}, ` +
    `upserted ${playersUpsert.length}, history ${historyInsert.length}, ` +
    `presence ${presenceInsert.length}, errors ${errors}`,
  )
}

main().catch((e) => {
  console.error('[twp-top20] Fatal:', e)
  process.exit(1)
})
